# Decisions

How ambiguity is resolved, highest authority first:
1. the project brief;
2. GFM `spec.txt`;
3. cmark-gfm `extensions.txt`;
4. micromark-extension-directive (what parses, not AST shape);
5. github.com rendering;
6. judgment.

Each entry names the level that decided it. Level-1 entries come from the brief or from questions answered by the project owner.

## Directives

### D1. A text directive can't start right after a letter or digit (level 1)
- Under micromark-extension-directive 4.0.0, only a preceding `:` blocks a text directive, and names may start with any non-punctuation, non-whitespace character. That turns spec.txt example 617, `<m:abc>`, into `&lt;m<span …>&gt;` instead of `<p>&lt;m:abc&gt;</p>`.
- The project owner chose this rule: by default (`textDirectives: "strict"`), `:` can't open a text directive when the previous character is a Unicode letter or number (L*, N*).

| Input | Default | `textDirectives: "reference"` (exact micromark) |
|---|---|---|
| `<m:abc>` | `&lt;m:abc&gt;` | `&lt;m` + directive `abc` + `&gt;` |
| `10:30` | literal | `10` + directive `30` |
| `see :abbr[HTML]` | directive | directive |
| `(:icon)` | directive | directive |

- No other spec.txt or extensions.txt example has a directive-like colon outside HTML, autolinks or link destinations. This was checked by scanning all 702 examples.

### D2. Directive names (level 4)
Names follow micromark-util-character's `unicodePunctuation`, which covers ASCII punctuation, P* and S*:
- The first character must not be punctuation, whitespace or a line ending. Digits are allowed: `::1d` is a leaf directive.
- Later characters may be anything except whitespace and punctuation, with `-` and `_` allowed.
- A name may not end in `-` or `_`.

### D3. `:name:` is not a directive (levels 1 and 4)
- A text directive name directly followed by `:` is rejected. This matches micromark's `afterName` check, so `:smile:` stays literal text by default.

## Emoji

### E1. The emoji option takes the table, not `true` (level 6, flagged for review)
- The brief asks for both `emoji: true` and a shortcode table in a separate, tree-shakeable module. A parser that maps `true` to a statically imported table always bundles the table, so the two requirements can't both hold.
- The option is therefore `emoji?: false | EmojiTable`:

```ts
import { gemoji } from "markdown-parser/emoji";
parse(":smile:", { emoji: gemoji }); // emoji node, value "😄"
parse(":smile:");                    // text ":smile:"
```

## HTML output

### H1. Nested `strong` renders as one `<strong>` (level 2)
- spec.txt (cmark-gfm) expects `****foo****` → `<p><strong>foo</strong></p>`.
- The AST keeps both `strong` nodes, as the delimiter algorithm produces them. `toHtml` renders a `strong` whose parent is a `strong` without tags, like cmark-gfm's HTML renderer.

### H2. Task list markup (level 2 over 3)
- spec.txt writes `<input disabled="" type="checkbox">`, and extensions.txt writes `<input type="checkbox" disabled="" />`. They're equal after normalization, which sorts attributes and drops `/`.
- We emit cmark-gfm's actual output: `<input type="checkbox" disabled="" /> `, followed by a space and then the item content.

### H3. Alerts (levels 5 and 6)
- GitHub's structure, minus `dir="auto"`:

```html
<div class="markdown-alert markdown-alert-note">
<p class="markdown-alert-title">Note</p>
<p>…</p>
</div>
```

- GitHub also puts an Octicon `<svg>` in the title. We leave it out by default, so the output stays small and asset-free; an option to add icons comes with phase 5.

### H4. URLs aren't sanitized by default (level 2)
- spec.txt expects raw HTML and every URL passed through. That matches cmark-gfm's `--unsafe` mode, which its spec runner uses. cmark's `scan_dangerous_url` filtering would break spec examples.
- `toHtml` therefore renders like `--unsafe`, plus the GFM tagfilter, which is on by default. A safe mode can be added as an option later.

## AST

### A1. Shapes (level 1; reviewed and approved with changes after phase 1)
- **Field order.** Every node has `type, start, end`, then its own fields, then `children` if it has any. One factory per type in `src/ast.ts` builds it. `test/invariants.test.ts` snapshots the key order and checks that every node in every spec example matches it.
- **No optional fields.** Absent strings are `""` (`title`, `info`). `null` is used only where it carries meaning:
  - `list.startNumber` is `null` for bullet lists. The field is still always present, and `start` is the offset.
  - `link.label` / `image.label` is `null` for non-reference links.
- **Directive children.** `textDirective` and `leafDirective` always have `children: []`; their content is `label`. That keeps the field set identical across the three directive types.
- **Directive data.** Directive types are generic over their data: `TextDirective<Data = unknown>`, `LeafDirective<Data>`, `ContainerDirective<Data>`, `DirectiveNode<Data>`.
  - `data` is `null` until the post-parse directive registry fills it.
  - Render callbacks of registered directives receive `data` typed from their attribute schema.
