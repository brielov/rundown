import { ENTITY_LEGACY } from "../../../src/entity-table.ts";
// Generic directive scanners: ports of micromark-extension-directive 4.0.0's factory-name,
// factory-label and factory-attributes state machines, over `t[i, end)`. "Line ending" is
// `\n` (leaf text) and scanning never passes `end`.
import { codePointAt, isPunctuationOrSymbol, isUnicodeWhitespace } from "../util/chars.ts";
import { decodeCodePoint, decodeNamedEntity } from "../util/entities.ts";
import { replaceNul } from "../util/unescape.ts";

/** micromark's unicodePunctuation (P* or S*); NUL counts as U+FFFD (a symbol). */
function isPunct(cp: number): boolean {
  return cp === 0 || isPunctuationOrSymbol(cp);
}

/** markdownSpace: space or tab. */
function isSpace(c: number): boolean {
  return c === 32 || c === 9;
}

/** markdownLineEndingOrSpace. */
function isSpaceOrEol(c: number): boolean {
  return c === 32 || c === 9 || c === 10 || c === 13;
}

function cpLength(cp: number): number {
  return cp > 0xffff ? 2 : 1;
}

/**
 * Directive name at `i`: a first char that isn't punctuation, whitespace or a line ending,
 * then more such chars or `-`/`_`, not ending in `-`/`_`. Returns the end, or -1.
 */
export function scanDirectiveName(t: string, i: number, end: number): number {
  if (i >= end) return -1;
  let cp = codePointAt(t, i);
  if (cp === 10 || cp === 13 || isPunct(cp) || isUnicodeWhitespace(cp)) return -1;
  let p = i + cpLength(cp);
  let last = cp;
  while (p < end) {
    cp = codePointAt(t, p);
    if (
      cp === 10 ||
      cp === 13 ||
      isUnicodeWhitespace(cp) ||
      (isPunct(cp) && cp !== 45 && cp !== 95)
    )
      break;
    last = cp;
    p += cpLength(cp);
  }
  return last === 45 || last === 95 ? -1 : p;
}

/** Max nesting of `[` in a label (micromark's linkResourceDestinationBalanceMax). */
const LABEL_BALANCE_MAX = 32;
/** micromark's linkReferenceSizeMax (counted over escaped brackets, as the reference does). */
const LABEL_SIZE_MAX = 999;

/**
 * Directive label at `i` (which is `[`): balanced brackets, `\[` `\]` `\\` escapes, line
 * endings unless `disallowEol`. Returns the index after the closing `]`, or -1.
 */
export function scanDirectiveLabel(
  t: string,
  i: number,
  end: number,
  disallowEol: boolean,
): number {
  let p = i + 1;
  let balance = 0;
  let size = 0;
  while (p < end) {
    if (size > LABEL_SIZE_MAX) return -1;
    const c = t.charCodeAt(p);
    if (c === 91) {
      if (++balance > LABEL_BALANCE_MAX) return -1;
    } else if (c === 93) {
      if (balance === 0) return p + 1;
      balance--;
    } else if (c === 10 || c === 13) {
      if (disallowEol) return -1;
    } else if (c === 92) {
      const d = t.charCodeAt(p + 1);
      if (p + 1 < end && (d === 91 || d === 92 || d === 93)) {
        p += 2;
        size++;
        continue;
      }
    }
    p++;
  }
  return -1;
}

// ---------------------------------------------------------------------------
// Attributes

/** Pairs [key, value, key, value, …] found by the last `scanDirectiveAttributes`. */
export const attributePairs: string[] = [];
/**
 * Per pair in `attributePairs`: [attrStart, attrEnd, valueStart, valueEnd] in scanned-text
 * offsets (valueless attributes: the value range is empty at attrEnd). For diagnostics.
 */
export const attributeRanges: number[] = [];

function skipWs(t: string, p: number, end: number, disallowEol: boolean): number {
  while (p < end) {
    const c = t.charCodeAt(p);
    if (disallowEol ? !isSpace(c) : !isSpaceOrEol(c)) break;
    p++;
  }
  return p;
}

