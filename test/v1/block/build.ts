// Converts the closed block-state tree into AST nodes, running the inline pass on each leaf.
// Iterative (explicit stack), so arbitrarily deep block nesting is fine.
import {
  blockquote,
  code,
  containerDirective,
  footnoteDefinition,
  heading,
  htmlBlock,
  list,
  listItem,
  paragraph,
  root,
  text,
  table,
  tableCell,
  tableRow,
  thematicBreak,
  type Block,
  type DirectiveNode,
  type FootnoteDefinition,
  type Inline,
  type ListItem,
  type Root,
  type TableCell,
  type TableRow,
} from "../ast.ts";
import { recordRanges, type DirectiveRecord } from "../directives/registry.ts";
import type { BlockExtension, FinishedBlock, InlineExtension } from "../extension.ts";
import { scanTaskMarker, scanTaskMarkerAt, taskChecked } from "../gfm/footnote.ts";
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
  K_EXT_CONTAINER,
  K_EXT_LEAF,
  K_FOOTNOTE,
  K_HEADING,
  K_HTML,
  K_ITEM,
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

/**
 * Lines `[first, last)` each followed by "\n". Contiguous LF-separated lines without
 * synthetic tab spaces (e.g. top-level fenced code) are one source slice.
 */
function linesValue(s: string, lines: readonly number[], first: number, last: number): string {
  if (last <= first) return "";
  let contiguous = true;
  for (let i = first; i < last; i++) {
    const k = i * 3;
    if (
      lines[k + 2]! !== 0 ||
      (i > first && (lines[k]! !== lines[k - 2]! + 1 || s.charCodeAt(lines[k - 2]!) !== 10))
    ) {
      contiguous = false;
      break;
    }
  }
  if (contiguous) return `${s.slice(lines[first * 3]!, lines[(last - 1) * 3 + 1]!)}\n`;
  let value = "";
  for (let i = first; i < last; i++) value += lineText(s, lines, i);
  return value;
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
  return code(
    b.start,
    b.end,
    b.fenced,
    replaceNul(info),
    replaceNul(linesValue(s, lines, first, last)),
  );
}

function htmlNode(s: string, b: BlockState): Block {
  const lines = b.lines ?? [];
  return htmlBlock(b.start, b.end, replaceNul(linesValue(s, lines, 0, lines.length / 3)));
}

/** The joined text of a leaf, reusing the one built while resolving definitions. */
function leafOf(s: string, c: BlockState): LeafText {
  const cached = c.leaf;
  if (cached !== null && cached.lineCount * 3 === c.lines!.length) return cached;
  return joinLines(s, c.lines!);
}

/** First text offset at or after `from` that isn't a space, tab or line ending. */
function skipLeadingSpace(leaf: LeafText, from: number): number {
  // Verbatim leaves are read on the source (see `LeafText.base`).
  const verbatim = leaf.base >= 0;
  const t = verbatim ? leaf.src : leaf.text;
  const off = verbatim ? leaf.base : 0;
  const end = off + leaf.length;
  let i = off + from;
  while (i < end) {
    const c = t.charCodeAt(i);
    if (c !== 32 && c !== 9 && c !== 10) break;
    i++;
  }
  return i - off;
}

/** Everything the tree builder needs besides the block states (compiled once per parser). */
export interface BuildConfig {
  options: ResolvedOptions;
  inline: readonly InlineExtension[];
  /** Directive recording for the registry, or null. */
  record: DirectiveRecord | null;
}

function isDirective(node: Block): node is Block & DirectiveNode {
  return node.type === "leafDirective" || node.type === "containerDirective";
}

class TreeBuilder {
  private readonly s: string;
  private readonly p: BlockParser;
  private readonly options: ResolvedOptions;
  private readonly inline: InlineParser;
  private readonly record: DirectiveRecord | null;
  readonly tree: Root;

