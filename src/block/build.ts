// Converts the closed block-state tree into AST nodes, running the inline pass on each leaf.
// Iterative (explicit stack), so arbitrarily deep block nesting is fine.
import {
  blockquote,
  code,
  containerDirective,
  footnoteDefinition,
  heading,
  htmlBlock,
  leafDirective,
  list,
  listItem,
  paragraph,
  root,
  table,
  tableCell,
  tableRow,
  thematicBreak,
  type Block,
  type FootnoteDefinition,
  type Inline,
  type ListItem,
  type Root,
  type TableCell,
  type TableRow,
} from "../ast.ts";
import { scanTaskMarker, taskChecked } from "../gfm/footnote.ts";
import { cellText } from "../gfm/table.ts";
import { InlineParser } from "../inline/parser.ts";
import type { ResolvedOptions } from "../options.ts";
import { normalizeLabel } from "../util/normalize.ts";
import { replaceNul, unescapeString } from "../util/unescape.ts";
import { joinLines, LeafText } from "./content.ts";
import type { BlockParser } from "./parser.ts";
import {
  type BlockState,
  K_BLOCKQUOTE,
  K_CODE,
  K_CONTAINER_DIRECTIVE,
  K_FOOTNOTE,
  K_HEADING,
  K_HTML,
  K_ITEM,
  K_LEAF_DIRECTIVE,
  K_LIST,
  K_PARAGRAPH,
  K_TABLE,
  K_THEMATIC,
} from "./state.ts";

const ALERT_TYPES = new Set(["note", "tip", "important", "warning", "caution"]);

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

