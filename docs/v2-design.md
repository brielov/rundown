# Rundown v2 core: design brief

The goal is the smallest and fastest CommonMark + GFM parser in JavaScript. Every rule here
exists for bytes (minified + gzipped) or speed. Follow them even where another style would
read more naturally.

## What v2 is

A parser that never builds a tree. It writes a flat **tape** of events, hands each top-level
block's events to a **sink** that turns them into output, and reuses the tape for the next
text. Nothing is allocated per node.

```ts
export function render(src: string): string;                      // HTML, the fast path
export function parse<T>(src: string, builder: Builder<T>): T[];  // custom output
export interface Builder<T> {
  /** `children` is null for void elements (hr, br, img, input). */
  element(tag: string, props: Record<string, string> | null, children: T[] | null): T;
  text(value: string): T;
}
```

Tags and props are HTML's: `p`, `h1`…`h6`, `blockquote`, `ul`, `ol` (`start` prop when not 1),
`li`, `pre` > `code` (`class: "language-x"`), `hr`, `em`, `strong`, `code`, `a` (`href`,
`title`), `img` (`src`, `alt`, `title`), `br`. A soft line break is the character `"\n"`
inside a text event.

`render` must equal v1's `toHtml(parse(src).tree)` byte for byte wherever the spec defines the
output (cmark's format, see "The HTML sink").

## Scope

All of CommonMark except raw HTML (HTML blocks and inline HTML): with no HTML rule, `<div>`
is literal text and is escaped. GFM's tables, strikethrough and task list items (see "GFM").
No positions, no options, no diagnostics, no footnotes, no alerts.

GFM's autolink literals (a bare `https://…`, `www.…` or e-mail address becoming a link) are
not in the core: they are an extension, `src/v2/autolink.ts`, that a user imports only if
they want it (see "Extensions"). The core must not pay for it, in bytes or in time.

Known, deliberate differences from v1 (the oracle reports them; they are not defects):
- Unicode punctuation for emphasis flanking is CommonMark 0.31.2's (categories P and S). v1
  follows GFM 0.29 (P only), so emphasis next to a symbol or emoji can differ.
- A lazy continuation line loses its leading spaces like any other paragraph line. v1 keeps
  them, as cmark does, which shows in three places: inside a code span that continues onto
  such a line, when such a line starts a link definition (cmark then sees none), and when
  such a line is the header row of a table (cmark counts an empty first cell, and the table
  does not open).
- With the autolink extension: an `@` written as `\@` or as an entity starts no e-mail
  literal (in v1 and cmark-gfm it does, by accident of how they find addresses).
- An empty list item followed by a line of only spaces and tabs ends there, as the spec says
  ("a list item can begin with at most one blank line"). v1 and cmark keep the item open when
  that line is indented as far as the item's content.
- A list item whose last child is a paragraph of only link definitions, after a blank line
  (`- a`, a blank line, `  [d]: /u`): the list is loose, as the spec reads and as
  commonmark.js, markdown-it and marked have it. v1 and cmark leave it tight.
- A list item that starts with a link definition, then a blank line and another block
  (`- [a]: u`, a blank line, `  b`): the list is loose, as commonmark.js, markdown-it and
  micromark have it. v1 leaves it tight.
- A list item that holds a thematic break, a blank line and then another block
  (`1. ---`, a blank line, `   a`): the list is loose, as the spec reads and as commonmark.js,
  markdown-it and marked have it. v1 leaves it tight.
- A line of three or more dashes after a paragraph of only link definitions is a thematic
  break, as markdown-it and micromark have it: no paragraph is left for it to underline. v1
  prints the dashes as text.
- Nested `<strong>` stays nested, as in CommonMark; cmark-gfm and v1 drop the inner tags.
- A link destination in angle brackets keeps the spaces and tabs at its ends
  (`[a](< u >)` links to `%20u%20`), as the spec's text and commonmark.js have it. cmark and
  v1 trim them.
- A numeric character reference from `&#128;` to `&#159;` decodes as HTML decodes it
  (windows-1252: `&#128;` is "€", `&#150;` is "–"), which is also what commonmark.js prints.
  v1 and cmark print the control character with that number. The browser build asks the DOM,
  and the server build must print the same as the browser build.
- A line of only vertical tabs or form feeds. cmark has it as a paragraph line with no
  content (an empty `<p></p>`, an empty table cell). v2 promises nothing about such a line,
  and the yardsticks leave those documents out.

## Yardsticks and limits

Never edit these scripts, `test/`, or anything in `src/` outside `src/v2/`.

- `bun scripts/v2-score.ts`: the spec examples. Target: every example of the `core` and `gfm`
  groups. With `--autolink` (the extension loaded) also every example of the `auto` group.
- `bun scripts/v2-oracle.ts --no-autolink`: the core alone against v1 on generated documents,
  plus pathological inputs. Without the flag the extension is loaded and v1 links literals
  too. Target in both modes: `mismatched 0, thrown 0, builder mismatched 0, bytes differ 0`
  and every pathological shape linear.
- `bun scripts/v2-combos.ts` (and with `--no-autolink`): every sequence of up to three lines
  from a vocabulary of block-level lines, every sequence of up to four inline pieces, and
  every short document whose references are defined after their use, and every sequence of
  up to four pieces between the parentheses of an inline link and after the colon of a link
  definition, against v1. Random
  documents rarely put two rare constructs next to each other; this does it for every pair
  and triple. Target on every output line: `mismatched 0, bytes differ 0, thrown 0`.
- `bun scripts/v2-stream.ts`: the stream against `render` after every piece of generated
  documents; then (`REFS`) of documents made of lines that define and use link references
  around every kind of block, and of fixed shapes fed at every piece size; plus timing.
  Target: `wrong 0, unstable 0, thrown 0`, `REFS … wrong 0` and every shape linear. It exits
  with 1 otherwise.
- `bun scripts/v2-directives.ts` (and with `--autolink`): the directive extension against v1
  (see "Directives"). Target: every line `mismatched 0, thrown 0`, every case, every shape
  linear.
- `bun scripts/v2-dom.ts`: the bundles that the size table measures (minified, the entity
  table swapped for the DOM decoder), run in headless Chromium, against the server build in
  Bun, byte for byte: every spec example, the corpus, every entity name in every place a
  reference can stand, names that are not entities, numeric references, and random documents
  that lean on Unicode. Once for the core alone and once with every extension loaded, where
  each document is also written to a stream. It is the only yardstick that runs the DOM
  decoder, and the only one on another engine. Target: three lines `wrong 0, thrown 0`. It
  needs a Chromium (`V2_BROWSER`, or one that Playwright installed) and more memory than the
  others: `scripts/cap.sh 150 4G bun scripts/v2-dom.ts`.
- `bun bench/v2/layers.ts` (add `--autolink` for the extension), `bun bench/v2/speed.ts` and
  `bun bench/v2/size.ts --check`: throughput and bundle size against the budgets. The size
  check also fails when the core's browser bundle is not smaller than every other library in
  the table in each of the three columns (minified, gzip, brotli): that is the claim, and
  gzip alone has hidden a loss on brotli once.

**Run every command through `scripts/cap.sh <seconds> <memory> <command…>`**, for example
`scripts/cap.sh 150 2G bun scripts/v2-oracle.ts --no-autolink`. It kills the command at the time
limit or the memory limit (exit 124 or 137). Half-written parser code loops and allocates
without bound; an uncapped run has taken the whole machine down once. No exceptions, including
one-off scripts and profiles.

## The tape

Three parallel module-level arrays and a count, reused for every text (reset the count, never
reallocate or shrink the arrays):

```ts
const enum E { TEXT, OPEN, CLOSE, VOID, NONE, INL }
tk[i]  // kind
ta[i]  // TEXT: the raw string (not escaped). OPEN, CLOSE, VOID: the tag name. INL: the text
tp[i]  // OPEN, VOID: props object, or null. INL: whether a line may end with a space.
       // TEXT: what is known of its HTML. 1: the text is its own HTML. A string: that is its
       // HTML (the scanner made it). false: a decoded entity. null: not known, the sink escapes.
```

- Events are appended in document order. An element is `OPEN … CLOSE`; `hr`, `br`, `img` are
  `VOID`.
- An event can be **patched in place** after it was written: set its kind to `NONE` to remove
  it, or fill a slot that was reserved as `NONE`. This replaces every "wrap these children"
  and "splice this list" operation: there are no child arrays, no linked lists and no wrapper
  objects anywhere in the parser.
- **Two phases on one tape.** The block phase runs over the whole text and writes only block
  events: where a leaf block has inline content (a paragraph, a heading, a table cell, the
  label of a leaf directive) it writes one `INL` event that holds the text. When a top-level
  block closes, `addT` notes five numbers for it in `marks`: where its events end on the
  tape, its source range, the number of definitions known then, and `ls`. After the last
  line, `blocks` calls the sink once per top-level block, with `st.base` and `st.end` set to
  that block's events. A sink that reaches an `INL` event calls `inline` for its text, which
  writes the inline events after the end of the tape; the sink reads those, then calls
  `rewind` and goes on with the block's own events. Every link definition is known before
  any inline content is parsed, so nothing is parsed twice. (Before, inline content was
  parsed as each block closed and a block that used a reference defined further down was
  parsed again at the end: 10% of the benchmark documents' text, 13 to 30% of files that
  keep their definitions at the bottom.)
- After a block is output, `blocks` sets its `ta` and `tp` slots to 0, so the tape does not
  keep the texts of an earlier, longer document alive.
- The tape lives in `inline.ts` (the hot writer assigns the module-level variables directly).
  `block.ts` writes its few events per block through an exported `emit(kind, a, props)` and may
  patch `tk[i]` directly.

## Architecture rules

1. **No classes, no `this`, no node objects.** State lives in module-level `let` variables
   and module-level arrays (they minify to one letter; `this.offset` never does). Functions
   are plain module-level functions.
2. **Only open blocks exist.** The block state is a stack of the currently open blocks, kept
   as parallel module-level arrays indexed by depth. Opening a container emits its `OPEN`
   (`blockquote`, `ul`/`ol`, `li`) at once; closing emits its `CLOSE`. A leaf emits its events
   when it closes. A count of children per depth replaces any "has children" test.
   - **Tight lists.** A paragraph directly inside a list item emits `OPEN p … CLOSE p` like any
     other and records the two tape indices with its list. When the list closes and is tight,
     set those events to `NONE`. Track looseness incrementally while lines arrive (a blank line
     between items, or between two block children of an item, makes the list loose).
3. **One line at a time.** The block machine has one entry point that takes the start and end
   offsets of one line, and a `finish` step that closes every open block. Streaming will call
   the same entry point later, so nothing may assume the whole source is present.
   - Normalize once, before parsing, and only when needed: if the source contains `\r`,
     replace `\r\n?` with `\n`; if it contains U+0000, replace it with U+FFFD. Everything
     after that assumes `\n` line endings and no NUL. Find lines with `indexOf("\n")`.
4. **Do not copy text that is already contiguous in the source.**
   - A paragraph whose lines need no stripping (no indentation, no container prefix on its
     continuation lines) is one `slice` of the source from its first character to the end of
     its last line. Keep start and end offsets while that holds, and fall back to collecting
     pieces only when a line needs stripping.
   - The same for a fenced code block whose content lines need no indentation removed.
   - Never push one string per line when a range will do.
5. **Character codes decide, regexes verify.** Pick the candidate rule from the first
   non-space character code with a `switch` or a `Uint8Array` lookup table, never a regex on
   a one-character string. Verify multi-character syntax with a sticky regex: set
   `re.lastIndex = pos`, call `re.test(src)`, read `re.lastIndex`. Use `exec` only when
   capture groups are really needed. Never `slice` the rest of the source to match against it.
6. **Scanning inline text.** Find the next special character with one global regex with a
   character class and `lastIndex` (measured 3–5× faster than a `charCodeAt` loop).
   - Content with no special character at all is one `TEXT` event.
   - `\n` is special only in content that has a space or tab before a line ending (test once
     per call); otherwise a soft break is just a character of the surrounding text and the
     text is not split at lines.
   - A backslash escape emits nothing itself: flush the text before the backslash and start
     the next text slice at the escaped character.
   - Text between specials is `emit(TEXT, src.slice(a, b))` straight onto the tape. Do not
     merge adjacent text events and do not wrap text in objects.
   - **Escape while scanning.** `>` and `"` are in the class, and `&` and `<` are there for
     entities and autolinks, so the scan already stops at every character that HTML escapes.
     When one of them is literal it stays in the pending text, and its HTML is appended to a
     module-level string: the pending text's HTML so far (`acc`, which covers the source up
     to the offset `al`). `flush` puts `acc` plus the rest of the slice in the event's `tp`;
     a pending text that met none of the four gets `1`. The HTML sink then writes a text
     without scanning it a second time (that second scan was 13% of a text dense with these
     characters on V8, 27% on JSC). `inline` empties `acc` when it starts: a rule that threw
     (a directive handler is user code) must not leave half a text behind.
