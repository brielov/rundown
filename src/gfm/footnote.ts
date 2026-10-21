// GFM footnote definition opener and task list marker scanners.

/** End of the label found by the last successful `scanFootnoteDefinition`. */
export let footnoteLabelEnd = 0;

/**
 * Footnote definition opener at `pos`: `[^label]:` then spaces/tabs. The label is one or
 * more chars other than `]`, space, tab and line endings. Returns the opener length or 0;
 * the label is `s[pos + 2, footnoteLabelEnd)`.
 */
export function scanFootnoteDefinition(s: string, pos: number, end: number): number {
  if (s.charCodeAt(pos) !== 91 || s.charCodeAt(pos + 1) !== 94) return 0;
  let p = pos + 2;
  while (p < end) {
    const c = s.charCodeAt(p);
    if (c === 93 || c === 32 || c === 9 || c === 10 || c === 13) break;
    p++;
  }
  if (p === pos + 2 || p + 1 >= end || s.charCodeAt(p) !== 93 || s.charCodeAt(p + 1) !== 58)
    return 0;
  footnoteLabelEnd = p;
  p += 2;
  while (p < end) {
    const c = s.charCodeAt(p);
    if (c !== 32 && c !== 9) break;
    p++;
  }
  return p - pos;
}

/** Whether the last `scanTaskMarker` found `[x]`/`[X]`. */
export let taskChecked = false;

/**
 * Task list marker at the start of `t[from, …)`: optional spaces, `[`, a space/tab or
 * `x`/`X`, `]`, then whitespace (space, tab or line ending). Returns the index after the marker (before the
 * whitespace that follows it), or -1.
 */
export function scanTaskMarker(t: string, from: number): number {
  let p = from;
  while (p < t.length && t.charCodeAt(p) === 32) p++;
  if (t.charCodeAt(p) !== 91 || t.charCodeAt(p + 2) !== 93) return -1;
  const c = t.charCodeAt(p + 1);
  if (c !== 32 && c !== 9 && c !== 120 && c !== 88) return -1;
  // The end of the text is the end of a line (see DECISIONS G3).
  const after = p + 3 < t.length ? t.charCodeAt(p + 3) : 10;
  if (after !== 32 && after !== 9 && after !== 10) return -1;
  taskChecked = c === 120 || c === 88;
  return p + 3;
}

/**
 * `scanTaskMarker` on a source line `s[from, end)` (the first line of a paragraph): past `end`
 * is a line ending or the end of input, both of which count as whitespace (DECISIONS G3).
 * Returns the source offset after the marker, or -1.
 */
export function scanTaskMarkerAt(s: string, from: number, end: number): number {
  let p = from;
  while (p < end && s.charCodeAt(p) === 32) p++;
  if (p + 2 >= end || s.charCodeAt(p) !== 91 || s.charCodeAt(p + 2) !== 93) return -1;
  const c = s.charCodeAt(p + 1);
  if (c !== 32 && c !== 9 && c !== 120 && c !== 88) return -1;
  const after = p + 3 < end ? s.charCodeAt(p + 3) : 10;
  if (after !== 32 && after !== 9 && after !== 10) return -1;
  taskChecked = c === 120 || c === 88;
  return p + 3;
}
