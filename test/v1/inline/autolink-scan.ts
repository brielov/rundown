// `<...>` autolink scanners (spec: URI autolinks and email autolinks). `i` is the index just
// after `<`; returns the index after `>` or -1.
import { ASCII, C_ALPHA, C_DIGIT } from "../util/chars.ts";

function isAlnum(c: number): boolean {
  return c < 128 && (ASCII[c]! & (C_ALPHA | C_DIGIT)) !== 0;
}

/** scheme `:` then no spaces, controls, `<` or `>`, then `>`. Scheme: letter + 1–31 of [A-Za-z0-9.+-]. */
export function scanAutolinkUri(t: string, i: number, end: number): number {
  let p = i;
  if (p >= end || !(t.charCodeAt(p) < 128 && (ASCII[t.charCodeAt(p)]! & C_ALPHA) !== 0)) return -1;
  p++;
  while (p < end) {
    const c = t.charCodeAt(p);
    if (isAlnum(c) || c === 46 || c === 43 || c === 45) p++;
    else break;
  }
  const schemeLen = p - i;
  if (schemeLen < 2 || schemeLen > 32) return -1;
  if (p >= end || t.charCodeAt(p) !== 58) return -1;
  p++;
  while (p < end) {
    const c = t.charCodeAt(p);
    if (c === 62) return p + 1;
    // NUL counts as U+FFFD (allowed).
    if ((c <= 32 && c !== 0) || c === 60) return -1;
    p++;
  }
  return -1;
}

const EMAIL_LOCAL = /* @__PURE__ */ (() => {
  const t = new Uint8Array(128);
  const extra = ".!#$%&'*+/=?^_`{|}~-";
  for (let i = 0; i < extra.length; i++) t[extra.charCodeAt(i)] = 1;
  for (let c = 0; c < 128; c++) if (isAlnum(c)) t[c] = 1;
  return t;
})();

/** Email autolink: local part `@` domain labels (alnum, inner `-`, ≤ 63 chars) then `>`. */
export function scanAutolinkEmail(t: string, i: number, end: number): number {
  let p = i;
  while (p < end) {
    const c = t.charCodeAt(p);
    if (c < 128 && EMAIL_LOCAL[c] === 1) p++;
    else break;
  }
  if (p === i || p >= end || t.charCodeAt(p) !== 64) return -1;
  p++;
  for (;;) {
    // One domain label.
    const start = p;
    if (p >= end || !isAlnum(t.charCodeAt(p))) return -1;
    p++;
    while (p < end) {
      const c = t.charCodeAt(p);
      if (isAlnum(c) || c === 45) p++;
      else break;
    }
    if (t.charCodeAt(p - 1) === 45 || p - start > 63) return -1;
    if (p >= end) return -1;
    const c = t.charCodeAt(p);
    if (c === 62) return p + 1;
    if (c !== 46) return -1;
    p++;
  }
}
