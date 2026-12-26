// The block pass: a line-by-line port of cmark-gfm's blocks.c (check_open_blocks,
// open_new_blocks, add_text_to_container, finalize) over the original source string.
// All parse state lives in fields; no closures, no per-line allocation beyond block states
// and their line ranges.
import type { Definition, TableAlign } from "../ast.ts";
import type { BlockContinue, BlockExtension, BlockLine } from "../extension.ts";
import { footnoteLabelEnd, scanFootnoteDefinition } from "../gfm/footnote.ts";
import { cellAlign, parseTableRow, scanTableStart } from "../gfm/table.ts";
import type { ResolvedOptions } from "../options.ts";
import { joinLines } from "./content.ts";
import { parseDefinitions } from "./linkdef.ts";
import {
  htmlBlockEnds,
  isSpaceOrTab,
  restIsBlank,
  scanAtxHeadingStart,
  scanCloseCodeFence,
  scanHtmlBlockStart,
  scanHtmlBlockStart7,
  scanOpenCodeFence,
  scanSetextHeadingLine,
  scanThematicBreak,
  trimEnd,
} from "./scan.ts";
import {
  acceptsLines,
  BlockState,
  canContain,
  K_BLOCKQUOTE,
  K_CODE,
  K_DOCUMENT,
  K_EXT_CONTAINER,
  K_EXT_LEAF,
  K_FOOTNOTE,
  K_HEADING,
  K_HTML,
  K_ITEM,
  K_LIST,
  K_PARAGRAPH,
  K_TABLE,
  K_TABLE_ROW,
  K_THEMATIC,
} from "./state.ts";

const TAB_STOP = 4;
const CODE_INDENT = 4;
/** cmark's MAX_LIST_DEPTH: container starts opened on a single line. */
const MAX_LIST_DEPTH = 100;
/**
 * Max nesting of extension containers (e.g. `:::` directives). Unlike block quotes or lists,
 * each level costs no characters on later lines, so unbounded nesting would make every line
 * walk an unbounded chain (quadratic). Openers beyond this stay text.
 */
const MAX_EXTENSION_NESTING = 100;
/** cmark-gfm's MAX_AUTOCOMPLETED_CELLS: cap on padding cells added to short table rows. */
const MAX_AUTOCOMPLETED_CELLS = 0x80000;

/** A group of definitions left behind by a paragraph that contained nothing else. */
export interface DefinitionGroup {
  /** Insert before `parent.children[index]`. */
  index: number;
  definitions: Definition[];
}

export class BlockParser {
  readonly s: string;
  readonly len: number;
  readonly options: ResolvedOptions;
  /** Block extensions by trigger char (first non-space character). */
  private readonly blockExt: (BlockExtension[] | undefined)[] = [];
  private readonly line: BlockLine;
  /** Footnote definitions in document order. */
  footnotes: BlockState[] = [];
  root: BlockState;
  current: BlockState;
  /** Link reference definitions (first wins). */
  readonly definitions = new Map<string, Definition>();
  /** Definition groups whose paragraph was removed, keyed by parent. */
  definitionGroups = new Map<BlockState, DefinitionGroup[]>();

  // Per-line state (cmark's parser fields), as absolute source offsets.
  lineNumber = 0;
  lineStart = 0;
  lineEnd = 0;
  offset = 0;
  column = 0;
  firstNonspace = 0;
  firstNonspaceColumn = 0;
  indent = 0;
  blank = false;
  /**
   * The last line was blank and left only list items with content open, ending in
   * `current`. Another blank line would then change nothing: it is skipped.
   */
  private blankIsNoop = false;
  partiallyConsumedTab = false;
  thematicBreakKillPos = 0;
  allMatched = false;
  /** Last matched container of the current line (a table header conversion replaces it). */
  lastMatched: BlockState | null = null;
  /** Scratch cell ranges for table rows. */
  private cells: number[] = [];
  private cells2: number[] = [];

  // Scratch output of parseListMarker.
  private lmOrdered = false;
  private lmMarker = 0;
  private lmStart = 0;

  /** Where parsing starts: 0, or a line start when a stream reparses part of the source. */
  private readonly from: number;

