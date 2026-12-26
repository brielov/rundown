// Entity and numeric character reference decoding. Cold path: the name table is
// materialized into a Map on first lookup.
import { ENTITY_NAMES, ENTITY_VALUES } from "../../../src/entity-table.ts";

let table: Map<string, string> | null = null;

/** Decodes a named reference (`amp` for `&amp;`). Returns undefined for unknown names. */
export function decodeNamedEntity(name: string): string | undefined {
  if (table === null) {
    table = new Map();
    const names = ENTITY_NAMES.split(",");
    for (let i = 0; i < names.length; i++) table.set(names[i]!, ENTITY_VALUES[i]!);
  }
  return table.get(name);
}

/** Decodes a numeric reference. Invalid code points and NUL become U+FFFD, per spec. */
export function decodeCodePoint(cp: number): string {
  if (cp === 0 || cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff)) return "\uFFFD";
  return String.fromCodePoint(cp);
}

/** Decoded value of the last successful `scanEntity` call. */
export let entityValue = "";

/**
 * Scans a character reference at `i` (which must be `&`): `&name;`, `&#123;` (1–7 digits) or
 * `&#x1F;` (1–6 hex digits). Returns the index after `;` and sets `entityValue`, or -1.
 */
export function scanEntity(s: string, i: number, end: number): number {
  let p = i + 1;
  if (p >= end) return -1;
  let c = s.charCodeAt(p);
  if (c === 35) {
    // #
    p++;
    c = s.charCodeAt(p);
    let cp = 0;
    let digits = 0;
    if (c === 120 || c === 88) {
      p++;
      while (p < end && digits < 7) {
        const d = s.charCodeAt(p);
        const v =
          d >= 48 && d <= 57
            ? d - 48
            : d >= 97 && d <= 102
              ? d - 87
              : d >= 65 && d <= 70
                ? d - 55
                : -1;
        if (v < 0) break;
        cp = cp * 16 + v;
        digits++;
        p++;
      }
      if (digits < 1 || digits > 6) return -1;
    } else {
      while (p < end && digits < 8) {
        const d = s.charCodeAt(p);
        if (d < 48 || d > 57) break;
        cp = cp * 10 + (d - 48);
        digits++;
        p++;
      }
      if (digits < 1 || digits > 7) return -1;
    }
    if (p >= end || s.charCodeAt(p) !== 59) return -1;
    entityValue = decodeCodePoint(cp);
    return p + 1;
  }
  const start = p;
  while (p < end && p - start <= 32) {
    const d = s.charCodeAt(p);
    if ((d >= 48 && d <= 57) || (d >= 65 && d <= 90) || (d >= 97 && d <= 122)) p++;
    else break;
  }
  if (p === start || p >= end || s.charCodeAt(p) !== 59) return -1;
  const value = decodeNamedEntity(s.slice(start, p));
  if (value === undefined) return -1;
  entityValue = value;
  return p + 1;
}
