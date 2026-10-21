// HTML escaping, matching cmark-gfm's escape_html and houdini_escape_href.

const HTML_SPECIAL = /[&<>"]/;

/**
 * Escapes `&`, `<`, `>` and `"`. Returns the input unchanged when nothing needs escaping.
 *
 * The first scan is native (`exec`; null when clean, the common case): text values reach
 * here as sliced, cons and flat strings, and a `charCodeAt` loop over that mix runs 4x slower
 * on V8 (megamorphic); `exec` also has the lowest per-call cost there. After a hit, the next
 * special is looked for inline over a few chars first (dense text like code would otherwise
 * pay a regex call per char), then natively.
 */
export function escapeHtml(s: string): string {
  const m = HTML_SPECIAL.exec(s);
  if (m === null) return s;
  const len = s.length;
  let out = "";
  let last = 0;
  let at = m.index;
  while (at >= 0) {
    if (at > last) out += s.slice(last, at);
    const c = s.charCodeAt(at);
    out += c === 38 ? "&amp;" : c === 60 ? "&lt;" : c === 62 ? "&gt;" : "&quot;";
    last = at + 1;
    const stop = last + 4 < len ? last + 4 : len;
    let i = last;
    while (i < stop) {
      const d = s.charCodeAt(i);
      if (d === 38 || d === 60 || d === 62 || d === 34) break;
      i++;
    }
    if (i < stop) at = i;
    else if (stop === len) at = -1;
    else {
      const j = s.slice(stop).search(HTML_SPECIAL);
      at = j < 0 ? -1 : stop + j;
    }
  }
  return last < len ? out + s.slice(last) : out;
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
  // Native scan for the first unsafe char, for the same reasons as in `escapeHtml`.
  const m = HREF_UNSAFE.exec(s);
  if (m === null) return s;
  let i = m.index;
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