  /** Parses `s` from `from` up to `to`, a line start or the end of `s`. */
  constructor(
    s: string,
    options: ResolvedOptions,
    extensions: readonly BlockExtension[] = [],
    from = 0,
    to = s.length,
  ) {
    for (const ext of extensions) {
      for (let i = 0; i < ext.triggers.length; i++) {
        const c = ext.triggers.charCodeAt(i);
        if (c < 128) (this.blockExt[c] ??= []).push(ext);
      }
    }
    this.line = new LineView(this);
    this.s = s;
    this.len = to;
    this.from = from;
    this.options = options;
    this.root = new BlockState(K_DOCUMENT, null, 0, 0);
    this.root.end = s.length;
    this.current = this.root;
  }

  /** Drops references to this parse's block states once the tree is built (see `release`). */
  release(): void {
    const none = null as unknown as BlockState;
    this.root = none;
    this.current = none;
    this.lastMatched = null;
    this.footnotes = [];
    this.definitionGroups = new Map();
  }

  /** Runs the block pass over the whole source and closes every block. */
  parse(): BlockState {
    const s = this.s;
    const len = this.len;
    let pos = this.from;
    if (pos === 0 && len > 0 && s.charCodeAt(0) === 0xfeff) pos = 1;
    const hasCR = s.indexOf("\r") >= 0;
    while (pos < len) {
      let eol: number;
      if (hasCR) {
        eol = pos;
        while (eol < len) {
          const c = s.charCodeAt(eol);
          if (c === 10 || c === 13) break;
          eol++;
        }
      } else {
        eol = s.indexOf("\n", pos);
        if (eol < 0) eol = len;
      }
      this.processLine(pos, eol);
      if (eol >= len) break;
      pos = s.charCodeAt(eol) === 13 && s.charCodeAt(eol + 1) === 10 ? eol + 2 : eol + 1;
    }
    while (this.current !== this.root) this.current = this.finalize(this.current);
    this.finalize(this.root);
    this.root.end = len;
    return this.root;
  }

  // -------------------------------------------------------------------------
  // Line primitives

  private peek(i: number): number {
    return i < this.lineEnd ? this.s.charCodeAt(i) : 10;
  }

  findFirstNonspace(): void {
    if (this.firstNonspace <= this.offset) {
      const s = this.s;
      const end = this.lineEnd;
      let fns = this.offset;
      let col = this.column;
      let charsToTab = TAB_STOP - (col % TAB_STOP);
      while (fns < end) {
        const c = s.charCodeAt(fns);
        if (c === 32) {
          fns++;
          col++;
          if (--charsToTab === 0) charsToTab = TAB_STOP;
        } else if (c === 9) {
          fns++;
          col += charsToTab;
          charsToTab = TAB_STOP;
        } else break;
      }
      this.firstNonspace = fns;
      this.firstNonspaceColumn = col;
    }
    this.indent = this.firstNonspaceColumn - this.column;
    this.blank = this.firstNonspace >= this.lineEnd;
  }

  advanceOffset(count: number, columns: boolean): void {
    const s = this.s;
    const end = this.lineEnd;
    while (count > 0 && this.offset < end) {
      if (s.charCodeAt(this.offset) === 9) {
        const charsToTab = TAB_STOP - (this.column % TAB_STOP);
        if (columns) {
          const partial = charsToTab > count;
          this.partiallyConsumedTab = partial;
          const adv = count < charsToTab ? count : charsToTab;
          this.column += adv;
          if (!partial) this.offset++;
          count -= adv;
        } else {
          this.partiallyConsumedTab = false;
          this.column += charsToTab;
          this.offset++;
          count--;
        }
      } else {
        this.partiallyConsumedTab = false;
        this.offset++;
        this.column++;
        count--;
      }
    }
  }

  /** Appends the rest of the line (from `offset`, up to `end`) to a leaf. */
  private addLine(b: BlockState, end = this.lineEnd): void {
    let start = this.offset;
    let extra = 0;
    if (this.partiallyConsumedTab) {
      start++; // skip over the tab
      extra = TAB_STOP - (this.column % TAB_STOP);
    }
    if (start > end) start = end;
    // A literal for the first line: `[]` + push would allocate a 17-slot backing store.
    if (b.lines === null) b.lines = [start, end, extra];
    else b.lines.push(start, end, extra);
    if (!restIsBlank(this.s, start, end)) {
      const e = trimEnd(this.s, start, end);
      if (e > b.end) b.end = e;
    }
  }

  // -------------------------------------------------------------------------
  // Block tree

