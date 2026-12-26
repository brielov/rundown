// Checks src/v2/directives.ts. A yardstick: implementers run it, they don't edit it.
//
//   bun scripts/v2-directives.ts [--autolink] [--fail N] [--seed N] [--count N]
//
// 1. SWEEP: v1 (which follows micromark-extension-directive) against v2 on every sequence of
//    up to three lines from a vocabulary of directive lines, of up to four pieces from a
//    vocabulary of inline pieces, of up to five attribute pieces after `:a{` and of up to six
//    label pieces after `:a[`. Both render a directive as the element `d<kind>-<name>` with
//    the directive's attributes. Only the part of the syntax the two share is compared: a
//    document is left out when v1 finds a directive whose name is not registered here, or a
//    label of a text or container directive that is more than plain text.
//    A difference is not a mismatch when it is one the design documents ("known difference":
//    a container line with indentation of its own, a lazy line after a container inside a
//    quote or an item, a colon after an escaped colon), or when v1 renders a list loose in a
//    document without a blank line ("v1 suspect").
// 2. RANDOM: the same comparison on random documents of 3 to 10 lines (--seed N, --count N),
//    each also written to a stream in random pieces.
// 3. CASES: a table for what is v2's own (registered names only, handlers that decline, the
//    `*` handler, the nesting limit, void elements), with the expected HTML written out.
// 4. STREAM: every case and a sample of the sweep, fed to a stream one character at a time:
//    after every character the stream's blocks are `render` of the text so far.
// 5. BUILDER: `parse` with a builder gives the same elements.
// 6. PATHOLOGICAL: shapes whose time must grow linearly.
import { writeSync } from "node:fs";

import type { Node } from "../src/ast.ts";
import { parse as v1parse, toHtml } from "../src/index.ts";
import { normalizeHtml } from "../test/harness/normalize.ts";
import { flatStrong } from "./v2-strong.ts";

const say = (line: string) => void writeSync(1, `${line}\n`);
const args = process.argv.slice(2);
const auto = args.includes("--autolink");
const num = (flag: string, d: number) =>
  args.includes(flag) ? Number(args[args.indexOf(flag) + 1]) : d;
const failLimit = num("--fail", 12);
const seed0 = num("--seed", 1);
const randomCount = num("--count", 20000);
const V1 = { alerts: false, gfm: { footnotes: false, autolinks: auto } };

type Attrs = Record<string, string>;
type Handler = (
  attrs: Attrs,
  label: string | undefined,
  kind: 1 | 2 | 3,
  name: string,
) => [string, (Attrs | null)?, boolean?] | undefined | void;
// V2_TREE: another copy of src/v2 (with a trailing slash), to try the yardstick itself.
const v2 = process.env.V2_TREE ?? "../src/v2/";
const { render, parse } = (await import(`${v2}index.ts`)) as {
  render: (src: string) => string;
  parse: <T>(
    src: string,
    b: { element(tag: string, props: Attrs | null, children: T[] | null): T; text(v: string): T },
  ) => T[];
};
const { directive } = (await import(`${v2}directives.ts`)) as {
  directive: (name: string, handler: Handler) => void;
};
const { stream } = (await import(`${v2}stream.ts`)) as {
  stream: () => { blocks: string[]; write(piece: string): number };
};
if (auto) await import(`${v2}autolink.ts`);

// The names both sides know, and how both render them.
const NAMES = ["a", "note", "x-y"];
const tagOf = (kind: number, name: string) => `d${kind}-${name}`;
for (const name of NAMES)
  directive(name, (attrs, label, kind, n) => [
    tagOf(kind, n),
    // v1's tree does not tell an empty label from a missing one.
    kind === 3 && label ? { ...attrs, label } : attrs,
  ]);
// Declines everything: its directives are ordinary text.
directive("dec", () => undefined);
// A real element, for the cases.
directive("abbr", (attrs, _label, kind) =>
  kind === 1 ? ["abbr", { title: attrs.title ?? "" }] : undefined,
);
// A void element, a link that takes its URL from the document, and a link with no props at all.
directive("pic", (attrs, label, kind) =>
  kind < 3 ? ["img", { src: attrs.src ?? "", alt: label ?? "" }, true] : undefined,
);
directive("jl", (attrs) => ["a", { href: attrs.href ?? "" }]);
directive("bare", () => ["a"]);
directive("rule", () => ["hr", null, true]);

