// Link label normalization (spec: "matching of labels is case-insensitive, after
// collapsing internal whitespace and stripping leading/trailing whitespace").

/**
 * Normalizes a link/footnote label for matching. Case folding is approximated as
 * `toLowerCase().toUpperCase()`, which maps e.g. `ẞ` and `ß` to `SS` like Unicode case folding.
 */
export function normalizeLabel(label: string): string {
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
