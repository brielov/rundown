# markdown-parser

A fast, extensible Markdown parser in TypeScript:

- **GitHub Flavored Markdown**: all of CommonMark and GFM, with 100% of cmark-gfm's `spec.txt` and `extensions.txt` passing. That covers tables, task lists, strikethrough, extended autolinks, the tagfilter and footnotes.
- **GitHub alerts** (`> [!NOTE]`) and opt-in **emoji shortcodes** (`:smile:`).
- **Generic directives**: `:text[label]{attrs}`, `::leaf[label]{attrs}` and `:::container` … `:::`, following micromark-extension-directive. There's also a post-parse **directive registry** with typed attribute schemas.
- **Our own AST**: a typed, discriminated union with UTF-16 `start`/`end` offsets on every node. Line and column are computed lazily.
- **`render<T>`**: renders to any output type through callbacks. `toHtml`, `toText` and `toElements` are all built on it.
- **Extension API** for new inline and block syntax. User code runs only at the trigger characters an extension registers.
- **No runtime dependencies.** It runs in Bun, Node 20+ and browsers.

```ts
import { parse, toHtml } from "markdown-parser";

const { tree, diagnostics } = parse("# Hello *world*");
toHtml(tree); // "<h1>Hello <em>world</em></h1>\n"
```

`parse` never throws. Problems found by the directive registry come back as `diagnostics`.

## Options

```ts
parse(src, {
  gfm: true,                // or false (plain CommonMark), or { tables, strikethrough, autolinks, tasklists, footnotes }
  alerts: true,             // GitHub alerts
  emoji: false,             // or a table, e.g. gemoji (below)
  textDirectives: "strict", // or "reference" (exact micromark-extension-directive behavior)
});
```

For repeated use, `createParser(config)` compiles options, extensions and the registry once:

```ts
const md = createParser({ gfm: true });
md.parse(src);
```

### Emoji

The shortcode table is a separate entry point, so it's only bundled when you import it:

```ts
import { gemoji } from "markdown-parser/emoji";
parse(":tada: done", { emoji: gemoji }); // emoji node, value "🎉"
```

Without the option, `:tada:` stays literal text. `:name:` is never a directive.

### Text directive starts

By default, a text directive can't start right after a letter or digit, so `10:30` and `status:error` stay text. `textDirectives: "reference"` follows micromark exactly, where only a preceding `:` blocks a directive.

## Rendering

### HTML

```ts
toHtml(tree, {
  tagfilter: true,   // GFM's disallowed raw HTML filter (default on)
  alertIcons: false, // GitHub's Octicons in alert titles
  nodes: { heading: (node, children) => `<h${node.depth} class="h">${children.join("")}</h${node.depth}>\n` },
  directives: { youtube: (node) => `<iframe src="https://youtube.com/embed/${node.attributes.id}"></iframe>` },
  unknownDirective: () => null, // drop directives without a callback
});
```

Default directive markup:

| Directive | HTML |
|---|---|
| text | `<span data-directive="name" …>label</span>` |
| leaf | `<div data-directive="name" …>label</div>` |
| container | `<div data-directive="name" …>children</div>` |
| alert | GitHub's alert markup |

`id` and `class` become real attributes and every other attribute becomes `data-*`. Values are escaped.

Raw HTML is passed through, minus the tagfilter. URLs aren't sanitized, because that's what the spec expects. If your input isn't trusted, sanitize the output.

### `render<T>`: any output type

```ts
import { render } from "markdown-parser";

const out = render<string>(tree, {
  text: (value) => value,
  fragment: (children) => children.join(""),
  nodes: {
    strong: (node, children) => `**${children.join("")}**`,
    link: (node, children, ctx) => `${children.join("")} (${node.url})`,
  },
});
```

**Callbacks:**
- A node without a callback renders as `fragment(children)`.
- Returning `null` omits the node.
- Directive callbacks are tried in this order: `directives[name]`, then `unknownDirective`, then `nodes[type]`.

**What `ctx` gives a callback:** use it during the callback only.
- `parents`, `parent` and `index`;
- `tight`, which is true for paragraphs in tight lists;
- `point(offset)`, the lazy line and column of an offset;
- `definition(label)` and `footnote(label)`;
- `render(nodes)`, for rendering other nodes such as a container directive's `label`.

**No recursion:** rendering uses an explicit stack, so arbitrarily deep trees can't overflow the JS stack.

