// The syntax tree.
//
// Shape rules (see DECISIONS.md, "AST"):
// - Every node is `{ type, start, end, ...fields, children? }`, built by exactly one factory
//   below that assigns every field in that order. No field is optional or added later, so
//   each node type has a single hidden class/structure in V8 and JavaScriptCore.
// - `start`/`end` are UTF-16 offsets into the original source string (`end` exclusive).
//   Line/column is computed lazily (see position.ts) and never stored.
// - Block and inline nodes are separate unions; `children` is typed precisely.
// - Absent strings are `""` (e.g. `link.title`, `code.info`). `null` appears only where it
//   carries meaning (`list.startNumber` of bullet lists, `link.label` of non-references).
//
// The node maps are interfaces so extensions can add node types by declaration merging:
//
//   declare module "markdown-parser" {
//     interface InlineNodeMap { mark: Mark }
//   }
//
// Augmentations are global to the program: once any module augments a map, every `Inline`
// (or `Block`) in the program includes the new type, whether or not that parser instance
// registered the extension.
//
// Annotations: only directives carry a `data` field (filled by the directive registry). To
// annotate other nodes, use a `WeakMap<Node, T>` keyed by node, or compute it in a render
// callback from `ctx`; don't add fields to nodes (that changes their shape).

// ---------------------------------------------------------------------------
// Block nodes

export interface Root {
  type: "root";
  start: number;
  end: number;
  /** The exact string that was parsed. */
  source: string;
  /**
   * Link reference definitions by normalized label. Duplicates stay in the tree as
   * `definition` nodes; the first one in document order wins here.
   */
  definitions: Map<string, Definition>;
  /** Footnote definitions by normalized label (first definition wins). */
  footnotes: Map<string, FootnoteDefinition>;
  children: Block[];
}

export interface Paragraph {
  type: "paragraph";
  start: number;
  end: number;
  children: Inline[];
}

export interface Heading {
  type: "heading";
  start: number;
  end: number;
  /** 1–6. */
  depth: number;
  children: Inline[];
}

export interface ThematicBreak {
  type: "thematicBreak";
  start: number;
  end: number;
}

export interface Blockquote {
  type: "blockquote";
  start: number;
  end: number;
  children: Block[];
}

export interface List {
  type: "list";
  start: number;
  end: number;
  ordered: boolean;
  /** Start number of an ordered list; `null` for bullet lists. */
  startNumber: number | null;
  /** Tight lists render their items' paragraphs without `<p>`. */
  tight: boolean;
  children: ListItem[];
}

export interface ListItem {
  type: "listItem";
  start: number;
  end: number;
  /** GFM task list state: `null` when the item is not a task. */
  checked: boolean | null;
  children: Block[];
}

export interface Code {
  type: "code";
  start: number;
  end: number;
  /** `true` for fenced code, `false` for indented code. */
  fenced: boolean;
  /** The info string after the opening fence, unescaped and trimmed; `""` if none. */
  info: string;
  value: string;
}

export interface HtmlBlock {
  type: "htmlBlock";
  start: number;
  end: number;
  value: string;
}

export interface Definition {
  type: "definition";
  start: number;
  end: number;
  /** The label as written, without brackets. */
  label: string;
  url: string;
  title: string;
}

export type TableAlign = "left" | "center" | "right" | null;

export interface Table {
  type: "table";
  start: number;
  end: number;
  /** One entry per column. */
  align: TableAlign[];
  /** The first row is the header row. */
  children: TableRow[];
}

export interface TableRow {
  type: "tableRow";
  start: number;
  end: number;
  head: boolean;
  children: TableCell[];
}

export interface TableCell {
  type: "tableCell";
  start: number;
  end: number;
  children: Inline[];
}

export interface FootnoteDefinition {
  type: "footnoteDefinition";
  start: number;
  end: number;
  /** The label as written, without `[^` and `]`. */
  label: string;
  /** 1-based number in order of first reference; 0 if never referenced. */
  index: number;
  /** How many references point at this definition. */
  referenceCount: number;
  children: Block[];
}

export interface LeafDirective<Data = unknown> {
  type: "leafDirective";
  start: number;
  end: number;
  name: string;
  attributes: Record<string, string>;
  /** Inline content of `[label]`; empty when absent. */
  label: Inline[];
  /**
   * Data attached post-parse by the directive registry (schema-coerced attributes, transform
   * results). `null` when no registered directive matched.
   */
  data: Data;
  children: [];
}

