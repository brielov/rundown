// Differential check of the v2 core against v1 on generated documents. This file is a
// yardstick: implementers run it, they don't edit it.
//
//   bun scripts/v2-oracle.ts [--count N] [--seed N] [--size N] [--fail N] [--no-autolink] [--full] [--v1] [--bytes] [--verbose]
//
// Every document is also parsed with a custom builder and compared with `render`.
// When v1 and v2 differ, commonmark.js breaks the tie: if it agrees with v2, and the document
// has what one of v1's known deviations needs, it is counted as "v1 suspect", not as a v2
// mismatch. scripts/v2-min.ts shrinks a mismatch or a suspect to a minimal document.
//
// A document is compared only when v1 sees nothing outside v2's scope in it (raw HTML,
// directives). v1 runs with footnotes and alerts off. By default src/v2/autolink.ts is loaded
// and v1 links URL and e-mail literals; with --no-autolink neither does (the core alone).
//
// v2 counts Unicode symbols as punctuation and v1 does not. Where commonmark.js cannot break
// that tie (a document with GFM constructs, or with a tilde: a symbol beside one can make a
// strikethrough for v2 that v1 does not see, so v1's tree shows no GFM), NUL, U+FFFD and
// non-ASCII symbols are replaced with "x" before the comparison, so the difference cannot
// show up as a mismatch.
// With the extension, a document that writes `@` as `\@` or as an entity is skipped: v2
// deliberately starts no e-mail literal there. Also reports throws and timing.
import { writeSync } from "node:fs";

import { HtmlRenderer, Parser } from "commonmark";
import MarkdownIt from "markdown-it";

import { PATHOLOGICAL } from "../bench/pathological.ts";
import type { Node } from "../src/ast.ts";
import { parse as v1parse, toHtml } from "../src/index.ts";
import { escapeHref, escapeHtml } from "../src/render/escape.ts";
import { generate } from "../test/fuzz/generate.ts";
import { readExamples, specFiles } from "../test/harness/examples.ts";
import { normalizeHtml } from "../test/harness/normalize.ts";
import { flatStrong } from "./v2-strong.ts";

// Synchronous output: if a limit kills the run, what was printed so far is not lost.
const say = (line: string) => void writeSync(1, `${line}\n`);
const args = process.argv.slice(2);
const opt = (name: string, d: number) =>
  args.includes(name) ? Number(args[args.indexOf(name) + 1]) : d;
const count = opt("--count", 3000);
const seed0 = opt("--seed", 1);
const size = opt("--size", 400);
const failLimit = opt("--fail", 3);
const auto = !args.includes("--no-autolink");
const V1 = { alerts: false, gfm: { footnotes: false, autolinks: auto } };

const root = new URL("..", import.meta.url).pathname.replace(/\/$/, "");
type Props = Record<string, string> | null;
type Builder = {
  element(tag: string, props: Props, children: string[] | null): string;
  text(value: string): string;
};
const { render, parse } = (await import("../src/v2/index.ts")) as {
  render: (src: string) => string;
  parse: (src: string, builder: Builder) => string[];
};
if (auto) await import("../src/v2/autolink.ts");
const samples = specFiles(root).flatMap((f) => readExamples(f.path, f.name).map((e) => e.markdown));

const OUT_OF_SCOPE = new Set([
  "htmlBlock",
  "htmlInline",
  "textDirective",
  "leafDirective",
  "containerDirective",
  "footnoteDefinition",
  "footnoteReference",
  "emoji",
]);
const GFM = new Set(["table", "delete"]);
function inScope(tree: Node): boolean {
  const stack: Node[] = [tree];
  while (stack.length > 0) {
    const n = stack.pop()!;
    if (OUT_OF_SCOPE.has(n.type)) return false;
    if ("children" in n) for (const c of n.children as Node[]) stack.push(c);
  }
  return true;
}
/**
 * Whether v1 found a GFM construct: commonmark.js knows none, so it cannot break a tie then.
 * With `literal` false, a bare URL or address is not counted (see `unlinked`); with `strike`
 * false, a strikethrough is not counted (see `strikeReferee`).
 */
