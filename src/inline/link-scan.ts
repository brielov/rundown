// Link syntax scanners shared by link reference definitions and inline links (cmark's
// link_label, manual_scan_link_url and scan_link_title). All take `[i, end)` and return the
// index after the construct, or -1.
import { isAsciiPunct } from "../util/chars.ts";

/** cmark's MAX_LINK_LABEL_LENGTH. */
const MAX_LABEL = 1000;
/** cmark's limit on nested parentheses in a link destination. */
const MAX_PARENS = 32;

/**
 * Link label at `i` (which must be `[`): no unescaped `[`, at most 1000 characters. Returns
 * the index after `]`; the raw label is `[i + 1, result - 1)`.
 */
export function scanLinkLabel(s: string, i: number, end: number): number {
  let p = i + 1;
  let length = 0;
  while (p < end) {
    const c = s.charCodeAt(p);
    if (c === 91) return -1; // [
    if (c === 93) return p + 1; // ]
    if (c === 92) {
      p++;
      length++;
      if (p < end && isAsciiPunct(s.charCodeAt(p))) {
        p++;
        length++;
      }
    } else {
      p++;
      length++;
    }
    if (length > MAX_LABEL) return -1;
  }
  return -1;
}

/** Start/end of the destination found by the last `scanLinkDestination` (without `<>`). */
export let destStart = 0;
export let destEnd = 0;
/** The destination has no `\\`, `&` or NUL: `unescapeString` would return it unchanged. */
export let destPlain = true;

function isSpaceOrControl(c: number): boolean {
  // cmark_isspace || cmark_iscntrl. NUL counts as U+FFFD (an ordinary character).
  return (c <= 32 && c !== 0) || c === 127;
}

/**
 * Link destination at `i`: `<...>` (no line ending or unescaped `<`), or a non-empty run of
 * non-space, non-control characters with balanced parentheses. A bare destination may be
 * empty only when directly followed by `)` (inline links).
 */
export function scanLinkDestination(s: string, i: number, end: number): number {
  let plain = true;
  if (i < end && s.charCodeAt(i) === 60) {
    let p = i + 1;
    while (p < end) {
      const c = s.charCodeAt(p);
      if (c === 62) {
        destStart = i + 1;
        destEnd = p;
        destPlain = plain;
        return p + 1;
      }
      if (c === 92) {
        plain = false;
        p += 2;
      } else if (c === 10 || c === 13 || c === 60) return -1;
      else {
        if (c === 38 || c === 0) plain = false;
        p++;
      }
    }
    return -1;
  }
  let p = i;
  let depth = 0;
  while (p < end) {
    const c = s.charCodeAt(p);
    if (c > 41 && c !== 92 && c !== 127) {
      // Ordinary: everything the branches below handle is <= 41 (controls, space, `&()`, NUL),
      // `\\` or DEL.
      p++;
    } else if (c === 92 && p + 1 < end && isAsciiPunct(s.charCodeAt(p + 1))) {
      plain = false;
      p += 2;
    } else if (c === 40) {
      depth++;
      p++;
      if (depth > MAX_PARENS) return -1;
    } else if (c === 41) {
      if (depth === 0) break;
      depth--;
      p++;
    } else if (isSpaceOrControl(c)) {
      if (p === i) return -1;
      break;
    } else {
      if (c === 38 || c === 0) plain = false;
      p++;
    }
  }
  if (depth !== 0) return -1;
  destStart = i;
  destEnd = p;
  destPlain = plain;
  return p;
}

/**
 * Link title at `i`: `"..."`, `'...'` or `(...)`. Backslash-escaped punctuation is allowed;
 * the closing delimiter (and `(` in the parenthesized form) must otherwise not appear.
 */
export function scanLinkTitle(s: string, i: number, end: number): number {
  if (i >= end) return -1;
  const open = s.charCodeAt(i);
  let close: number;
  if (open === 34 || open === 39) close = open;
  else if (open === 40) close = 41;
  else return -1;
  let p = i + 1;
  while (p < end) {
    const c = s.charCodeAt(p);
    if (c === 92 && p + 1 < end && isAsciiPunct(s.charCodeAt(p + 1))) {
      p += 2;
      continue;
    }
    if (c === close) return p + 1;
    if (open === 40 && c === 40) return -1;
    p++;
  }
  return -1;
}
