// Link label normalization (spec: "matching of labels is case-insensitive, after
// collapsing internal whitespace and stripping leading/trailing whitespace").

/**
 * Normalizes a link/footnote label for matching. Case folding is approximated as
 * `toLowerCase().toUpperCase()`, which maps e.g. `ẞ` and `ß` to `SS` like Unicode case folding.
 */
export function normalizeLabel(label: string): string {
  // Fast path: ASCII without leading/trailing/repeated whitespace (the common case), where
  // case folding is just `toUpperCase`.
  const n = label.length;
  let simple = n > 0 && label.charCodeAt(0) > 32 && label.charCodeAt(n - 1) > 32;
  for (let i = 0; simple && i < n; i++) {
    const c = label.charCodeAt(i);
    if (c >= 128 || (c <= 32 && (c !== 32 || label.charCodeAt(i + 1) === 32))) simple = false;
  }
  if (simple) return label.toUpperCase();
  let out = "";
  let pendingSpace = false;
  let segStart = -1;
  const len = label.length;
  for (let i = 0; i < len; i++) {
    const c = label.charCodeAt(i);
    if (c === 0x20 || c === 0x09 || c === 0x0a || c === 0x0d || c === 0x0c || c === 0x0b) {
      if (segStart >= 0) {
        out += label.slice(segStart, i);
        segStart = -1;
        pendingSpace = true;
      }
    } else if (segStart < 0) {
      if (pendingSpace) {
        out += " ";
        pendingSpace = false;
      }
      segStart = i;
    }
  }
  if (segStart >= 0) out += label.slice(segStart);
  return out.toLowerCase().toUpperCase();
}
