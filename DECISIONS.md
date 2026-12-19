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

### D4. A malformed label or attribute list doesn't cancel a text directive (level 1)
- The brief says malformed directives are "not directives … exactly as the reference does". The reference is more specific than that, and the project owner chose to follow it exactly.
- **Text directives:** a label or attribute list that fails to parse is simply not part of the directive. The name stays a directive, and the rest is text:
  - `:a[b` → directive `a` followed by the text `[b`;
  - `:a{b=` → directive `a` followed by the text `{b=`.
- **Leaf and container directives:** the opening line must parse completely. Otherwise it isn't a directive and stays a paragraph line (`::a[b`).

### D5. Attribute values decode references like HTML attribute values (level 4)
The reference decodes values with parse-entities in attribute mode:
- `;`-terminated references are always decoded;
- numeric references are decoded even without `;` (`&#65` → `A`), with C1 control codes remapped through Windows-1252;
- legacy named references without `;` (`&copy`) are decoded unless an alphanumeric character or `=` follows.

There are no backslash escapes inside attribute values, as in the reference.

### D6. Multi-line quoted attribute values (level 6, divergence)
- In `:a{b="\nc\r  d"}` the reference keeps the CR and the continuation line's indentation in the value.
- Our inline content is the paragraph's text after cmark's block processing: line endings become LF and continuation-line indentation is removed. So the value is `"\nc\nd"`.
- Keeping the raw bytes would require keeping indentation in paragraph content, which would change CommonMark code spans. The ported example records the divergence.

### D7. Leaf and container block behavior (level 4)
These rules were checked against the reference:
- **Interruption:** leaf and container directives can interrupt a paragraph.
- **Closing fence:** up to 3 spaces of indentation, at least as many colons as the opener, and nothing else on the line. It is checked before the container's content, so it also cuts off an open fenced code block or other block inside the container.
- **Nesting:** the outer container needs the longer fence. An equal-length fence closes the outer container.
- **Indentation:** content lines lose up to the opener's indentation.
- **Lazy lines:** they never continue a paragraph inside a container directive, so they end it.
- **Unclosed containers** run to the end of their parent (brief, level 1).

### D8. Labels and attributes (levels 1 and 4)
- **Labels** are inline markdown and may contain nested directives. Brackets must balance, up to 32 deep. `\[`, `\]` and `\\` are escapes. Text labels may span lines; leaf and container labels may not.
- **Label size:** the reference only counts escaped brackets toward its size limit, so there is effectively no length limit. We do the same.
- **Container labels** are in the AST (`label`) but not in the default HTML, which is the brief's markup. A renderer can show them with `ctx.render(node.label)`.
- **Attributes** are null-prototype objects. Names like `__proto__` are plain keys.

## Emoji

### E1. The emoji option takes the table, not `true` (level 6, flagged for review)
- The brief asks for both `emoji: true` and a shortcode table in a separate, tree-shakeable module. A parser that maps `true` to a statically imported table always bundles the table, so the two requirements can't both hold.
- The option is therefore `emoji?: false | EmojiTable`:

```ts
import { gemoji } from "rundown/emoji";
parse(":smile:", { emoji: gemoji }); // emoji node, value "😄"
parse(":smile:");                    // text ":smile:"
```

### E2. Shortcode syntax (level 5)
- **Syntax:** `:name:`, where the name is 1–64 ASCII letters, digits, `_`, `+` or `-`. Matching is case-sensitive, so `:SMILE:` stays literal.
- **No word boundary,** as on github.com: `a:smile:b` → `a😄b`.
- **Shared colons:** an unknown shortcode gives up its closing colon, so `:nope:smile:` → `:nope😄`.
- **Precedence:** at a `:`, a GFM URL literal is tried first, then an emoji. Escaped colons and code are never emoji.
- **The `gemoji` table:**
  - It is generated by `scripts/gen-gemoji.ts` from github/gemoji at a pinned commit and holds 1913 shortcodes.
  - GitHub's custom emoji that have no Unicode character, such as `:octocat:`, are left out.
  - The table is a frozen, null-prototype object, packed as one string in its module. It is not part of the main bundle, which was verified with a minified app build that imports only `parse` and `toHtml`.