7. **Emphasis on the tape.** A delimiter run of `n` characters reserves `n` slots (`NONE`) and
   is recorded in parallel module-level delimiter arrays (tape index, character, remaining
   count, original count, can open, can close, closes written, opens written, previous active
   delimiter). Matching follows the CommonMark delimiter-stack algorithm (keep the current
   `openers bottom` buckets: character × length mod 3 × can open; rule of 3 on original
   lengths). A match writes into the reserved slots and moves nothing:
   - the closer's `CLOSE em|strong` goes into its next free slot from the left;
   - the opener's `OPEN em|strong` goes into its next free slot from the right;
   - when inline parsing ends (or a link closes over them), each run with characters left
     writes them as one `TEXT` into the slot after its closes (it is always free).
   - cmark-gfm renders a `strong` directly inside a `strong` without its own tags. If more
     than one `strong` was matched, make one pass over the block's inline events with a small
     stack of open tags and set such inner pairs to `NONE`.
8. **Links and images on the tape.** `[` and `![` reserve one slot and push a bracket record
   (tape index, source offset, active, image, delimiter count at that point).
   - A link: run emphasis for the delimiters above the bracket, write `OPEN a` with its props
     into the bracket's slot, append `CLOSE a`, deactivate earlier `[` brackets.
   - An image: run emphasis the same way, collect the alt text from the events after the
     slot (`TEXT` values, and the `alt` of nested images), cut the tape back to the slot and
     write `VOID img` there. No re-parsing, so nested images stay linear.
   - A bracket that does not become a link gets `TEXT "["` or `TEXT "!["` in its slot.