const esc = (s: string) =>
  s.replace(/[&<>"]/g, (c) =>
    c === "&" ? "&amp;" : c === "<" ? "&lt;" : c === ">" ? "&gt;" : "&quot;",
  );
const attrHtml = (attrs: Attrs) => {
  let s = "";
  for (const k in attrs) s += ` ${k}="${esc(attrs[k]!)}"`;
  return s;
};
/** The text of a label that is only text nodes, else null. */
function plain(label: readonly Node[]): string | null {
  let s = "";
  for (const n of label) {
    if (n.type !== "text") return null;
    s += (n as { value: string }).value;
  }
  return s;
}
const KIND: Record<string, 1 | 2 | 3> = {
  textDirective: 1,
  leafDirective: 2,
  containerDirective: 3,
};
const OUT_OF_SCOPE = /footnote|html|emoji/i;
/** Whether v1 sees only what both sides render the same way. */
function shared(tree: Node): boolean {
  const stack: Node[] = [tree];
  while (stack.length > 0) {
    const n = stack.pop()!;
    if (OUT_OF_SCOPE.test(n.type)) return false;
    const kind = KIND[n.type];
    if (kind) {
      const d = n as unknown as { name: string; label: Node[] };
      if (!NAMES.includes(d.name)) return false;
      if (kind !== 2 && plain(d.label) === null) return false;
      // v2 hands a container's label to the handler as source text.
      if (kind === 3 && /[\\&]/.test(plain(d.label)!)) return false;
      for (const c of d.label) stack.push(c);
    }
    if ("children" in n) for (const c of n.children as Node[]) stack.push(c);
  }
  return true;
}
const v1Directive = (node: unknown, children: string[]) => {
  const d = node as { type: string; name: string; attributes: Attrs; label: Node[] };
  const kind = KIND[d.type]!;
  const tag = tagOf(kind, d.name);
  const label = plain(d.label);
  const props =
    attrHtml(d.attributes) + (kind === 3 && d.label.length ? ` label="${esc(label!)}"` : "");
  return `<${tag}${props}>${kind === 1 ? esc(label ?? "") : children.join("")}</${tag}>`;
};
const v1Options = { directives: Object.fromEntries(NAMES.map((n) => [n, v1Directive])) };
// Line breaks around the elements are layout, not content: v2 writes the element of a leaf or
// container directive without a line break before it, also after the text of a tight item.
const norm = (html: string) =>
  normalizeHtml(html)
    .replace(/>\s+</g, "><")
    .replace(/\s+(?=<d[23]-)/g, "")
    .trim();

type Tree = { type: string; start: number; children?: Tree[] };
const col = (src: string, at: number) => at - (src.lastIndexOf("\n", at - 1) + 1);
/** Whether v1 found a container directive whose opening line has indentation of its own. */
function indentedOpener(n: Tree, src: string, parent?: Tree): boolean {
  if (n.type === "containerDirective") {
    let k = 0;
    while (src[n.start - 1 - k] === " ") k++;
    const before = src[n.start - 1 - k];
    let own = 0;
    if (before === ">") own = k - 1;
    else if (before === undefined || before === "\n") {
      own = k;
      if (parent?.type === "listItem") {
        // Less the column of the item's content.
        const first = parent.children![0]!;
        const eol = src.indexOf("\n", parent.start);
        own -= eol < 0 || first.start < eol ? col(src, first.start) : col(src, parent.start) + 2;
      }
    }
    if (own > 0) return true;
  }
  for (const c of n.children ?? []) if (indentedOpener(c, src, n)) return true;
  return false;
}
/** Whether v1 found a list item with a container directive directly in it. */
function holdsContainer(n: Tree, parent?: Tree): boolean {
  if (n.type === "containerDirective" && parent?.type === "listItem") return true;
  return (n.children ?? []).some((c) => holdsContainer(c, n));
}
/** Why a difference is a documented one, or "". */
function knownWhy(src: string, tree: Tree, expected: string, actual: string): string {
  if (src.includes("\\::")) return "known";
  const lines = src.split("\n");
  const blank = (l: string) => /^[ \t>]*$/.test(l);
  const marker = "(?:[-+*]|\\d+[.)])";
  const itemLine = new RegExp(`^[ >]*${marker}(?: |$)`);
  // Only the <p> tags of list items differ, and v2 is right by the list rules.
  const unP = (h: string) => h.replace(/<\/?p>|\s+/g, "");
  if (unP(expected) === unP(actual)) {
    const count = (h: string) => h.split("<p>").length;
    if (count(expected) > count(actual)) {
      // v1 makes a list loose when an item holds a container directive (the cases below pin
      // down which lists with a container v2 makes loose).
      if (holdsContainer(tree)) return "suspect";
    } else if (
      // v1 keeps an item tight when a blank line follows a thematic break in it
      // (commonmark.js, markdown-it and marked: loose).
      lines.some(
        (l, i) =>
          new RegExp(`^[ >]*(?:${marker} +)?(?:---|\\*\\*\\*)[ \\t]*$`).test(l) &&
          i + 1 < lines.length &&
          blank(lines[i + 1]!),
      )
    )
      return "suspect";
  }
  // The core's own documented differences. A lazy line loses its indentation: seen when it is
  // a definition or the header row of a table. A paragraph of only definitions after a blank
  // line makes a list loose. An empty item ends at a line of only spaces.
  if (
    lines.some(
      (l) =>
        /^[ >]*(?:[-+*] +|\d+[.)] +)*[ >]+\[r\]:/.test(l) || /^(?:[-+*]|\d+[.)]) +\[r\]:/.test(l),
    )
  )
    return "known";
  if (
    actual.includes("<table>") !== expected.includes("<table>") &&
    lines.some((l) => /^ +\|/.test(l))
  )
    return "known";
  // And in a code span: the indentation that v1 keeps is at one end of the code, where it
  // also decides whether the one space at each end comes off.
  const ends = (h: string) => h.replace(/<code>\s+|\s+<\/code>/g, (m) => m.trim());
  if (
    src.includes("`") &&
    ends(expected) === ends(actual) &&
    lines.some((l, i) => i > 0 && /^[ \t]+\S/.test(l))
  )
    return "known";
  if (
    lines.some(
      (l, i) =>
        new RegExp(`^[ >]*${marker}[ \\t]*$`).test(l) && /^[ >]*[ \t]+$/.test(lines[i + 1] ?? ""),
    )
  )
    return "known";
  if (indentedOpener(tree, src)) return "known";
  // Dashes after a paragraph of only definitions: a thematic break in v2, text in v1.
  const unRule = (h: string) => h.replace(/<hr>|---|<\/?(?:p|pre|code)>|\s+/g, "");
  if (/^[ >]*\[r\]:.*\n[ >]*---[ \t]*$/m.test(src) && unRule(expected) === unRule(actual))
    return "known";
  // A lazy line after a container opened inside a block quote or a list item continues the
  // paragraph in v2; v1 ends the container there.
  const quoteOpen = new RegExp(`^ {0,3}>[ >]*(?:${marker} +)*:{3,}[A-Za-z]`);
  const itemOpen = new RegExp(`^[ >]*${marker} +:{3,}[A-Za-z]`);
  for (let i = 0; i < lines.length; i++) {
    const l0 = lines[i]!;
    const depth = quoteOpen.test(l0) ? /^[ >]*/.exec(l0)![0].split(">").length - 1 : 0;
    const item =
      itemOpen.test(l0) ||
      (/^ +:{3,}[A-Za-z]/.test(l0) && lines.slice(0, i).some((l) => itemLine.test(l)));
    if (!depth && !item) continue;
    // The column of the item's content.
    const width = l0.indexOf(":::");
    for (const l of lines.slice(i + 1)) {
      if (blank(l)) continue;
      // Fewer quote markers than the opening line had, or less indentation than the item's content.
      if (depth && /^[ >]*/.exec(l)![0].split(">").length - 1 < depth) return "known";
      if (item && /^ */.exec(l)![0].length < width && !itemLine.test(l)) return "known";
    }
  }
  return "";
}