  private addChild(parent: BlockState, kind: number, start: number): BlockState {
    while (!canContain(parent.kind, kind)) parent = this.finalize(parent);
    const child = new BlockState(kind, parent, start, this.lineNumber);
    child.extDepth = parent.extDepth + (kind === K_EXT_CONTAINER ? 1 : 0);
    parent.children.push(child);
    return child;
  }

  /** Closes a block; returns its parent. */
  finalize(b: BlockState): BlockState {
    const parent = b.parent;
    b.open = false;
    if (parent === null) return b;
    switch (b.kind) {
      case K_PARAGRAPH:
        if (!this.resolveDefinitions(b)) {
          // Content was only definitions: drop the paragraph (it is the last child), keep defs.
          parent.children.pop();
          if (b.definitions !== null && b.definitions.length > 0) {
            let groups = this.definitionGroups.get(parent);
            if (groups === undefined) this.definitionGroups.set(parent, (groups = []));
            groups.push({ index: parent.children.length, definitions: b.definitions });
          }
          b.empty = true;
        }
        break;
      case K_LIST:
        b.tight = listIsTight(b);
        break;
    }
    const bk = b.children;
    const last = bk.length === 0 ? null : bk[bk.length - 1]!;
    if (last !== null && last.end > b.end) b.end = last.end;
    if (b.end > parent.end && parent.kind !== K_DOCUMENT) parent.end = b.end;
    return parent;
  }

  /**
   * Pulls link reference definitions off the start of a paragraph. Returns whether
   * non-blank content remains.
   */
  private resolveDefinitions(b: BlockState): boolean {
    const lines = b.lines!;
    // Fast path: nothing parsed yet and the paragraph doesn't start with `[`.
    if (b.contentFrom === 0 && this.s.charCodeAt(lines[0]!) !== 91) return true;
    const leaf = joinLines(this.s, lines);
    b.leaf = leaf;
    const defs = b.definitions ?? (b.definitions = []);
    const pos = parseDefinitions(leaf, b.contentFrom, defs, this.definitions);
    b.contentFrom = pos;
    const t = leaf.text;
    for (let i = pos; i < t.length; i++) {
      const c = t.charCodeAt(i);
      if (c !== 32 && c !== 9 && c !== 10 && c !== 13) return true;
    }
    return false;
  }

  // -------------------------------------------------------------------------
  // Line processing

  private processLine(lineStart: number, lineEnd: number): void {
    this.lineStart = lineStart;
    this.lineEnd = lineEnd;
    this.offset = lineStart;
    this.column = 0;
    this.firstNonspace = lineStart;
    this.firstNonspaceColumn = 0;
    this.thematicBreakKillPos = lineStart;
    this.indent = 0;
    this.blank = false;
    this.partiallyConsumedTab = false;
    this.lineNumber++;
    if (this.blankIsNoop && this.isBlankLine(lineStart, lineEnd)) return;

    this.blankIsNoop = false;
    const lastMatched = this.checkOpenBlocks();
    if (lastMatched === null) return;
    this.lastMatched = lastMatched;
    const container = this.openNewBlocks(lastMatched, this.allMatched);
    this.addTextToContainer(container, this.lastMatched);
    if (this.blank) this.blankIsNoop = this.onlyItemsOpen();
  }

  private isBlankLine(start: number, end: number): boolean {
    const s = this.s;
    for (let i = start; i < end; i++) {
      const c = s.charCodeAt(i);
      if (c !== 32 && c !== 9) return false;
    }
    return true;
  }

  /**
   * Whether every open block below the root is a list item with content, the deepest being
   * `current`. Such items match a blank line without change, and no block (nor an extension,
   * unless one is triggered by the line end) starts on one.
   */
  private onlyItemsOpen(): boolean {
    if (this.blockExt[10] !== undefined) return false;
    let b = this.root;
    for (;;) {
      const kids = b.children;
      const last = kids.length === 0 ? null : kids[kids.length - 1]!;
      if (last === null || !last.open) return b !== this.root && b === this.current;
      if (last.kind !== K_ITEM && last.kind !== K_LIST) return false;
      if (last.kind === K_ITEM && last.children.length === 0) return false;
      b = last;
    }
  }