9. **No data tables.**
   - Unicode punctuation and whitespace (for emphasis flanking): `/[\p{P}\p{S}]/u` and
     `/[\p{Zs}\t\n\f\r]/u`, with an ASCII fast path.
   - Reference labels are matched after `trim`, collapsing whitespace runs to one space, then
     `.toLowerCase().toUpperCase()`.
   - Character references, named and numeric, go through one function,
     `decodeEntity(name): string | undefined`, which gets what stands between `&` and `;`.
     `src/v2/entities.ts` (servers) looks a name up in v1's table (`decodeNamedEntity` from
     `src/util/entities.ts`) and computes a number itself; `src/v2/entities.dom.ts`
     (browsers) gives both to the DOM, which is why the browser build holds no table. The two
     must print the same for every reference (`scripts/v2-dom.ts` checks it). Nothing else
     from v1 may be imported.
10. **Link reference definitions.** They are collected by the block phase, which runs over
    the whole text before any inline content is parsed (see "The tape"): a lookup sees every
    definition, wherever it stands. First definition of a label wins. A lookup that fails
    sets `st.miss` to 0; only the stream reads it.
11. **Tabs.** A tab advances to the next multiple of 4 columns for block structure only.
    Positions are not tracked, so when a tab is only partly consumed by indentation the
    remaining columns are emitted as spaces.