let compared = 0,
  skipped = 0,
  mismatched = 0,
  thrown = 0,
  known = 0,
  suspect = 0,
  printed = 0;
const streamSample: string[] = [];
type Verdict = {
  v: "same" | "skipped" | "mismatch" | "thrown" | "known" | "suspect";
  text?: string;
};
/** Compares v2 with v1 on `src`, counting nothing. */
function judge(src: string): Verdict {
  const tree = v1parse(src, V1).tree;
  if (!shared(tree)) return { v: "skipped" };
  const expected = norm(toHtml(tree, v1Options as never));
  let actual: string;
  try {
    actual = norm(flatStrong(render(src)));
  } catch (err) {
    return { v: "thrown", text: `--- THROW ${JSON.stringify(src)}: ${(err as Error).message}` };
  }
  if (actual === expected) return { v: "same" };
  const why = knownWhy(src, tree as unknown as Tree, expected, actual);
  if (why) return { v: why as "known" | "suspect" };
  return {
    v: "mismatch",
    text: `--- MISMATCH ${JSON.stringify(src)}\n  v1: ${JSON.stringify(expected)}\n  v2: ${JSON.stringify(actual)}`,
  };
}
/** 0 when v2 agrees with v1 about `src` (or the document is not shared), else 1. */
function check(src: string): number {
  const j = judge(src);
  if (j.v === "skipped") {
    skipped++;
    return 0;
  }
  compared++;
  if (compared % 97 === 0) streamSample.push(src);
  if (j.v === "same") return 0;
  if (j.v === "known") known++;
  else if (j.v === "suspect") suspect++;
  else {
    if (j.v === "thrown") thrown++;
    else mismatched++;
    if (printed++ < failLimit) say(j.text!);
  }
  return 1;
}
/** Every sequence of 1 to `depth` items, shortest first, skipping those that contain a failure. */
function sweep(items: string[], depth: number, join: string, prefix = ""): void {
  const failing = new Set<string>();
  const key = (ix: number[]) => ix.join(",");
  const containsFailure = (ix: number[]) => {
    for (let len = 1; len < ix.length; len++)
      for (let at = 0; at + len <= ix.length; at++)
        if (failing.has(key(ix.slice(at, at + len)))) return true;
    return false;
  };
  for (let len = 1; len <= depth; len++) {
    const ix = Array<number>(len).fill(0);
    for (;;) {
      if (!containsFailure(ix) && check(prefix + ix.map((i) => items[i]!).join(join)))
        failing.add(key(ix));
      let p = len - 1;
      while (p >= 0 && ++ix[p]! === items.length) ix[p--] = 0;
      if (p < 0) break;
    }
  }
}

