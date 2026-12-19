// Backslash escapes and character references in a single left-to-right pass (an escaped
// `&` therefore never starts a reference). Used for link destinations, titles and code
// fence info strings.
import { isAsciiPunct } from "./chars.ts";
import { entityValue, scanEntity } from "./entities.ts";

export function unescapeString(s: string, start = 0, end = s.length): string {
  let i = start;
  for (; i < end; i++) {
    const c = s.charCodeAt(i);
    if (c === 92 || c === 38 || c === 0) break;
  }
  if (i === end) return start === 0 && end === s.length ? s : s.slice(start, end);
  let out = s.slice(start, i);
  let last = i;
  while (i < end) {
    const c = s.charCodeAt(i);
    if (c === 92 && i + 1 < end && isAsciiPunct(s.charCodeAt(i + 1))) {
      out += s.slice(last, i);
      last = i + 1; // keep the escaped char
      i += 2;
    } else if (c === 38) {
      const e = scanEntity(s, i, end);
      if (e < 0) {
        i++;
        continue;
      }
      out += s.slice(last, i) + entityValue;
      i = last = e;
    } else if (c === 0) {
      out += `${s.slice(last, i)}\uFFFD`;
      last = ++i;
    } else {
      i++;
    }
  }
  return out + s.slice(last, end);
}

/** Whether the document being parsed contains NUL (set per parse by `withNulMode`). */
let nulPossible = true;

/**
 * Runs `fn` knowing whether the source contains NUL: when it doesn't (almost always),
 * `replaceNul` skips its scan. Restores the previous mode (parses may nest).
 */
export function withNulMode<T>(source: string, fn: () => T, from = 0, to = source.length): T {
  const prev = nulPossible;
  const at = source.indexOf("\0", from);
  nulPossible = at >= 0 && at < to;
  try {
    return fn();
  } finally {
    nulPossible = prev;
  }
}

/** Replaces NUL with U+FFFD (spec: insecure characters). */
export function replaceNul(s: string): string {
  if (!nulPossible) return s;
  return s.indexOf("\0") < 0 ? s : s.replaceAll("\0", "\uFFFD");
}
