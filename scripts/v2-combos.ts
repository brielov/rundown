// Exhaustive check of v2 against v1 on tiny documents: every sequence of up to three lines
// from a vocabulary of block-level lines, and every sequence of up to four pieces from a
// vocabulary of inline pieces. Random documents rarely put two rare constructs next to each
// other; this does it for every pair and triple. A yardstick: implementers run it, they
// don't edit it.
//
//   bun scripts/v2-combos.ts [--no-autolink] [--fail N] [--v1]
//
// Same rules as scripts/v2-oracle.ts: v1 runs with footnotes and alerts off; a document is
// compared only when v1 sees nothing outside v2's scope in it; a difference where
// commonmark.js agrees with v2, in a document that has what one of v1's known deviations
// needs, counts as "v1 suspect". Only minimal failures are reported: a document is skipped
// when a shorter failing document is a contiguous part of it.
import { writeSync } from "node:fs";

import { HtmlRenderer, Parser } from "commonmark";

import type { Node } from "../src/ast.ts";
import { parse as v1parse, toHtml } from "../src/index.ts";
import { normalizeHtml } from "../test/harness/normalize.ts";
import { flatStrong } from "./v2-strong.ts";

const say = (line: string) => void writeSync(1, `${line}\n`);
const args = process.argv.slice(2);
const auto = !args.includes("--no-autolink");
const failLimit = args.includes("--fail") ? Number(args[args.indexOf("--fail") + 1]) : 12;
const listV1 = args.includes("--v1");
const V1 = { alerts: false, gfm: { footnotes: false, autolinks: auto } };
// V2_TREE: another copy of src/v2 (with a trailing slash), to try the yardstick itself.
const v2 = process.env.V2_TREE ?? "../src/v2/";
const { render } = (await import(`${v2}index.ts`)) as { render: (src: string) => string };
if (auto) await import(`${v2}autolink.ts`);

const OUT_OF_SCOPE = /directive|footnote|html|emoji/i;
function inScope(tree: Node): boolean {
  const stack: Node[] = [tree];
  while (stack.length > 0) {
    const n = stack.pop()!;
    if (OUT_OF_SCOPE.test(n.type)) return false;
    if ("children" in n) for (const c of n.children as Node[]) stack.push(c);
  }
  return true;
}
const allowUrl = (url: string) => {
  let from = 0;
  while (url.charCodeAt(from) <= 32) from++;
  const u = url.slice(from).replace(/[\t\n\r]/g, "");
  return (
    !/^(javascript|vbscript|file):/i.test(u) &&
    (!/^data:/i.test(u) || /^data:image\/(png|gif|jpeg|webp)[;,]/i.test(u))
  );
};
const flat = (html: string) =>
  html
    .replace(/(<strong>)+/g, "<strong>")
    .replace(/(<\/strong>)+/g, "</strong>")
    .replace(/\s+<br>/g, "<br>");
const cmParser = new Parser();
const cmRenderer = new HtmlRenderer();
// What a document needs before a difference may be one of v1's deviations from the spec: a
// code span or delimiter run (v1's two known bugs), or an empty list item followed by a line of
// only spaces and tabs (cmark keeps the item open when that line is indented to the item's
// content; the spec, commonmark.js and v2 end it).
// Also an indented line that starts a link definition: as the last thing in a list item after
// a blank line, cmark does not count that blank line for looseness; on a lazy continuation
// line cmark keeps the indentation and sees no definition. The spec and the other parsers do.
// And a thematic break that is the first thing in a list item, before a blank line: v1 does not
// count that blank line for looseness. The spec and the other parsers do.
// And a destination in angle brackets that starts or ends with a space or tab (`[a](< u >)`):
// cmark and v1 trim it; the spec's text, commonmark.js and v2 keep the spaces.
// And a line of dashes after a paragraph of only link definitions: v1 has it as text; by the
// spec there is no paragraph left to underline, so it is a thematic break.
// (commonmark.js leaves an empty paragraph there, which is left out.)
// And a list item that starts with a link definition, before a blank line: v1 does not count
// that blank line for looseness (commonmark.js, markdown-it, micromark and v2 do).
const V1_BUG =
  /``|[*_]{2}|^[ \t]*(?:[-+*]|\d{1,9}[.)])[ \t]*\n[ \t]+\n|^[ \t>]*[ \t]\[[^\]\n]*\]:|^[ \t>]*(?:[-+*]|\d{1,9}[.)])[ \t]+(?:[-*_][ \t]*){3,}(?:\r\n?|\n)[ \t>]*(?:\r\n?|\n)|[(:][ \t\n]*<(?:[ \t][^\n]*|[^\n]*[ \t])>|^[ \t>]*(?:[-+*]|\d{1,9}[.)])[ \t]+\[[^\]\n]*\]:[^\n]*\n[ \t>]*\n|\]:[^]*\n[ \t>]*-{3,}[ \t]*$/m;
