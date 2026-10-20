// HTML escaping, matching cmark-gfm's escape_html and houdini_escape_href.

/** Escapes `&`, `<`, `>` and `"`. Returns the input unchanged when nothing needs escaping. */
export function escapeHtml(s: string): string {
  const len = s.length;
  let i = firstSpecial(s);
  if (i < 0) return s;
  let out = s.slice(0, i);
  let last = i;
  for (; i < len; i++) {
    const c = s.charCodeAt(i);
    let rep: string;
    if (c === 38) rep = "&amp;";
    else if (c === 60) rep = "&lt;";
    else if (c === 62) rep = "&gt;";
    else if (c === 34) rep = "&quot;";
    else continue;
    if (i > last) out += s.slice(last, i);
    out += rep;
    last = i + 1;
  }
  if (last < len) out += s.slice(last);
  return out;
}

/**
 * Index of the first `&<>"`, or -1. Native `indexOf` handles every string representation
 * (sliced, cons, internalized...) alike; a `charCodeAt` loop here went megamorphic on V8 as
 * soon as constant strings were escaped (35% slower rendering), and is slower on both engines.
 */
function firstSpecial(s: string): number {
  let i = s.indexOf("&");
  let j = s.indexOf("<");
  if (j >= 0 && (i < 0 || j < i)) i = j;
  j = s.indexOf(">");
  if (j >= 0 && (i < 0 || j < i)) i = j;
  j = s.indexOf('"');
  if (j >= 0 && (i < 0 || j < i)) i = j;
  return i;
}

// houdini's HREF_SAFE: alphanumerics and -_.+!*(),%#@?=;:/$~ pass through; & and ' are
// entity-escaped; everything else (including all non-ASCII, as UTF-8) becomes %XX.
const HREF_SAFE = /* @__PURE__ */ (() => {
  const t = new Uint8Array(128);
  const safe = "-_.+!*(),%#@?=;:/$~";
  for (let i = 0; i < safe.length; i++) t[safe.charCodeAt(i)] = 1;
  for (let c = 0x30; c <= 0x39; c++) t[c] = 1;
  for (let c = 0x41; c <= 0x5a; c++) t[c] = 1;
  for (let c = 0x61; c <= 0x7a; c++) t[c] = 1;
  return t;
})();

const HREF_UNSAFE = /[^-_.+!*(),%#@?=;:/$~0-9A-Za-z]/;

const HEX = "0123456789ABCDEF";

function pct(b: number): string {
  return `%${HEX[b >> 4]}${HEX[b & 15]}`;
}

/** Escapes a URL for an `href`/`src` attribute, like cmark-gfm's houdini_escape_href. */
export function escapeHref(s: string): string {
  const len = s.length;
  // Native search for the first unsafe char, for the same reason as `firstSpecial`.
  let i = s.search(HREF_UNSAFE);
  if (i < 0) return s;
  let out = s.slice(0, i);
  for (; i < len; i++) {
    let c = s.charCodeAt(i);
    if (c < 128) {
      if (HREF_SAFE[c] === 1) out += s[i];
      else if (c === 38) out += "&amp;";
      else if (c === 39) out += "&#x27;";
      else out += pct(c);
      continue;
    }
    // Encode the code point as UTF-8 bytes. Lone surrogates encode as U+FFFD.
    if (c >= 0xd800 && c <= 0xdbff && i + 1 < len) {
      const d = s.charCodeAt(i + 1);
      if (d >= 0xdc00 && d <= 0xdfff) {
        c = ((c - 0xd800) << 10) + (d - 0xdc00) + 0x10000;
        i++;
      } else c = 0xfffd;
    } else if (c >= 0xd800 && c <= 0xdfff) c = 0xfffd;
    if (c < 0x800) out += pct(0xc0 | (c >> 6)) + pct(0x80 | (c & 63));
    else if (c < 0x10000) {
      out += pct(0xe0 | (c >> 12)) + pct(0x80 | ((c >> 6) & 63)) + pct(0x80 | (c & 63));
    } else {
      out +=
        pct(0xf0 | (c >> 18)) +
        pct(0x80 | ((c >> 12) & 63)) +
        pct(0x80 | ((c >> 6) & 63)) +
        pct(0x80 | (c & 63));
    }
  }
  return out;
}
