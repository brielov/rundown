// Lazy offset → line/column lookup. Nodes store only UTF-16 offsets; a line-start table is
// built on first use and cached per source string's root.
import type { Root } from "./ast.ts";

export interface Point {
  /** 1-based line. */
  line: number;
  /** 1-based column, in UTF-16 code units. */
  column: number;
  /** 0-based UTF-16 offset. */
  offset: number;
}

export class LineIndex {
  readonly source: string;
  /** Offset of the first character of each line. `\r\n`, `\n` and `\r` end lines. */
  readonly lineStarts: Int32Array;

  constructor(source: string) {
    this.source = source;
    let count = 1;
    const len = source.length;
    for (let i = 0; i < len; i++) {
      const c = source.charCodeAt(i);
      if (c === 10) count++;
      else if (c === 13) {
        if (source.charCodeAt(i + 1) !== 10) count++;
      }
    }
    const starts = new Int32Array(count);
    let n = 1;
    for (let i = 0; i < len; i++) {
      const c = source.charCodeAt(i);
      if (c === 10) starts[n++] = i + 1;
      else if (c === 13 && source.charCodeAt(i + 1) !== 10) starts[n++] = i + 1;
    }
    this.lineStarts = starts;
  }

  get lineCount(): number {
    return this.lineStarts.length;
  }

  /** Converts an offset (clamped to the source bounds) into a 1-based line/column. */
  point(offset: number): Point {
    const len = this.source.length;
    const o = offset < 0 ? 0 : offset > len ? len : offset;
    const starts = this.lineStarts;
    let lo = 0;
    let hi = starts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (starts[mid]! <= o) lo = mid;
      else hi = mid - 1;
    }
    return { line: lo + 1, column: o - starts[lo]! + 1, offset: o };
  }

  /** Converts a 1-based line/column back to an offset (clamped). */
  offset(line: number, column: number): number {
    const starts = this.lineStarts;
    const l = line < 1 ? 0 : line > starts.length ? starts.length - 1 : line - 1;
    const o = starts[l]! + (column < 1 ? 0 : column - 1);
    return o > this.source.length ? this.source.length : o;
  }
}

const cache = new WeakMap<Root, LineIndex>();

/** The (cached) line index for a tree's source. */
export function lineIndex(tree: Root): LineIndex {
  let index = cache.get(tree);
  if (index === undefined || index.source !== tree.source) {
    index = new LineIndex(tree.source);
    cache.set(tree, index);
  }
  return index;
}

/** 1-based line/column of an offset in a tree's source. */
export function pointAt(tree: Root, offset: number): Point {
  return lineIndex(tree).point(offset);
}
