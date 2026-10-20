// Open/closed block state during the block pass. Every block kind shares this one class so
// all states have the same shape; kind-specific fields are simply unused elsewhere.
import type { Definition, TableAlign } from "../ast.ts";
import type { BlockExtension } from "../extension.ts";
import type { LeafText } from "./content.ts";

export const K_DOCUMENT = 0;
export const K_BLOCKQUOTE = 1;
export const K_LIST = 2;
export const K_ITEM = 3;
export const K_CODE = 4;
export const K_HTML = 5;
export const K_PARAGRAPH = 6;
export const K_HEADING = 7;
export const K_THEMATIC = 8;
export const K_TABLE = 9;
export const K_TABLE_ROW = 10;
export const K_FOOTNOTE = 11;
/** A leaf block from a block extension (e.g. `::name` leaf directives). */
export const K_EXT_LEAF = 12;
/** A container block from a block extension (e.g. `:::name` container directives). */
export const K_EXT_CONTAINER = 13;

// Boolean fields, packed into `BlockState.flags`.
const F_OPEN = 1;
const F_LAST_LINE_BLANK = 2;
const F_LAST_LINE_CHECKED = 4;
const F_ORDERED = 8;
const F_TIGHT = 16;
const F_FENCED = 32;
const F_SETEXT = 64;
const F_EMPTY = 128;
const F_TABLE_VISITED = 256;
const F_HEAD = 512;

/**
 * Block state. A document keeps one per block alive until the tree is built, so the object is
 * kept small: booleans share a bit field and kind-specific integers share four slots
 * (`i0`–`i3`), both behind accessors. Each overlapping field is only read for its own kinds.
 */
export class BlockState {
  kind: number;
  parent: BlockState | null;
  children: BlockState[] = [];
  flags = F_OPEN | F_TIGHT;
  /** Source offsets. `end` grows as content is added; finalize folds in the last child. */
  start: number;
  end: number;
  /** 1-based line on which the block started. */
  startLine: number;
  /** Leaf content lines as triples [srcStart, srcEnd, extraSpaces]. */
  lines: number[] | null = null;
  // Kind-specific integers; see the accessors.
  i0 = 0;
  i1 = 0;
  i2 = 0;
  i3 = 0;

  // Paragraphs: definitions pulled from the start, and the text offset after them.
  definitions: Definition[] | null = null;
  /** Joined text built while resolving definitions (reused by the tree builder). */
  leaf: LeafText | null = null;

  /** Table column alignments. */
  align: TableAlign[] | null = null;

  // Footnote definitions.
  label = "";
  /** The AST node, created before inline parsing so references can resolve. */
  node: unknown = null;

  // Extension blocks.
  ext: BlockExtension | null = null;
  extState: unknown = null;
  /** Number of extension containers among this block and its ancestors. */
  extDepth = 0;

  constructor(kind: number, parent: BlockState | null, start: number, startLine: number) {
    this.kind = kind;
    this.parent = parent;
    this.start = start;
    this.end = start;
    this.startLine = startLine;
  }

  get lastChild(): BlockState | null {
    const c = this.children;
    return c.length === 0 ? null : c[c.length - 1]!;
  }

  private flag(f: number, v: boolean): void {
    this.flags = v ? this.flags | f : this.flags & ~f;
  }

  get open(): boolean {
    return (this.flags & F_OPEN) !== 0;
  }
  set open(v: boolean) {
    this.flag(F_OPEN, v);
  }
  get lastLineBlank(): boolean {
    return (this.flags & F_LAST_LINE_BLANK) !== 0;
  }
  set lastLineBlank(v: boolean) {
    this.flag(F_LAST_LINE_BLANK, v);
  }
  get lastLineChecked(): boolean {
    return (this.flags & F_LAST_LINE_CHECKED) !== 0;
  }
  set lastLineChecked(v: boolean) {
    this.flag(F_LAST_LINE_CHECKED, v);
  }