- **Custom tables** are looked up with `Object.hasOwn`, so `:constructor:` is never an emoji.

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

- GitHub also puts an Octicon `<svg>` in the title. We leave it out by default, so the output stays small and asset-free.
- `toHtml(tree, { alertIcons: true })` adds the icons, with GitHub's exact `<svg class="octicon octicon-info mr-2" …>` markup. They're generated by `scripts/gen-alert-icons.ts` from `@primer/octicons@19.41.0`.
- Titles are `Note`, `Tip`, `Important`, `Warning` and `Caution`.

### H6. Tight lists and nested directives (level 2 rendering)
- micromark drops `<p>` for paragraphs anywhere inside a tight list item, including inside a container directive in it. `toHtml` follows cmark: only direct paragraph children of tight items lose `<p>`.
- This is a rendering difference, not a parsing one; the reference governs only what parses. The ported example records the divergence.

### H5. Alert recognition (levels 1 and 5)
- **Rules from the brief:**
  - the marker must be the entire first line of a block quote's first paragraph;
  - trailing whitespace is allowed;
  - the type is case-insensitive;
  - unknown types, or other text on the marker line, leave a normal block quote;
  - an empty alert is still an alert.
- **Judgment calls (pinned in `spec/alerts.md`):**
  - **Top level** means a direct child of the document. Block quotes in lists, in other block quotes or in footnotes don't become alerts, matching github.com.
  - **The first block must be a paragraph.** `> [!NOTE]\n> ---` is a setext heading, so it stays a block quote.
  - **Lazy continuation lines** after the marker become the alert's first paragraph.
  - **The marker is literal source text.** `\[!NOTE]` and `[! NOTE]` are not markers.
- Renderer callbacks keyed by type name (`directives.note`) receive both `> [!NOTE]` and `:::note`. `source` tells them apart.

### H4. URLs aren't sanitized by default (level 2)
- spec.txt expects raw HTML and every URL passed through. That matches cmark-gfm's `--unsafe` mode, which its spec runner uses. cmark's `scan_dangerous_url` filtering would break spec examples.
- `toHtml` therefore renders like `--unsafe`, plus the GFM tagfilter, which is on by default. A safe mode can be added as an option later.

### H8. Opt-in safe rendering (level 6)
- `toHtml` and `toElements` take `safe`, `rawHtml` and `allowUrl`. The defaults keep H4's behavior; `safe: true` means `rawHtml: "escape"` and `allowUrl: isSafeUrl`, and explicit options win over it.
- **Raw HTML is escaped, not dropped, by `safe`:** untrusted input (model output above all) sometimes writes HTML on purpose, and showing it as text loses nothing silently. Escaped block HTML has no wrapper, like kept block HTML. `"drop"` is there for the other choice.
- **A refused URL keeps the content:** a link renders as its children and an image as its alt text, rather than an empty `href` as in cmark's safe mode, so nothing reads as a broken link.
- **`isSafeUrl` is an allowlist:** relative URLs, `http:`, `https:` and `mailto:`. The scheme is read as browsers read it (leading spaces and controls skipped, tabs and newlines inside it ignored), because `toElements` hands URLs to frameworks unescaped. Anything with an unknown or malformed scheme is refused.
- **Checks happen at render time, in the built-in callbacks.** The tree stays faithful to the source, and a `nodes` or extension callback that replaces `link`, `image` or a raw HTML type is trusted to do its own checking.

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

### P8. NUL behaves exactly like U+FFFD (level 2)
- The spec replaces NUL with U+FFFD before parsing. We keep the source untouched instead, so every scanner must treat NUL as U+FFFD would be treated.
- The fuzzer checks this property: an input renders identically whether it contains NUL or U+FFFD. It found two places that didn't:
  - the GFM autolink domain check, which needs U+FFFD's non-ASCII branch;
  - directive attribute values, where NUL now becomes U+FFFD as in every other materialized value.

