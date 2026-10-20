// Converts the closed block-state tree into AST nodes, running the inline pass on each leaf.
// Iterative (explicit stack), so arbitrarily deep block nesting is fine.
import {
  blockquote,
  code,
  heading,
  htmlBlock,
  list,
  listItem,
  paragraph,
  root,
  thematicBreak,
  type Block,
  type Inline,
  type ListItem,
  type Root,
} from "../ast.ts";
import { InlineParser } from "../inline/parser.ts";
import type { ResolvedOptions } from "../options.ts";
import { replaceNul, unescapeString } from "../util/unescape.ts";
import { joinLines } from "./content.ts";
import type { BlockParser } from "./parser.ts";
import {
  type BlockState,
  K_BLOCKQUOTE,
  K_CODE,
  K_HEADING,
  K_HTML,
  K_ITEM,
  K_LIST,
  K_PARAGRAPH,
  K_THEMATIC,
} from "./state.ts";

function isBlankLine(s: string, start: number, end: number): boolean {
  for (let i = start; i < end; i++) {
    const c = s.charCodeAt(i);
    if (c !== 32 && c !== 9) return false;
  }
  return true;
}

/** Raw text of line `i` of a leaf (with synthetic tab spaces), plus "\n". */
function lineText(s: string, lines: readonly number[], i: number): string {
  const k = i * 3;
  const extra = lines[k + 2]!;
  const t = s.slice(lines[k]!, lines[k + 1]!);
  return extra > 0 ? `${" ".repeat(extra)}${t}\n` : `${t}\n`;
}

function codeNode(p: BlockParser, b: BlockState): Block {
  const s = p.s;
  const lines = b.lines ?? [];
  const n = lines.length / 3;
  let info = "";
  let first = 0;
  let last = n;
  if (b.fenced) {
    if (n > 0) {
      const raw = lineText(s, lines, 0);
      info = unescapeString(raw.slice(0, -1)).trim();
      first = 1;
    }
  } else {
    while (last > 0 && isBlankLine(s, lines[(last - 1) * 3]!, lines[(last - 1) * 3 + 1]!)) last--;
  }
  let value = "";
  for (let i = first; i < last; i++) value += lineText(s, lines, i);
  return code(b.start, b.end, b.fenced, replaceNul(info), replaceNul(value));
}

function htmlNode(p: BlockParser, b: BlockState): Block {
  const lines = b.lines ?? [];
  let value = "";
  for (let i = 0; i < lines.length / 3; i++) value += lineText(p.s, lines, i);
  return htmlBlock(b.start, b.end, replaceNul(value));
}

/** Inline content of a paragraph or heading, after any definitions. */
function inlineContent(
  p: BlockParser,
  inline: InlineParser,
  b: BlockState,
): { start: number; children: Inline[] } {
  const children: Inline[] = [];
  if (b.lines === null) return { start: b.start, children };
  const leaf = joinLines(p.s, b.lines);
  let from = b.contentFrom;
  const t = leaf.text;
  while (from < t.length) {
    const c = t.charCodeAt(from);
    if (c !== 32 && c !== 9 && c !== 10) break;
    from++;
  }
  inline.parse(leaf, from, children);
  return { start: b.contentFrom > 0 ? leaf.toSource(from) : b.start, children };
}

export function buildTree(p: BlockParser, options: ResolvedOptions): Root {
  const tree = root(p.s, []);
  tree.definitions = p.definitions;
  const inline = new InlineParser({
    source: p.s,
    definitions: p.definitions,
    strikethrough: options.strikethrough,
    footnotes: options.footnotes,
  });

  // Explicit stack of (state, next child index, output array).
  const states: BlockState[] = [p.root];
  const indices: number[] = [0];
  const outs: Block[][] = [tree.children];

  while (states.length > 0) {
    const top = states.length - 1;
    const b = states[top]!;
    const i = indices[top]!;
    const out = outs[top]!;
    const groups = p.definitionGroups.get(b);
    if (groups !== undefined) {
      for (const g of groups) if (g.index === i) for (const d of g.definitions) out.push(d);
    }
    if (i >= b.children.length) {
      states.pop();
      indices.pop();
      outs.pop();
      continue;
    }
    indices[top] = i + 1;
    const c = b.children[i]!;
    switch (c.kind) {
      case K_PARAGRAPH: {
        if (c.definitions !== null) for (const d of c.definitions) out.push(d);
        const { start, children } = inlineContent(p, inline, c);
        out.push(paragraph(start, c.end, children));
        break;
      }
      case K_HEADING: {
        if (c.definitions !== null) for (const d of c.definitions) out.push(d);
        const content = inlineContent(p, inline, c);
        const start = c.setext && c.contentFrom > 0 ? content.start : c.start;
        out.push(heading(start, c.end, c.level, content.children));
        break;
      }
      case K_CODE:
        out.push(codeNode(p, c));
        break;
      case K_HTML:
        out.push(htmlNode(p, c));
        break;
      case K_THEMATIC:
        out.push(thematicBreak(c.start, c.end));
        break;
      case K_BLOCKQUOTE: {
        const node = blockquote(c.start, c.end, []);
        out.push(node);
        states.push(c);
        indices.push(0);
        outs.push(node.children);
        break;
      }
      case K_LIST: {
        const node = list(c.start, c.end, c.ordered, c.ordered ? c.startNumber : null, c.tight, []);
        out.push(node);
        states.push(c);
        indices.push(0);
        outs.push(node.children as unknown as Block[]);
        break;
      }
      case K_ITEM: {
        const node: ListItem = listItem(c.start, c.end, null, []);
        (out as unknown as ListItem[]).push(node);
        states.push(c);
        indices.push(0);
        outs.push(node.children);
        break;
      }
    }
  }
  return tree;
}
