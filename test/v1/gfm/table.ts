// GFM tables: delimiter-row and row scanners (cmark-gfm's table.c / ext_scanners.re), on a
// single line `s[start, end)` (the line ending excluded).
import type { TableAlign } from "../ast.ts";
import { LeafText } from "../block/content.ts";

/** cmark-gfm `spacechar`: space, tab, VT, FF. */
function isSpaceChar(c: number): boolean {
  return c === 32 || c === 9 || c === 11 || c === 12;
}

/** `[ \t\v\f\r\n]` for trimming cell content. */
function isTrimChar(c: number): boolean {
  return c === 32 || (c >= 9 && c <= 13);
}

/**
 * Delimiter row: `|? marker (| marker)* |? spacechar*` up to the line end, where a marker
 * is `spacechar* :? -+ :? spacechar*`.
 */
export function scanTableStart(s: string, start: number, end: number): boolean {
  let p = start;
  if (p < end && s.charCodeAt(p) === 124) p++;
  let markers = 0;
  for (;;) {
    // One marker.
    let q = p;
    while (q < end && isSpaceChar(s.charCodeAt(q))) q++;
    if (q < end && s.charCodeAt(q) === 58) q++;
    const dashes = q;
    while (q < end && s.charCodeAt(q) === 45) q++;
    if (q === dashes) break;
    if (q < end && s.charCodeAt(q) === 58) q++;
    while (q < end && isSpaceChar(s.charCodeAt(q))) q++;
    markers++;
    p = q;
    if (p < end && s.charCodeAt(p) === 124) {
      // A pipe: either a separator before another marker, or the optional trailing pipe.
      let r = p + 1;
      while (r < end && isSpaceChar(s.charCodeAt(r))) r++;
      if (r >= end) return true;
      p++;
      continue;
    }
    break;
  }
  if (markers === 0) return false;
  while (p < end && isSpaceChar(s.charCodeAt(p))) p++;
  return p >= end;
}

// cmark-gfm's escaped_char set inside table cells.
function isCellEscapable(c: number): boolean {
  return (
    (c >= 33 && c <= 47) || (c >= 58 && c <= 64) || (c >= 91 && c <= 96) || (c >= 123 && c <= 126)
  );
}

/**
 * Parses one table row (cmark-gfm's row_from_string for a single line). On success returns
 * the number of cells and fills `out` with [contentStart, contentEnd] pairs (trimmed source
 * ranges; empty cells have start === end). Returns 0 when the line isn't a row.
 */
export function parseTableRow(s: string, start: number, end: number, out: number[]): number {
  out.length = 0;
  let offset = start;
  // Optional leading pipe (and the spaces after it).
  if (offset < end && s.charCodeAt(offset) === 124) {
    offset++;
    while (offset < end && isSpaceChar(s.charCodeAt(offset))) offset++;
  }
  let cells = 0;
  while (offset < end) {
    // Cell content: escaped chars or anything but `|`.
    let p = offset;
    while (p < end) {
      const c = s.charCodeAt(p);
      if (c === 92 && p + 1 < end && isCellEscapable(s.charCodeAt(p + 1))) p += 2;
      else if (c === 124) break;
      else p++;
    }
    const cellEnd = p;
    let pipe = 0;
    if (p < end && s.charCodeAt(p) === 124) {
      pipe = 1;
      p++;
      while (p < end && isSpaceChar(s.charCodeAt(p))) p++;
      pipe = p - cellEnd;
    }
    if (cellEnd > offset || pipe > 0) {
      let a = offset;
      let b = cellEnd;
      while (a < b && isTrimChar(s.charCodeAt(a))) a++;
      while (b > a && isTrimChar(s.charCodeAt(b - 1))) b--;
      out.push(a, b);
      cells++;
    }
    offset = cellEnd + pipe;
    if (pipe === 0) break; // last cell reached the line end
  }
  return cells;
}

/** Alignment from a delimiter cell's trimmed content (`:--`, `:-:`, `--:`). */
export function cellAlign(s: string, start: number, end: number): TableAlign {
  const left = s.charCodeAt(start) === 58;
  const right = end > start && s.charCodeAt(end - 1) === 58;
  return left && right ? "center" : left ? "left" : right ? "right" : null;
}

/**
 * Inline content of a cell: `\|` loses its backslash before inline parsing (so it works in
 * code spans too). Offsets map back to the source around each removed backslash.
 */
export function cellText(s: string, start: number, end: number): LeafText {
  const out = new LeafText();
  let i = nextEscapedPipe(s, start, end);
  if (i < 0) {
    out.src = s;
    out.base = start;
    out.length = end - start;
    out.lineCount = 1;
    return out;
  }
  // Segments split at each removed backslash; reuse LeafText's per-segment map.
  const segs: number[] = [];
  let text = "";
  let segStart = start;
  while (i >= 0) {
    segs.push(text.length, segStart, 0, i);
    text += s.slice(segStart, i);
    segStart = i + 1; // keep the `|`, drop the backslash
    i = nextEscapedPipe(s, i + 2, end);
  }
  segs.push(text.length, segStart, 0, end);
  text += s.slice(segStart, end);
  out.text = text;
  out.map = Int32Array.from(segs);
  out.lineCount = segs.length / 4;
  return out;
}

/** Index of the next `\\|` within `[from, end)`, or -1 (bounded: never scans past the cell). */
function nextEscapedPipe(s: string, from: number, end: number): number {
  for (let i = from; i < end - 1; i++) {
    if (s.charCodeAt(i) === 92 && s.charCodeAt(i + 1) === 124) return i;
  }
  return -1;
}