const LINES = [
  "",
  "a",
  "  a",
  "    a",
  ":::note",
  ":::",
  "::::note",
  "::::",
  ":::::",
  "  :::",
  "    :::",
  ":::note   ",
  "::: note",
  ":::note[lab]{#i .c k=v}",
  ":::x-y{.c .d}",
  "::a",
  "::a[l *e* `c`]{.c}",
  "::a x",
  " ::note{k='v w'}",
  ":a",
  "x :a[l]{k=v} y",
  "- :::note",
  "- a",
  "  :::note",
  "> :::note",
  "> :::",
  "> a",
  "```",
  "===",
  "---",
  "# h :a[l]",
  "|a|:a|",
  "|-|-|",
  "[r]: /u",
  ":::note{",
  "::a[",
];
const PIECES = [
  "x",
  " ",
  "\n",
  ":",
  "::",
  ":a",
  ":note",
  ":x-y",
  "[l]",
  "[",
  "]",
  "{k=v}",
  "{.c #i}",
  '{k="v w"}',
  "{",
  "}",
  "*",
  "`",
  "\\",
  "1",
  "-",
  "_",
  "(u)",
  "=",
];
// Attribute lists after `:a{`, and labels after `:a[`.
const ATTR_PIECES = [
  "k",
  "=",
  "v",
  " ",
  '"',
  "'",
  ".",
  "#",
  "}",
  "{",
  "-",
  ":",
  "\n",
  "<",
  "_",
  "1",
];
const LABEL_PIECES = ["x", "[", "]", "\\", "{k}", " ", "*"];
let failures = 0;
function report(name: string, run: () => void): void {
  compared = skipped = mismatched = thrown = known = suspect = 0;
  run();
  say(
    `SWEEP ${name}: compared ${compared}, mismatched ${mismatched}, thrown ${thrown}, known difference ${known}, v1 suspect ${suspect}, skipped ${skipped} (not shared)`,
  );
  failures += mismatched + thrown;
}
report(`blocks (${LINES.length} lines, up to 3)`, () => sweep(LINES, 3, "\n"));
report(`inlines (${PIECES.length} pieces, up to 4)`, () => sweep(PIECES, 4, ""));
report(`attributes (${ATTR_PIECES.length} pieces, up to 5)`, () =>
  sweep(ATTR_PIECES, 5, "", ":a{"),
);
report(`labels (${LABEL_PIECES.length} pieces, up to 6)`, () => sweep(LABEL_PIECES, 6, "", ":a["));

