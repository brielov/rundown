// Raw HTML scanners shared by HTML blocks (type 7) and inline raw HTML. Each takes the
// source, the index of `<`, and an exclusive end, and returns the index just past the
// construct or -1.
import { ASCII, C_ALPHA, C_DIGIT } from "./chars.ts";

function isAlpha(c: number): boolean {
  return c < 128 && (ASCII[c]! & C_ALPHA) !== 0;
}

function isAlnum(c: number): boolean {
  return c < 128 && (ASCII[c]! & (C_ALPHA | C_DIGIT)) !== 0;
}

/** cmark's `spacechar`: space, tab, LF, VT, FF, CR. */
export function isHtmlSpace(c: number): boolean {
  return c === 32 || (c >= 9 && c <= 13);
}

/** Index after the tag name starting at `i`, or -1. Tag names: ASCII letter, then alnum or `-`. */
export function scanTagName(s: string, i: number, end: number): number {
  if (i >= end || !isAlpha(s.charCodeAt(i))) return -1;
  i++;
  while (i < end) {
    const c = s.charCodeAt(i);
    if (isAlnum(c) || c === 45) i++;
    else break;
  }
  return i;
}

function isAttrNameStart(c: number): boolean {
  return isAlpha(c) || c === 95 || c === 58; // _ :
}

function isAttrNameChar(c: number): boolean {
  return isAlnum(c) || c === 95 || c === 58 || c === 46 || c === 45; // _ : . -
}

function skipSpace(s: string, i: number, end: number): number {
  while (i < end && isHtmlSpace(s.charCodeAt(i))) i++;
  return i;
}

/** Open tag: `<name attr="v" ...>` or `.../>`. `i` is at `<`. */
export function scanOpenTag(s: string, i: number, end: number): number {
  let p = scanTagName(s, i + 1, end);
  if (p < 0) return -1;
  for (;;) {
    const q = skipSpace(s, p, end);
    if (q === p || q >= end || !isAttrNameStart(s.charCodeAt(q))) {
      p = q;
      break;
    }
    // Attribute name.
    let r = q + 1;
    while (r < end && isAttrNameChar(s.charCodeAt(r))) r++;
    // Optional value specification.
    const t = skipSpace(s, r, end);
    if (t < end && s.charCodeAt(t) === 61) {
      let v = skipSpace(s, t + 1, end);
      if (v >= end) return -1;
      const c = s.charCodeAt(v);
      if (c === 34 || c === 39) {
        let close = v + 1;
        while (close < end && s.charCodeAt(close) !== c) close++;
        if (close >= end) return -1;
        v = close + 1;
      } else {
        const start = v;
        while (v < end) {
          const d = s.charCodeAt(v);
          // Unquoted: no whitespace, ", ', =, <, >, `
          if (
            isHtmlSpace(d) ||
            d === 34 ||
            d === 39 ||
            d === 61 ||
            d === 60 ||
            d === 62 ||
            d === 96
          )
            break;
          v++;
        }
        if (v === start) return -1;
      }
      p = v;
    } else {
      p = r;
    }
  }
  if (p < end && s.charCodeAt(p) === 47) p++;
  if (p < end && s.charCodeAt(p) === 62) return p + 1;
  return -1;
}

/** Closing tag: `</name >`. `i` is at `<`. */
export function scanClosingTag(s: string, i: number, end: number): number {
  if (i + 1 >= end || s.charCodeAt(i + 1) !== 47) return -1;
  let p = scanTagName(s, i + 2, end);
  if (p < 0) return -1;
  p = skipSpace(s, p, end);
  return p < end && s.charCodeAt(p) === 62 ? p + 1 : -1;
}

/** Case-insensitive ASCII match of `lower` (already lowercase) at `i`. */
export function matchesLower(s: string, i: number, end: number, lower: string): boolean {
  const n = lower.length;
  if (i + n > end) return false;
  for (let j = 0; j < n; j++) {
    let c = s.charCodeAt(i + j);
    if (c >= 65 && c <= 90) c += 32;
    if (c !== lower.charCodeAt(j)) return false;
  }
  return true;
}

/** Whether `[from, end)` contains `lower` (ASCII case-insensitive). */
export function containsLower(s: string, from: number, end: number, lower: string): boolean {
  const first = lower.charCodeAt(0);
  const firstUpper = first >= 97 && first <= 122 ? first - 32 : first;
  const last = end - lower.length;
  for (let i = from; i <= last; i++) {
    const c = s.charCodeAt(i);
    if ((c === first || c === firstUpper) && matchesLower(s, i, end, lower)) return true;
  }
  return false;
}
