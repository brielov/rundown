import { ENTITY_NAMES, ENTITY_VALUES } from "./entity-table.ts";

// Code points 128 to 159 decode as HTML decodes them (windows-1252), so that this build and
// the browser build, which asks the DOM, print the same.
const C1 =
  "\u20ac\u0081\u201a\u0192\u201e\u2026\u2020\u2021\u02c6\u2030\u0160\u2039\u0152\u008d\u017d\u008f\u0090\u2018\u2019\u201c\u201d\u2022\u2013\u2014\u02dc\u2122\u0161\u203a\u0153\u009d\u017e\u0178";

// Made on the first named reference: most texts have few.
let table: Map<string, string> | undefined;

/** Decodes the name between `&` and `;`: a named reference, `#123` or `#x1F`. */
export function decodeEntity(name: string): string | undefined {
  if (name[0] !== "#")
    return (table ??= new Map(
      ENTITY_NAMES.split(",").map((key, i) => [key, ENTITY_VALUES[i]!]),
    )).get(name);
  const hex = name[1] === "x" || name[1] === "X";
  const cp = parseInt(name.slice(hex ? 2 : 1), hex ? 16 : 10);
  return cp === 0 || cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff)
    ? "\uFFFD"
    : cp > 127 && cp < 160
      ? C1[cp - 128]!
      : String.fromCodePoint(cp);
}