12. **Never throw, never recurse on input depth, stay linear in time and memory.** Mirror
    cmark-gfm's limits (DECISIONS.md, P2): at most 100 container starts on one line, link
    labels at most 1000 characters, link destinations at most 32 nested parentheses, code
    fence length counted up to 255, ordered list numbers at most 9 digits.
    - A thematic break is decided by one scan of the rest of the line, which remembers where
      a run of rule characters, spaces and tabs ended when it was not one. No position inside
      that run is scanned again, or `- - - … x` would cost one scan per list marker.

## GFM

On by default, with no switch. Each feature must cost nothing on documents that do not use it:
decide from a character code before running any regex.

- **Tables.** Read v1 (`src/block/parser.ts`, `src/render/html.ts`) for the exact rules: what
  counts as a delimiter row, that the header is the last line of the open paragraph and must
  have the same number of cells, how cells are split on `|` (with `\|` giving a literal pipe,
  also inside code spans), and what ends a table. Check for a delimiter row only when a
  paragraph is open and the line's first non-space character is `|`, `-` or `:`.
  A table is a block kind of its own: it keeps the column alignments and emits every row as
  soon as its line arrives (`OPEN tr`, then per cell `OPEN th|td` with an `align` prop when
  the column has one, the cell's inline content, `CLOSE`). `tbody` opens with the first body
  row. Layout in the HTML sink, as cmark-gfm: `table`, `thead`, `tbody` and `tr` take a
  newline after their open and after their close tag; `th` and `td` after their close tag.
- **Strikethrough.** `~` runs go through the same delimiter machinery as `*` and `_`: a run of
  one or two tildes can open or close under the flanking rules of `*`; opener and closer must
  have the same length; a run of three or more is literal text. The element is `del`.
- **Task list items.** A list item whose first paragraph starts with `[ ]`, `[x]` or `[X]`
  followed by a space or tab emits `VOID input` with props `type: "checkbox"`, then
  `checked: ""` when checked, then `disabled: ""`, then a text event with one space, then the
  rest of the paragraph. The HTML is `<input type="checkbox" checked="" disabled="" /> text`.
  Read v1 for exactly where the marker is recognised.

## Extensions

An extension is a module that adds inline rules to the core by calling `use` when it is
imported. The core knows nothing about any extension, and a build that imports none must not
contain or run any of their code: the special-character regexes are the core's own until
`use` rebuilds them, and the scan reaches the extension branch only for a character that an
extension added.

In `src/v2/inline.ts`:

- `use(pattern, rule, done?)`. `pattern` is regex source. A single character is added to the
  class of the special-character regexes; a longer pattern is added to them as an alternative
  before the class (`pattern|[…]`), so it may start with a character of the class and still
  be tried first. Both regexes (with and without `\n`) are rebuilt. `rule` is stored under
  the character code of the pattern's last character, which must not be one of the core's own
  special characters. Prefer one character: a class alone is what the regex engines scan
  fastest (on V8 one alternative with a lookahead cost 12% of a whole parse).
- When the scan matches, it reads the character at `lastIndex - 1` as today. A character the
  core does not handle goes to its rule: `rule(s, i, last)`, with `i` the index of that
  character and `last` the start of the pending text. The rule returns 0 when the match is
  literal text (the scan goes on, the characters stay in the pending text), or it flushes the
  pending text up to where its construct starts, emits its events, and returns the offset to
  continue from. The core then sets `last` and `lastIndex` to that offset.
- `done(base)`, if given, is called at the end of every `inline` call that ran the scan, after
  emphasis and brackets are final, with the tape index where that call's events start.
- Exported for rules: `flush`, `emit`, `put`, the tape arrays, `tn`, `nb` (open brackets, a
  live binding) and `rewind(n)` (truncates the tape to `n`: the block layer calls it with 0
  before a parse, a sink with where an inline text's events started once it has read them).
  A block hook that has inline content writes `emit(E.INL, text, false)`; it must not call
  `inline` itself, which belongs to the second phase.

`src/v2/autolink.ts` is the first extension: GFM autolink literals with cmark-gfm's exact
rules for where a literal may start, what a valid domain is and which trailing characters are
cut off (v1's `src/gfm/autolink.ts` has all of them). It registers three patterns:

- `:\/\/` (rule under `/`): look back over letters in the pending text for `http`, `https`
  or `ftp`; then the domain, then everything up to whitespace or `<`, then the trailing cut.
- `www\.` (rule under `.`): only at the start of the text or after whitespace, `*`, `_`, `~`
  or `(`; the domain needs a period; then as above, with `http://` added to the `href`.
- `@`: only remembers that a candidate was seen (the character before it can be part of an
  address and the one after it can start a domain). The addresses are found in `done`, because
  cmark-gfm finds them in the finished text: text events that touch are read as one text, text
  inside a link or a code span is skipped, and the tape from `base` is rewritten only when an
  address is found.

No literal starts inside an open bracket (`nb`), as in cmark-gfm. Whitespace is cmark's
`isspace`: space, tab, newline, vertical tab, form feed, carriage return.

### The block hook

In `src/v2/block.ts`, `useBlock(ch, start)` registers a block start for lines whose first
character, after at most three columns of indentation, is `ch` (it also marks `ch` in `LEAD`).
At a place where a block may start, after the core's own block starts were tried and failed,
the core calls `start(s, pos, end, depth)`: `s[pos]` is that character, `end` the end of
the line and `depth` the number of open containers the line is inside. It returns nothing
when the line starts no block of the extension, or an array `[open, shut, close]`:

- A leaf block (`shut` left out): the core closes what the line interrupts (an open paragraph
  too), calls `open()`, which emits all the events of the block, and the block ends with
  this line (at top level its range ends at `end`, as for an ATX heading). The core starts
  it the way it starts an ATX heading and a thematic break, with one helper, which also
  notes that a list is loose when the block follows a blank line inside an item.
- A container (`shut` given): the core closes what the line interrupts, pushes a container
  and calls `open()`, which emits the container's OPEN event. Every later line that reaches
  the container (the containers around it continue) is first given to `shut(s, pos, end)`,
  with `pos` after what the outer containers consumed. True means the line closes this
  container with everything open inside it, and is consumed (at top level the block's range
  ends at this line's `end`, as for a closing code fence). Otherwise the line is content: the
  container asks for no marker and no indentation. When the container closes, by `shut` or
  because a container around it or the text ends, the core calls `close()`, which emits the
  CLOSE event.

Both sinks take any tag name: the HTML sink writes an element it has no layout for as an
inline element (`<tag attrs>` … `</tag>`, no line breaks of its own).

## Directives

`src/v2/directives.ts`: generic directives (`:name`, `::name`, `:::name`) as an extension.
Nothing in the core imports it.

    directive(name, handler)

Only registered names are directives. `:x`, `::x` and `:::x` with any other name are ordinary
text, so `10:30`, `:smile:` or `note: this` is never touched unless the page registered that
name. The name `*` registers a handler for every name that has none of its own.

    handler(attrs, label, kind, name)  →  [tag, props, void] | nothing

`attrs` is the object of the attributes; `label` is the source text between the brackets, or
undefined; `kind` is 1 for a text directive, 2 for a leaf, 3 for a container. The handler
returns the element the directive becomes: a tag name, its props (strings by name; null or
left out for none) and, for a text or leaf directive that is a void element (`img`, `hr`),
true as the third item: the element then has no children and no end tag, and the label only
goes to the handler. The same element reaches every sink: the HTML sink writes
`<tag props>…</tag>`, a builder gets `element(tag, props, children)`. When the handler
returns nothing the directive is ordinary text, as if the name was not registered. Handlers
run while parsing, and a stream parses its open block again with every piece: they must be
cheap and have no effects. The parser's state is module-wide, so a handler or a stream's
sink that calls `render`, `parse` or a stream's `write` gets an error ("nested parse"). The
callbacks of a `parse` builder run after the parse and may call anything. What a handler returns is trusted: the HTML sink escapes prop
values but checks neither the URLs in them nor the names. `attrs` and `label` are the
document's, so a handler for text that is not trusted picks the attributes it knows and
does not pass `attrs` on as props (`{onclick=…}` would become an attribute). The HTML sink
treats an `a` and a void `img` from a handler as its own: an unsafe `href` drops the link's
tags and an unsafe `src` leaves the alt text (so `safe` takes a missing URL as safe).

The children of the element:
- text directive: the label as plain text, with backslash escapes and character references
  decoded (`unesc`); none without a label. (v1 parsed this label as inline content; v2 does not:
  the inline parser cannot be entered twice.)
- leaf directive: the label parsed as inline content.
- container directive: the blocks up to its closing fence. Its label only goes to the handler.

**Syntax.**
- Name: a letter, then letters, digits, `-` and `_`, as long as possible, not ending in `-`
  or `_` (then there is no directive). ASCII only.
- Label: `[` … `]` right after the name. Brackets inside it balance, at most three levels
  inside the label's own (v1 allowed 32); a backslash takes the next character with it. A
  text directive's label may span lines. Brackets that do not balance are no label: a text
  directive then ends before the `[`, and a leaf or container line is no directive.
- Attributes: `{` … `}` right after the label (or the name): any number of items, with
  optional spaces, tabs and line endings before each item and before the `}`.
  - `#x` is the key `id` and `.x` the key `class`, with the value `x`: one or more characters
    other than space, tab, line ending and ``"'<=>`}#.``.
  - `key`, `key=value`, `key="value"`, `key='value'`. A key is a letter, digit, `_` or `-`,
    then any of those and `:` and `.` (ASCII only), as long as possible. Spaces, tabs and line
    endings may surround the `=`. An unquoted value is one or more characters other than
    space, tab, line ending and ``"'<=>`}``, as long as possible; a quoted value is anything
    up to the same quote, and must be followed by a space, tab, line ending or the `}`. A
    key without a value has the value `""`.
  - A second `class`, from `.x` or from `class=…`, is added to the first after one space. Any
    other key set twice keeps the last value (and its first position among the keys).
  - In a value, character references are decoded (`&amp;`, `&#35;`; with the `;`); a
    backslash is an ordinary character.
  - Braces that do not hold such a list are not attributes: a text directive then ends
    before the `{`, and a leaf or container line is no directive.
  - The attributes object has no prototype, so a key like `__proto__` is an ordinary key.

  The grammar as regex source (checked against v1's scanner on every list of up to five
  pieces from sixteen, 1.0 million lists, and every label of up to seven pieces from
  seven; no difference). Every token is followed by a lookahead that forbids a shorter
  match, so a list that fails is given up in linear time:

      V    = [^ \t\n"'<=>\x60}                      (a value character class, left open)
      ITEM = [#.](V#.]+)(?!V#.])
             |([\w-][\w:.-]*)(?![\w:.-])
              (?:[ \t\n]*=[ \t\n]*(?:"([^"]*)"(?=[ \t\n}])|'([^']*)'(?=[ \t\n}])|(V]+)(?!V])))?
      ATT  = \{(?:[ \t\n]*(?:ITEM))*[ \t\n]*\}
      LAB  = lab(3), with lab(d) = \[(?:[^\\[\]]|\\[^]|lab(d-1))*\] and no nested
             alternative in lab(0)
      NAME = ([A-Za-z][\w-]*)(?![\w-])(?<![-_])
- Text directive: `:name`, an optional label, optional attributes, anywhere in inline
  content. The `:` must not come right after a letter, a digit or another `:`, and the
  character after the name must not be `:` (so `a:b`, `::b` in a paragraph and `:b:` are
  text).
- Leaf directive: a line of at most three spaces of indentation, `::` (exactly two), the
  name, an optional label, optional attributes, then only spaces and tabs.
- Container directive: a line of at most three spaces of indentation, three or more colons,
  the name, an optional label, optional attributes, then only spaces and tabs. It is closed
  by a line of at most three spaces of indentation, at least as many colons, then only
  spaces and tabs. A fence line inside a code block or anything else in the container
  closes it too: to nest containers, give the outer one more colons. A container does not
  open more than 16 containers deep (`depth` of the block hook, which counts every open
  block quote, list, list item and directive around it): the line is then ordinary text.
  That bounds the work per line, and needs no state in the extension.
- Leaf and container lines can interrupt a paragraph.
- Tight and loose lists follow the list rules alone: a blank line between two blocks directly
  in an item, or between two items, makes the list loose; a blank line inside a container
  does not. (v1 makes every list loose that has a container directive in an item.)

**Known differences from v1 and micromark**, all deliberate:
- A lazy continuation line continues a paragraph through a directive container as through
  any other container (`> :::note`, `> a`, then `b`: the paragraph is `a b`). v1 ends the
  container there.
- The content of a container is not shifted: v1 takes the indentation of an indented opening
  line (`  :::note`) off every content line, v2 leaves the lines as they are (so `    a`
  under it is indented code).
- A `:` after an escaped colon starts no directive (`\::a`); v1 starts one there.
- A text directive's label is plain text; brackets nest three levels, not 32; names and
  attribute keys are ASCII; a character reference in an attribute value needs its `;`.
- The element of a leaf or container directive is written without a line break before it, so
  after the text of a tight item it follows the text directly (`<li>a<aside>`; cmark puts a
  line break before a block there).

**How.** The text directive is an inline rule on one character: `use(":", rule)`. Every colon
of the text comes to the rule, which turns down the ones that start no directive (a letter,
digit or colon before it, or no name after it). The autolink extension's `://` is an
alternative, and alternatives are tried before the class, so it is not shadowed. Leaf and
container directives are one block hook, `useBlock(":", start)`. One sticky regex reads
name, label and attributes for all three.

`scripts/v2-directives.ts` is the yardstick: v1 (which follows micromark-extension-directive)
on every short sequence from a vocabulary of directive lines and pieces, for the part of the
syntax the two share, and a table of cases for what is v2's own (registered names only,
handlers that decline, `*`).

## Streaming

`src/v2/stream.ts` renders a text that arrives in pieces (the output of a language model).
Nothing in the core imports it. It exports one function:

    stream(sink = toHtml)  →  { blocks, write(piece) }

`blocks` is an array with the sink's result for every top-level block so far (with `toHtml`,
one HTML string per block). `write` takes the next piece of text, brings `blocks` up to date
in place, and returns the index of the first block whose value is not `===` the value it had
before the call (`blocks.length` when nothing changed). A consumer updates only from there.

**The invariant.** After every `write`, `blocks.join("")` is exactly `render` of all the text
written so far. (One exception: a `"\r"` at the very end of the text so far is held back
until the next piece, because it may be the first half of a `"\r\n"`.) `scripts/v2-stream.ts`
checks this after every piece of thousands of documents, and that it holds is the whole
specification of this module.

**Blocks and their source ranges.** A block here is what one call of the sink turns into
output: one top-level block, or a paragraph together with the table that took the
paragraph's last line as its header (the two cannot be told apart from the header line
alone, so they are output together, by one sink call). The range of a block is
`[start, end)`: `start` is the start of its first line and `end` the line ending (or end of
text) after its last line. Two properties hold for every block; the stream depends on them:
1. Parsing `text.slice(start, end + 1)` alone (the block's lines with the last line's
   ending), with the same definitions, gives that block and nothing else. The line ending
   matters when the block's last line is a blank line of its own: a code block that the end
   of a list item or a quote closes keeps the blank lines before that end, and a text that
   stops at `end` has lost the last of them.
2. Parsing the text from `end` on gives the blocks that follow it and nothing else.

So `end` is the end of the line that closed the block when that line belongs to it (an ATX
heading, a thematic break, the underline of a setext heading, the closing fence of a code
block), and the end of the line before in every other case.

**How.** A block is *final* once a complete line (one whose line ending is in the text so
far) has closed it: no later text can change it, except through link reference definitions
(below). The stream keeps the text that is not final yet, the *pending text*, and with every
piece parses only that text again:

1. Append the piece to the pending text, with line endings normalized (`\r\n` and `\r`
   become `\n`, a trailing `\r` is held back), so that offsets in the pending text are the
   offsets the block layer reports.
2. Parse the pending text with `blocks`, with a sink that notes for each block what `blocks`
   passes it: its range, the number of definitions known when the block closed, and `ls` at
   that moment (to know whether a complete line closed it: `ls` is not past the last `"\n"`
   of the pending text); and, after the real sink has run, whether a lookup failed
   (`st.miss`).
3. The results replace the blocks after the final ones. Then every block of this parse up to
   the last one that a complete line closed becomes final, and the pending text is cut at
   that block's `end`. The pending text keeps the `"\n"` at `end`: an empty first line
   changes nothing, and the core then never mistakes the first character of pending text for
   the byte order mark it skips at the start of a document.
4. Definitions belong to the stream. `st.refs` is one map for the whole module, and a page
   renders other texts between two pieces of a stream (another stream, a `render` call). So
   every stream has its own map; `write` puts it in `st.refs` for the time of its parses and
   puts the previous one back before it returns. `blocks` clears `st.refs` when it starts:
   the stream's map has a `clear` that does nothing, so the core needs no option for this.
   Definitions found in pending text are forgotten before the next parse (the pending text
   is parsed again, and an unfinished definition would otherwise stick): the map keeps
   insertion order and the definitions of final text were inserted first, so delete every
   entry after the number that was known when the last final block was output.
5. References defined later. What `render` gives for a block is always that block parsed
   with every definition of the whole text, and within one parse `blocks` does exactly that
   for the pending text. A final block can still change in two cases, and in both it keeps
   its source (with a `"\n"` in front, again for the byte order mark, and with the line
   ending at `end`, see property 1) and is parsed again,
   alone, whenever the pending text had definitions in this parse or in the one before:
   a lookup of it failed (a later definition can make it succeed); or definitions stood
   after it when it became final (fewer were known when it closed than at the end of the
   parse), because it may have used one that was still arriving: `[x]: /la` when the text
   goes on to say `/late`, or a line that turns out to be no definition at all. A final
   block with neither never changes: the first definition of a label wins, and every
   definition it could see was in final text.

The cost of a `write` is the size of the pending text (the open block), not of the document.
One very long open block (a 2,000-line code block) is parsed again with every piece; that is
accepted. Link definitions are output as no block, so text that is only definitions stays
pending until a block after it is final: a list of thousands of definitions with nothing
after it is parsed again with every piece.

**What the core provides for it** (`src/v2/block.ts`, a few bytes, no option):
- `sinkFn(start, end, size, closed)` is called with the range of the block it is called for,
  the number of definitions known when the block closed, and the start of the line that
  closed it (past the end of the text when the end of the text did).
- `st.miss` is -1 when a sink call starts and 0 once a lookup has failed in it.
- The ranges are exact, as defined above.

## The HTML sink

`render` uses a sink that reads one block's events (`st.base` to `st.end`) and appends to one
string. No arrays, no per-element function calls. At an `INL` event it has `inline` write the
text's events after the end of the tape, jumps there, and comes back when it has read them:
one loop, no recursion, so the "ends with a newline" boolean and the dropped-link bits stay
local variables. It writes cmark's layout:

- Before the open tag of `p`, `h1`…`h6`, `blockquote`, `ul`, `ol`, `li`, `pre` and before
  `hr`: a newline if the output so far does not end with one (track that in a boolean; never
  read the last character of the output string).
- `<blockquote>`, `<ul>` and `<ol>` are followed by a newline. `</blockquote>` is preceded by
  a newline under the same "unless already there" rule.
- The close tag of every block element, and `<hr />`, are followed by a newline. `<br />` too.
- So a tight item is `<li>text</li>`, a loose one `<li>\n<p>text</p>\n</li>`.
- Open and close strings for tags without props are made the first time a tag name is seen
  and kept in a `Map` (so any tag name works, `constructor` too; a tag with no layout entry
  is inline); do not concatenate `"<" + tag + ">"` per event.
- **Escaping.** A `TEXT` event says what is known of its HTML (see the tape): inline text
  comes with it, and only what the scanner did not read is escaped here (code, attribute
  values, decoded entities, autolink text, a spilled delimiter or bracket). For that, `esc`
  is a `test` and, when something matches, one `replace` with a callback: the smallest form.
  While inline text went through `esc`, a loop over the matches was faster and worth its
  bytes; for what is left it is not (see the performance log). Chained `replaceAll` calls
  measured slower both times.
- **Safe output.** URLs are percent-encoded the way v1's `escapeHref` does. A link or image
  whose URL scheme is `javascript:`, `vbscript:`, `file:` or `data:` (other than
  `data:image/png|gif|jpeg|webp`) is rendered without the URL: the link as its content, the
  image as its alt text. The check ignores leading control characters and spaces, and tabs
  and newlines inside the scheme, and is case-insensitive. Decide with one cheap test first,
  so ordinary `http` and relative URLs pay almost nothing. The percent-encoding too: `test`
  first, `replace` only when something needs escaping (on V8 a global `replace` with a
  callback leaves the compiled-regex path even when it finds nothing).

## The builder sink

`parse(src, builder)` uses a second sink: one pass over a block's events with a stack of
child arrays, calling `builder.element` at each `CLOSE` and `VOID`, merging adjacent `TEXT`
events into one `builder.text` call. At an `INL` event it walks the text's events with the
same stack and the same pending text, so a text before the `INL` (the space after a task
box) still merges with what follows. It is not imported by `render`, so it costs nothing
there.

## Size rules

- Public names are only `parse`, `render` and the `Builder` type. (`use` and the tape are for
  rundown's own extension modules; they are not public yet.)
- Prefer one regex over a hand-written scanner when it is shorter.
- No helper that is used once; no option objects; no error messages; no defensive checks for
  things the code itself guarantees.
- Repeat idioms exactly (gzip rewards repetition) rather than inventing variations.
- TypeScript `const enum` for block and event kinds (they inline to numbers).
- Comments: one line per non-obvious rule, nothing else.

## Files

- `src/v2/index.ts`: `parse`, `render`, the `Builder` type.
- `src/v2/block.ts`: the line machine and block rules.
- `src/v2/inline.ts`: the tape and the inline parser.
- `src/v2/html.ts`: the HTML sink, escaping, URL encoding and the scheme check.
- `src/v2/build.ts`: the builder sink.
- `src/v2/autolink.ts`: the autolink-literal extension. Nothing in the core imports it.
- `src/v2/stream.ts`: incremental rendering. Nothing in the core imports it.
- `src/v2/directives.ts`: generic directives. Nothing in the core imports it.
- `src/v2/entities.ts`, `src/v2/entities.dom.ts`: `decodeEntity`.

## Reference

`src/` holds v1, a complete and conformant implementation with a different architecture
(classes, an AST, positions). Read it for the exact rules of any construct, especially
`src/block/parser.ts`, `src/inline/parser.ts`, `src/block/linkdef.ts` and
`src/render/html.ts`. Port the behaviour, not the structure.