  /** Matches continuation markers of open blocks. Returns the last matched block, or null. */
  private checkOpenBlocks(): BlockState | null {
    this.allMatched = false;
    let container = this.root;
    for (;;) {
      const kids = container.children;
      const last = kids.length === 0 ? null : kids[kids.length - 1]!;
      if (last === null || !last.open) {
        this.allMatched = true;
        return container;
      }
      container = last;
      this.findFirstNonspace();
      switch (container.kind) {
        case K_BLOCKQUOTE:
          if (!this.parseBlockQuotePrefix(container)) return container.parent;
          break;
        case K_ITEM:
          if (!this.parseItemPrefix(container)) return container.parent;
          break;
        case K_CODE: {
          const r = this.parseCodePrefix(container);
          if (r === 2) return null; // closing fence consumed the line
          if (r === 0) return container.parent;
          break;
        }
        case K_HEADING:
          return container.parent;
        case K_HTML:
          if (container.htmlType >= 6 && this.blank) return container.parent;
          break;
        case K_PARAGRAPH:
          if (this.blank) return container.parent;
          break;
        case K_TABLE:
          if (parseTableRow(this.s, this.firstNonspace, this.lineEnd, this.cells) === 0)
            return container.parent;
          break;
        case K_EXT_LEAF:
        case K_EXT_CONTAINER: {
          const r = this.extContinue(container);
          if (r === 2) return null; // closed: the line is consumed
          if (r === 0) return container.parent;
          break;
        }
        case K_FOOTNOTE:
          // Continues with 4 columns of indent, or on a completely empty line.
          if (this.indent >= 4) this.advanceOffset(4, true);
          else if (this.lineStart !== this.lineEnd) return container.parent;
          break;
        default:
          break;
      }
    }
  }

  private parseBlockQuotePrefix(b: BlockState): boolean {
    const fns = this.firstNonspace;
    if (this.indent <= 3 && this.peek(fns) === 62) {
      this.advanceOffset(this.indent + 1, true);
      if (isSpaceOrTab(this.peek(this.offset))) this.advanceOffset(1, true);
      if (fns + 1 > b.end) b.end = fns + 1;
      return true;
    }
    return false;
  }

  private parseItemPrefix(item: BlockState): boolean {
    if (this.indent >= item.markerOffset + item.padding) {
      this.advanceOffset(item.markerOffset + item.padding, true);
      return true;
    }
    if (this.blank && item.children.length > 0) {
      this.advanceOffset(this.firstNonspace - this.offset, false);
      return true;
    }
    return false;
  }

  /** 0: no match, 1: match, 2: closing fence (line consumed). */
  private parseCodePrefix(code: BlockState): number {
    if (!code.fenced) {
      if (this.indent >= CODE_INDENT) {
        this.advanceOffset(CODE_INDENT, true);
        return 1;
      }
      if (this.blank) {
        this.advanceOffset(this.firstNonspace - this.offset, false);
        return 1;
      }
      return 0;
    }
    const fns = this.firstNonspace;
    let matched = 0;
    if (this.indent <= 3 && this.peek(fns) === code.fenceChar) {
      matched = scanCloseCodeFence(this.s, fns, this.lineEnd, code.fenceChar);
    }
    if (matched >= code.fenceLength) {
      this.advanceOffset(matched, false);
      code.end = fns + matched;
      this.current = this.finalize(code);
      return 2;
    }
    let i = code.fenceOffset;
    while (i > 0 && isSpaceOrTab(this.peek(this.offset))) {
      this.advanceOffset(1, true);
      i--;
    }
    return 1;
  }

  private parseListMarker(pos: number, interruptsParagraph: boolean): number {
    const s = this.s;
    const end = this.lineEnd;
    let c = this.peek(pos);
    let p = pos;
    if (c === 42 || c === 45 || c === 43) {
      p++;
      if (!isSpaceLike(this.peek(p))) return 0;
      if (interruptsParagraph) {
        let i = p;
        while (i < end && isSpaceOrTab(s.charCodeAt(i))) i++;
        if (i >= end) return 0;
      }
      this.lmOrdered = false;
      this.lmMarker = c;
      this.lmStart = 0;
      return p - pos;
    }
    if (c >= 48 && c <= 57) {
      let start = 0;
      let digits = 0;
      do {
        start = 10 * start + (this.peek(p) - 48);
        p++;
        digits++;
        c = this.peek(p);
      } while (digits < 9 && c >= 48 && c <= 57);
      if (interruptsParagraph && start !== 1) return 0;
      if (c !== 46 && c !== 41) return 0;
      p++;
      if (!isSpaceLike(this.peek(p))) return 0;
      if (interruptsParagraph) {
        let i = p;
        while (i < end && isSpaceOrTab(s.charCodeAt(i))) i++;
        if (i >= end) return 0;
      }
      this.lmOrdered = true;
      this.lmMarker = c;
      this.lmStart = start;
      return p - pos;
    }
    return 0;
  }

