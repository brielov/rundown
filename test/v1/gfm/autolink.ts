// GFM extended autolinks (cmark-gfm's autolink.c): `www.` and `http(s)://`/`ftp://` literals
// matched during inline parsing, and email literals found in finished text.
import {
  ASCII,
  C_ALPHA,
  C_DIGIT,
  codePointAt,
  isPunctuation,
  isUnicodeWhitespace,
} from "../util/chars.ts";

function isAlnum(c: number): boolean {
  return c < 128 && (ASCII[c]! & (C_ALPHA | C_DIGIT)) !== 0;
}

function isAlpha(c: number): boolean {
  return c < 128 && (ASCII[c]! & C_ALPHA) !== 0;
}

/** cmark_isspace. */
export function isSpaceChar(c: number): boolean {
  return c === 32 || (c >= 9 && c <= 13);
}

function isValidHostChar(cp: number): boolean {
  return !isUnicodeWhitespace(cp) && !isPunctuation(cp);
}

/**
 * cmark-gfm's check_domain over `t[start, end)`. Returns the length of the domain-like prefix
 * (0 if invalid). Underscores in the last two labels are rejected unless there are > 10.
 */
function checkDomain(t: string, start: number, end: number, allowShort: boolean): number {
  const size = end - start;
  let i = 1;
  let np = 0;
  let us1 = 0;
  let us2 = 0;
  for (; i < size - 1; i++) {
    let c = t.charCodeAt(start + i);
    if (c === 92 && i < size - 2) {
      i++;
      c = t.charCodeAt(start + i);
    }
    if (c === 95) us2++;
    else if (c === 46) {
      us1 = us2;
      us2 = 0;
      np++;
    } else if (c >= 128 || c === 0) {
      // cmark checks UTF-8 bytes: a valid non-ASCII char ends the scan right after it
      // (NUL counts as U+FFFD).
      if (isValidHostChar(codePointAt(t, start + i))) i++;
      break;
    } else if (c !== 45 && !isValidHostChar(c)) break;
  }
  if ((us1 > 0 || us2 > 0) && np <= 10) return 0;
  if (allowShort) return i;
  return np > 0 ? i : 0;
}

/** cmark-gfm's autolink_delim: trims trailing punctuation and unbalanced `)` from `t[start, start + len)`. */
export function autolinkDelim(t: string, start: number, len: number): number {
  let closing = 0;
  let opening = 0;
  for (let i = 0; i < len; i++) {
    const c = t.charCodeAt(start + i);
    if (c === 60) {
      len = i;
      break;
    }
    if (c === 40) opening++;
    else if (c === 41) closing++;
  }
  while (len > 0) {
    const c = t.charCodeAt(start + len - 1);
    switch (c) {
      case 41: // )
        if (closing <= opening) return len;
        closing--;
        len--;
        break;
      case 63: // ?
      case 33: // !
      case 46: // .
      case 44: // ,
      case 58: // :
      case 42: // *
      case 95: // _
      case 126: // ~
      case 39: // '
      case 34: // "
        len--;
        break;
      case 59: {
        // ;  — strip a trailing entity-like `&name;`, else just the `;`.
        let n = len - 2;
        while (n > 0 && isAlpha(t.charCodeAt(start + n))) n--;
        if (n < len - 2 && t.charCodeAt(start + n) === 38) len = n;
        else len--;
        break;
      }
      default:
        return len;
    }
  }
  return len;
}

/** Extends a link over non-space, non-`<` chars from `start + len`, then trims it. */
function finishLink(t: string, start: number, len: number, end: number): number {
  while (start + len < end) {
    const c = t.charCodeAt(start + len);
    if (isSpaceChar(c) || c === 60) break;
    len++;
  }
  return autolinkDelim(t, start, len);
}

/**
 * `www.` literal starting at `start` (the first `w`). Returns the link length, or 0.
 * The caller checks the preceding character (start, whitespace or one of `*_~(`).
 */
export function matchWww(t: string, start: number, end: number): number {
  if (end - start < 4 || !t.startsWith("www.", start)) return 0;
  const len = checkDomain(t, start, end, false);
  if (len === 0) return 0;
  return finishLink(t, start, len, end);
}

