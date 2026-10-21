// Plain-text diagnostics, e.g. to hand back to a language model so it can fix its output.
import type { Root } from "./ast.ts";
import type { Diagnostic } from "./options.ts";
import { LineIndex, lineIndex } from "./position.ts";

export interface FormatDiagnosticsOptions {
  /** Quote the source line each diagnostic starts on (default true). */
  excerpt?: boolean;
  /** Longest quoted line, in characters (default 160); longer ones are cut around the range. */
  maxExcerpt?: number;
}

/**
 * One line per diagnostic, in document order: severity, code, 1-based line and column, and
 * the message, followed by the source line it starts on. Returns `""` when there are none.
 */
export function formatDiagnostics(
  diagnostics: readonly Diagnostic[],
  source: string | Root,
  options: FormatDiagnosticsOptions = {},
): string {
  if (diagnostics.length === 0) return "";
  const index = typeof source === "string" ? new LineIndex(source) : lineIndex(source);
  const src = index.source;
  const excerpt = options.excerpt !== false;
  const max = Math.max(options.maxExcerpt ?? 160, 20);
  const sorted = [...diagnostics].sort((a, b) => a.start - b.start || a.end - b.end);
  const out: string[] = [];
  for (const d of sorted) {
    const p = index.point(d.start);
    out.push(`${d.severity} [${d.code}] line ${p.line}, column ${p.column}: ${d.message}`);
    if (!excerpt) continue;
    const starts = index.lineStarts;
    const lineStart = starts[p.line - 1]!;
    // The next line's start, minus its line ending: no rescan of long lines per diagnostic.
    let lineEnd = p.line < starts.length ? starts[p.line]! : src.length;
    if (lineEnd > lineStart && src.charCodeAt(lineEnd - 1) === 10) lineEnd--;
    if (lineEnd > lineStart && src.charCodeAt(lineEnd - 1) === 13) lineEnd--;
    let from = lineStart;
    let to = lineEnd;
    if (to - from > max) {
      // Keep the start of the range in view.
      from = Math.max(lineStart, Math.min(p.offset - (max >> 2), lineEnd - max));
      to = from + max;
    }
    const text = src.slice(from, to).trim();
    if (text === "") continue;
    out.push(`  ${from > lineStart ? "…" : ""}${text}${to < lineEnd ? "…" : ""}`);
  }
  return `${out.join("\n")}\n`;
}