  private openNewBlocks(container: BlockState, allMatched: boolean): BlockState {
    const s = this.s;
    let contKind = container.kind;
    let maybeLazy = this.current.kind === K_PARAGRAPH;
    let depth = 0;
    while (contKind !== K_CODE && contKind !== K_HTML && contKind !== K_EXT_LEAF) {
      depth++;
      this.findFirstNonspace();
      const indented = this.indent >= CODE_INDENT;
      const fns = this.firstNonspace;
      const end = this.lineEnd;
      const c = this.peek(fns);
      let n = 0;

      if (!indented && c === 62) {
        // Block quote.
        this.advanceOffset(fns + 1 - this.offset, false);
        if (isSpaceOrTab(this.peek(this.offset))) this.advanceOffset(1, true);
        container = this.addChild(container, K_BLOCKQUOTE, fns);
        container.end = fns + 1;
      } else if (!indented && c === 35 && (n = scanAtxHeadingStart(s, fns, end)) > 0) {
        // ATX heading: skip the #s and following spaces.
        let p = fns + n;
        while (p < end && isSpaceOrTab(s.charCodeAt(p))) p++;
        this.advanceOffset(p - this.offset, false);
        container = this.addChild(container, K_HEADING, fns);
        container.level = n;
        container.setext = false;
        container.end = trimEnd(s, fns, end);
      } else if (!indented && (c === 96 || c === 126) && (n = scanOpenCodeFence(s, fns, end)) > 0) {
        container = this.addChild(container, K_CODE, fns);
        container.fenced = true;
        container.fenceChar = c;
        container.fenceLength = n > 255 ? 255 : n;
        container.fenceOffset = fns - this.offset;
        container.end = trimEnd(s, fns, end);
        this.advanceOffset(fns + n - this.offset, false);
      } else if (
        !indented &&
        c === 60 &&
        ((n = scanHtmlBlockStart(s, fns, end)) > 0 ||
          (contKind !== K_PARAGRAPH && scanHtmlBlockStart7(s, fns, end) && (n = 7) > 0))
      ) {
        container = this.addChild(container, K_HTML, fns);
        container.htmlType = n;
        // The tag is part of the content: don't advance.
      } else if (
        !indented &&
        contKind === K_PARAGRAPH &&
        (c === 61 || c === 45) &&
        (n = scanSetextHeadingLine(s, fns, end)) > 0
      ) {
        if (this.resolveDefinitions(container)) {
          container.kind = K_HEADING;
          container.level = n;
          container.setext = true;
          container.end = trimEnd(s, fns, end);
          this.advanceOffset(end - this.offset, false);
        }
      } else if (
        !indented &&
        !(contKind === K_PARAGRAPH && !allMatched) &&
        this.thematicBreakKillPos <= fns &&
        this.scanThematic(fns)
      ) {
        container = this.addChild(container, K_THEMATIC, fns);
        container.end = trimEnd(s, fns, end);
        this.advanceOffset(end - this.offset, false);
      } else if (
        !indented &&
        c === 91 &&
        this.options.footnotes &&
        depth < MAX_LIST_DEPTH &&
        (n = scanFootnoteDefinition(s, fns, end)) > 0
      ) {
        const labelEnd = footnoteLabelEnd;
        this.advanceOffset(fns + n - this.offset, false);
        container = this.addChild(container, K_FOOTNOTE, fns);
        container.label = s.slice(fns + 2, labelEnd);
        container.end = labelEnd + 2;
        this.footnotes.push(container);
      } else if (
        (!indented || contKind === K_LIST) &&
        this.indent < 4 &&
        depth < MAX_LIST_DEPTH &&
        (n = this.parseListMarker(fns, container.kind === K_PARAGRAPH)) > 0
      ) {
        container = this.openListItem(container, contKind, fns, n);
      } else if (indented && !maybeLazy && !this.blank) {
        const start = this.offset;
        this.advanceOffset(CODE_INDENT, true);
        container = this.addChild(container, K_CODE, start);
        container.fenced = false;
      } else {
        // Extension block starts (cmark-gfm tries these last).
        let opened: BlockState | null = null;
        if (!indented && c < 128 && this.blockExt[c] !== undefined) {
          opened = this.tryExtensions(container, contKind, this.blockExt[c]!);
        }
        if (opened === null && !indented && this.options.tables) {
          if (contKind === K_PARAGRAPH) opened = this.tryTableHeader(container);
          else if (contKind === K_TABLE) opened = this.tryTableRow(container);
        }
        if (opened === null) break;
        container = opened;
      }

      if (acceptsLines(container.kind)) break;
      contKind = container.kind;
      maybeLazy = false;
    }
    return container;
  }