function codeNode(s: string, b: BlockState): Block {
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

function htmlNode(s: string, b: BlockState): Block {
  const lines = b.lines ?? [];
  let value = "";
  for (let i = 0; i < lines.length / 3; i++) value += lineText(s, lines, i);
  return htmlBlock(b.start, b.end, replaceNul(value));
}

/** First text offset at or after `from` that isn't a space, tab or line ending. */
function skipLeadingSpace(t: string, from: number): number {
  while (from < t.length) {
    const c = t.charCodeAt(from);
    if (c !== 32 && c !== 9 && c !== 10) break;
    from++;
  }
  return from;
}

class TreeBuilder {
  private readonly s: string;
  private readonly p: BlockParser;
  private readonly options: ResolvedOptions;
  private readonly inline: InlineParser;
  readonly tree: Root;

  constructor(p: BlockParser, options: ResolvedOptions) {
    this.p = p;
    this.s = p.s;
    this.options = options;
    const tree = root(p.s, []);
    tree.definitions = p.definitions;
    // Footnote definitions get their nodes up front so references resolve in one pass;
    // the first definition of a label wins.
    for (const st of p.footnotes) {
      const node = footnoteDefinition(st.start, st.end, st.label, []);
      st.node = node;
      const key = normalizeLabel(st.label);
      if (key !== "" && !tree.footnotes.has(key)) tree.footnotes.set(key, node);
    }
    this.tree = tree;
    this.inline = new InlineParser({
      source: p.s,
      definitions: p.definitions,
      footnotes: options.footnotes ? tree.footnotes : null,
      strikethrough: options.strikethrough,
      autolinks: options.autolinks,
      emoji: options.emoji,
      strictTextDirectives: options.strictTextDirectives,
    });
  }

  /** A paragraph from its line `fromLine` (alerts drop the marker line). */
  private paragraphNode(c: BlockState, out: Block[], taskFrom: number, fromLine = 0): void {
    if (fromLine === 0 && c.definitions !== null) for (const d of c.definitions) out.push(d);
    const leaf = joinLines(this.s, c.lines!, fromLine);
    const base = fromLine > 0 ? 0 : taskFrom >= 0 ? taskFrom : c.contentFrom;
    const from = skipLeadingSpace(leaf.text, base);
    const start = from > 0 || fromLine > 0 ? leaf.toSource(from) : c.start;
    const children: Inline[] = [];
    this.inline.parse(leaf, from, children);
    // A task marker followed by nothing leaves no paragraph (like cmark-gfm).
    if (taskFrom >= 0 && children.length === 0) return;
    out.push(paragraph(start, c.end, children));
  }

  /**
   * GitHub alert type of a top-level block quote: its first block is a paragraph whose first
   * line is exactly `[!TYPE]` (trailing spaces allowed, type case-insensitive). Else null.
   */
  private alertType(bq: BlockState): string | null {
    const first = bq.children[0];
    if (first === undefined || first.kind !== K_PARAGRAPH || first.lines === null) return null;
    const groups = this.p.definitionGroups.get(bq);
    if (groups !== undefined && groups.some((g) => g.index === 0)) return null;
    const s = this.s;
    const a = first.lines[0]!;
    let e = first.lines[1]!;
    while (e > a && (s.charCodeAt(e - 1) === 32 || s.charCodeAt(e - 1) === 9)) e--;
    if (
      e - a < 4 ||
      s.charCodeAt(a) !== 91 ||
      s.charCodeAt(a + 1) !== 33 ||
      s.charCodeAt(e - 1) !== 93
    )
      return null;
    const type = s.slice(a + 2, e - 1).toLowerCase();
    return ALERT_TYPES.has(type) ? type : null;
  }

  private headingNode(c: BlockState, out: Block[]): void {
    if (c.definitions !== null) for (const d of c.definitions) out.push(d);
    const children: Inline[] = [];
    let start = c.start;
    if (c.lines !== null) {
      const leaf = joinLines(this.s, c.lines);
      const from = skipLeadingSpace(leaf.text, c.contentFrom);
      if (c.setext && c.contentFrom > 0) start = leaf.toSource(from);
      this.inline.parse(leaf, from, children);
    }
    out.push(heading(start, c.end, c.level, children));
  }

  private tableNode(c: BlockState): Block {
    const s = this.s;
    const rows: TableRow[] = [];
    for (const r of c.children) {
      const cells: TableCell[] = [];
      const lines = r.lines!;
      for (let i = 0; i < lines.length; i += 3) {
        const a = lines[i]!;
        const b = lines[i + 1]!;
        const children: Inline[] = [];
        if (b > a) this.inline.parse(cellText(s, a, b), 0, children);
        cells.push(tableCell(a, b, children));
      }
      rows.push(tableRow(r.start, r.end, r.head, cells));
    }
    return table(c.start, c.end, c.align!, rows);
  }

  /** Inline content of a leaf/container directive label (a single-line source range). */
  private directiveLabel(c: BlockState): Inline[] {
    if (c.labelStart < 0) return [];
    const leaf = new LeafText();
    leaf.text = this.s.slice(c.labelStart, c.labelEnd);
    leaf.base = c.labelStart;
    leaf.lineCount = 1;
    return this.inline.parseLabel(leaf, 0, leaf.text.length);
  }

  /** Task marker offset in an item's first paragraph, or -1. Sets the item's `checked`. */
  private taskMarker(item: BlockState, c: BlockState): number {
    if (!this.options.tasklists || c.lines === null) return -1;
    const after = scanTaskMarker(joinLines(this.s, c.lines).text, c.contentFrom);
    if (after >= 0) (item.node as ListItem).checked = taskChecked;
    return after;
  }

  build(): Root {
    const p = this.p;
    // Explicit stack of (state, next child index, output array).
    const states: BlockState[] = [p.root];
    const indices: number[] = [0];
    const outs: Block[][] = [this.tree.children];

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
        case K_PARAGRAPH:
          // GFM task list item: an item whose first block is a paragraph starting with `[ ]`.
          this.paragraphNode(c, out, b.kind === K_ITEM && i === 0 ? this.taskMarker(b, c) : -1);
          break;
        case K_HEADING:
          this.headingNode(c, out);
          break;
        case K_CODE:
          out.push(codeNode(this.s, c));
          break;
        case K_HTML:
          out.push(htmlNode(this.s, c));
          break;
        case K_THEMATIC:
          out.push(thematicBreak(c.start, c.end));
          break;
        case K_TABLE:
          out.push(this.tableNode(c));
          break;
        case K_LEAF_DIRECTIVE:
          out.push(leafDirective(c.start, c.end, c.name, c.attributes!, this.directiveLabel(c)));
          break;
        case K_CONTAINER_DIRECTIVE: {
          const label = this.directiveLabel(c);
          const node = containerDirective(
            c.start,
            c.end,
            "directive",
            c.name,
            c.attributes!,
            label,
            [],
          );
          out.push(node);
          states.push(c);
          indices.push(0);
          outs.push(node.children);
          break;
        }
        case K_BLOCKQUOTE: {
          const type = b === p.root && this.options.alerts ? this.alertType(c) : null;
          if (type !== null) {
            // GitHub alert: the same concept as a `:::type` container directive.
            const node = containerDirective(c.start, c.end, "alert", type, {}, [], []);
            out.push(node);
            const first = c.children[0]!;
            if (first.lines!.length > 3) this.paragraphNode(first, node.children, -1, 1);
            states.push(c);
            indices.push(1);
            outs.push(node.children);
            break;
          }
          const node = blockquote(c.start, c.end, []);
          out.push(node);
          states.push(c);
          indices.push(0);
          outs.push(node.children);
          break;
        }
        case K_FOOTNOTE: {
          const node = c.node as FootnoteDefinition;
          out.push(node);
          states.push(c);
          indices.push(0);
          outs.push(node.children);
          break;
        }
        case K_LIST: {
          const node = list(
            c.start,
            c.end,
            c.ordered,
            c.ordered ? c.startNumber : null,
            c.tight,
            [],
          );
          out.push(node);
          states.push(c);
          indices.push(0);
          outs.push(node.children as unknown as Block[]);
          break;
        }
        case K_ITEM: {
          const node = listItem(c.start, c.end, null, []);
          c.node = node;
          (out as unknown as ListItem[]).push(node);
          states.push(c);
          indices.push(0);
          outs.push(node.children);
          break;
        }
      }
    }
    return this.tree;
  }
}

export function buildTree(p: BlockParser, options: ResolvedOptions): Root {
  return new TreeBuilder(p, options).build();
}