// Random documents: longer than the sweep reaches, with containers inside quotes and items.
const PREFIX = ["", "", "", "", "  ", "> ", "- ", "   ", "    ", "> > ", "1. "];
const BODY = [
  "",
  "",
  "a",
  "b c",
  ":::note",
  ":::",
  ":::",
  "::::note",
  "::::",
  ":::::",
  ":::x-y{.c}",
  ":::note[lab]{#i k=v}",
  "::a",
  "::a[l *e*]{.c}",
  "::note{k='v w'}",
  ":a[l]{k=v} y",
  "x :note z",
  "```",
  "---",
  "# h :a[t]",
  "[r]: /u",
  "[r] :a",
  "|a|:a|",
  "|-|-|",
  "::a x",
  ":::note x",
  ":a",
  "***",
];
let state = 0;
const rnd = (n: number) => {
  state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
  return Math.floor((state / 4294967296) * n);
};
{
  compared = skipped = mismatched = thrown = known = suspect = 0;
  let wrong = 0;
  let writes = 0;
  const seen = new Set<string>();
  for (let i = 0; i < randomCount; i++) {
    state = (seed0 + i) >>> 0;
    rnd(1);
    let lines: string[] = [];
    for (let l = 3 + rnd(8); l > 0; l--)
      lines.push(PREFIX[rnd(PREFIX.length)]! + BODY[rnd(BODY.length)]!);
    const doc = lines.join("\n") + (rnd(2) ? "\n" : "");
    const j = judge(lines.join("\n"));
    if (j.v === "skipped") skipped++;
    else {
      compared++;
      if (j.v === "known") known++;
      else if (j.v === "suspect") suspect++;
      else if (j.v !== "same") {
        // Shrink: drop lines while the document still fails the same way.
        for (let k = 0; k < lines.length;)
          if (judge(lines.filter((_, x) => x !== k).join("\n")).v === j.v) {
            lines = lines.filter((_, x) => x !== k);
            k = 0;
          } else k++;
        const min = lines.join("\n");
        if (!seen.has(min)) {
          seen.add(min);
          if (j.v === "thrown") thrown++;
          else mismatched++;
          if (printed++ < failLimit) say(`${judge(min).text!}\n  (seed ${seed0 + i})`);
        }
      }
    }
    // The same document through a stream, in pieces of 1 to 7 characters.
    const s = stream();
    let fed = "";
    try {
      for (let at = 0; at < doc.length;) {
        const piece = doc.slice(at, at + 1 + rnd(7));
        at += piece.length;
        s.write(piece);
        fed += piece;
        writes++;
        if (s.blocks.join("") !== render(fed)) throw new Error("the blocks are not the render");
      }
    } catch (err) {
      wrong++;
      if (printed++ < failLimit)
        say(
          `--- STREAM (seed ${seed0 + i}) ${JSON.stringify(fed)}: ${(err as Error).message}\n  render: ${JSON.stringify(render(fed))}\n  stream: ${JSON.stringify(s.blocks.join(""))}`,
        );
    }
  }
  say(
    `RANDOM documents ${randomCount} from seed ${seed0}: compared ${compared}, mismatched ${mismatched} (distinct, shrunk), thrown ${thrown}, known difference ${known}, v1 suspect ${suspect}, skipped ${skipped} (not shared); stream writes ${writes}, wrong ${wrong}`,
  );
  failures += mismatched + thrown + wrong;
}