  private scanThematic(fns: number): boolean {
    const r = scanThematicBreak(this.s, fns, this.lineEnd);
    if (r > 0) return true;
    this.thematicBreakKillPos = -r - 1;
    return false;
  }

  private openListItem(
    container: BlockState,
    contKind: number,
    fns: number,
    matched: number,
  ): BlockState {
    this.advanceOffset(fns + matched - this.offset, false);
    const savePartial = this.partiallyConsumedTab;
    const saveOffset = this.offset;
    const saveColumn = this.column;
    while (this.column - saveColumn <= 5 && isSpaceOrTab(this.peek(this.offset))) {
      this.advanceOffset(1, true);
    }
    const i = this.column - saveColumn;
    let padding: number;
    if (i >= 5 || i < 1 || this.offset >= this.lineEnd) {
      padding = matched + 1;
      this.offset = saveOffset;
      this.column = saveColumn;
      this.partiallyConsumedTab = savePartial;
      if (i > 0) this.advanceOffset(1, true);
    } else {
      padding = matched + i;
    }
    const markerOffset = this.indent;
    const ordered = this.lmOrdered;
    const marker = this.lmMarker;
    if (contKind !== K_LIST || container.ordered !== ordered || container.marker !== marker) {
      container = this.addChild(container, K_LIST, fns);
      container.ordered = ordered;
      container.marker = marker;
      container.startNumber = this.lmStart;
      container.markerOffset = markerOffset;
      container.padding = padding;
    }
    const item = this.addChild(container, K_ITEM, fns);
    item.ordered = ordered;
    item.marker = marker;
    item.startNumber = this.lmStart;
    item.markerOffset = markerOffset;
    item.padding = padding;
    item.end = fns + matched;
    return item;
  }

  /** The line view handed to block extensions (reads the live line state). */
  /** Tries block extensions for the line's first character; opens the first that matches. */
  private tryExtensions(
    container: BlockState,
    contKind: number,
    list: readonly BlockExtension[],
  ): BlockState | null {
    const fns = this.firstNonspace;
    const offset = this.offset;
    const column = this.column;
    const partial = this.partiallyConsumedTab;
    for (const ext of list) {
      if (contKind === K_PARAGRAPH && ext.interruptsParagraph !== true) continue;
      if (ext.kind === "container" && container.extDepth >= MAX_EXTENSION_NESTING) continue;
      let state: unknown;
      try {
        state = ext.open(this.line);
      } catch {
        state = null; // extensions never make parsing throw
      }
      if (state !== null && state !== undefined) {
        const b = this.addChild(container, ext.kind === "leaf" ? K_EXT_LEAF : K_EXT_CONTAINER, fns);
        b.ext = ext;
        b.extState = state;
        b.end = trimEnd(this.s, fns, this.offset > fns ? this.offset : fns);
        return b;
      }
      // Undo whatever the failed opener consumed.
      this.offset = offset;
      this.column = column;
      this.partiallyConsumedTab = partial;
    }
    return null;
  }

  /** A line inside an extension block: 1 continue, 2 closed (line consumed), 0 ended. */
  private extContinue(b: BlockState): number {
    let r: BlockContinue;
    try {
      r = b.ext!.continue(this.line, b.extState);
    } catch {
      r = "end";
    }
    if (r === "continue") return 1;
    if (r === "end") return 0;
    const end = trimEnd(this.s, this.lineStart, this.lineEnd);
    if (end > b.end) b.end = end;
    this.advanceOffset(this.lineEnd - this.offset, false);
    while (this.current !== b) this.current = this.finalize(this.current);
    this.current = this.finalize(b);
    return 2;
  }