const SCHEMES = ["http://", "https://", "ftp://"];

/**
 * `scheme://` literal with the `:` at `colon` and the scheme starting at `schemeStart`.
 * Returns the link length measured from `colon`, or 0.
 */
export function matchUrl(t: string, schemeStart: number, colon: number, end: number): number {
  if (end - colon < 4 || t.charCodeAt(colon + 1) !== 47 || t.charCodeAt(colon + 2) !== 47) return 0;
  const schemeLen = colon - schemeStart + 3;
  let safe = false;
  for (const scheme of SCHEMES) {
    if (scheme.length !== schemeLen) continue;
    if (t.slice(schemeStart, schemeStart + schemeLen).toLowerCase() !== scheme) continue;
    if (end - schemeStart > schemeLen && isValidHostChar(codePointAt(t, schemeStart + schemeLen)))
      safe = true;
  }
  if (!safe) return 0;
  const domain = checkDomain(t, colon + 3, end, true);
  if (domain === 0) return 0;
  return finishLink(t, colon, 3 + domain, end);
}

/**
 * Email literals in `d` (cmark-gfm's postprocess_text). Appends [start, end, mailto(0|1)]
 * triples (value offsets) to `out`.
 */
export function findEmails(d: string, out: number[]): void {
  let start = 0;
  let offset = 0;
  let remaining = d.length;
  outer: while (offset < remaining) {
    const at = d.indexOf("@", start + offset);
    if (at < 0 || at >= start + remaining) break;
    let maxRewind = at - (start + offset);
    let autoMailto = true;
    let isXmpp = false;
    let np = 0;
    for (;;) {
      // found_at:
      const base = start + offset + maxRewind; // index of '@'
      let rewind = 0;
      for (; rewind < maxRewind; rewind++) {
        const c = d.charCodeAt(base - rewind - 1);
        if (isAlnum(c) || c === 46 || c === 43 || c === 45 || c === 95) continue;
        if (c === 58) {
          if (validateProtocol(d, "mailto:", base, rewind, maxRewind)) {
            autoMailto = false;
            continue;
          }
          if (validateProtocol(d, "xmpp:", base, rewind, maxRewind)) {
            autoMailto = false;
            isXmpp = true;
            continue;
          }
        }
        break;
      }
      if (rewind === 0) {
        offset += maxRewind + 1;
        continue outer;
      }
      let linkEnd = 1;
      const limit = remaining - offset - maxRewind;
      let restart = false;
      for (; linkEnd < limit; linkEnd++) {
        const c = d.charCodeAt(base + linkEnd);
        if (isAlnum(c)) continue;
        if (c === 64) {
          // Another '@': go back to found_at with it (cmark's `goto found_at`).
          offset += maxRewind + 1;
          maxRewind = linkEnd - 1;
          restart = true;
          break;
        }
        if (c === 46 && linkEnd < limit - 1 && isAlnum(d.charCodeAt(base + linkEnd + 1))) np++;
        else if (c === 47 && isXmpp) continue;
        else if (c !== 45 && c !== 95) break;
      }
      if (restart) continue;
      const last = d.charCodeAt(base + linkEnd - 1);
      if (linkEnd < 2 || np === 0 || (!isAlpha(last) && last !== 46)) {
        offset += maxRewind + linkEnd;
        continue outer;
      }
      linkEnd = autolinkDelim(d, base, linkEnd);
      if (linkEnd === 0) {
        offset += maxRewind + 1;
        continue outer;
      }
      out.push(base - rewind, base + linkEnd, autoMailto ? 1 : 0);
      start += offset + maxRewind + linkEnd;
      remaining -= offset + maxRewind + linkEnd;
      offset = 0;
      continue outer;
    }
  }
}

function validateProtocol(
  d: string,
  protocol: string,
  at: number,
  rewind: number,
  maxRewind: number,
): boolean {
  const len = protocol.length;
  if (len > maxRewind - rewind) return false;
  if (!d.startsWith(protocol, at - rewind - len)) return false;
  if (len === maxRewind - rewind) return true;
  return !isAlnum(d.charCodeAt(at - rewind - len - 1));
}