`createStringRenderer(overrides)` gives a `Renderer<string>` whose defaults concatenate. `toText(tree)` renders plain text.

### Element trees and React

`toElements(tree)` returns a framework-agnostic tree of `{ tag, props, children }` elements:
- props use HTML attribute names, such as `class`;
- raw HTML becomes `{ tag: "#raw", props: { html } }`, so you decide how, or whether, to inject it.

With React:

```tsx
import { createElement, type ReactNode } from "react";
import { parse, toElements, type ElementChild } from "markdown-parser";

function toReact(el: ElementChild, key?: number): ReactNode {
  if (typeof el === "string") return el;
  if (el.tag === "#raw") return createElement("span", { key, dangerouslySetInnerHTML: { __html: el.props.html } });
  const props: Record<string, unknown> = { key };
  for (const [k, v] of Object.entries(el.props)) props[k === "class" ? "className" : k] = v;
  return createElement(el.tag, props, ...el.children.map((c, i) => toReact(c, i)));
}

export function Markdown({ source }: { source: string }) {
  return <>{toElements(parse(source).tree).map((el, i) => toReact(el, i))}</>;
}
```

For full control, use `render<ReactNode>` directly.

## Directives

```markdown
:abbr[HTML]{title="HyperText Markup Language"}

::video[Intro]{#intro .wide src=intro.mp4}

:::warning[Careful]
Content is **markdown**. Nest with longer fences on the outer one.
:::
```

`> [!NOTE]` alerts and `:::note` are the same node type, `containerDirective`. The `source` field, `"alert"` or `"directive"`, tells them apart.

### Registry

```ts
import { createParser, defineDirective, oneOf, string, integer, withDefault, toHtml } from "markdown-parser";

const chart = defineDirective({
  kind: "leaf", // "text" | "leaf" | "container", or an array of them
  attributes: { type: oneOf("pie", "bar", "line"), src: string(), height: withDefault(integer(), 200) },
  transform: (node, ctx) => {
    // node.data: { type: "pie" | "bar" | "line"; src: string; height: number }
    if (!node.data.src.endsWith(".csv")) ctx.report("expected a CSV file", { severity: "warning" });
  },
});

const md = createParser({ directives: { chart }, unknownDirectives: "keep" });
const { tree, diagnostics } = md.parse("::chart{type=pie src=data.csv}");

// Render callbacks typed from the schema:
const html = toHtml(tree, {
  directives: md.renderers<string>({
    chart: (node) => (node.data ? `<figure data-chart="${node.data.type}"></figure>` : null),
  }),
});
```

**Schemas:**
- Helpers: `string()`, `number()`, `integer()`, `boolean()`, `oneOf(...)` and `custom(expected, fn)`.
- Wrappers: `optional(s)` and `withDefault(s, value)`.
- Coerced values go into `node.data`; the raw strings stay in `node.attributes`.

**When something's wrong:**
- **Invalid or missing attributes, or the wrong kind:** a diagnostic with source offsets. Bad attributes point at the value. The node stays as it was, with `data: null`.
- **Unregistered names** follow `unknownDirectives`:
  - `"keep"` (the default) leaves them as nodes;
  - `"text"` turns them back into their literal source text;
  - `"error"` keeps them and adds a diagnostic.
- **A throwing transform** becomes a diagnostic.
- **Transforms** may return a replacement node, `null` to remove the node, or nothing.
- **Typing:** use `defineDirective` for precisely typed transforms. Specs written inline in `createParser` get the general node types.

If nothing is registered and `unknownDirectives` is `"keep"`, the registry costs nothing.

## Extensions

### Inline

```ts
import { createParser, toHtml, type InlineExtension } from "markdown-parser";

const mark: InlineExtension = {
  name: "mark",
  triggers: "=",
  tokenize(ctx, pos) {
    if (ctx.text.charCodeAt(pos + 1) !== 61) return -1; // "=="
    const close = ctx.find("==", pos + 2); // bounded by the leaf; -1 if absent
    if (close < 0) return -1;
    ctx.add(
      { type: "mark", start: ctx.sourceOffset(pos), end: ctx.sourceOffset(close + 2), children: ctx.parseInline(pos + 2, close) },
      pos,
      close + 2,
    );
    return close + 2;
  },
  html: { mark: (_node, children) => `<mark>${children.join("")}</mark>` },
};

const md = createParser({ inline: [mark] });
toHtml(md.parse("==hi==").tree, { extensions: [mark] }); // "<p><mark>hi</mark></p>\n"
```

