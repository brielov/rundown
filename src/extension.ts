// Public syntax extension interfaces. Built-ins take precedence; user code runs only at the
// trigger characters an extension registers, so plain text never pays for it.
import type { Block, Inline } from "./ast.ts";
import type { NodeCallbacks } from "./render/render.ts";

/** Built-in inline constructs an inline extension can run before (`before`). */
export type BuiltinInline =
  | "lineBreak"
  | "codeSpan"
  | "escape"
  | "entity"
  | "autolinkOrHtml"
  | "emphasis"
  | "link"
  | "autolinkLiteral"
  | "colon";

/** What an inline extension's `tokenize` sees. Valid only during the call. */
export interface InlineContext {
  /**
   * Text containing the leaf block's content at `[start, end)` (line endings are `\n`). It
   * may extend beyond the leaf (it can be the whole document): don't read outside that range.
   */
  readonly text: string;
  /** Start of the leaf's text in `text` (nothing before it belongs to the leaf). */
  readonly start: number;
  /** End (exclusive) of the parseable text. */
  readonly end: number;
  /**
   * Index of `needle` in `text` at or after `from`, ending by `end`, or -1. Use it rather
   * than `text.indexOf`: `text` can be the whole document, and an unbounded search per
   * trigger would make parsing quadratic.
   */
  find(needle: string, from: number): number;
  /** Start of pending plain text before the trigger; `add` may claim from here. */
  readonly textStart: number;
  /** Whether an unclosed `[` / `![` is open (inside link text). */
  readonly inBracket: boolean;
  /** Source offset of a text offset. */
  sourceOffset(offset: number): number;
  /** Parses `text[start, end)` as inline content (e.g. for a label). */
  parseInline(start: number, end: number): Inline[];
  /** Emits `node` for `text[start, end)`; `start` may be before the trigger, down to `textStart`. */
  add(node: Inline, start: number, end: number): void;
}

export interface InlineExtension {
  readonly name: string;
  /** ASCII characters that may start the construct. */
  readonly triggers: string;
  /** Run before this built-in on shared triggers (default: after built-ins). */
  readonly before?: BuiltinInline;
  /**
   * Tries to match at `pos` (a trigger char). Returns the offset just past what was
   * consumed (after calling `ctx.add`), or -1 when nothing matches.
   */
  tokenize(ctx: InlineContext, pos: number): number;
  /** Default `toHtml` callbacks for the node types this extension creates. */
  readonly html?: NodeCallbacks<string>;
}

/** A line as a block extension sees it. Valid only during the call. */
export interface BlockLine {
  /** The whole document. */
  readonly source: string;
  /** The line's content range (line ending excluded). */
  readonly lineStart: number;
  readonly lineEnd: number;
  /** Current position, after container prefixes consumed so far. */
  readonly offset: number;
  /** First non-space/tab character at or after `offset`, and its indent in columns. */
  readonly firstNonspace: number;
  readonly indent: number;
  readonly blank: boolean;
  /** Consumes `columns` of the line from `offset` (tabs count to the next tab stop). */
  advance(columns: number): void;
  /** Consumes the rest of the line. */
  skipRest(): void;
}

/** What `finish` gets to build the node. */
export interface FinishedBlock {
  readonly source: string;
  readonly start: number;
  readonly end: number;
  /** Leaf blocks: content lines (after `open`/`continue`) as [start, end) source ranges. */
  readonly lines: readonly (readonly [number, number])[];
  /** Container blocks: the parsed children. */
  readonly children: Block[];
  /** Parses a single-line source range as inline content. */
  parseInline(start: number, end: number): Inline[];
}

export type BlockContinue = "continue" | "close" | "end";

export interface BlockExtension<State = unknown> {
  readonly name: string;
  /** ASCII characters a block may start with (its first non-space character). */
  readonly triggers: string;
  readonly kind: "leaf" | "container";
  /** May interrupt a paragraph (default `false`). */
  readonly interruptsParagraph?: boolean;
  /** Lazy continuation lines may continue a paragraph inside this container (default `true`). */
  readonly lazy?: boolean;
  /**
   * Tries to open at `line.firstNonspace` (indent < 4). Return a state to open the block, or
   * null. Consume the opener with `line.advance`/`line.skipRest`; for a leaf, what remains
   * of the line becomes its first content line; for a container, it is parsed as content.
   */
  open(line: BlockLine): State | null;
  /**
   * Called for each following line while the block is open, before its content:
   * `"continue"` (the line belongs; a container may consume a prefix), `"close"` (the line
   * ends the block and is consumed), or `"end"` (the block ends before this line).
   */
  continue(line: BlockLine, state: State): BlockContinue;
  /** Builds the node once the block is closed. */
  finish(state: State, block: FinishedBlock): Block;
  /** Default `toHtml` callbacks for the node types this extension creates. */
  readonly html?: NodeCallbacks<string>;
}
