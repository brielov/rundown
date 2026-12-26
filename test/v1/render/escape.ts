// HTML escaping, matching cmark-gfm's escape_html and houdini_escape_href.

const HTML_SPECIAL = /[&<>"]/;

/**
 * Escapes `&`, `<`, `>` and `"`. Returns the input unchanged when nothing needs escaping.
 *
 * The first scan is native (`exec`; null when clean, the common case): text values reach
 * here as sliced, cons and flat strings, and a `charCodeAt` loop over that mix runs 4x slower
 * on V8 (megamorphic); `exec` also has the lowest per-call cost there. After a hit, the scan
 * continues inline while specials are dense (a regex call per char made text like `<<<` 3x
 * slower) and goes native again after a few clean chars.
 */
export function escapeHtml(s: string): string {
  const m = HTML_SPECIAL.exec(s);
  if (m === null) return s;
  const len = s.length;
  let out = "";
  let last = 0;
  // Clean chars since the last hit: after a few, the rest is searched natively.
  let gap = 0;
  for (let i = m.index; i < len; i++) {
    const c = s.charCodeAt(i);
    if (c === 38 || c === 60 || c === 62 || c === 34) {
      if (i > last) out += s.slice(last, i);
      out += c === 38 ? "&amp;" : c === 60 ? "&lt;" : c === 62 ? "&gt;" : "&quot;";
      last = i + 1;
      gap = 0;
    } else if (++gap > 4) {
      const j = s.slice(i).search(HTML_SPECIAL);
      if (j < 0) break;
      i += j - 1;
      gap = 0;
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
