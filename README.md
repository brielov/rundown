# rundown

A very small, very fast Markdown parser for TypeScript: CommonMark and GitHub Flavored Markdown to HTML, or to anything you build from it.

```ts
import { render } from "rundown";

render("# Hello *world*"); // "<h1>Hello <em>world</em></h1>\n"
```

- **Small.** 6.9 KB gzipped in a browser, smaller than marked, markdown-it, commonmark.js, micromark and TanStack Markdown.
- **Fast.** On a 32 KB chat reply, 2.6 to 5.9 times as fast as those on Node, and more than that against micromark (see [Performance](#performance)).
- **Pay for what you import.** Streaming, directives and autolinks are separate modules.
- **Safe by default.** Raw HTML is escaped, and unsafe link and image URLs are dropped.
- **Spec-tested.** Every CommonMark and GFM example that needs no raw HTML.
- **No dependencies.**

## Install

rundown is not on npm. Install it from GitHub and pin a tag or a commit:

```sh
bun add github:brielov/rundown#v2.0.0
```

It ships its TypeScript source, so it needs a runtime or bundler that compiles TypeScript in dependencies, such as Bun.

## What it parses

All of CommonMark except raw HTML, and GFM's tables, strikethrough and task lists. There are no options.

Raw HTML is shown as text. Links and images with a `javascript:`, `vbscript:`, `file:` or non-image `data:` URL keep their text and lose the URL.

## Build something other than HTML

`parse` calls your builder for each element and text, children first, and returns the top-level results. Tags and props are HTML's. `children` is `null` for void elements (`hr`, `br`, `img`, `input`).

```tsx
import { createElement, Fragment, type ReactNode } from "react";
import { type Builder, parse } from "rundown";

const react: Builder<ReactNode> = {
  text: (value) => value,
  element: (tag, props, children) => {
    if (tag === "input")
      return createElement(tag, { type: "checkbox", disabled: true, checked: "checked" in props! });
    const { class: className, ...rest } = props ?? {};
    return createElement(tag, { ...rest, className }, ...(children ?? []));
  },
};

export const Markdown = ({ source }: { source: string }) =>
  createElement(Fragment, null, ...parse(source, react));
```

A builder gets every URL as written: check `href` and `src` yourself when the text is not trusted.

## Streaming

For text that arrives in pieces, such as a model's reply:

```ts
import { stream } from "rundown/stream";

const s = stream();
for await (const piece of reply) {
  const from = s.write(piece);
  // s.blocks[from] and later changed; every block before `from` did not.
}
```

`blocks` holds the HTML of each top-level block, and `blocks.join("")` always equals `render` of the text so far. Finished blocks are not parsed again. The last, open block is, with every piece, so one very long block costs more the longer it gets.

## Directives

`:name[label]{key=value}` in text, `::name` on a line of its own, and `:::name` … `:::` around blocks. Only names you register are directives; everything else stays text.

```ts
import { render } from "rundown";
import { directive } from "rundown/directives";

directive("note", (attrs, label, kind) => ["aside", { class: "note", title: label ?? "" }]);

render(":::note[Careful]\nContent is **Markdown**.\n:::");
```

A handler returns `[tag, props, isVoid]`, or nothing to leave the directive as text. `"*"` handles every name without a handler of its own. Attributes come from the document, so pick the ones you know instead of passing them all on. Handlers can't call `render` or `parse`.

## Autolinks

Bare `https://…`, `www.…` and e-mail addresses become links once this is imported:

```ts
import "rundown/autolink";
```

Directives and autolinks are registered for the whole program.

## Performance

Milliseconds to render a 32 KB chat reply, on Node 22 and Bun 1.5:

| | Node | Bun | Browser, gzip |
|---|---:|---:|---:|
| **rundown** | **0.94** | **0.84** | **6.9 KB** |
| commonmark.js | 2.46 | 2.64 | 45.2 KB |
| TanStack Markdown | 4.07 | 2.89 | 7.1 KB |
| marked | 5.23 | 4.38 | 13.7 KB |
| markdown-it | 5.49 | 3.96 | 40.8 KB |

On text that is mostly raw HTML, marked is about as fast on Node. Bun's native `Bun.markdown` is about three times as fast.

## Development

```sh
bun test                                      # the suite
bun run typecheck && bun run lint
bun run size --check                          # bundle sizes against their budgets
scripts/cap.sh 400 4G bun run perf            # against other parsers
scripts/cap.sh 200 2G bun scripts/oracle.ts   # against v1 on generated documents
```

[docs/design.md](docs/design.md) has the rules, the known differences from other parsers and every check in `scripts/`. `test/v1` is the previous parser, kept only for those checks to compare against. It is not exported: for its AST, footnotes, alerts, emoji or directive registry, pin `v0.1.0`.