const HIDDEN_AT = /\\@|&#0*64;|&#x0*40;|&commat;/i;

// Block-level lines. No raw HTML and no directives (out of scope), no symbols, and no vertical
// tab or form feed: v2 does not promise cmark's behaviour on those two control characters.
const LINES = [
  "",
  "a",
  "  a",
  "    a",
  "\ta",
  "a  ",
  "a\\",
  "# a",
  "#",
  "## a ##",
  "===",
  "---",
  "-",
  "--",
  "=",
  "- a",
  "-   a",
  "-",
  "  - a",
  "    - a",
  "* a",
  "+",
  "1. a",
  "1.",
  "2) a",
  "   1. a",
  "* * *",
  "___",
  "> a",
  ">",
  "> - a",
  ">     a",
  "```",
  "```a",
  "~~~",
  "````",
  "    ```",
  "[a]: b",
  "[a]:",
  "[a]: b 'c'",
  "[a]",
  "'c'",
  "[a]: <b",
  "  [a]: b",
  "[a]: b '\\",
  "c'",
  "[a\\",
  "]: b",
  "|a|b|",
  "|-|-|",
  "|-|",
  ":-",
  "a|b",
  "-|-",
  "| a",
  "|:-:|-:|",
  "- [ ] a",
  "- [x]",
  "[x] a",
  "1. [X] a",
  " \t ",
  "\u00a0",
  "- ```",
  "> ```",
  "> [a]: b",
  "- [a]: b",
  "  ===",
  "    ===",
  "> ===",
  "a\tb",
  // Blocks as the content of a list item (looseness after a blank line).
  "  # a",
  "  ***",
  "  ```",
  "  > a",
  "      a",
];
// Lines that use the reference `[r]`, for documents that end with its definition: a block
// that looked a reference up too early is parsed a second time, from its own source range.
const REF_LINES = [
  "",
  "a",
  "T [r]",
  "  c [r]",
  "    x [r]",
  "===",
  "---",
  "-",
  "# h [r]",
  "- i [r]",
  "1. o [r]",
  "- [ ] t [r]",
  "> q [r]",
  "|-|",
  "a|[r]",
  "-|-",
  "```",
  // A fence inside an item or a quote: the blank line before the definition is its last line.
  "  ```",
  "   ~~~",
  "> ```",
  "***",
  "[q]: /v",
  "[r]: /w",
  "[r]",
  "\\",
];
// Inline pieces, joined with nothing between them into one paragraph.
const PIECES = [
  "a",
  " ",
  "\n",
  "  \n",
  "\\\n",
  "*",
  "**",
  "_",
  "__",
  "~",
  "~~",
  "`",
  "``",
  "[",
  "]",
  "![",
  "(b)",
  "(",
  ")",
  "[c]",
  "<",
  ">",
  "\\",
  "&amp;",
  "&",
  '"',
  ":",
  "@",
  ".",
  "www.",
  "http://",
  "b.c",
  "|",
  "!",
  "<b:c>",
];
// What can stand between the parentheses of an inline link, and after the colon of a link
// definition: destinations, titles, and the space, line endings and stray characters around them.
const TAILS = [
  " ",
  "\n",
  "u",
  "<u>",
  "<",
  ">",
  '"t"',
  '"t t"',
  "'t'",
  "(t)",
  "(t t)",
  "\\",
  '"',
  "(",
  ")",
];

let compared = 0,
  skipped = 0,
  mismatched = 0,
  bytesDiffer = 0,
  thrown = 0,
  suspect = 0,
  known = 0,
  printed = 0;