**Triggers:**
- Triggers are ASCII characters, looked up in a precomputed 128-entry table. Plain text never calls your code.
- On a character a built-in also uses, the built-in goes first. Set `before: "link"` (or another built-in name) to go first instead.

**What `tokenize` can do through `ctx`:**
- read the leaf's text, `ctx.text[ctx.start, ctx.end)`. `ctx.text` can be the whole document (verbatim leaves are parsed in place), so stay within that range, and search with `ctx.find`, which stops at `ctx.end`;
- claim pending text before the trigger, back to `ctx.textStart`;
- check `ctx.inBracket` to see whether it's inside link text.

Emoji shortcodes are built on this interface.

### Block

```ts
import type { BlockExtension } from "markdown-parser";

const math: BlockExtension<true> = {
  name: "math",
  triggers: "$",
  kind: "leaf",                 // or "container" (content parsed as blocks)
  interruptsParagraph: false,   // the default
  open(line) {
    if (!line.source.startsWith("$$", line.firstNonspace)) return null;
    line.skipRest();
    return true;
  },
  continue(line) {              // "continue" | "close" (consumes the line) | "end"
    return line.source.slice(line.firstNonspace, line.lineEnd).trim() === "$$" ? "close" : "continue";
  },
  finish(_state, block) {
    const value = block.lines.map(([a, b]) => block.source.slice(a, b)).join("\n");
    return { type: "math", start: block.start, end: block.end, value };
  },
};
```

**Block extension rules:**
- Block extensions are tried after the built-in block starts.
- A container can consume a line prefix in `continue`, through `line.advance(columns)`. With `lazy: false`, lazy lines don't continue paragraphs inside it.
- Leaf and container directives are built on this interface.

### Typing new node types

```ts
declare module "markdown-parser" {
  interface InlineNodeMap { mark: { type: "mark"; start: number; end: number; children: Inline[] } }
  interface BlockNodeMap { math: { type: "math"; start: number; end: number; value: string } }
}
```

Augmentations are global to the program. Once declared, `Inline` and `Block` include the new types everywhere, and render callbacks can be keyed by them.

## The AST

```ts
type Block =
  | Paragraph | Heading | ThematicBreak | Blockquote | List | Code | HtmlBlock | Definition | Table
  | FootnoteDefinition | LeafDirective | ContainerDirective;
type Inline =
  | Text | Emphasis | Strong | Delete | InlineCode | Break | Link | Image | HtmlInline
  | FootnoteReference | TextDirective | Emoji;
```

**Positions:** every node has `start` and `end`, UTF-16 offsets into the source string, which is never modified. `pointAt(tree, offset)` gives the 1-based line and column.

**Shapes:** each node type has exactly one shape. All fields are always present, and absent strings are `""`.

**References:** they're resolved at parse time. `link.kind` records the syntax, and `link.label` holds the normalized definition label. Definitions stay in the tree where they were written.

See `src/ast.ts` for the full types and `DECISIONS.md` for every design and conformance decision.

## Conformance and performance

**Conformance.** `bun run scoreboard` prints pass rates per spec section, and `SCOREBOARD.md` keeps the latest:
- cmark-gfm's `spec.txt`: 672 / 672;
- `extensions.txt`: 30 / 30;
- our own `spec/alerts.md`, `spec/emoji.md` and `spec/directives.md`, which includes micromark-extension-directive's fixtures, ported. All 300 pass.

**Performance.** `bun run bench` (Bun) and `bun run bench:node` (Node) run mitata against `Bun.markdown`, markdown-it, marked and micromark. Results are in `BENCHMARKS.md`. End to end on a corpus of 24 READMEs, parse plus HTML is about 2.4–3.5× faster than markdown-it (3.5× on Bun, 2.4× on Node).

## Development

```sh
bun install
bun test                # spec examples, AST invariants, linearity, extensions
bun run scoreboard      # per-section pass rates
bun run bench           # benchmarks (Bun); bench:node for Node
bun run fuzz            # seeded fuzzing (see DECISIONS.md T7)
bun --cpu-prof --cpu-prof-dir=bench/.profiles bench/profile/run.ts parse 5
bun run profile:node parse 5   # same under V8; summarize with bench/profile/summarize.ts
bun run typecheck       # project + src-only (no runtime APIs in src/)
bun run build           # dist/ (ESM + .d.ts)
```
