// Incremental parsing of a document that arrives in chunks (such as model output).
//
// Top-level blocks that later input can no longer change are parsed once and kept; each
// flush reparses only the source after them. A block is final once the line that starts
// the next top-level block is complete: from then on nothing can reach back into it, except
// link reference definitions and footnotes. Documents with either fall back to parsing the
// whole source on every flush, so the result is always what `parse` gives.
import { root, type Block, type Root } from "./ast.ts";
import type { Diagnostic } from "./options.ts";

/** A parse of `source` from `from` to `to` (line starts, or the end of the source). */
export interface RangeResult {
  tree: Root;
  diagnostics: Diagnostic[];
  /** Where a later parse may start: the start of the last top-level block on a complete line, or -1. */
  cut: number;
}

export type RangeParser = (source: string, from: number, to: number) => RangeResult;

export interface StreamUpdate {
  /** What `parse` gives for the source written so far. */
  tree: Root;
  diagnostics: Diagnostic[];
  /**
   * `tree.children` before this index are final: later updates and `end()` reuse the same
   * objects, so they can be rendered once and cached by identity.
   */
  stable: number;
}

export interface MarkdownStream {
  /** Appends source. Cheap: parsing waits for `flush` or `end`. */
  write(chunk: string): void;
  /** Parses what was written since the last flush and returns the document so far. */
  flush(): StreamUpdate;
  /** Parses the rest and returns the final document. The stream takes no more writes. */
  end(): StreamUpdate;
  /** The source written so far. */
  readonly source: string;
}

export function createStream(parseRange: RangeParser): MarkdownStream {
  let source = "";
  let ended = false;
  let last: StreamUpdate | null = null;
  // Final top-level blocks, the source offset where they end (a line start), and their
  // diagnostics (in reverse document order, like `parse`).
  const done: Block[] = [];
  let doneEnd = 0;
  let doneDiagnostics: Diagnostic[] = [];
  // Cleared for good once the document has definitions or footnotes.
  let incremental = true;

  function update(): StreamUpdate {
    if (last !== null) return last;
    const len = source.length;
    if (!incremental) {
      const r = parseRange(source, 0, len);
      return (last = { tree: r.tree, diagnostics: r.diagnostics, stable: 0 });
    }
    let r = parseRange(source, doneEnd, len);
    if (r.tree.definitions.size > 0 || r.tree.footnotes.size > 0) {
      // Definitions and footnotes resolve across the whole document, final blocks included.
      incremental = false;
      done.length = 0;
      doneEnd = 0;
      doneDiagnostics = [];
      return update();
    }
    if (r.cut > doneEnd) {
      const final = parseRange(source, doneEnd, r.cut);
      for (const b of final.tree.children) done.push(b);
      doneDiagnostics = final.diagnostics.concat(doneDiagnostics);
      doneEnd = r.cut;
      r = parseRange(source, doneEnd, len);
    }
    const tree = root(source, done.length === 0 ? r.tree.children : done.concat(r.tree.children));
    const diagnostics =
      doneDiagnostics.length === 0 ? r.diagnostics : r.diagnostics.concat(doneDiagnostics);
    return (last = { tree, diagnostics, stable: done.length });
  }

  return {
    write(chunk: string) {
      if (ended) throw new Error("write after end");
      if (chunk.length === 0) return;
      source += chunk;
      last = null;
    },
    flush: update,
    end() {
      ended = true;
      const u = update();
      return (last = { ...u, stable: u.tree.children.length });
    },
    get source() {
      return source;
    },
  };
}