// What is v2's own. The expected HTML is compared after `norm`.
const deep = (n: number) => `${":::note\n".repeat(n)}`;
const CASES: [string, string][] = [
  // only registered names
  [":zzz[x]{a=b} and ::zzz", "<p>:zzz[x]{a=b} and ::zzz</p>"],
  ["::zzz[x]", "<p>::zzz[x]</p>"],
  [":::zzz\na\n:::", "<p>:::zzz\na\n:::</p>"],
  ["10:30 a:note b :note: c", "<p>10:30 a:note b :note: c</p>"],
  ["x ::a y", "<p>x ::a y</p>"],
  // a handler that declines
  [":dec[x]{k=v}", "<p>:dec[x]{k=v}</p>"],
  ["::dec", "<p>::dec</p>"],
  [":::dec\na\n:::", "<p>:::dec\na\n:::</p>"],
  ["::abbr[x]", "<p>::abbr[x]</p>"],
  // text directives
  [":a", "<p><d1-a></d1-a></p>"],
  [
    'x :abbr[HTML]{title="Hyper & Text"} y',
    '<p>x <abbr title="Hyper &amp; Text">HTML</abbr> y</p>',
  ],
  [":a[x \\] y &amp; *z*]", "<p><d1-a>x ] y &amp; *z*</d1-a></p>"],
  [":a[x [y [z] y] x]", "<p><d1-a>x [y [z] y] x</d1-a></p>"],
  [":a[1 [2 [3 [4]]]]", "<p><d1-a>1 [2 [3 [4]]]</d1-a></p>"],
  [":a[1 [2 [3 [4 [5]]]]]", "<p><d1-a></d1-a>[1 [2 [3 [4 [5]]]]]</p>"],
  [":a[one\ntwo]", "<p><d1-a>one\ntwo</d1-a></p>"],
  [
    ":a{#i .c .d k=v q=\"x y\" e='' f k=w}",
    '<p><d1-a id="i" class="c d" k="w" q="x y" e="" f=""></d1-a></p>',
  ],
  [":a{k=&amp;}", '<p><d1-a k="&amp;"></d1-a></p>'],
  [":a{k=<}", "<p><d1-a></d1-a>{k=&lt;}</p>"],
  [":a{}", "<p><d1-a></d1-a></p>"],
  [":a{k = v  q= 'w'\n.c.d#i}", '<p><d1-a k="v" q="w" class="c d" id="i"></d1-a></p>'],
  [':a{k="v".c}', "<p><d1-a></d1-a>{k=&quot;v&quot;.c}</p>"],
  [":a{k#i 2x -y z:w.v=1}", '<p><d1-a k="" id="i" 2x="" -y="" z:w.v="1"></d1-a></p>'],
  [":a{k=v.c#d}", '<p><d1-a k="v.c#d"></d1-a></p>'],
  [":a{,}", "<p><d1-a></d1-a>{,}</p>"],
  [":a{k=a\\*b q='\\&amp;'}", '<p><d1-a k="a\\*b" q="\\&amp;"></d1-a></p>'],
  [":a{class=x .y class='z'}", '<p><d1-a class="x y z"></d1-a></p>'],
  [":a{.a{b #c{d}", '<p><d1-a class="a{b" id="c{d"></d1-a></p>'],
  [
    ":a{__proto__=x constructor toString=y}",
    '<p><d1-a __proto__="x" constructor="" toString="y"></d1-a></p>',
  ],
  [":a{#x #y k=1 k=2}", '<p><d1-a id="y" k="2"></d1-a></p>'],
  [":a-", "<p>:a-</p>"],
  [":a_b", "<p>:a_b</p>"],
  [":a-b", "<p>:a-b</p>"],
  [
    "*:a[x]* **:note** `:a` [:a[y]](u)",
    '<p><em><d1-a>x</d1-a></em> <strong><d1-note></d1-note></strong> <code>:a</code> <a href="u"><d1-a>y</d1-a></a></p>',
  ],
  // void elements, and what the HTML sink checks in any `a` and `img`
  ["::pic[A cat]{src=/c.png}", '<img src="/c.png" alt="A cat" />'],
  ["x :pic[c]{src=/c.png} y", '<p>x <img src="/c.png" alt="c" /> y</p>'],
  ["x :pic[c]{src=javascript:x} y", "<p>x c y</p>"],
  ["a\n::rule\nb", "<p>a</p><hr /><p>b</p>"],
  [":::pic\na\n:::", "<p>:::pic\na\n:::</p>"],
  [":jl[t]{href=/u}", '<p><a href="/u">t</a></p>'],
  [":jl[t]{href=javascript:alert(1)}", "<p>t</p>"],
  [":bare[t] ::bare", "<p><a>t</a> ::bare</p>"],
  ["::bare[t *u*]", "<a>t <em>u</em></a>"],
  // leaf directives
  ["::a[l *e*]{.c}", '<d2-a class="c">l <em>e</em></d2-a>'],
  ["p\n::a\nq", "<p>p</p><d2-a></d2-a><p>q</p>"],
  ["   ::a  \t", "<d2-a></d2-a>"],
  ["    ::a", "<pre><code>::a\n</code></pre>"],
  ["::a{k=<}", "<p>::a{k=&lt;}</p>"],
  ["- ::a[x]\n- y", "<ul><li><d2-a>x</d2-a></li><li>y</li></ul>"],
  // container directives
  [":::note\na\n\n- b\n:::\nc", "<d3-note><p>a</p><ul><li>b</li></ul></d3-note><p>c</p>"],
  [":::note[The *label*]{.c}\n:::", '<d3-note class="c" label="The *label*"></d3-note>'],
  [":::note\nopen", "<d3-note><p>open</p></d3-note>"],
  ["::::note\n:::note\na\n:::\nb\n::::", "<d3-note><d3-note><p>a</p></d3-note><p>b</p></d3-note>"],
  [":::note\n::::note\na\n:::\nb", "<d3-note><d3-note><p>a</p></d3-note></d3-note><p>b</p>"],
  [":::note\n```\n:::\n```", "<d3-note><pre><code></code></pre></d3-note><pre><code></code></pre>"],
  ["> :::note\n> a\nb", "<blockquote><d3-note><p>a\nb</p></d3-note></blockquote>"],
  ["- :::note\n  a\n  :::\n  b", "<ul><li><d3-note><p>a</p></d3-note>b</li></ul>"],
  [":::note\n\n[r]: /u\n\n:::\n\n[r]", '<d3-note></d3-note><p><a href="/u">r</a></p>'],
  [
    "a [r]\n\n:::note\n[r]\n:::\n\n[r]: /u",
    '<p>a <a href="/u">r</a></p><d3-note><p><a href="/u">r</a></p></d3-note>',
  ],
  // tight and loose lists: only a blank line between two blocks directly in an item, or
  // between two items, makes a list loose; a blank line inside a container does not
  ["- :::note\n  :::\n\n  a", "<ul><li><d3-note></d3-note><p>a</p></li></ul>"],
  ["- a\n\n  :::note\n  :::", "<ul><li><p>a</p><d3-note></d3-note></li></ul>"],
  ["- :::note\n  :::\n- b", "<ul><li><d3-note></d3-note></li><li>b</li></ul>"],
  ["- :::note\n  :::\n\n- b", "<ul><li><d3-note></d3-note></li><li><p>b</p></li></ul>"],
  [
    "- :::note\n  a\n\n  b\n  :::\n- c",
    "<ul><li><d3-note><p>a</p><p>b</p></d3-note></li><li>c</li></ul>",
  ],
  ["- a\n  ::a\n\n  b", "<ul><li><p>a</p><d2-a></d2-a><p>b</p></li></ul>"],
  ["- a\n\n  ::a", "<ul><li><p>a</p><d2-a></d2-a></li></ul>"],
  ["- :::note\n\n  a\n  :::\n  b", "<ul><li><d3-note><p>a</p></d3-note>b</li></ul>"],
  [
    "1. a\n   :::note\n   b\n   :::\n2. c",
    "<ol><li>a<d3-note><p>b</p></d3-note></li><li>c</li></ol>",
  ],
  // known differences from v1, as the design lists them
  ["  :::note\n    a", "<d3-note><pre><code>a\n</code></pre></d3-note>"],
  ["> :::note\n> a\nb", "<blockquote><d3-note><p>a\nb</p></d3-note></blockquote>"],
  ["\\::a", "<p>::a</p>"],
  // at most 16 containers are open at once
  [deep(17), `${"<d3-note>".repeat(16)}<p>:::note</p>${"</d3-note>".repeat(16)}`],
];
let caseBad = 0;
const runCases = (cases: [string, string][]) => {
  for (const [src, want] of cases) {
    let got: string;
    try {
      got = norm(render(src));
    } catch (err) {
      got = `THROWN ${(err as Error).message}`;
    }
    if (got !== norm(want)) {
      caseBad++;
      if (printed++ < failLimit)
        say(
          `--- CASE ${JSON.stringify(src)}\n  want: ${JSON.stringify(norm(want))}\n  got:  ${JSON.stringify(got)}`,
        );
    }
  }
};
runCases(CASES);