  // Lists and items.
  get ordered(): boolean {
    return (this.flags & F_ORDERED) !== 0;
  }
  set ordered(v: boolean) {
    this.flag(F_ORDERED, v);
  }
  get tight(): boolean {
    return (this.flags & F_TIGHT) !== 0;
  }
  set tight(v: boolean) {
    this.flag(F_TIGHT, v);
  }
  /** Bullet char, or the delimiter (`.`/`)`) of an ordered list. */
  get marker(): number {
    return this.i0;
  }
  set marker(v: number) {
    this.i0 = v;
  }
  get startNumber(): number {
    return this.i1;
  }
  set startNumber(v: number) {
    this.i1 = v;
  }
  get markerOffset(): number {
    return this.i2;
  }
  set markerOffset(v: number) {
    this.i2 = v;
  }
  get padding(): number {
    return this.i3;
  }
  set padding(v: number) {
    this.i3 = v;
  }

  // Code blocks.
  get fenced(): boolean {
    return (this.flags & F_FENCED) !== 0;
  }
  set fenced(v: boolean) {
    this.flag(F_FENCED, v);
  }
  get fenceChar(): number {
    return this.i0;
  }
  set fenceChar(v: number) {
    this.i0 = v;
  }
  get fenceLength(): number {
    return this.i1;
  }
  set fenceLength(v: number) {
    this.i1 = v;
  }
  get fenceOffset(): number {
    return this.i2;
  }
  set fenceOffset(v: number) {
    this.i2 = v;
  }

  // Headings (`contentFrom` carries over from a setext heading's paragraph).
  get level(): number {
    return this.i0;
  }
  set level(v: number) {
    this.i0 = v;
  }
  get setext(): boolean {
    return (this.flags & F_SETEXT) !== 0;
  }
  set setext(v: boolean) {
    this.flag(F_SETEXT, v);
  }

  // HTML blocks.
  get htmlType(): number {
    return this.i0;
  }
  set htmlType(v: number) {
    this.i0 = v;
  }

  // Paragraphs.
  /** Text offset after the definitions pulled from the start. */
  get contentFrom(): number {
    return this.i3;
  }
  set contentFrom(v: number) {
    this.i3 = v;
  }
  /** Paragraph content was entirely definitions (the node is dropped). */
  get empty(): boolean {
    return (this.flags & F_EMPTY) !== 0;
  }
  set empty(v: boolean) {
    this.flag(F_EMPTY, v);
  }
  /** A failed table header check (cmark-gfm's TABLE_VISITED); don't retry. */
  get tableVisited(): boolean {
    return (this.flags & F_TABLE_VISITED) !== 0;
  }
  set tableVisited(v: boolean) {
    this.flag(F_TABLE_VISITED, v);
  }

  // Tables and rows. Rows keep their cells as [start, end, 0] triples in `lines`.
  get columns(): number {
    return this.i0;
  }
  set columns(v: number) {
    this.i0 = v;
  }
  get rowCount(): number {
    return this.i1;
  }
  set rowCount(v: number) {
    this.i1 = v;
  }
  get cellCount(): number {
    return this.i2;
  }
  set cellCount(v: number) {
    this.i2 = v;
  }
  /** Row: the header row. */
  get head(): boolean {
    return (this.flags & F_HEAD) !== 0;
  }
  set head(v: boolean) {
    this.flag(F_HEAD, v);
  }
}

export function canContain(parentKind: number, childKind: number): boolean {
  switch (parentKind) {
    case K_DOCUMENT:
    case K_BLOCKQUOTE:
    case K_ITEM:
    case K_FOOTNOTE:
    case K_EXT_CONTAINER:
      return childKind !== K_ITEM && childKind !== K_TABLE_ROW;
    case K_LIST:
      return childKind === K_ITEM;
    default:
      return false;
  }
}

export function acceptsLines(kind: number): boolean {
  return kind === K_PARAGRAPH || kind === K_HEADING || kind === K_CODE || kind === K_EXT_LEAF;
}