/**
 * Attribute list at `i` (which is `{`): `#id`, `.class`, `name`, `name=value`,
 * `name="value"`, `name='value'`, separated by whitespace. Returns the index after `}`, or
 * -1. On success the decoded pairs are in `attributePairs`.
 */
export function scanDirectiveAttributes(
  t: string,
  i: number,
  end: number,
  disallowEol: boolean,
): number {
  const out = attributePairs;
  const ranges = attributeRanges;
  out.length = 0;
  ranges.length = 0;
  let p = i + 1;
  for (;;) {
    // between
    p = skipWs(t, p, end, disallowEol);
    if (p >= end) return -1;
    const c = t.charCodeAt(p);
    if (c === 35 || c === 46) {
      // #id / .class shortcut: one or more chars, none of `"'<=>` `` ` `` or `#.}`/whitespace.
      const key = c === 35 ? "id" : "class";
      const start = ++p;
      while (p < end) {
        const d = t.charCodeAt(p);
        if (d === 34 || d === 39 || d === 60 || d === 61 || d === 62 || d === 96) return -1;
        if (d === 35 || d === 46 || d === 125 || isSpaceOrEol(d)) break;
        p++;
      }
      if (p === start || p >= end) return -1;
      out.push(key, decodeAttribute(t.slice(start, p)));
      ranges.push(start - 1, p, start, p);
      continue;
    }
    const cp = codePointAt(t, p);
    if (
      cp === 10 ||
      cp === 13 ||
      isUnicodeWhitespace(cp) ||
      (isPunct(cp) && cp !== 45 && cp !== 95)
    ) {
      // end
      return c === 125 ? p + 1 : -1;
    }
    // Attribute name: then chars other than whitespace and punctuation (except `-.:_`).
    const nameStart = p;
    p += cpLength(cp);
    while (p < end) {
      const d = codePointAt(t, p);
      if (
        d === 10 ||
        d === 13 ||
        isUnicodeWhitespace(d) ||
        (isPunct(d) && d !== 45 && d !== 46 && d !== 58 && d !== 95)
      ) {
        break;
      }
      p += cpLength(d);
    }
    const name = t.slice(nameStart, p);
    const afterName = skipWs(t, p, end, disallowEol);
    if (afterName >= end || t.charCodeAt(afterName) !== 61) {
      // Attribute without a value.
      out.push(name, "");
      ranges.push(nameStart, p, p, p);
      p = afterName;
      continue;
    }
    // Value.
    p = skipWs(t, afterName + 1, end, disallowEol);
    if (p >= end) return -1;
    const v = t.charCodeAt(p);
    // A line ending here is only reachable when they're disallowed.
    if (v === 60 || v === 61 || v === 62 || v === 96 || v === 125 || v === 10 || v === 13)
      return -1;
    if (v === 34 || v === 39) {
      const start = p + 1;
      p = start;
      while (p < end && t.charCodeAt(p) !== v) {
        if (disallowEol && (t.charCodeAt(p) === 10 || t.charCodeAt(p) === 13)) return -1;
        p++;
      }
      if (p >= end) return -1;
      out.push(name, decodeAttribute(t.slice(start, p)));
      ranges.push(nameStart, p + 1, start, p);
      p++;
      // After a quoted value: `}` or whitespace must follow.
      if (p >= end) return -1;
      const d = t.charCodeAt(p);
      if (d !== 125 && !isSpaceOrEol(d)) return -1;
      continue;
    }
    const start = p;
    while (p < end) {
      const d = t.charCodeAt(p);
      if (d === 34 || d === 39 || d === 60 || d === 61 || d === 62 || d === 96) return -1;
      if (d === 125 || isSpaceOrEol(d)) break;
      p++;
    }
    if (p >= end) return -1;
    out.push(name, decodeAttribute(t.slice(start, p)));
    ranges.push(nameStart, p, start, p);
  }
}