### P9. Extension containers nest at most 100 deep (level 6)
- In a block quote or list, each nesting level costs characters on every later line, so the work per line is bounded by the line's length. Container directives (and user extension containers) cost nothing per level.
- An opener with a name never closes, so `:::d` repeated on n lines nests n deep, and every line walks the whole chain: quadratic. 200 KB took 22 s.
- Openers beyond 100 nested extension containers aren't opened and stay text, like cmark's `MAX_LIST_DEPTH` for list items on one line. The same 200 KB now takes 130 ms.
- Both the pathological set and the regressions cover it.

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
- **End of line and end of input (level 6):** a marker at the end of its line counts as followed by whitespace (the line ending), and so does one at the end of the input (`- [ ]` with no final newline): CommonMark ends a line "by a line ending or by the end of file", and output shouldn't depend on a trailing newline. Phase 8 got both wrong (the joined paragraph text had lost the line ending, so `- [ ]\n- b` rendered `[ ]` literally); phase 9 fixed it, first by accident, now deliberately and tested.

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

## Extensions and registry

### X1. Inline extensions: triggers and precedence (level 1, with level-6 details)
- **Triggers** are ASCII characters registered in the inline parser's 128-entry trigger table. A non-ASCII trigger is ignored.
- **Order on a shared trigger:** the built-in handler runs first, and an extension runs only when the built-in declines. With `before: "<builtin>"` (names in `BuiltinInline`), the extension runs first.
- **Return values:** `tokenize` returns the offset after what it consumed. Nodes are emitted with `ctx.add(node, start, end)`, where `start` may claim pending text back to `ctx.textStart`. Returning a position without adding anything drops that range.
- **Failures:** an extension that throws counts as "no match", so parsing never throws.
- **Cost:** without extensions, a trigger hit costs one extra `Uint8Array` read.

### X2. Block extensions (level 1, with level-6 details)
- They are tried after every built-in block start, as cmark-gfm does for its extensions, in this order:
  1. directives;
  2. user extensions in configuration order;
  3. GFM tables.
- Only lines indented less than 4 columns can open one, and `interruptsParagraph` defaults to `false`.
- `continue` runs before a block's content on every line and returns `"continue"`, `"close"` (the line is consumed) or `"end"`.
- Containers may consume a line prefix with `line.advance`, and `lazy: false` blocks lazy continuation inside them.
- An opener that returns `null` has whatever it consumed undone.
- A `finish` that throws leaves the block's source as a paragraph.

### X3. What runs on the public interfaces (special-casing noted per the brief)
- **On the interfaces:**
  - emoji shortcodes, on the inline interface;
  - leaf and container directives, on the block interface (`src/directives/blocks.ts`).
- **Proof:** all 1002 spec examples and the corpus benchmarks are unchanged. Parse speed stayed at 80 MB/s on Bun and 45 MB/s on Node, the same as phase 6.
- **Still special-cased in the core,** because they're part of cmark-gfm's algorithms rather than standalone constructs:
  - emphasis and strikethrough: the delimiter stack;
  - links, images and footnote references: the bracket stack;
  - GFM autolink literals: `.`/`:` triggers that interleave with text directives at `:`, and the bracket state;
  - tables: paragraph-to-table conversion;
  - footnote definitions: cmark-gfm's place before list items;
  - task lists and alerts: post-block checks.
- The cost of moving autolink literals onto the interface hasn't been measured.

### X4. Directive registry semantics (levels 1 and 6)
- **When it runs:** only when names are registered or `unknownDirectives !== "keep"`. Otherwise the parser records nothing.
- **Recording:** directives are recorded during parsing with their array and index, plus attribute-value source ranges.
- **Order:** the registry processes them in reverse document order, so replacements and removals never shift entries not yet processed.
- **Per node:**
  - kind check, else `directive-kind` (the node is kept as-is);
  - attribute coercion; failures give `invalid-attribute`, with the value's offsets, or `missing-attribute`;
  - if anything failed, `data` stays `null` and `transform` doesn't run;
  - otherwise `data` holds the coerced values, and then `transform` runs. A throwing transform gives `transform-error`.
  - `data`, like `attributes`, is a null-prototype object, so an attribute may be called `__proto__`.
- **Alerts** are never "unknown". A spec registered as `note` also applies to `> [!NOTE]` (one concept downstream).
- **`unknownDirectives: "text"`:**
  - a text directive becomes a text node with its source slice;
  - a leaf directive becomes a paragraph holding its line;
  - a container becomes a paragraph for each fence line, with its content kept in between.
