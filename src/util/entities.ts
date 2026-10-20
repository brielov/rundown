// Entity and numeric character reference decoding. Cold path: the name table is
// materialized into a Map on first lookup.
import { ENTITY_NAMES, ENTITY_VALUES } from "./entity-table.ts";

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
  if (cp === 0 || cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff)) return "�";
  return String.fromCodePoint(cp);
}