  constructor(p: BlockParser, config: BuildConfig) {
    const options = config.options;
    this.p = p;
    this.s = p.s;
    this.options = options;
    this.record = config.record;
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
      extensions: config.inline,
      record: config.record,
      strictTextDirectives: options.strictTextDirectives,
    });
  }

  /** A paragraph from its line `fromLine` (alerts drop the marker line). */
  private paragraphNode(c: BlockState, out: Block[], taskFrom: number, fromLine = 0): void {
    if (fromLine === 0 && c.definitions !== null) for (const d of c.definitions) out.push(d);
    const leaf = fromLine === 0 ? leafOf(this.s, c) : joinLines(this.s, c.lines!, fromLine);
    const base = fromLine > 0 ? 0 : taskFrom >= 0 ? taskFrom : c.contentFrom;
    const from = skipLeadingSpace(leaf, base);
    const start = from > 0 || fromLine > 0 ? leaf.toSource(from) : c.start;
    const children = this.inline.parse(leaf, from);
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
    let children: Inline[] = [];
    let start = c.start;
    if (c.lines !== null) {
      const leaf = leafOf(this.s, c);
      const from = skipLeadingSpace(leaf, c.contentFrom);
      if (c.setext && c.contentFrom > 0) start = leaf.toSource(from);
      children = this.inline.parse(leaf, from);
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
        cells.push(tableCell(a, b, b > a ? this.inline.parse(cellText(s, a, b), 0) : []));
      }
      rows.push(tableRow(r.start, r.end, r.head, cells));
    }
    return table(c.start, c.end, c.align!, rows);
  }

  /** Inline content of a single-line source range, unparsed-trimmed (directive labels). */
  private inlineRange(start: number, end: number): Inline[] {
    const leaf = new LeafText();
    leaf.src = this.s;
    leaf.length = end - start;
    leaf.base = start;
    leaf.lineCount = 1;
    return this.inline.parseLabel(leaf, 0, leaf.length);
  }

  /** Builds an extension block's node (`children` for containers). Never throws. */
  private finishExtension(b: BlockState, children: Block[]): Block {
    const lines: [number, number][] = [];
    const l = b.lines;
    if (l !== null) for (let i = 0; i < l.length; i += 3) lines.push([l[i]!, l[i + 1]!]);
    const block: FinishedBlock = {
      source: this.s,
      start: b.start,
      end: b.end,
      lines,
      children,
      parseInline: (start, end) => this.inlineRange(start, end),
    };
    try {
      return (b.ext as BlockExtension).finish(b.extState, block);
    } catch {
      // A failing extension leaves its source as a paragraph.
      return paragraph(b.start, b.end, [text(b.start, b.end, this.s.slice(b.start, b.end))]);
    }
  }

  /** Records a directive block node for the registry (with attribute ranges, if known). */
  private recordBlock(node: Block, array: Block[], index: number, state: unknown, slot = -1): void {
    const record = this.record;
    if (record === null || !isDirective(node)) return;
    if (slot >= 0) record.set(slot, node, array, index);
    else record.add(node, array, index);
    const st = state as { pairs?: string[] | null; ranges?: number[] | null } | null;
    if (st?.pairs) recordRanges(record, node, st.pairs, st.ranges!, (o) => o);
  }

  /** Task marker offset in an item's first paragraph, or -1. Sets the item's `checked`. */
  private taskMarker(item: BlockState, c: BlockState): number {
    if (!this.options.tasklists || c.lines === null) return -1;
    let after: number;
    if (c.contentFrom === 0) {
      // On the first source line directly (no join): paragraph lines have no synthetic spaces,
      // so text offsets on that line equal source offsets minus its start.
      const at = scanTaskMarkerAt(this.s, c.lines[0]!, c.lines[1]!);
      after = at < 0 ? -1 : at - c.lines[0]!;
    } else {
      after = scanTaskMarker(joinLines(this.s, c.lines).text, c.contentFrom);
    }
    if (after >= 0) (item.node as ListItem).checked = taskChecked;
    return after;
  }

  build(): Root {
    const p = this.p;
    // Explicit stack of (state, next child index, output array).
    const states: BlockState[] = [p.root];
    const indices: number[] = [0];
    const outs: Block[][] = [this.tree.children];
    // Extension containers are finished after their children: their slot in the parent.
    const slotArrays: (Block[] | null)[] = [null];
    const slotIndices: number[] = [-1];
    // Their registry entries, reserved on entry so they precede their children's (or -1).
    const recordSlots: number[] = [-1];
    // Next unconsumed definition group of each state: groups are in nondecreasing index order.
    const groupCursors: number[] = [0];

    while (states.length > 0) {
      const top = states.length - 1;
      const b = states[top]!;
      const i = indices[top]!;
      const out = outs[top]!;
      const groups = p.definitionGroups.get(b);
      if (groups !== undefined) {
        let g = groupCursors[top]!;
        for (; g < groups.length && groups[g]!.index === i; g++) {
          for (const d of groups[g]!.definitions) out.push(d);
        }
        groupCursors[top] = g;
      }
      if (i >= b.children.length) {
        states.pop();
        indices.pop();
        outs.pop();
        const slotArray = slotArrays.pop()!;
        const slotIndex = slotIndices.pop()!;
        const recordSlot = recordSlots.pop()!;
        groupCursors.pop();
        if (slotArray !== null) {
          const node = this.finishExtension(b, out);
          slotArray[slotIndex] = node;
          this.recordBlock(node, slotArray, slotIndex, b.extState, recordSlot);
        }
        release(b);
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
        case K_EXT_LEAF: {
          const node = this.finishExtension(c, []);
          out.push(node);
          this.recordBlock(node, out, out.length - 1, c.extState);
          break;
        }
        case K_EXT_CONTAINER:
          out.push(null as unknown as Block); // filled when its children are done
          states.push(c);
          indices.push(0);
          outs.push([]);
          slotArrays.push(out);
          slotIndices.push(out.length - 1);
          recordSlots.push(this.record === null ? -1 : this.record.reserve());
          groupCursors.push(0);
          break;
        case K_BLOCKQUOTE: {
          const type = b === p.root && this.options.alerts ? this.alertType(c) : null;
          if (type !== null) {
            // GitHub alert: the same concept as a `:::type` container directive.
            const node = containerDirective(
              c.start,
              c.end,
              "alert",
              type,
              Object.create(null),
              [],
              [],
            );
            out.push(node);
            if (this.record !== null) this.record.add(node, out, out.length - 1);
            const first = c.children[0]!;
            if (first.lines!.length > 3) this.paragraphNode(first, node.children, -1, 1);
            states.push(c);
            indices.push(1);
            outs.push(node.children);
            slotArrays.push(null);
            slotIndices.push(-1);
            recordSlots.push(-1);
            groupCursors.push(0);
            break;
          }
          const node = blockquote(c.start, c.end, []);
          out.push(node);
          states.push(c);
          indices.push(0);
          outs.push(node.children);
          slotArrays.push(null);
          slotIndices.push(-1);
          recordSlots.push(-1);
          groupCursors.push(0);
          break;
        }
        case K_FOOTNOTE: {
          const node = c.node as FootnoteDefinition;
          out.push(node);
          states.push(c);
          indices.push(0);
          outs.push(node.children);
          slotArrays.push(null);
          slotIndices.push(-1);
          recordSlots.push(-1);
          groupCursors.push(0);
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
          slotArrays.push(null);
          slotIndices.push(-1);
          recordSlots.push(-1);
          groupCursors.push(0);
          break;
        }
        case K_ITEM: {
          const node = listItem(c.start, c.end, null, []);
          c.node = node;
          (out as unknown as ListItem[]).push(node);
          states.push(c);
          indices.push(0);
          outs.push(node.children);
          slotArrays.push(null);
          slotIndices.push(-1);
          recordSlots.push(-1);
          groupCursors.push(0);
          break;
        }
      }
    }
    release(p.root);
    this.inline.release();
    return this.tree;
  }
}

const NO_STATES: BlockState[] = [];

/**
 * Drops a finished container's references to its block states and their content. A parse
 * that spans scavenges can get its states promoted to the old generation; dead old objects
 * are scavenge roots until the next full GC, so their references would keep the rest of the
 * document's young objects alive (and promote them in turn).
 */
function release(b: BlockState): void {
  const kids = b.children;
  for (let i = 0; i < kids.length; i++) {
    const c = kids[i]!;
    c.lines = null;
    c.leaf = null;
    c.definitions = null;
    c.node = null;
    c.parent = null;
  }
  b.children = NO_STATES;
}

export function buildTree(p: BlockParser, config: BuildConfig): Root {
  const tree = new TreeBuilder(p, config).build();
  p.release();
  return tree;
}
