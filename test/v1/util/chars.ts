// Character classification. ASCII uses a precomputed bit table; non-ASCII falls back to
// binary search over generated range tables (cold: only consulted at delimiter boundaries).
import { LETTER_OR_NUMBER, PUNCT, PUNCT_OR_SYMBOL, SPACE_SEPARATOR } from "./unicode-table.ts";

/** ASCII punctuation per the spec: !"#$%&'()*+,-./:;<=>?@[\]^_`{|}~ */
export const C_PUNCT = 1;
/** Spec whitespace: space, tab, LF, VT, FF, CR. */
export const C_SPACE = 2;
export const C_ALPHA = 4;
export const C_DIGIT = 8;
export const C_HEX = 16;

export const ASCII = /* @__PURE__ */ (() => {
  const t = new Uint8Array(128);
  for (let c = 0x21; c <= 0x7e; c++) {
    if (
      (c >= 0x21 && c <= 0x2f) ||
      (c >= 0x3a && c <= 0x40) ||
      (c >= 0x5b && c <= 0x60) ||
      (c >= 0x7b && c <= 0x7e)
    ) {
      t[c]! |= C_PUNCT;
    }
  }
  for (const c of [0x20, 0x09, 0x0a, 0x0b, 0x0c, 0x0d]) t[c]! |= C_SPACE;
  for (let c = 0x41; c <= 0x5a; c++) t[c]! |= C_ALPHA;
  for (let c = 0x61; c <= 0x7a; c++) t[c]! |= C_ALPHA;
  for (let c = 0x30; c <= 0x39; c++) t[c]! |= C_DIGIT | C_HEX;
  for (let c = 0x41; c <= 0x46; c++) t[c]! |= C_HEX;
  for (let c = 0x61; c <= 0x66; c++) t[c]! |= C_HEX;
  return t;
})();

function inRanges(table: Uint32Array, cp: number): boolean {
  let lo = 0;
  let hi = (table.length >> 1) - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (cp < table[mid << 1]!) hi = mid - 1;
    else if (cp > table[(mid << 1) + 1]!) lo = mid + 1;
    else return true;
  }
  return false;
}

export function isAsciiPunct(c: number): boolean {
  return c < 128 && (ASCII[c]! & C_PUNCT) !== 0;
}

/** Unicode punctuation as the GFM spec defines it (ASCII punctuation or P*), for flanking. */
export function isPunctuation(cp: number): boolean {
  return cp < 128 ? (ASCII[cp]! & C_PUNCT) !== 0 : inRanges(PUNCT, cp);
}

/** Unicode whitespace as the GFM spec defines it (Zs, tab, LF, FF, CR), for flanking. */
export function isUnicodeWhitespace(cp: number): boolean {
  if (cp < 128) return cp === 0x20 || cp === 0x09 || cp === 0x0a || cp === 0x0c || cp === 0x0d;
  return inRanges(SPACE_SEPARATOR, cp);
}

/** micromark's `unicodePunctuation` (ASCII punctuation, P*, S*), for directive names. */
export function isPunctuationOrSymbol(cp: number): boolean {
  return cp < 128 ? (ASCII[cp]! & C_PUNCT) !== 0 : inRanges(PUNCT_OR_SYMBOL, cp);
}

/** L* or N*, for the text-directive word-boundary rule. */
export function isLetterOrNumber(cp: number): boolean {
  return cp < 128 ? (ASCII[cp]! & (C_ALPHA | C_DIGIT)) !== 0 : inRanges(LETTER_OR_NUMBER, cp);
}

/** Code point at `i`, combining a surrogate pair; lone surrogates are returned as-is. */
export function codePointAt(s: string, i: number): number {
  const c = s.charCodeAt(i);
  if (c >= 0xd800 && c <= 0xdbff && i + 1 < s.length) {
    const d = s.charCodeAt(i + 1);
    if (d >= 0xdc00 && d <= 0xdfff) return ((c - 0xd800) << 10) + (d - 0xdc00) + 0x10000;
  }
  return c;
}

/**
 * Code point ending just before `i` (i.e. the previous character), or -1 at `lo` (the start
 * of the text; a surrogate pair never straddles it).
 */
export function codePointBefore(s: string, i: number, lo = 0): number {
  if (i <= lo) return -1;
  const d = s.charCodeAt(i - 1);
  if (d >= 0xdc00 && d <= 0xdfff && i - 2 >= lo) {
    const c = s.charCodeAt(i - 2);
    if (c >= 0xd800 && c <= 0xdbff) return ((c - 0xd800) << 10) + (d - 0xdc00) + 0x10000;
  }
  return d;
}
