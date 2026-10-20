// Seeded input generators for fuzzing: weighted token soup, structured nesting, and
// mutations of spec examples / corpus fragments.

import { PATHOLOGICAL } from "../../bench/pathological.ts";

/** A pathological shape (bench/pathological.ts) of about `size` characters, plus noise. */
function pathological(r: Rand, size: number): string {
  const gens = Object.values(PATHOLOGICAL);
  const gen = gens[Math.floor(r() * gens.length)]!;
  // Generators take a repetition count; find one giving about `size` characters.
  let n = 16;
  while (gen(n * 2).length <= size && n < 1 << 20) n *= 2;
  return gen(n);
}

/** mulberry32: small, fast, seedable PRNG. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type Rand = () => number;
const pick = <T>(r: Rand, xs: readonly T[]): T => xs[Math.floor(r() * xs.length)]!;
const int = (r: Rand, n: number) => Math.floor(r() * n);

// Tokens that exercise every construct, weighted by repetition.
const TOKENS: readonly string[] = [
  // text
  "a",
  "b",
  "foo",
  "bar baz",
  " ",
  " ",
  "  ",
  "\t",
  "é",
  "日本",
  "😀",
  "\u00a0",
  "x".repeat(20),
  // line structure
  "\n",
  "\n",
  "\n",
  "\n\n",
  "\r\n",
  "\r",
  "    ",
  "   ",
  " \n",
  // emphasis / strike
  "*",
  "*",
  "**",
  "***",
  "_",
  "__",
  "~",
  "~~",
  "~~~",
  // code
  "`",
  "``",
  "```",
  "~~~\n",
  "```js\n",
  // links / images / footnotes / references
  "[",
  "[",
  "]",
  "](",
  ")",
  "(",
  "![",
  "[^",
  "]:",
  "[x]: /u",
  "<",
  ">",
  '"',
  "'",
  "/url",
  // html / entities / escapes
  "<div>",
  "</div>",
  '<a href="x">',
  "<!--",
  "-->",
  "<?",
  "?>",
  "<![CDATA[",
  "&amp;",
  "&#",
  "&#x",
  ";",
  "\\",
  // blocks
  "# ",
  "## ",
  "> ",
  ">",
  "- ",
  "* ",
  "+ ",
  "1. ",
  "2) ",
  "---",
  "***\n",
  "===",
  "| ",
  "|",
  "|---|",
  ":-:",
  // gfm
  "[ ] ",
  "[x] ",
  "www.",
  "http://",
  "https://x.y",
  "@",
  "a@b.cd",
  ".com",
  // directives / alerts / emoji
  ":",
  ":",
  "::",
  ":::",
  "::::",
  ":a",
  "::b",
  ":::c",
  "{",
  "}",
  "#id",
  ".cls",
  "=",
  "k=v",
  "[!NOTE]",
  ":smile:",
  "$$",
  // nasties
  "\u0000",
  "\ufeff",
  "\ud800",
  "\udc00",
  "\u2028",
];

/** Weighted token soup of roughly `size` characters. */
export function soup(r: Rand, size: number): string {
  let s = "";
  while (s.length < size) {
    let tok = pick(r, TOKENS);
    if (r() < 0.05) tok = tok.repeat(1 + int(r, 20)); // runs
    s += tok;
  }
  return s;
}

/** Random block nesting: quotes, lists, containers, fences, with inline soup. */
export function nested(r: Rand, size: number): string {
  let s = "";
  while (s.length < size) {
    let prefix = "";
    const depth = int(r, 6);
    for (let d = 0; d < depth; d++)
      prefix += pick(r, ["> ", "- ", "  ", "1. ", "    ", ":::d\n", "* "]);
    s += prefix + soup(r, 5 + int(r, 40)) + pick(r, ["\n", "\n\n", "\n:::\n", "\n```\n", "\n"]);
  }
  return s;
}

const MUTATORS: readonly ((r: Rand, s: string) => string)[] = [
  // insert a token
  (r, s) => {
    const i = int(r, s.length + 1);
    return s.slice(0, i) + pick(r, TOKENS) + s.slice(i);
  },
  // delete a range
  (r, s) => {
    const i = int(r, s.length + 1);
    return s.slice(0, i) + s.slice(i + 1 + int(r, 8));
  },
  // duplicate a range
  (r, s) => {
    const i = int(r, s.length + 1);
    const j = Math.min(s.length, i + 1 + int(r, 30));
    return s.slice(0, j) + s.slice(i, j) + s.slice(j);
  },
  // swap two ranges
  (r, s) => {
    if (s.length < 4) return s;
    const a = int(r, s.length - 2);
    const b = a + 1 + int(r, s.length - a - 1);
    return s.slice(0, a) + s[b] + s.slice(a + 1, b) + s[a] + s.slice(b + 1);
  },
  // change line endings / indentation
  (r, s) =>
    r() < 0.5 ? s.replaceAll("\n", pick(r, ["\r\n", "\r", "\n\n", "\n    ", "\n> "])) : `    ${s}`,
];

/** Applies 1–8 random mutations to `base`. */
export function mutate(r: Rand, base: string): string {
  let s = base;
  const n = 1 + int(r, 8);
  for (let i = 0; i < n; i++) s = pick(r, MUTATORS)(r, s);
  return s;
}

/** Deep nesting: one line with up to 300 container prefixes, repeated with variations. */
export function deep(r: Rand, size: number): string {
  let s = "";
  while (s.length < size) {
    const depth = 1 + int(r, 300);
    const unit = pick(r, ["> ", "- ", "1. ", ":::d\n", "* > ", "[^x]: ", "  "]);
    s += `${unit.repeat(depth)}${soup(r, 10)}\n${r() < 0.5 ? "\n" : ""}`;
  }
  return s;
}

/** Random code points: combining marks, RTL, astral, lone surrogates, controls. */
export function unicode(r: Rand, size: number): string {
  let s = "";
  while (s.length < size) {
    const k = int(r, 8);
    if (k === 0) s += String.fromCharCode(0xd800 + int(r, 0x800)); // lone surrogate
    else if (k === 1) s += String.fromCodePoint(0x10000 + int(r, 0xfffff));
    else if (k === 2) s += String.fromCharCode(0x300 + int(r, 0x70)); // combining
    else if (k === 3) s += String.fromCharCode(0x590 + int(r, 0x200)); // RTL scripts
    else if (k === 4) s += String.fromCharCode(int(r, 32)); // controls
    else s += pick(r, TOKENS);
  }
  return s;
}

/** One input from a seed: soup, nesting, deep nesting, unicode, or a mutated sample. */
export function generate(seed: number, samples: readonly string[], size = 2000): string {
  const r = rng(seed);
  const kind = int(r, 7);
  if (kind === 0) return soup(r, size);
  if (kind === 1) return nested(r, size);
  if (kind === 4) return deep(r, size);
  if (kind === 5) return unicode(r, size);
  if (kind === 6) return mutate(r, pathological(r, size));
  // Mutate one or several concatenated samples.
  let base = "";
  const count = kind === 2 ? 1 : 1 + int(r, 6);
  for (let i = 0; i < count; i++) base += `${pick(r, samples)}\n`;
  return mutate(r, base);
}