function usesGfm(tree: Node, literal = true, strike = true): boolean {
  const stack: Node[] = [tree];
  while (stack.length > 0) {
    const n = stack.pop()!;
    if (GFM.has(n.type) && (strike || n.type !== "delete")) return true;
    if (n.type === "listItem" && n.checked !== null) return true;
    if (literal && n.type === "link" && n.kind === "literal") return true;
    if ("children" in n) for (const c of n.children as Node[]) stack.push(c);
  }
  return false;
}
// The tie-break only applies where one of v1's three known deviations can be at work: its
// code-span scan (needs a run of two backticks), its emphasis opener bounds (needs a run of
// two delimiters) or a symbol next to a delimiter. Anything else is a v2 mismatch even when
// commonmark.js agrees with v2 (it has agreed with v2 bugs before).
// The last alternative: an indented line that starts a link definition (after any block quote
// markers). As the last thing in
// a list item after a blank line, cmark does not count that blank line for looseness (the
// spec, commonmark.js, markdown-it, marked and v2 do); and on a lazy continuation line cmark
// keeps the indentation, so it sees no definition there (the others, and v2, do).
// And a thematic break that is the first thing in a list item, before a blank line: v1 does not
// count that blank line for looseness (the spec, commonmark.js, markdown-it, marked and v2 do).
// And a destination in angle brackets that starts or ends with a space or tab (`[a](< u >)`):
// cmark and v1 trim it; the spec's text, commonmark.js and v2 keep the spaces.
// And a line of dashes after a paragraph of only link definitions: v1 has it as text; by the
// spec there is no paragraph left to underline, so it is a thematic break.
// And a list item that starts with a link definition, before a blank line: v1 does not count
// that blank line for looseness (commonmark.js, markdown-it, micromark and v2 do).
const V1_BUG =
  /``|[*_]{2}|[\0\uFFFD]|(?![\0-\x7f])\p{S}|^[ \t>]*[ \t]\[[^\]\n]*\]:|^[ \t>]*(?:[-+*]|\d{1,9}[.)])[ \t]+(?:[-*_][ \t]*){3,}(?:\r\n?|\n)[ \t>]*(?:\r\n?|\n)|[(:][ \t\n]*<(?:[ \t][^\n]*|[^\n]*[ \t])>|^[ \t>]*(?:[-+*]|\d{1,9}[.)])[ \t]+\[[^\]\n]*\]:[^\n]*\n[ \t>]*\n|\]:[^]*\n[ \t>]*-{3,}[ \t]*$/mu;
// An empty list item followed by a line of only spaces and tabs: cmark keeps the item open
// when that line is indented to the item's content; the spec, and v2, end it (a known difference).
const EMPTY_ITEM = /^[ \t>]*(?:[-+*]|\d{1,9}[.)])[ \t]*\n[ \t>]*[ \t]\n/m;
// An `@` written as an escape or an entity starts no e-mail literal in v2 (it does in v1).
const HIDDEN_AT = /\\@|&#0*64;|&#x0*40;|&commat;/i;
// A line of only vertical tabs and form feeds (with spaces or tabs): cmark has it as a
// paragraph line with no content, which no document needs. v2 promises nothing about it.
const VT_LINE = /^[ \t]*[\v\f][ \t\v\f]*$/m;
const SYMBOL = /[\0\uFFFD]|(?![\0-\x7f])\p{S}/u;
const SYMBOLS = new RegExp(SYMBOL, "gu");
// The same rule as the v2 design: these schemes lose their URL.
const allowUrl = (url: string) => {
  let from = 0;
  while (url.charCodeAt(from) <= 32) from++;
  const u = url.slice(from).replace(/[\t\n\r]/g, "");
  return (
    !/^(javascript|vbscript|file):/i.test(u) &&
    (!/^data:/i.test(u) || /^data:image\/(png|gif|jpeg|webp)[;,]/i.test(u))
  );
};

const full = args.includes("--full");
const verbose = args.includes("--verbose");
const show = (label: string, text: string) =>
  `${label}: ${full || text.length <= 300 ? JSON.stringify(text) : `${JSON.stringify(text.slice(0, 300))}… (${text.length} chars, --full shows all)`}`;
