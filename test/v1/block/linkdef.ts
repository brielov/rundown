// Link reference definitions at the start of a paragraph (cmark's
// cmark_parse_reference_inline, applied repeatedly).
import { definition, type Definition } from "../ast.ts";
import {
  destEnd,
  destStart,
  destPlain,
  scanLinkDestination,
  scanLinkLabel,
  scanLinkTitle,
} from "../inline/link-scan.ts";
import { normalizeLabel } from "../util/normalize.ts";
import { unescapeString } from "../util/unescape.ts";
import type { LeafText } from "./content.ts";

function skipSpaces(t: string, i: number): number {
  while (i < t.length) {
    const c = t.charCodeAt(i);
    if (c !== 32 && c !== 9) break;
    i++;
  }
  return i;
}

/** Spaces, an optional line ending, spaces. */
function skipSpnl(t: string, i: number): number {
  i = skipSpaces(t, i);
  if (i < t.length && t.charCodeAt(i) === 10) i = skipSpaces(t, i + 1);
  return i;
}

/** Index after a line ending at `i`, `i` itself at the end of text, or -1. */
function skipLineEnd(t: string, i: number): number {
  if (i >= t.length) return i;
  return t.charCodeAt(i) === 10 ? i + 1 : -1;
}

/**
 * Parses consecutive definitions starting at text offset `from`. Appends them to `out` and
 * registers them in `map` (first wins). Returns the text offset where other content starts.
 */
export function parseDefinitions(
  leaf: LeafText,
  from: number,
  out: Definition[],
  map: Map<string, Definition>,
): number {
  const t = leaf.text;
  const end = t.length;
  let pos = from;
  while (pos < end && t.charCodeAt(pos) === 91) {
    const labelEnd = scanLinkLabel(t, pos, end);
    if (labelEnd < 0) break;
    let ls = pos + 1;
    let le = labelEnd - 1;
    // cmark_chunk_trim on the raw label.
    while (ls < le && isTrimSpace(t.charCodeAt(ls))) ls++;
    while (le > ls && isTrimSpace(t.charCodeAt(le - 1))) le--;
    if (le === ls) break;
    if (labelEnd >= end || t.charCodeAt(labelEnd) !== 58) break; // :
    let p = skipSpnl(t, labelEnd + 1);
    const afterDest = scanLinkDestination(t, p, end);
    if (afterDest < 0) break;
    const ds = destStart;
    const de = destEnd;
    const plain = destPlain;
    // An unbracketed destination may not be empty.
    if (ds === de && t.charCodeAt(p) !== 60) break;
    p = afterDest;
    const beforeTitle = p;
    p = skipSpnl(t, p);
    let titleEnd = p === beforeTitle ? -1 : scanLinkTitle(t, p, end);
    const titleStart = p;
    let defEnd: number;
    if (titleEnd >= 0) {
      p = skipLineEnd(t, skipSpaces(t, titleEnd));
      if (p < 0) {
        // Title not followed by a line end: retry without the title.
        titleEnd = -1;
        p = skipLineEnd(t, skipSpaces(t, beforeTitle));
        if (p < 0) break;
        defEnd = beforeTitle;
      } else {
        defEnd = titleEnd;
      }
    } else {
      p = skipLineEnd(t, skipSpaces(t, beforeTitle));
      if (p < 0) break;
      defEnd = beforeTitle;
    }
    const rawLabel = t.slice(ls, le);
    const key = normalizeLabel(rawLabel);
    const url = plain ? t.slice(ds, de) : unescapeString(t, ds, de);
    const title = titleEnd >= 0 ? unescapeString(t, titleStart + 1, titleEnd - 1) : "";
    const def = definition(leaf.toSource(pos), leaf.toSource(defEnd), rawLabel, url, title);
    out.push(def);
    if (!map.has(key)) map.set(key, def);
    pos = p;
  }
  return pos;
}

function isTrimSpace(c: number): boolean {
  return c === 32 || c === 9 || c === 10 || c === 13 || c === 11 || c === 12;
}