/** 0 when v2 is right about `src`, else 1; counts and prints the failure. */
function check(src: string): number {
  const tree = v1parse(src, V1).tree;
  if (!inScope(tree) || (auto && HIDDEN_AT.test(src))) {
    skipped++;
    return 0;
  }
  compared++;
  const expected = toHtml(tree, { allowUrl });
  // `raw` is what v2 wrote; `actual` is that with nested strong flattened, as v1 writes it.
  let raw: string;
  let actual: string;
  try {
    raw = render(src);
    actual = flatStrong(raw);
  } catch (err) {
    thrown++;
    if (printed++ < failLimit) say(`--- THROW ${JSON.stringify(src)}: ${(err as Error).message}`);
    return 1;
  }
  if (actual === expected) return 0;
  const a = normalizeHtml(expected);
  const b = normalizeHtml(actual);
  if (a === b) {
    // The one known difference in bytes: leading spaces of a lazy continuation line inside a
    // code span (v2 strips them like any paragraph line, v1 keeps them).
    if (src.includes("`") && expected.replace(/[ \t]+/g, " ") === actual.replace(/[ \t]+/g, " ")) {
      known++;
      return 1;
    }
    bytesDiffer++;
    if (printed++ < failLimit)
      say(
        `--- BYTES DIFFER ${JSON.stringify(src)}\n  v1: ${JSON.stringify(expected)}\n  v2: ${JSON.stringify(actual)}`,
      );
    return 1;
  }
  if (V1_BUG.test(src)) {
    let ref = "";
    try {
      // commonmark.js has no task list items: its marker text and v2's checkbox are left out.
      ref = flat(normalizeHtml(cmRenderer.render(cmParser.parse(src)))).replace(
        /(<li>(?:<p>)?)\[[ xX]\]\s?/g,
        "$1",
      );
      ref = ref.replaceAll("<p></p>", "");
    } catch {}
    if (ref === flat(normalizeHtml(raw)).replace(/<input[^>]*>\s?/g, "")) {
      suspect++;
      if (listV1)
        say(
          `--- V1 SUSPECT ${JSON.stringify(src)}\n  v1: ${JSON.stringify(a)}\n  v2: ${JSON.stringify(b)}`,
        );
      return 1;
    }
  }
  mismatched++;
  if (printed++ < failLimit)
    say(
      `--- MISMATCH ${JSON.stringify(src)}\n  v1: ${JSON.stringify(a)}\n  v2: ${JSON.stringify(b)}`,
    );
  return 1;
}

/** Every sequence of 1 to `depth` items, shortest first, skipping those that contain a failure. */
function sweep(items: string[], depth: number, join: string, tail = "", head = ""): void {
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
      if (!containsFailure(ix) && check(head + ix.map((i) => items[i]!).join(join) + tail))
        failing.add(key(ix));
      let p = len - 1;
      while (p >= 0 && ++ix[p]! === items.length) ix[p--] = 0;
      if (p < 0) break;
    }
  }
}

const lines = [...new Set(LINES)];
sweep(lines, 3, "\n");
say(
  `COMBOS blocks (${lines.length} lines, up to 3): compared ${compared}, mismatched ${mismatched}, bytes differ ${bytesDiffer}, thrown ${thrown}, v1 suspect ${suspect}, known difference ${known}, skipped ${skipped}`,
);
const blocks = [mismatched, bytesDiffer, thrown];
compared = skipped = mismatched = bytesDiffer = thrown = suspect = known = 0;
sweep(PIECES, 4, "");
say(
  `COMBOS inlines (${PIECES.length} pieces, up to 4): compared ${compared}, mismatched ${mismatched}, bytes differ ${bytesDiffer}, thrown ${thrown}, v1 suspect ${suspect}, known difference ${known}, skipped ${skipped}`,
);
const inlines = [mismatched, bytesDiffer, thrown];
compared = skipped = mismatched = bytesDiffer = thrown = suspect = known = 0;
sweep(REF_LINES, 4, "\n", "\n\n[r]: /u");
say(
  `COMBOS late references (${REF_LINES.length} lines, up to 4): compared ${compared}, mismatched ${mismatched}, bytes differ ${bytesDiffer}, thrown ${thrown}, v1 suspect ${suspect}, known difference ${known}, skipped ${skipped}`,
);
const refs = [mismatched, bytesDiffer, thrown];
compared = skipped = mismatched = bytesDiffer = thrown = suspect = known = 0;
sweep(TAILS, 4, "", ") z", "[l](");
sweep(TAILS, 4, "", "\n\n[l]", "[l]:");
say(
  `COMBOS link tails (${TAILS.length} pieces, up to 4, inline and definition): compared ${compared}, mismatched ${mismatched}, bytes differ ${bytesDiffer}, thrown ${thrown}, v1 suspect ${suspect}, known difference ${known}, skipped ${skipped}`,
);
if ([...blocks, ...inlines, ...refs, mismatched, bytesDiffer, thrown].some((x) => x > 0))
  process.exitCode = 1;