/** The outputs around their first difference. */
function diff(a: string, b: string): string {
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  const from = Math.max(0, i - 60);
  return `first difference at ${i}:\n  v1: ${JSON.stringify(a.slice(from, i + 100))}\n  v2: ${JSON.stringify(b.slice(from, i + 100))}`;
}
// `parse` with a custom builder must describe the same document as `render`: this builder
// writes HTML with the rules of the built-in output, and the two are compared.
const builder: Builder = {
  text: escapeHtml,
  element(tag, props, children) {
    const url = props?.href ?? props?.src;
    if (url !== undefined && !allowUrl(url))
      return children ? children.join("") : escapeHtml(props!.alt ?? "");
    let attrs = "";
    for (const k of Object.keys(props ?? {}))
      attrs += ` ${k}="${k === "href" || k === "src" ? escapeHref(props![k]!) : escapeHtml(props![k]!)}"`;
    return children ? `<${tag}${attrs}>${children.join("")}</${tag}>` : `<${tag}${attrs} />`;
  },
};
let builderBad = 0;
let bytesDiffer = 0;
let known = 0;
// commonmark.js nests <strong> where cmark-gfm's renderer (and so v1 and v2) writes one.
// It also keeps a tab before a line break that cmark (and so v1 and v2) removes.
const flat = (html: string) =>
  html
    .replace(/(<strong>)+/g, "<strong>")
    .replace(/(<\/strong>)+/g, "</strong>")
    .replace(/\s+<br>/g, "<br>");
const cmParser = new Parser();
const cmRenderer = new HtmlRenderer();
// commonmark.js takes a vertical tab, U+2028, U+2029 and U+FEFF for whitespace (JavaScript's
// `\s`); the spec's Unicode whitespace is Zs, tab, line feed, form feed and carriage return,
// which is what v1, v2 and markdown-it use. In a text with one of those four, markdown-it
// (its CommonMark preset) is a second referee: v2 must agree with one of the two.
const NOT_SPACE = /[\v\u2028\u2029\ufeff]/;
const mdIt = new MarkdownIt("commonmark");
/** Whether a referee's HTML of `src`, seen through `view`, is `mine`. */
function agrees(src: string, mine: string | null, view = (h: string | null) => h): boolean {
  const referees = [(s: string) => cmRenderer.render(cmParser.parse(s))];
  if (NOT_SPACE.test(src)) referees.push((s) => mdIt.render(s));
  return referees.some((render) => {
    try {
      return view(flat(normalizeHtml(render(src)))) === mine;
    } catch {
      return false;
    }
  });
}
// Emphasis next to a strikethrough: the tildes are delimiters on the same stack, so
// commonmark.js, which has no strikethrough, pairs the emphasis around them differently and
// cannot referee. markdown-it can, with its strikethrough rule on top of its CommonMark preset
// (it writes <s>). It pairs tildes two by two, where GFM takes a run of one or two and leaves
// a longer run alone: it is only asked about a text whose runs of tildes are all two long.
const mdItStrike = new MarkdownIt("commonmark").enable("strikethrough");
function strikeReferee(src: string, mine: string | null): boolean {
  if (/(?<!~)~(?!~)|~~~/.test(src)) return false;
  try {
    return flat(normalizeHtml(mdItStrike.render(src).replace(/<(\/?)s>/g, "<$1del>"))) === mine;
  } catch {
    return false;
  }
}
/**
 * HTML without the links whose text is their own URL. When bare URLs and addresses are the
 * only GFM in a text, commonmark.js and v2 must agree once those links are taken out.
 */
const unlinked = (h: string | null) =>
  h &&
  h.replace(/<a href="([^"]*)">([^<]*)<\/a>/g, (m, u, t) =>
    u === t || u === `mailto:${t}` || u === `http://${t}` ? t : m,
  );
let v1Suspect = 0;
let compared = 0,
  skipped = 0,
  mismatched = 0,
  thrown = 0,
  printed = 0;
