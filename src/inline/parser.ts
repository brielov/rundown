// Inline parsing. Phase 2 placeholder: plain text lines joined by soft breaks, with leading
// and trailing line whitespace stripped. Replaced by the full inline parser in phase 3.
import { lineBreak, text, type Inline } from "../ast.ts";
import type { LeafText } from "../block/content.ts";
import { replaceNul } from "../util/unescape.ts";

function isWs(c: number): boolean {
  return c === 32 || c === 9;
}

/** Parses inline content of `leaf.text[from, end)` into `out`. */
export function parseInlines(leaf: LeafText, from: number, out: Inline[]): void {
  const t = leaf.text;
  const end = t.length;
  let pos = from;
  while (pos < end) {
    let lineEnd = t.indexOf("\n", pos);
    if (lineEnd < 0) lineEnd = end;
    let a = pos;
    let b = lineEnd;
    while (a < b && isWs(t.charCodeAt(a))) a++;
    while (b > a && isWs(t.charCodeAt(b - 1))) b--;
    if (b > a) out.push(text(leaf.toSource(a), leaf.toSource(b), replaceNul(t.slice(a, b))));
    if (lineEnd < end) {
      const at = leaf.toSource(lineEnd);
      out.push(lineBreak(at, at, false));
    }
    pos = lineEnd + 1;
  }
}