  /**
   * cmark-gfm's try_opening_table_header: the current line is a delimiter row and the
   * paragraph's last line a header row with the same number of cells. Earlier paragraph
   * lines stay a paragraph before the table.
   */
  private tryTableHeader(paragraph: BlockState): BlockState | null {
    if (paragraph.tableVisited) return null;
    const s = this.s;
    const fns = this.firstNonspace;
    if (!scanTableStart(s, fns, this.lineEnd)) return null;
    const delim = this.cells2;
    const columns = parseTableRow(s, fns, this.lineEnd, delim);
    if (columns === 0) return null;
    const lines = paragraph.lines!;
    const k = lines.length - 3;
    const hs = lines[k]!;
    const he = lines[k + 1]!;
    const head = this.cells;
    if (parseTableRow(s, hs, he, head) !== columns) {
      paragraph.tableVisited = true;
      return null;
    }
    const parent = paragraph.parent!;
    if (k > 0) {
      // Earlier lines remain a paragraph.
      lines.length = k;
      paragraph.end = trimEnd(s, lines[k - 3]!, lines[k - 2]!);
      this.finalize(paragraph);
    } else {
      parent.children.pop();
    }
    const table = new BlockState(K_TABLE, parent, hs, this.lineNumber - 1);
    const align: TableAlign[] = [];
    for (let i = 0; i < columns; i++) align.push(cellAlign(s, delim[i * 2]!, delim[i * 2 + 1]!));
    table.align = align;
    table.columns = columns;
    table.children.push(this.makeRow(table, hs, trimEnd(s, hs, he), head, columns, true));
    table.end = trimEnd(s, fns, this.lineEnd);
    parent.children.push(table);
    this.advanceOffset(this.lineEnd - this.offset, false);
    this.current = table;
    this.lastMatched = table;
    return table;
  }

  /** cmark-gfm's try_opening_table_row: a body row (extra cells dropped, missing padded). */
  private tryTableRow(table: BlockState): BlockState | null {
    if (this.blank) return null;
    if (table.columns * table.rowCount - table.cellCount > MAX_AUTOCOMPLETED_CELLS) return null;
    const s = this.s;
    const fns = this.firstNonspace;
    const cells = this.cells;
    const n = parseTableRow(s, fns, this.lineEnd, cells);
    if (n === 0) return null;
    const end = trimEnd(s, fns, this.lineEnd);
    table.children.push(this.makeRow(table, fns, end, cells, n, false));
    if (end > table.end) table.end = end;
    this.advanceOffset(this.lineEnd - this.offset, false);
    return table;
  }

  private makeRow(
    table: BlockState,
    start: number,
    end: number,
    cells: number[],
    n: number,
    head: boolean,
  ): BlockState {
    const row = new BlockState(K_TABLE_ROW, table, start, this.lineNumber);
    row.open = false;
    row.head = head;
    row.end = end;
    const columns = table.columns;
    const used = n < columns ? n : columns;
    const lines: number[] = [];
    for (let i = 0; i < used; i++) lines.push(cells[i * 2]!, cells[i * 2 + 1]!, 0);
    for (let i = used; i < columns; i++) lines.push(end, end, 0);
    row.lines = lines;
    table.rowCount++;
    table.cellCount += used;
    return row;
  }