export interface ContainerDirective<Data = unknown> {
  type: "containerDirective";
  start: number;
  end: number;
  /** `"alert"` for GitHub alerts (`> [!NOTE]`), `"directive"` for `:::name`. */
  source: "alert" | "directive";
  /** Lowercased alert type for alerts. */
  name: string;
  attributes: Record<string, string>;
  label: Inline[];
  data: Data;
  children: Block[];
}

// ---------------------------------------------------------------------------
// Inline nodes

export interface Text {
  type: "text";
  start: number;
  end: number;
  /** Decoded text: escapes and character references resolved. */
  value: string;
}

export interface Emphasis {
  type: "emphasis";
  start: number;
  end: number;
  children: Inline[];
}

export interface Strong {
  type: "strong";
  start: number;
  end: number;
  children: Inline[];
}

export interface Delete {
  type: "delete";
  start: number;
  end: number;
  children: Inline[];
}

export interface InlineCode {
  type: "inlineCode";
  start: number;
  end: number;
  value: string;
}

export interface Break {
  type: "break";
  start: number;
  end: number;
  /** `true` for a hard line break, `false` for a soft one. */
  hard: boolean;
}

/**
 * How a link or image was written:
 * - `inline`: `[text](url "title")`
 * - `full` / `collapsed` / `shortcut`: `[text][label]`, `[text][]`, `[text]`
 * - `autolink`: `<https://example.com>`
 * - `literal`: GFM extended autolink, `www.example.com`
 */
export type LinkKind = "inline" | "full" | "collapsed" | "shortcut" | "autolink" | "literal";

export interface Link {
  type: "link";
  start: number;
  end: number;
  kind: LinkKind;
  /** Resolved destination (references are resolved at parse time). */
  url: string;
  title: string;
  /**
   * Normalized label of the definition used, for `full`/`collapsed`/`shortcut`; `null`
   * otherwise. Look the definition up with `root.definitions.get(label)`.
   */
  label: string | null;
  children: Inline[];
}

export interface Image {
  type: "image";
  start: number;
  end: number;
  kind: LinkKind;
  url: string;
  title: string;
  label: string | null;
  /** The image description (alt text) as inline content. */
  children: Inline[];
}

export interface HtmlInline {
  type: "htmlInline";
  start: number;
  end: number;
  value: string;
}

export interface FootnoteReference {
  type: "footnoteReference";
  start: number;
  end: number;
  /** The definition's label as written. */
  label: string;
  /** The definition's 1-based number. */
  index: number;
  /** 1-based occurrence of this reference among references to the same definition. */
  occurrence: number;
}

export interface TextDirective<Data = unknown> {
  type: "textDirective";
  start: number;
  end: number;
  name: string;
  attributes: Record<string, string>;
  label: Inline[];
  data: Data;
  children: [];
}

export interface Emoji {
  type: "emoji";
  start: number;
  end: number;
  /** Shortcode name, without colons. */
  name: string;
  /** The emoji character(s). */
  value: string;
}

// ---------------------------------------------------------------------------
// Unions

export interface BlockNodeMap {
  paragraph: Paragraph;
  heading: Heading;
  thematicBreak: ThematicBreak;
  blockquote: Blockquote;
  list: List;
  code: Code;
  htmlBlock: HtmlBlock;
  definition: Definition;
  table: Table;
  footnoteDefinition: FootnoteDefinition;
  leafDirective: LeafDirective;
  containerDirective: ContainerDirective;
}

/** Nodes that only appear inside specific parents. */
export interface StructuralNodeMap {
  root: Root;
  listItem: ListItem;
  tableRow: TableRow;
  tableCell: TableCell;
}

export interface InlineNodeMap {
  text: Text;
  emphasis: Emphasis;
  strong: Strong;
  delete: Delete;
  inlineCode: InlineCode;
  break: Break;
  link: Link;
  image: Image;
  htmlInline: HtmlInline;
  footnoteReference: FootnoteReference;
  textDirective: TextDirective;
  emoji: Emoji;
}

export type Block = BlockNodeMap[keyof BlockNodeMap];
export type Inline = InlineNodeMap[keyof InlineNodeMap];
export type NodeMap = BlockNodeMap & StructuralNodeMap & InlineNodeMap;
export type Node = NodeMap[keyof NodeMap];
export type NodeType = keyof NodeMap;
export type NodeOf<K extends NodeType> = NodeMap[K];
export type DirectiveNode<Data = unknown> =
  | TextDirective<Data>
  | LeafDirective<Data>
  | ContainerDirective<Data>;
/** Nodes with a `children` array. */
export type Parent = Extract<Node, { children: unknown[] }>;

// ---------------------------------------------------------------------------
// Factories: one per type, fields assigned in declaration order.