- **Diagnostics** carry `code`, `severity` (default `"error"`), `message`, `start` and `end`.

### X5. Typing registered directives (level 6)
- `defineDirective({ kind, attributes, transform })` infers the kind and attribute schemas, so `transform` gets a precisely typed node (`node.data` typed from the schemas). `md.renderers<T>({...})` types render callbacks the same way, with `data: Data | null`.
- **Limitation:** specs written inline in `createParser({ directives: {...} })` give `transform` only the general node type. TypeScript computes the contextual type of a context-sensitive function before it fixes the type parameter being inferred from the same argument.
- `transform` is declared with method syntax, so specific specs stay assignable to the general spec type.

### X6. Describing directives to language models (level 6)
- **Purpose:** the registry that validates directives also describes them, so a prompt can't drift from what the parser accepts. `describeDirectives(specs)` returns Markdown for a system prompt, `directiveJsonSchema(spec)` returns the attributes as JSON Schema, and `formatDiagnostics` turns diagnostics into plain-text feedback.
- **Metadata:** `description`, `label`, `content` and `examples` on specs, and `withDescription(schema, text)` on attributes. They're optional and only read by the describers. Schemas gained `type`, `values` and `description` fields so the describers don't parse `expected`.
- **Syntax primer:** only the kinds in use are explained. It tells the model to quote values (unquoted values are valid but break on spaces), to write `&quot;` inside them (D5), to nest containers with longer outer fences, and, under `textDirectives: "strict"`, not to put a text directive right after a letter or digit (D1). A test parses the primer's own snippets.
- **`additionalAttributes: false`** (opt-in, default true so existing specs behave the same) reports each attribute without a schema as `unknown-attribute` at its value, like `invalid-attribute`, and leaves `data: null`. Models invent attributes; silently ignoring them hides the mistake from the feedback loop. `#id` and `.class` count as `id` and `class`.
- **`duplicateAttributes: false`** opts a directive into a `duplicate-attribute` error for each occurrence after the first. A repeated key can silently change which resource a model selected. Report the full repeated attribute so the feedback also points to flags with empty values. Shorthand counts under its expanded name, including `class`. Keep the usual merged classes and last values in the raw AST for all modes. A duplicate error leaves `data` null and skips the transform. The prompt describes this constraint because a JSON Schema for the resulting object cannot express repetitions in the source.
- **Messages:** `unknown-directive` lists the registered names when there are any, and `unknown-attribute` lists the allowed keys, so the feedback alone is enough to fix the output.
- **`formatDiagnostics`:** document order (the registry emits in reverse), `severity [code] line L, column C: message`, then the source line it starts on, cut to `maxExcerpt` around the range.
- **JSON Schema:** values are typed as after coercion (`integer`, `boolean`, …); a `custom` schema is a string whose description starts with its `expected`. `additionalProperties` follows `additionalAttributes`.

### S1. Streaming (level 6)
- **Contract:** every `flush` and `end` result deep-equals `parse` of the source so far, whatever the chunking. `test/stream.test.ts` checks it after every write: spec examples one character at a time, joined examples, fuzz documents and corpus files in random chunks, with and without the registry.
- **Final blocks:** a top-level block is final once the line that starts the next top-level block is complete. A complete line that starts a block can't become part of an earlier one; an incomplete line can ("\`\`\`" opens a fence, "\`\`\`a\`" continues the paragraph above).
- **Ranges, not tree surgery:** final blocks are parsed as their own source range (`BlockParser` takes `from` and `to`), and the rest as another. Which blocks are final comes from the block parser's top-level blocks, not from the finished tree, because the registry can remove, replace or (with `unknownDirectives: "text"`) split nodes. Parsing a range up to a line where a new top-level block starts closes its blocks exactly as that line would.
- **Fallback:** link reference definitions and footnotes resolve across the whole document, so once a parse sees either, the stream parses the whole source on every flush. Seeding a range parse with earlier definitions would remove this; model output rarely has them.
- **The registry runs per range:** transforms see only that range's tree, and those of unfinished blocks run on every flush. Diagnostics of final ranges are kept, in reverse document order like `parse`.