/** Builds the attributes object: classes merge with a space, other duplicates: last wins. */
export function attributesFrom(pairs: readonly string[]): Record<string, string> {
  const attrs: Record<string, string> = Object.create(null);
  for (let i = 0; i < pairs.length; i += 2) {
    const k = pairs[i]!;
    const v = pairs[i + 1]!;
    if (k === "class" && attrs["class"] !== undefined) attrs["class"] += ` ${v}`;
    else attrs[k] = v;
  }
  return attrs;
}

// ---------------------------------------------------------------------------
// Character references in attribute values (HTML attribute-value rules, as the reference's
// parse-entities does): `;`-terminated references always; numeric ones also without `;`;
// legacy named ones without `;` unless followed by an alphanumeric or `=`.

let legacy: Set<string> | null = null;
const LEGACY_MAX = 6; // longest legacy name

// Windows-1252 remapping of C1 control references (HTML spec).
const C1: Record<number, number> = {
  0x80: 0x20ac,
  0x82: 0x201a,
  0x83: 0x0192,
  0x84: 0x201e,
  0x85: 0x2026,
  0x86: 0x2020,
  0x87: 0x2021,
  0x88: 0x02c6,
  0x89: 0x2030,
  0x8a: 0x0160,
  0x8b: 0x2039,
  0x8c: 0x0152,
  0x8e: 0x017d,
  0x91: 0x2018,
  0x92: 0x2019,
  0x93: 0x201c,
  0x94: 0x201d,
  0x95: 0x2022,
  0x96: 0x2013,
  0x97: 0x2014,
  0x98: 0x02dc,
  0x99: 0x2122,
  0x9a: 0x0161,
  0x9b: 0x203a,
  0x9c: 0x0153,
  0x9e: 0x017e,
  0x9f: 0x0178,
};

function isAlnum(c: number): boolean {
  return (c >= 48 && c <= 57) || (c >= 65 && c <= 90) || (c >= 97 && c <= 122);
}

/** Decodes an attribute value (references; NUL becomes U+FFFD like everywhere else). */
export function decodeAttribute(raw: string): string {
  const s = replaceNul(raw);
  let amp = s.indexOf("&");
  if (amp < 0) return s;
  let out = "";
  let last = 0;
  while (amp >= 0) {
    let p = amp + 1;
    let value: string | null = null;
    if (s.charCodeAt(p) === 35) {
      // Numeric.
      p++;
      const hex = s.charCodeAt(p) === 120 || s.charCodeAt(p) === 88;
      if (hex) p++;
      const digitsStart = p;
      let cp = 0;
      for (;;) {
        const d = s.charCodeAt(p);
        const v =
          d >= 48 && d <= 57
            ? d - 48
            : hex && (d | 32) >= 97 && (d | 32) <= 102
              ? (d | 32) - 87
              : -1;
        if (v < 0) break;
        cp = Math.min(cp * (hex ? 16 : 10) + v, 0x110000);
        p++;
      }
      if (p > digitsStart) {
        if (s.charCodeAt(p) === 59) p++;
        value = decodeCodePoint(C1[cp] ?? cp);
      }
    } else {
      let q = p;
      while (q < s.length && isAlnum(s.charCodeAt(q))) q++;
      if (q > p && s.charCodeAt(q) === 59) {
        value = decodeNamedEntity(s.slice(p, q)) ?? null;
        if (value !== null) p = q + 1;
      }
      if (value === null && q > p) {
        // Longest legacy name that prefixes the run.
        legacy ??= new Set(ENTITY_LEGACY.split(","));
        for (let n = Math.min(LEGACY_MAX, q - p); n > 0; n--) {
          const name = s.slice(p, p + n);
          if (!legacy.has(name)) continue;
          const next = s.charCodeAt(p + n);
          if (!isAlnum(next) && next !== 61) {
            value = decodeNamedEntity(name) ?? null;
            if (value !== null) p += n;
          }
          break;
        }
      }
    }
    if (value !== null) {
      out += s.slice(last, amp) + value;
      last = p;
      amp = s.indexOf("&", p);
    } else {
      amp = s.indexOf("&", amp + 1);
    }
  }
  return out + s.slice(last);
}