  private addTextToContainer(container: BlockState, lastMatched: BlockState): void {
    this.findFirstNonspace();
    const blank = this.blank;
    const ck = container.children;
    const lastReal = ck.length === 0 ? null : ck[ck.length - 1]!;
    if (blank && lastReal !== null) lastReal.lastLineBlank = true;
    const k = container.kind;
    container.lastLineBlank =
      blank &&
      k !== K_BLOCKQUOTE &&
      k !== K_HEADING &&
      k !== K_THEMATIC &&
      k !== K_TABLE &&
      k !== K_EXT_LEAF &&
      !(k === K_CODE && container.fenced) &&
      !(k === K_ITEM && container.children.length === 0 && container.startLine === this.lineNumber);
    for (let p = container.parent; p !== null; p = p.parent) p.lastLineBlank = false;

    const current = this.current;
    if (
      current !== lastMatched &&
      container === lastMatched &&
      !blank &&
      current.kind === K_PARAGRAPH &&
      !nonLazyBetween(current, lastMatched)
    ) {
      // Lazy continuation line.
      this.addLine(current);
      return;
    }
    while (this.current !== lastMatched) this.current = this.finalize(this.current);

    if (k === K_CODE) {
      this.addLine(container);
    } else if (k === K_EXT_LEAF) {
      // Content lines, raw; the opening line only if something follows the opener.
      if (!blank || container.startLine !== this.lineNumber) this.addLine(container);
    } else if (k === K_HTML) {
      this.addLine(container);
      const t = container.htmlType;
      if (t <= 5 && htmlBlockEnds(this.s, this.firstNonspace, this.lineEnd, t)) {
        container = this.finalize(container);
      }
    } else if (blank) {
      // Nothing to add.
    } else if (acceptsLines(k)) {
      let end = this.lineEnd;
      if (k === K_HEADING && !container.setext) end = this.chopTrailingHashes();
      this.advanceOffset(this.firstNonspace - this.offset, false);
      if (end < this.offset) end = this.offset;
      this.addLine(container, end);
    } else {
      container = this.addChild(container, K_PARAGRAPH, this.firstNonspace);
      this.advanceOffset(this.firstNonspace - this.offset, false);
      this.addLine(container);
    }
    this.current = container;
  }

  /** cmark's chop_trailing_hashtags, on the whole line. Returns the new content end. */
  private chopTrailingHashes(): number {
    const s = this.s;
    const start = this.lineStart;
    let e = trimEnd(s, start, this.lineEnd);
    let n = e - 1;
    const orig = n;
    while (n >= start && s.charCodeAt(n) === 35) n--;
    if (n !== orig && n >= start && isSpaceOrTab(s.charCodeAt(n))) e = trimEnd(s, start, n);
    return e;
  }
}

/**
 * Whether an extension container with `lazy: false` (e.g. container directives, like
 * micromark's nonLazyLine) lies between `current` and `ancestor`.
 */
function nonLazyBetween(current: BlockState, ancestor: BlockState): boolean {
  for (let p = current.parent; p !== null && p !== ancestor; p = p.parent) {
    if (p.kind === K_EXT_CONTAINER && p.ext!.lazy === false) return true;
  }
  return false;
}

/** cmark_isspace: space, tab, LF, VT, FF, CR. */
function isSpaceLike(c: number): boolean {
  return c === 32 || (c >= 9 && c <= 13);
}

/** cmark's S_ends_with_blank_line, memoized via lastLineChecked. */
function endsWithBlankLine(b: BlockState): boolean {
  let cur: BlockState | null = b;
  while (cur !== null) {
    if (cur.lastLineChecked) return cur.lastLineBlank;
    cur.lastLineChecked = true;
    if ((cur.kind === K_LIST || cur.kind === K_ITEM) && cur.children.length > 0) {
      cur = cur.lastChild;
    } else {
      return cur.lastLineBlank;
    }
  }
  return false;
}

function listIsTight(list: BlockState): boolean {
  const items = list.children;
  for (let i = 0; i < items.length; i++) {
    const item = items[i]!;
    const hasNext = i + 1 < items.length;
    if (item.lastLineBlank && hasNext) return false;
    const subs = item.children;
    for (let j = 0; j < subs.length; j++) {
      if ((hasNext || j + 1 < subs.length) && endsWithBlankLine(subs[j]!)) return false;
    }
  }
  return true;
}

/**
 * The `BlockLine` extensions see: a view of the parser's current line. A class rather than an
 * object literal with getters, for the reason given on the inline parser's `Context`.
 */
class LineView implements BlockLine {
  private readonly p: BlockParser;
  constructor(p: BlockParser) {
    this.p = p;
  }
  get source(): string {
    return this.p.s;
  }
  get lineStart(): number {
    return this.p.lineStart;
  }
  get lineEnd(): number {
    return this.p.lineEnd;
  }
  get offset(): number {
    return this.p.offset;
  }
  get firstNonspace(): number {
    this.p.findFirstNonspace();
    return this.p.firstNonspace;
  }
  get indent(): number {
    this.p.findFirstNonspace();
    return this.p.indent;
  }
  get blank(): boolean {
    this.p.findFirstNonspace();
    return this.p.blank;
  }
  advance(columns: number): void {
    this.p.advanceOffset(columns, true);
  }
  skipRest(): void {
    const p = this.p;
    p.advanceOffset(p.lineEnd - p.offset, false);
  }
}