### H7. String, text and element renderers (level 6)
- **`createStringRenderer`:** `text` is the identity by default and `fragment` concatenates. It uses the same `render` walk as everything else; no separate fast path was needed, since `toHtml` on `render` already beats a hand-written walker (see BENCHMARKS.md). `toHtml` is built on it.
- **`toText`:**
  - blocks are separated by a blank line;
  - soft breaks become spaces and hard breaks newlines;
  - raw HTML, definitions and thematic breaks are dropped;
  - images become their alt text, and table cells are separated by tabs;
  - footnote references become `[n]` and referenced definitions `[n] text`, both in place.
- **`toElements`:** `{ tag, props, children }`. Props use HTML attribute names, such as `class`. Raw HTML becomes `{ tag: "#raw", props: { html } }`, so frameworks choose how to inject it. The structure mirrors `toHtml`.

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

### T6. Directive fixtures are ported with the reference as oracle (level 4 tooling)
- `scripts/gen-directive-spec.ts` runs the vendored micromark-extension-directive 4.0.0 test file with shims to capture all 255 inputs (252 unique).
- It renders each input with real micromark + micromark-extension-directive, plus a catch-all handler that emits our default directive markup. The result is written below a marker in `spec/directives.md`; the hand-written part above the marker is kept.
- The examples are fenced `micromark`. The harness runs them with:
  - `textDirectives: "reference"`;
  - GFM and alerts off (micromark there is plain CommonMark).
- Known divergences (D6, H6) are listed in the script with their reason, and the reason is included in the example's description.

### T7. Fuzzing (`bun run fuzz`; level 6 tooling)
- **Inputs** come from seeds, so failures are reproducible. Seven generators:
  - weighted token soup covering every construct;
  - random block nesting and deep nesting (up to 300 levels);
  - Unicode-heavy text with lone surrogates, combining marks, RTL scripts and controls;
  - pathological shapes from `bench/pathological.ts`;
  - mutated spec examples and 2 KB corpus fragments.
- **Configurations** (each input runs through all five):
  - defaults;
  - plain CommonMark;
  - reference directive starts with emoji;
  - a registry in `"text"` mode with transforms;
  - user inline and block extensions.
- **Checks:**
  - no throw, and the AST invariants hold;
  - `toHtml` (two option sets), `toText`, `toElements` and a minimal `render` all succeed;
  - `toHtml` matches the direct walker;
  - parse and render finish within 100 ms per 10 KB (a slow case is retried once to rule out GC);
  - CRLF and CR render like LF, a leading BOM changes nothing, and NUL renders like U+FFFD.
- **Hangs:** cases run in a Worker with a 5 s watchdog, which kills and restarts the worker. It was verified with a looping worker.
- **Failures** are ddmin-minimized while the same check keeps failing, and `--save` appends them to `test/regressions/cases.json`. `bun test` runs every regression plus a fixed-seed smoke run of 400 inputs.
- **Results so far:** about 310,000 inputs (2,000 of them at 10 KB) found six issues, all fixed and all now regression cases:
  - the list item newline logic misaligned when an item contains a definition;
  - two NUL-vs-U+FFFD differences in autolink domain checks;
  - NUL in directive attribute values;
  - the direct walker's alt text missing text-directive labels;
  - quadratic nesting of equal-fence containers (P9).
- **Argument spreads:** large `push(...x)` and `splice(..., ...x)` calls could throw a `RangeError` on huge trees. They're replaced with loops and tested with 300,000-child trees.

## Performance

### R1. `escapeHtml` finds special characters with native `indexOf` (special case)
- In phase 5, adding alerts made `toHtml` 35% slower on V8: 182 → 118 MB/s on the corpus. Bun was unaffected.
- **Cause:** the alert renderer escaped constant strings (titles, lowercased type names). Those are representations the hot `charCodeAt` loop in `escapeHtml` hadn't seen, so its call site turned megamorphic. Text values are sliced or cons strings.
- **Fix:** four native `indexOf` scans, which behave the same for every string representation, now decide whether escaping is needed; the `charCodeAt` loop runs only after the first special character.
- Measured on the corpus:
  - V8: 187 → 209 MB/s, measured against the pre-regression baseline;
  - JavaScriptCore: 250 → 291 MB/s.
- This helps both engines, and no engine regresses (rule: flag anything that regresses one engine by more than 5%).
- `escapeHref` got the same treatment in phase 9 (R3).