// The stream, one character at a time (before `*` is registered, which changes every case).
let streamBad = 0;
let streamDocs = 0;
for (const src of [...CASES.map((c) => c[0]), ...streamSample]) {
  streamDocs++;
  const s = stream();
  let fed = "";
  try {
    for (const ch of src) {
      s.write(ch);
      fed += ch;
      if (s.blocks.join("") !== render(fed)) {
        streamBad++;
        if (printed++ < failLimit)
          say(
            `--- STREAM ${JSON.stringify(fed)}\n  render: ${JSON.stringify(render(fed))}\n  stream: ${JSON.stringify(s.blocks.join(""))}`,
          );
        break;
      }
    }
  } catch (err) {
    streamBad++;
    if (printed++ < failLimit)
      say(`--- STREAM THROW ${JSON.stringify(fed)}: ${(err as Error).message}`);
  }
}

// The builder sink gets the same elements.
let builderBad = 0;
const B = {
  element: (tag: string, props: Attrs | null, children: string[] | null) =>
    children === null
      ? `<${tag}${attrHtml(props ?? {})} />`
      : `<${tag}${attrHtml(props ?? {})}>${children.join("")}</${tag}>`,
  text: (v: string) => esc(v),
};
// (Not the two cases with an unsafe URL: only the HTML sink checks URLs.)
const BUILT = CASES.filter((c) => !c[0].includes("javascript:"));
for (const [src] of BUILT) {
  let built: string;
  try {
    built = norm(parse(src, B).join(""));
  } catch (err) {
    built = `THROWN ${(err as Error).message}`;
  }
  if (built !== norm(render(src))) {
    builderBad++;
    if (printed++ < failLimit)
      say(
        `--- BUILDER ${JSON.stringify(src)}\n  html:    ${JSON.stringify(norm(render(src)))}\n  builder: ${JSON.stringify(built)}`,
      );
  }
}

// `*` takes every name without a handler of its own; names with one keep it.
directive("*", (attrs, _label, kind, name) =>
  name === "no" ? undefined : [`any${kind}-${name}`, attrs],
);
const before = caseBad;
runCases([
  [":zzz[x]{a=b}", '<p><any1-zzz a="b">x</any1-zzz></p>'],
  ["::q", "<any2-q></any2-q>"],
  [":::w\na\n:::", "<any3-w><p>a</p></any3-w>"],
  [":a :dec :no", "<p><d1-a></d1-a> :dec :no</p>"],
]);
const starBad = caseBad - before;

say(
  `CASES ${CASES.length + 4 - caseBad}/${CASES.length + 4} (of them \`*\`: ${4 - starBad}/4), STREAM ${streamDocs - streamBad}/${streamDocs} documents, BUILDER ${BUILT.length - builderBad}/${BUILT.length}`,
);

// A handler that throws ends the call with its error and leaves nothing behind: whatever was
// pending when it threw (text to escape, open emphasis, brackets, blocks, a stream's text) must
// not show in what is rendered next.
directive("boom", () => {
  throw new Error("boom");
});
const PROBES = [
  'a "b" <c> & d',
  "*e* [f](g) `h` ![i](j)",
  '- k\n\n> l "m"\n\n| n |\n|---|\n| "o" |',
  ':a[p "q"]{r="s"} t\n\n::a\n\n:::a\nu\n:::',
  "[v]\n\n[v]: /w",
];
const wanted = PROBES.map((doc) => render(doc));
let throwDocs = 0,
  throwBad = 0;