for (let i = 0; i < count; i++) {
  let src = generate(seed0 + i, samples, size);
  if (i % 256 === 0 && process.memoryUsage.rss() > 1536 * 1024 * 1024) {
    say(`--- ABORT: memory passed 1536 MB at seed ${seed0 + i}`);
    process.exit(2);
  }
  let tree = v1parse(src, V1).tree;
  if (SYMBOL.test(src) && (usesGfm(tree) || src.includes("~"))) {
    src = src.replace(SYMBOLS, "x");
    tree = v1parse(src, V1).tree;
  }
  // `raw` is what v2 wrote; `actual` is that with nested strong flattened, as v1 writes it.
  let raw: string;
  let actual: string;
  try {
    raw = render(src);
    actual = flatStrong(raw);
  } catch (err) {
    thrown++;
    if (printed++ < failLimit)
      say(
        `--- THROW seed ${seed0 + i}: ${(err as Error).message}\n${JSON.stringify(src.slice(0, 300))}`,
      );
    continue;
  }
  let built: string | null = null;
  try {
    built = normalizeHtml(parse(src, builder).join(""));
  } catch {}
  if (built !== normalizeHtml(raw)) {
    builderBad++;
    if (printed++ < failLimit)
      say(
        `--- BUILDER MISMATCH seed ${seed0 + i} (parse with a builder differs from render)\n${show("markdown", src)}\n${diff(
          normalizeHtml(actual),
          built ?? "(parse threw)",
        )
          .replace("v1:", "render:")
          .replace("v2:", "parse: ")}`,
      );
  }
  if (
    !inScope(tree) ||
    (auto && HIDDEN_AT.test(src)) ||
    VT_LINE.test(src) ||
    EMPTY_ITEM.test(src)
  ) {
    skipped++;
    continue;
  }
  compared++;
  const expected = toHtml(tree, { allowUrl });
  // Equal after normalization is the spec's bar; equal byte for byte is the design's.
  if (actual !== expected && normalizeHtml(actual) === normalizeHtml(expected)) {
    // The one known difference in bytes: leading spaces of a lazy continuation line inside a
    // code span (v2 strips them like any paragraph line, v1 keeps them).
    if (src.includes("`") && expected.replace(/[ \t]+/g, " ") === actual.replace(/[ \t]+/g, " "))
      known++;
    else bytesDiffer++;
    if (args.includes("--bytes") && printed++ < failLimit)
      say(
        `--- BYTES DIFFER seed ${seed0 + i}\n${show("markdown", src)}\n${diff(expected, actual)}`,
      );
  }
  if (normalizeHtml(actual) !== normalizeHtml(expected)) {
    const mine = flat(normalizeHtml(raw));
    if (
      V1_BUG.test(src) &&
      (!usesGfm(tree)
        ? agrees(src, mine)
        : (!usesGfm(tree, false) && agrees(src, unlinked(mine), unlinked)) ||
          (!usesGfm(tree, true, false) && strikeReferee(src, mine)))
    ) {
      v1Suspect++;
      if (args.includes("--v1"))
        say(`--- V1 SUSPECT seed ${seed0 + i}: ${JSON.stringify(src.slice(0, 200))}`);
      continue;
    }
    mismatched++;
    if (printed++ < failLimit)
      say(
        `--- MISMATCH seed ${seed0 + i} (rerun: --seed ${seed0 + i} --count 1 --size ${size}${auto ? "" : " --no-autolink"}${full ? "" : " --full"})\n${show("markdown", src)}\n${diff(normalizeHtml(expected), normalizeHtml(actual))}`,
      );
  }
}
say(
  `ORACLE compared ${compared}, mismatched ${mismatched}, thrown ${thrown}, builder mismatched ${builderBad}, bytes differ ${bytesDiffer}, known difference ${known} (--bytes lists both), v1 suspect ${v1Suspect} (--v1 lists them), skipped ${skipped} (out of scope)`,
);

