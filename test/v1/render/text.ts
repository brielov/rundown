// `toText`: plain text, built on `createStringRenderer`. Blocks are separated by a blank
// line; soft breaks become spaces, hard breaks newlines; raw HTML is dropped; images become
// their alt text; footnote references become `[n]`.
import type { Root } from "../ast.ts";
import { render, type Renderer } from "./render.ts";
import { createStringRenderer, join } from "./string.ts";

/** Trims trailing newlines. */
function trimNewlines(s: string): string {
  let end = s.length;
  while (end > 0 && s.charCodeAt(end - 1) === 10) end--;
  return end === s.length ? s : s.slice(0, end);
}

const block = (_node: unknown, children: string[]) => `${join(children)}\n\n`;

let textRenderer: Renderer<string> | null = null;

function createTextRenderer(): Renderer<string> {
  return createStringRenderer({
    nodes: {
      root: (_node, children) => trimNewlines(join(children)).replace(/\n{3,}/g, "\n\n"),
      paragraph: block,
      heading: block,
      leafDirective: block,
      code: (node) => `${node.value}\n`,
      htmlBlock: () => null,
      htmlInline: () => null,
      definition: () => null,
      thematicBreak: () => null,
      list: (_node, children) => `${join(children)}\n`,
      listItem: (_node, children) => `${trimNewlines(join(children))}\n`,
      table: (_node, children) => `${join(children)}\n`,
      tableRow: (_node, children) => `${children.join("\t")}\n`,
      footnoteReference: (node) => `[${node.index}]`,
      footnoteDefinition: (node, children) =>
        node.index === 0 ? null : `[${node.index}] ${join(children)}`,
      inlineCode: (node) => node.value,
      emoji: (node) => node.value,
      break: (node) => (node.hard ? "\n" : " "),
    },
  });
}

/** Renders a tree to plain text. */
export function toText(tree: Root): string {
  textRenderer ??= createTextRenderer();
  return render(tree, textRenderer);
}