- **Annotating other nodes.** Nodes other than directives have no `data` field. Use a `WeakMap<Node, T>` or compute the value from `ctx` in a render callback; never add fields to nodes, because that changes their shape.
- **Extension node types.** These come from declaration merging into `BlockNodeMap` / `InlineNodeMap`. Augmentations are global to the program: once any module augments a map, every `Inline`/`Block` in the program includes the new type.

### A2. References resolve at parse time (level 1)
- `link` and `image` carry the final `url` and `title`. `kind` records the syntax used: `inline`, `full`, `collapsed`, `shortcut`, `autolink` or `literal`.
- For `full`/`collapsed`/`shortcut`, `label` is the normalized label of the definition used; otherwise it is `null`. The label keeps future serialization and definition lookups possible.
- `definition` nodes stay in the tree where they were written, duplicates included, and `toHtml` renders them as nothing. In `root.definitions`, the first definition of a label in document order wins.

### A3. `code.value` and `htmlBlock.value` end each line with a newline (level 2)
Values keep cmark's content model: every line ends with `\n`. This keeps distinct inputs distinct:
- an empty fenced block has value `""`;
- a fenced block holding one empty line has value `"\n"`;
- `    code` has value `"code\n"`.

The HTML output relies on this, and it matches spec.txt exactly.

## Parsing

### P1. Escapes and entities are decoded in one pass (level 2)
- Destinations, titles and info strings decode backslash escapes and character references left to right in a single pass, so an escaped `&` never starts a reference: `\&amp;` decodes to the literal text `&amp;`.
- That's how the spec words it: "backslash escapes work in … link URLs …". commonmark.js does the same.
- cmark decodes in two passes (entities, then backslashes). No spec example tells the two apart.

### P2. cmark-gfm's resource limits (level 6)
We mirror the limits of the spec's reference implementation. None of them changes any spec example, and they bound the cost of pathological input:
- link labels: at most 1000 characters;
- link destinations: at most 32 nested parentheses;
- code fence length: counted up to 255;
- list items: at most 100 container starts on one line (`MAX_LIST_DEPTH`);
- ordered list numbers: at most 9 digits. This one comes from the spec itself.

### P3. Code spans have no backtick-run limit (level 2)
- cmark-gfm never forms a code span from a run longer than 80 backticks (`MAXBACKTICKS`); the spec has no such limit.
- We keep cmark's "last run of each length" memo in an unbounded array instead, so code spans of any length work and the scan stays linear.

### P4. Links can't contain links: spec rule, not cmark-gfm's shortcut (level 2)
- cmark-gfm replaced the spec's "deactivate earlier link openers" step with a single `no_link_openers` flag. Any later `[` clears that flag, so `[a [b](c) [d] ](e)` gives a link inside a link.
- We use the spec algorithm instead: matching a link deactivates every earlier link opener on the bracket stack, and a later `]` that meets an inactive opener is literal.
- It stays linear because deactivation stops at the first opener that is already inactive. That's commonmark.js's approach.

### P5. `![^` is not an image opener when footnotes are on (level 3)
- cmark-gfm never treats `![^` as an image opener, so `![^1]` becomes `!` followed by a footnote reference.
- We do the same, but only when footnotes are enabled; with footnotes off (plain CommonMark), `![^a](b)` is an image.

### P6. Break nodes cover their source (level 6)
- A hard break covers its trailing spaces or backslash through the line ending (`"  \n"`, `"\\\n"`, or `"\r\n"` in CRLF sources).
- A soft break covers just the line ending.
- Container prefixes such as `> ` on the next line are not part of the break; the next node starts after them.

### P7. Flanking uses the spec's character classes (level 2)
- **Unicode whitespace** means Zs plus tab, LF, FF and CR. cmark-gfm also counts U+2028 and U+2029.
- **Unicode punctuation** means ASCII punctuation plus the P* categories, frozen by `scripts/gen-unicode.ts`.
- NUL behaves like U+FFFD, which is neither.

## GFM