export function root(source: string, children: Block[]): Root {
  return {
    type: "root",
    start: 0,
    end: source.length,
    source,
    definitions: new Map(),
    footnotes: new Map(),
    children,
  };
}

export function paragraph(start: number, end: number, children: Inline[]): Paragraph {
  return { type: "paragraph", start, end, children };
}

export function heading(start: number, end: number, depth: number, children: Inline[]): Heading {
  return { type: "heading", start, end, depth, children };
}

export function thematicBreak(start: number, end: number): ThematicBreak {
  return { type: "thematicBreak", start, end };
}

export function blockquote(start: number, end: number, children: Block[]): Blockquote {
  return { type: "blockquote", start, end, children };
}

export function list(
  start: number,
  end: number,
  ordered: boolean,
  startNumber: number | null,
  tight: boolean,
  children: ListItem[],
): List {
  return { type: "list", start, end, ordered, startNumber, tight, children };
}

export function listItem(
  start: number,
  end: number,
  checked: boolean | null,
  children: Block[],
): ListItem {
  return { type: "listItem", start, end, checked, children };
}

export function code(
  start: number,
  end: number,
  fenced: boolean,
  info: string,
  value: string,
): Code {
  return { type: "code", start, end, fenced, info, value };
}

export function htmlBlock(start: number, end: number, value: string): HtmlBlock {
  return { type: "htmlBlock", start, end, value };
}

export function definition(
  start: number,
  end: number,
  label: string,
  url: string,
  title: string,
): Definition {
  return { type: "definition", start, end, label, url, title };
}

export function table(
  start: number,
  end: number,
  align: TableAlign[],
  children: TableRow[],
): Table {
  return { type: "table", start, end, align, children };
}

export function tableRow(
  start: number,
  end: number,
  head: boolean,
  children: TableCell[],
): TableRow {
  return { type: "tableRow", start, end, head, children };
}

export function tableCell(start: number, end: number, children: Inline[]): TableCell {
  return { type: "tableCell", start, end, children };
}

export function footnoteDefinition(
  start: number,
  end: number,
  label: string,
  children: Block[],
): FootnoteDefinition {
  return { type: "footnoteDefinition", start, end, label, index: 0, referenceCount: 0, children };
}

export function leafDirective(
  start: number,
  end: number,
  name: string,
  attributes: Record<string, string>,
  label: Inline[],
): LeafDirective {
  return { type: "leafDirective", start, end, name, attributes, label, data: null, children: [] };
}

export function containerDirective(
  start: number,
  end: number,
  source: "alert" | "directive",
  name: string,
  attributes: Record<string, string>,
  label: Inline[],
  children: Block[],
): ContainerDirective {
  return {
    type: "containerDirective",
    start,
    end,
    source,
    name,
    attributes,
    label,
    data: null,
    children,
  };
}

export function text(start: number, end: number, value: string): Text {
  return { type: "text", start, end, value };
}

export function emphasis(start: number, end: number, children: Inline[]): Emphasis {
  return { type: "emphasis", start, end, children };
}

export function strong(start: number, end: number, children: Inline[]): Strong {
  return { type: "strong", start, end, children };
}

export function del(start: number, end: number, children: Inline[]): Delete {
  return { type: "delete", start, end, children };
}

export function inlineCode(start: number, end: number, value: string): InlineCode {
  return { type: "inlineCode", start, end, value };
}

export function lineBreak(start: number, end: number, hard: boolean): Break {
  return { type: "break", start, end, hard };
}

export function link(
  start: number,
  end: number,
  kind: LinkKind,
  url: string,
  title: string,
  label: string | null,
  children: Inline[],
): Link {
  return { type: "link", start, end, kind, url, title, label, children };
}

export function image(
  start: number,
  end: number,
  kind: LinkKind,
  url: string,
  title: string,
  label: string | null,
  children: Inline[],
): Image {
  return { type: "image", start, end, kind, url, title, label, children };
}

export function htmlInline(start: number, end: number, value: string): HtmlInline {
  return { type: "htmlInline", start, end, value };
}

export function footnoteReference(
  start: number,
  end: number,
  label: string,
  index: number,
  occurrence: number,
): FootnoteReference {
  return { type: "footnoteReference", start, end, label, index, occurrence };
}

export function textDirective(
  start: number,
  end: number,
  name: string,
  attributes: Record<string, string>,
  label: Inline[],
): TextDirective {
  return { type: "textDirective", start, end, name, attributes, label, data: null, children: [] };
}

export function emoji(start: number, end: number, name: string, value: string): Emoji {
  return { type: "emoji", start, end, name, value };
}