### R2. Phase 9 method and rules
- **Tools:** `bench/profile/run.ts` loops parse, render or e2e over the corpus. It's profiled with `bun --cpu-prof` and `bun run profile:node` (V8 `--cpu-prof`), and summarized by `bench/profile/summarize.ts`. V8 allocation was sampled through the inspector with collected objects included (`--heap-prof` alone only shows survivors). GC pauses come from `--trace-gc`.
- **Acceptance:** each change had to keep 1002/1002 spec examples and every test passing, and not slow either engine by more than 5%.
- **Comparison:** suspect shapes were checked head-to-head against the committed phase-8 tree (a git worktree) in one process, so machine load cancels out.
- **Rejected:** two changes regressed, so they were reverted or reworked.
  - An `indexOf` jump in the closing-backtick scan made dense backtick input about 20% slower on both engines (the call costs more than the 1-character gaps it skips). An 8-character inline scan before `indexOf` was still slower, so the plain loop stays.
  - Truncating the inline scratch stack with `length = from` made V8 trim and regrow the array's backing store per table cell: Node −8% on wide tables while Bun was +23%. An explicit length counter fixed it (R5).

### R3. Native scans where V8 sees mixed string representations (special case)
- `escapeHref` finds the first unsafe character natively instead of with a `charCodeAt` loop, for the R1 reason: URLs arrive as sliced, cons and flat strings. Node `toHtml` on the corpus: about 176 → 209 MB/s. Bun is unchanged.
- Superseded in detail by R7: both escapers now gate with `RegExp.exec`.

### R4. Parse fast paths (special cases)
- **NUL:** `withNulMode` checks the source for NUL once per parse. When there is none, `replaceNul` returns its input without scanning. Nested parses restore the outer mode.
- **References:** `[text]` reference lookup is skipped when the document has no definitions.
- **Task markers:** they're scanned on the source line, without joining the paragraph.
- **Leaf text reuse:** the `LeafText` built while extracting definitions is cached on the block (`BlockState.leaf`) and reused by the tree builder.
- **Labels:** `normalizeLabel` has an ASCII path (no leading, trailing or repeated whitespace) that is a single `toUpperCase`.
- **Values:** contiguous code and HTML block values are one `slice`.
- **Text runs:** adjacent plain-text tokens are kept as one source range and sliced once, instead of concatenated piece by piece.
- **Repeated blank lines in lists:** once a blank line leaves only list items with content open, another blank line changes nothing, so it's skipped. Before, every blank line rematched each open item: 40,000 blank lines after 99 nested items took 60 ms, now under 1 ms. `test/blank-lines.test.ts` compares trees with the skip on and off.

### R5. Allocation shape (V8-driven, neutral or better on JavaScriptCore)
- **Measurement:** V8 spent about 17% of parse time in GC, mostly scavenges copying the blocks and nodes of the document being parsed.
- **Inline `children`:** these arrays are exact-size. Every open level pushes onto one shared scratch stack that never shrinks, and a closing level slices its children off and clears its slots, so finished trees aren't retained. Before, each array started as `[]`, and V8's first `push` allocates 17 slots. Text-directive records get their final array and index when the level closes.
- **Leaf lines:** the first line triple is an array literal, not `[]` plus `push`.
- **`BlockState`:** 38 fields → 20. The 10 booleans share a bit field and the kind-specific integers share four slots (`i0`–`i3`), both behind accessors, so call sites are unchanged. Every overlapping field is only read after its kind is known; the overlaps are listed in `state.ts`.
- **Allocation:** 18.2× → 15.9× the input size on the corpus under V8.
- **GC share of Node parse:** 16.9% → 14.1%.