for (const head of [
  "",
  '" ',
  "< ",
  "& ",
  "a > b ",
  "*x ",
  "**x _y ",
  "[y ",
  "![w ",
  "`z ",
  '"q" **s ',
  '- l "m" ',
  '> n & "o" ',
  '| t " |\n|---|\n| " ',
  "[v] ",
  "1. a\n   - b <c> ",
])
  for (const boom of [":boom", ":boom[l]{k=v}", "\n\n::boom", "\n\n:::boom\nx\n:::"])
    for (const tail of ["", '\n\ntail "u"', "\n\n[v]: /w"]) {
      throwDocs++;
      let threw = 0;
      try {
        render(head + boom + tail);
      } catch {
        threw++;
      }
      const s = stream();
      try {
        for (const ch of head + boom + tail) s.write(ch);
        s.write("\n\n");
      } catch {
        threw++;
      }
      const fresh = stream();
      const bad =
        threw < 2
          ? "did not throw"
          : PROBES.some((doc, i) => render(doc) !== wanted[i])
            ? "the next render differs"
            : PROBES.some(
                  (doc, i) =>
                    (fresh.write(doc + "\n\n"), fresh.blocks.join("")) !==
                    wanted.slice(0, i + 1).join(""),
                )
              ? "the next stream differs"
              : "";
      if (bad) {
        throwBad++;
        if (printed++ < failLimit) say(`--- THROWN ${JSON.stringify(head + boom + tail)}: ${bad}`);
      }
    }
say(`THROWN handlers: ${throwDocs - throwBad}/${throwDocs} leave nothing behind`);

// Time must grow linearly. Sizes double; a shape stops at its first bad step.
const SHAPES: Record<string, (n: number) => string> = {
  "text directives": (n) => ":a[x]{k=v} ".repeat(n),
  "names without a handler": (n) => ":zz[x]{k=v} ".repeat(n),
  "declined directives": (n) => ":dec[x] ".repeat(n),
  "open labels": (n) => ":a[".repeat(n),
  "open attributes": (n) => ":a{k=".repeat(n),
  "nested brackets in a label": (n) => `:a${"[".repeat(n)}${"]".repeat(n)}`,
  colons: (n) => ":".repeat(n),
  "colons and letters": (n) => ":a:".repeat(n),
  "container openers": (n) => ":::note\n".repeat(n),
  "containers opened and closed": (n) => ":::note\na\n:::\n".repeat(n),
  "leaf directives": (n) => "::a[x *y*]{.c}\n".repeat(n),
  "leaf lines with open labels": (n) => `${"::a[".repeat(n)}\n`.repeat(8),
  "closing fences only": (n) => ":::\n".repeat(n),
  "openers in block quotes": (n) => "> :::note\n".repeat(n),
  "long attribute list": (n) => `:a{${"k=v ".repeat(n)}}`,
  "long invalid attribute list": (n) => `:a{${"k=v ".repeat(n)}<}`,
  "quoted values without an end": (n) => ':a{k="'.repeat(n),
  "labels four deep": (n) => ":a[x[x[x[x[x]".repeat(n),
  "list items with containers": (n) => "- :::note\n".repeat(n),
  "a long paragraph in a container": (n) => `:::note\n${"a :a b\n".repeat(n)}`,
};
let slow = 0;
const time = (src: string, runs: number) => {
  let best = Infinity;
  for (let i = 0; i < runs; i++) {
    const t = performance.now();
    render(src);
    best = Math.min(best, performance.now() - t);
  }
  return best;
};
for (const [name, make] of Object.entries(SHAPES)) {
  let prev = 0;
  let bad = "";
  for (let n = 500; n <= 32000 && !bad; n *= 2) {
    let best: number;
    try {
      best = time(make(n), 3);
      // A step that looks too steep is timed again, both sizes, before it counts.
      if (prev && best > 20 && best > 2.8 * prev) {
        prev = time(make(n / 2), 9);
        best = time(make(n), 9);
      }
    } catch (err) {
      bad = `threw at n=${n}: ${(err as Error).message}`;
      break;
    }
    if (best > 2000) bad = `${best.toFixed(0)} ms at n=${n}`;
    else if (prev && best > 20 && best > 2.8 * prev)
      bad = `${prev.toFixed(1)} ms then ${best.toFixed(1)} ms at n=${n}`;
    prev = best;
  }
  if (bad) {
    slow++;
    say(`--- NOT LINEAR ${name}: ${bad}`);
  }
}
say(
  `PATHOLOGICAL ${Object.keys(SHAPES).length - slow}/${Object.keys(SHAPES).length} linear and safe`,
);
if (failures + caseBad + streamBad + builderBad + throwBad + slow > 0) process.exitCode = 1;
