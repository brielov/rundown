// Leaf block content. A leaf stores its lines as flat triples
// `[srcStart, srcEnd, extraSpaces]` (extra leading spaces come from partially consumed
// tabs). `LeafText` joins them with "\n" and maps text offsets back to source offsets.

export class LeafText {
  /**
   * When >= 0, the text is a verbatim slice of the source starting here (lines contiguous,
   * LF-separated, no synthetic spaces), `src[base, base + length)`, and offsets map by
   * addition. Such text is only sliced if `text` is read: parsers scan `src` directly (on
   * JavaScriptCore a slice is a lazy substring that the first character access copies).
   */
  base = -1;
  /** The source (verbatim leaves). */
  src = "";
  /** Length of the text. */
  length = 0;
  private joined: string | null = null;
  /** Per line: [textStart, srcStart, extraSpaces, srcEnd] (unused when `base >= 0`). */
  map: Int32Array = EMPTY;
  lineCount = 0;

  /** Lines joined with "\n" (no trailing newline). */
  get text(): string {
    let t = this.joined;
    if (t === null) {
      t = this.base >= 0 ? this.src.slice(this.base, this.base + this.length) : "";
      this.joined = t;
    }
    return t;
  }

  set text(t: string) {
    this.joined = t;
    this.length = t.length;
  }

  /** Source offset of text offset `c`. Synthetic tab spaces map to the tab itself. */
  toSource(c: number): number {
    if (this.base >= 0) return this.base + c;
    const map = this.map;
    let lo = 0;
    let hi = this.lineCount - 1;
    if (hi < 0) return 0;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (map[mid * 4]! <= c) lo = mid;
      else hi = mid - 1;
    }
    const k = lo * 4;
    const delta = c - map[k]!;
    const extra = map[k + 2]!;
    const srcStart = map[k + 1]!;
    const srcEnd = map[k + 3]!;
    if (delta < extra) return srcStart - 1;
    const o = srcStart + delta - extra;
    return o > srcEnd ? srcEnd : o;
  }
}

const EMPTY = new Int32Array(0);

/** Joins `lines` (triples) from line index `from`. */
export function joinLines(s: string, lines: readonly number[], from = 0): LeafText {
  const out = new LeafText();
  const n = lines.length / 3 - from;
  if (n <= 0) return out;
  // Contiguous fast path: one slice, identity offsets.
  let contiguous = true;
  for (let i = 0; i < n; i++) {
    const k = (from + i) * 3;
    if (
      lines[k + 2]! !== 0 ||
      (i > 0 && (lines[k]! !== lines[k - 2]! + 1 || s.charCodeAt(lines[k - 2]!) !== 10))
    ) {
      contiguous = false;
      break;
    }
  }
  if (contiguous) {
    const start = lines[from * 3]!;
    out.src = s;
    out.base = start;
    out.length = lines[(from + n) * 3 - 2]! - start;
    out.lineCount = n;
    return out;
  }
  const map = new Int32Array(n * 4);
  let text = "";
  for (let i = 0; i < n; i++) {
    const k = (from + i) * 3;
    const start = lines[k]!;
    const end = lines[k + 1]!;
    const extra = lines[k + 2]!;
    if (i > 0) text += "\n";
    map[i * 4] = text.length;
    map[i * 4 + 1] = start;
    map[i * 4 + 2] = extra;
    map[i * 4 + 3] = end;
    if (extra > 0) text += " ".repeat(extra);
    text += s.slice(start, end);
  }
  out.text = text;
  out.map = map;
  out.lineCount = n;
  return out;
}