// Pathological shapes: must not throw, and time and memory must grow linearly with the input.
// Sizes double from small and a shape stops at its first bad step (time or memory), so a
// quadratic parser costs milliseconds and megabytes here, never the machine: one that needs
// 100 MB at n=1,250 would need 100 GB at n=40,000, and this never gets there.
// Shapes found while reviewing v2 that bench/pathological.ts does not have.
const SHAPES: Record<string, (n: number) => string> = {
  ...PATHOLOGICAL,
  "open brackets then links": (n) => "[".repeat(n) + "[a](b)".repeat(n),
  "open images then links": (n) => "![".repeat(n) + "[a](b)".repeat(n),
  "links inside open emphasis": (n) => "*a ".repeat(n) + "[a](b)".repeat(n),
  "emphasis inside many links": (n) => "[*a* _b_](c) ".repeat(n),
  "nested brackets with one link each": (n) => "[".repeat(n) + "a" + "](b)".repeat(n),
  "reference misses": (n) => "[a][b] ".repeat(n) + "\n\n[c]: d",
  "e-mail literals": (n) => "a@b.cd ".repeat(n),
  "e-mail candidates that chain": (n) => "a.b@c.d@".repeat(n),
  "e-mail literals in emphasis": (n) => "_a@b.cd_ *c@d.ef* ".repeat(n),
  "www literals": (n) => "www.a.b ".repeat(n),
  "www prefixes": (n) => "www.".repeat(n),
  "url literals in brackets": (n) => "[http://a.b ".repeat(n),
  "url literals with parentheses": (n) => `http://a.b/${"(".repeat(n)}${")".repeat(n)} `,
  "url literals with entity tails": (n) => `http://a.b/${"&amp;".repeat(n)}`,
  "tilde runs": (n) => "~a~~ ".repeat(n),
  "table with many short rows": (n) => `|a|b|c|d|\n|-|-|-|-|\n${"|x\n".repeat(n)}`,
  "table rows with many escaped pipes": (n) => `|a|\n|-|\n|${"\\|".repeat(n)}|\n`,
  "delimiter rows that open no table": (n) => "a\n|-|-|\n".repeat(n),
  "task markers": (n) => "- [x] a\n".repeat(n),
  "images with nested images": (n) => "![".repeat(n) + "a" + "](b)".repeat(n),
};
const MAX_STEP_MS = 400;
const MAX_STEP_MB = 150;
const SIZES = [1_250, 2_500, 5_000, 10_000, 20_000, 40_000];
let slow = 0;
for (const [name, gen] of Object.entries(SHAPES)) {
  const times: number[] = [];
  try {
    for (const n of SIZES) {
      const s = gen(n);
      if (verbose) say(`  ${name} n=${n} (${s.length} chars)`);
      const before = process.memoryUsage.rss();
      let best = Infinity;
      for (let k = 0; k < 3 && best > 1 && best > 0; k++) {
        const t = performance.now();
        render(s);
        best = Math.min(best, performance.now() - t);
        if (best > MAX_STEP_MS) break;
      }
      const grew = (process.memoryUsage.rss() - before) / 1048576;
      const half = times.at(-1) ?? 0;
      const quarter = times.at(-2) ?? 0;
      // A step that looks too slow is timed again: one collection pause is not a finding.
      for (
        let k = 0;
        k < 8 &&
        best <= MAX_STEP_MS &&
        ((half > 0 && best > Math.max(half * 3.5, 8)) ||
          (quarter > 0 && best > Math.max(quarter * 9, 8)));
        k++
      ) {
        const t = performance.now();
        render(s);
        best = Math.min(best, performance.now() - t);
      }
      // Linear is 2x per doubling and 4x per two; quadratic is 4x and 16x.
      const bad =
        best > MAX_STEP_MS
          ? `${best.toFixed(0)} ms at n=${n}`
          : grew > MAX_STEP_MB
            ? `memory grew ${grew.toFixed(0)} MB at n=${n}`
            : half > 0 && best > Math.max(half * 3.5, 8)
              ? `n=${n / 2} ${half.toFixed(1)} ms -> n=${n} ${best.toFixed(1)} ms`
              : quarter > 0 && best > Math.max(quarter * 9, 8)
                ? `n=${n / 4} ${quarter.toFixed(1)} ms -> n=${n} ${best.toFixed(1)} ms`
                : "";
      if (bad) {
        slow++;
        Bun.gc(true);
        say(`--- NOT LINEAR ${name}: ${bad}`);
        break;
      }
      times.push(best);
    }
  } catch (err) {
    slow++;
    say(`--- THROW on pathological "${name}": ${(err as Error).message.slice(0, 100)}`);
  }
}
say(
  `PATHOLOGICAL ${Object.keys(SHAPES).length - slow}/${Object.keys(SHAPES).length} linear and safe`,
);
if (mismatched || thrown || builderBad || bytesDiffer || slow) process.exitCode = 1;
