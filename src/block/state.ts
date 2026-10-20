// Open/closed block state during the block pass. Every block kind shares this one class so
// all states have the same shape; kind-specific fields are simply unused elsewhere.
import type { Definition, TableAlign } from "../ast.ts";
import type { BlockExtension } from "../extension.ts";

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

export class BlockState {
  kind: number;
  parent: BlockState | null;
  children: BlockState[] = [];
  open = true;
  /** Source offsets. `end` grows as content is added; finalize folds in the last child. */
  start: number;
  end: number;
  /** 1-based line on which the block started. */
  startLine: number;
  lastLineBlank = false;
  lastLineChecked = false;
  /** Leaf content lines as triples [srcStart, srcEnd, extraSpaces]. */
  lines: number[] | null = null;

  // Lists and items.
  ordered = false;
  /** Bullet char, or the delimiter (`.`/`)`) of an ordered list. */
  marker = 0;
  startNumber = 0;
  markerOffset = 0;
  padding = 0;
  tight = true;

  // Code blocks.
  fenced = false;
  fenceChar = 0;
  fenceLength = 0;
  fenceOffset = 0;

  // Headings.
  level = 0;
  setext = false;

  // HTML blocks.
  htmlType = 0;

  // Paragraphs: definitions pulled from the start, and the text offset after them.
  definitions: Definition[] | null = null;
  contentFrom = 0;
  /** Paragraph content was entirely definitions (the node is dropped). */
  empty = false;
  /** Paragraph: a failed table header check (cmark-gfm's TABLE_VISITED); don't retry. */
  tableVisited = false;

  // Tables and rows. Rows keep their cells as [start, end, 0] triples in `lines`.
  align: TableAlign[] | null = null;
  columns = 0;
  rowCount = 0;
  cellCount = 0;
  head = false;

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