### G1. Table header splitting (level 3, with one level-6 deviation)
- A table starts when a delimiter row follows a paragraph whose last line has the same number of cells, as in cmark-gfm. Earlier lines of that paragraph stay a separate paragraph before the table.
- **Deviation:** cmark-gfm inserts that paragraph without finalizing it, so link reference definitions in it are never resolved. We finalize it normally, so they are resolved.
- **Same as cmark-gfm:** a failed header check is never retried for that paragraph (cmark-gfm's `TABLE_VISITED`), and cmark-gfm's cap on padding cells added to short rows applies (`MAX_AUTOCOMPLETED_CELLS`).
- `\|` loses its backslash before inline parsing, so it works inside code spans in cells. Cell offsets map around each removed backslash.

### G2. Tables never set "last line blank" (level 6)
- In cmark-gfm a table's header line leaves the table flagged as ending in a blank line, because after the header the rest of the line is empty. That makes a list holding a header-only table loose.
- We exclude tables, like headings and thematic breaks, so such lists stay tight.

### G3. Task list items follow spec.txt's definition (level 2 over 3)
- **Spec rule:** an item is a task when its first block is a paragraph that starts with `[ ]`, `[x]` or `[X]` (a tab also works inside the brackets), followed by whitespace, a line ending included.
- **Where cmark-gfm differs:**
  - it matches a regex from the *start of the physical line*, so tasks inside block quotes (`> - [x] a`) are never recognized;
  - it rejects `[X]`;
  - it then decides `checked` by searching the whole line for `[x]`.
- A marker followed by nothing (`- [ ] `) gives a task item with no paragraph, as in cmark-gfm.

### G4. Extended autolinks (level 3)
- These are ports of cmark-gfm's `check_domain`, `autolink_delim`, `www_match`, `url_match` and the email post-pass, including:
  - the underscore rule;
  - balanced-parenthesis trimming;
  - trailing `&entity;` trimming;
  - `mailto:`/`xmpp:` prefixes.
- Like cmark-gfm, literals are not recognized while any `[` is open, nor inside link text.
- **Implementation detail (special case):**
  - `www.` is detected at its `.` and `scheme://` at its `:`, rather than at `w`/`h` as cmark-gfm does, so ordinary letters never leave the inline hot loop.
  - Emails are found when text nodes are emitted.

### G5. Footnotes (level 3)
- **Definitions:**
  - `[^label]:` opens a container block. It continues on lines with 4+ columns of indent or on completely empty lines, which is cmark-gfm's rule.
  - Definitions stay in the tree where they were written. Unreferenced and duplicate definitions keep `index: 0`, and `toHtml` doesn't render them.
- **References:**
  - They are numbered by first reference in document order.
  - Each one records its `occurrence`, which drives cmark-gfm's `fnref-x-2` ids and backrefs.
  - A reference without a definition becomes its literal source text `[^label]`. As in cmark-gfm, its content is not parsed for emphasis.

## Tooling

### T1. HTML normalization is a port of cmark's `normalize.py` (level 2 tooling)
- `test/harness/normalize.ts` ports `normalize.py` and the parts of Python's `html.parser` it relies on.
- It matches Python on 1395 of 1404 inputs (every spec.txt/extensions.txt expected output and markdown input). The 9 differences are HTML5 parsing changes in Python 3.14's `HTMLParser`: `<!-->`, bogus `<!ELEMENT>` comments, and RCDATA for `<title>`/`<textarea>`. Our port follows the older `HTMLParser` behaviour that `normalize.py` was written against.
- Both sides of each comparison go through the same normalizer.

### T2. Spec ratchet
- `test/spec-baseline.json` lists every example that has passed. `bun test` fails if one of them regresses; examples not in the baseline are reported as `todo`.
- `bun run scoreboard --update` refreshes the baseline and `SCOREBOARD.md`.

### T3. Spec examples run with the options cmark-gfm's runner uses (level 2 tooling)
cmark-gfm's `spec_tests.py` enables only the extensions named on an example's fence, such as `example autolink` or `example tagfilter`. Untagged spec.txt examples are therefore plain CommonMark, and several of them conflict with GFM extensions:
- `<script>` HTML blocks would be tag-filtered;
- `< http://foo.bar >` would become an extended autolink.

The harness (`test/harness/run.ts`) does the same:
- **spec.txt:** only the tagged extensions are enabled. GFM features are toggled through `ParseOptions.gfm`; the tagfilter is `toHtml`'s `tagfilter` option.
- **`disabled` examples:** cmark-gfm skips these two task-list examples. We run them with task lists enabled.
- **extensions.txt:** all GFM extensions are enabled.
- **Our spec files:** library defaults.

Library defaults stay "all GFM on". Directives stay enabled in every run; D1 keeps them from conflicting with spec.txt.

### T4. `<IGNORE>` examples (level 3 tooling)
An expected output of `<IGNORE>` only asserts that parsing doesn't fail, as in cmark-gfm's `spec_tests.py`. extensions.txt uses it for a crash-regression input.

### T5. GFM is special-cased in the core for now
- Tables, footnotes, task lists, strikethrough and autolinks are wired directly into the block and inline parsers, at the positions cmark-gfm uses: extension block starts are tried last, the footnote opener comes before list items, and `~` uses the emphasis delimiter stack.
- Phase 7 adds the public block and inline extension interfaces. Each GFM feature will be moved onto them where that costs no measurable speed; any feature that stays special-cased will be noted here.
