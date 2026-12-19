# Rundown v2 core: design brief

The goal is the smallest and fastest CommonMark + GFM parser in JavaScript. Every rule here
exists for bytes (minified + gzipped) or speed. Follow them even where another style would
read more naturally.

## What v2 is

A parser that never builds a tree. It calls a builder for each element and piece of text and
returns whatever the builder returns.

```ts
export interface Builder<T> {
  /** `children` is null for void elements (hr, br, img, input). */
  element(tag: string, props: Record<string, string | boolean> | null, children: T[] | null): T;
  text(value: string): T;
}
export function parse<T>(src: string, builder: Builder<T>): T[]; // top-level blocks
export const html: Builder<string>;                               // the built-in builder
export function render(src: string): string;                      // parse(src, html).join("")
```

Tags and props are HTML's: `p`, `h1`…`h6`, `blockquote`, `ul`, `ol` (`start` prop when not 1),
`li`, `pre` > `code` (`class: "language-x"`), `hr`, `em`, `strong`, `code`, `a` (`href`,
`title`), `img` (`src`, `alt`, `title`), `br`. A soft line break is `text("\n")`.

The `html` builder's output must equal v1's `toHtml(parse(src).tree)` byte for byte wherever
the spec defines the output (cmark's format: a newline after each block, `<hr />`, `<br />`,
`<img … />`, a tight list item as `<li>text</li>`, a loose one as `<li>\n<p>text</p>\n</li>`).

## Scope of the prototype

All of CommonMark except raw HTML (HTML blocks and inline HTML): with no HTML rule, `<div>`
is literal text and is escaped. No GFM yet, no positions, no options, no diagnostics.
Autolinks (`<https://…>`, `<a@b.c>`) are CommonMark and are in scope.

`bun scripts/v2-score.ts` is the yardstick (see its header for flags). The target is every
example in its `core` group. Do not edit that script, the files under `test/harness/`, or
anything outside `src/v2/`.

## Architecture rules

1. **No classes, no `this`, no node objects.** State lives in module-level `let` variables
   and module-level arrays (they minify to one letter; `this.offset` never does). Functions
   are plain module-level functions.
2. **Only open blocks exist.** The block state is a stack of the currently open blocks, kept
   as parallel module-level arrays indexed by depth (kind, children collected so far, and
   whatever each kind needs: list marker and indent, fence char and length, paragraph lines…).
   When a block closes it is turned into a `T` with `builder.element(...)` at once and pushed
   onto its parent's children. Nothing else is retained.
   - Exception: a paragraph directly inside a list item is kept as its array of inline
     children until the list closes, because only then is it known whether the list is tight
     (children spliced into the `li`) or loose (wrapped in `p`). Track looseness
     incrementally while lines arrive (a blank line between items, or between two block
     children of an item, makes the list loose); do not keep a tree to compute it afterwards.
3. **One line at a time.** The block machine has one entry point that takes the source and
   the start and end offsets of one line, and a `finish` step that closes every open block.
   `parse` finds lines with `indexOf("\n")` (handle `\r\n` and `\r`) and never slices a line
   into its own string unless a block needs to keep it. Streaming will call the same entry
   point later, so nothing may assume the whole source is present.
4. **Character codes decide, regexes verify.** Pick the candidate rule from the first
   non-space character code with a `switch` or a lookup table. Verify multi-character syntax
   with a sticky regex: set `re.lastIndex = pos`, call `re.test(src)`, read `re.lastIndex`.
   Use `exec` only when capture groups are really needed. Never `slice` the rest of the
   source to match against it.
5. **Scanning text.** To find the next special inline character use one global regex with a
   character class and `lastIndex` (measured 3–5× faster than a `charCodeAt` loop).
6. **Inline output is a flat list.** Inline parsing appends to one reused module-level array
   of items (finished `T`s, and delimiter runs still waiting to be matched). Emphasis
   matching follows the CommonMark delimiter-stack algorithm and wraps the items between an
   opener and a closer with `builder.element("em" | "strong", null, items)`. Links wrap from
   their opening bracket the same way.
7. **No data tables.**
   - Unicode punctuation and whitespace (for emphasis flanking): `/[\p{P}\p{S}]/u` and
     `/[\p{Zs}\t\n\f\r]/u`, with an ASCII fast path.
   - Reference labels are matched after `trim`, collapsing whitespace runs to one space, then
     `.toLowerCase().toUpperCase()`.
   - Named entities go through one function, `decodeEntity(name): string | undefined`, in
     `src/v2/entities.ts`. For now it re-exports v1's `decodeNamedEntity` from
     `src/util/entities.ts`; a DOM-based version replaces it in browsers later. Nothing else
     from v1 may be imported.
8. **Link reference definitions.** Parse inline content as soon as a leaf block closes, using
   the definitions known so far. If a bracket lookup misses in a top-level block, remember
   that block's output index and its source range. In `finish`, if any definition was added
   after such a block, parse that source range again (the stack is empty then) and replace
   the block. First definition of a label wins.
9. **Tabs.** A tab advances to the next multiple of 4 columns for block structure only.
   Positions are not tracked, so when a tab is only partly consumed by indentation the
   remaining columns may be emitted as spaces.
10. **Safe output.** The `html` builder escapes `& < > "` in text and attribute values and
    percent-encodes URLs the way v1's `escapeHref` does. Links and images whose URL scheme is
    `javascript:`, `vbscript:`, `file:` or `data:` (other than `data:image/png|gif|jpeg|webp`)
    are rendered without the URL: the link as its children, the image as its alt text.
    The scheme check must ignore leading control characters and spaces, and tabs and newlines
    inside the scheme, and be case-insensitive.
11. **Never throw, never recurse on input depth, stay linear.** Deep nesting (100,000 `>` or
    `*a `) must not overflow the stack or go quadratic. Cap block nesting where cmark does.

## Size rules

- Public names are only `parse`, `render`, `html` and the `Builder` type.
- Prefer one regex over a hand-written scanner when it is shorter.
- No helper that is used once; no option objects; no error messages; no defensive checks for
  things the code itself guarantees.
- Repeat idioms exactly (gzip rewards repetition) rather than inventing variations.
- TypeScript `const enum` for block kinds (they inline to numbers).

## Files

- `src/v2/index.ts`: `parse`, `render`, and re-exports.
- `src/v2/block.ts`: the line machine and block rules.
- `src/v2/inline.ts`: the inline parser.
- `src/v2/html.ts`: the `html` builder, escaping, URL encoding and the scheme check.
- `src/v2/entities.ts`: `decodeEntity`.

## Reference

`src/` holds v1, a complete and conformant implementation with a different architecture
(classes, an AST, positions). Read it for the exact rules of any construct, especially
`src/block/parser.ts`, `src/inline/parser.ts`, `src/block/linkdef.ts` and
`src/render/html.ts`. Port the behaviour, not the structure.