### R6. Measuring (tooling; the profiling loop after the first phase-9 pass)
The first pass stopped too early; the second loop ran profile → change → measure until nothing measurable was left. Four lessons about measuring:
- **Flattened output:** renderers build ropes, and whoever consumes the HTML pays to flatten them: about 30% of render time on V8, 20% on JavaScriptCore. The bench therefore also has "flattened output" groups for render and e2e, and the profile driver has `-flat` modes.
- **In-process A/B is biased:** `bench/profile/ab.ts` runs two `src/` trees in one process. Identical code measured up to 5% apart, and the shared heap hides GC effects.
- **Node is bimodal and path-dependent.** The same code ran at about 75 or about 90 MB/s from one run to the next, and loading the same files from another directory moved results by up to 20%. `bench/profile/abp.ts` therefore compares two snapshot directories in 8+ alternating processes using medians, and it is what decided every change below.
- **Output must not change:** `bench/profile/diff.ts` compares the AST (positions included), `toHtml`, `toText` and `toElements` against a snapshot, over the corpus, every spec example and 30,000 fuzz inputs, in three configurations. It caught two bugs that the test suite missed, both now tests:
  - NUL in unbracketed link destinations;
  - email literals with GFM off.

### R7. Render (special cases noted)
- **Walker:**
  - recursion below depth 256, with the explicit stack beyond: Node +11%;
  - text nodes skip the child lookup and the dispatch;
  - a node's `type` is read once, because each read is a megamorphic load: Node +8%, Bun +7%;
  - the callback table is a `{ __proto__: null }` literal, which stays a fast-mode object on V8 (`Object.create(null)` is a hash table): Node +16%, Bun −2%.
- **Escaping:**
  - `RegExp.exec` gates `escapeHtml` and `escapeHref`; it has the lowest per-call cost on V8. Node +10%, Bun −1%.
  - After a hit, `escapeHtml` scans 4 characters inline before falling back to a native search. A regex call per character had made dense text such as `<<<` 3× slower.
- **Tag filter:** a first-letter quick reject.
- **Rejected after measuring:**
  - a `Map` callback table: Bun −6%;
  - a `RegExp.test` gate: Node +21% but Bun −8%;
  - a string builder with one `join` at the end: slower than ropes on both engines;
  - tracking `listItem` newlines through `endsWith` on each child: −20%, because it flattens every child;
  - a fast path for `toElements` `flatten`: no gain;
  - per-item trimming in `toText`: no gain.

### R8. Parse (special cases noted)
- **Verbatim leaves are parsed in place on the source** (most paragraphs): a window `[lo, end)`, positions are source offsets, and backward looks clamp at `lo`.
  - V8 scans sliced strings about 1.5× slower than flat ones. Node parse +23%.
  - **Bounded searches:** raw-HTML closer searches are bounded by the leaf. An unbounded `indexOf` on the source would be quadratic; the pathological shape "unclosed html constructs per paragraph" guards this.
  - **API change (level 6):** `InlineContext` gains `start`, and `text` may extend beyond the leaf.
- **Lazy `LeafText.text`:** verbatim leaves keep only `src`/`base`/`length`. On JavaScriptCore a slice is a lazy substring, and the first character read copies it.
  - For the same reason, code-span stripping and URL trimming are decided on the source before slicing.
  - Bun +5% and +8%.
- **Plain destinations:** the destination scanner records whether `unescapeString` would change the range (no `\\`, `&` or NUL), and plain ones are a single slice. Bun +7%, Node +6%.
- **Cheap trigger rejections before dispatch:**
  - `.` (18% of trigger hits in the corpus) only matters after `www`;
  - `:` before whitespace starts nothing;
  - `@` only marks the leaf, so email literals are searched for only in leaves that contain `@` (or a literal decoding to it), and only with GFM autolinks on.
- **Also:** the backtick memo resets only when it was used, and there's no emphasis pass without delimiters.

### R9. GC retention (V8)
- **Getter literals:** `BlockLine` and `InlineContext` were object literals with getters, built once per parse. V8 gives each such literal its own hidden class in old space, and its getter closures reached the parser, so every parse's objects were old-to-young roots until the next full GC.
  - Young-generation survival was 60–80%, even for a 20-byte document parsed in a loop. Classes with prototype getters fixed it: survival 4%, and scavenge time 472 → 38 ms per 3 s.
  - Node, measured in separate processes: parse +24%, e2e +17%.
- **Releasing block states:** finished block states and inline values are released when the tree is built. When a scavenge landed inside a large document, promoted parser objects had the same effect, and about 20% of Node runs took 4× the scavenge time. Now no run does: the mean is +3% and the median −1%.

### R10. Phase 9 performance results
See BENCHMARKS.md ("Phase 9, after the profiling loop" and the summary).
