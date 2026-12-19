import { decodeNamedEntity } from "../util/entities.ts";

/** Decodes the name between `&` and `;`: a named reference, `#123` or `#x1F`. */
export function decodeEntity(name: string): string | undefined {
  if (name[0] !== "#") return decodeNamedEntity(name);
  const hex = name[1] === "x" || name[1] === "X";
  const cp = parseInt(name.slice(hex ? 2 : 1), hex ? 16 : 10);
  return cp === 0 || cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff)
    ? "\uFFFD"
    : String.fromCodePoint(cp);
}
