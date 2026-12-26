import { E, he, inline, rewind, st, ta, tk, tn, tp } from "./inline.ts";

// Layout bits: a newline before the open tag, after the open tag, after the close tag, before the
// close tag. A `const enum`: the bundle then has the numbers themselves and no variables.
const enum L {
  START = 4,
  AFTER_OPEN = 2,
  AFTER_CLOSE = 1,
  BEFORE_CLOSE = 8,
}
// A javascript:, vbscript: or file: URL, or a data: URL that is not a safe image.
const UNSAFE = /^(javascript|vbscript|file):|^data:(?!image\/(png|gif|jpeg|webp)[;,])/i;
const URL_CHAR_ALL = /[^-_.+!*(),%#@?=;:/$~0-9A-Za-z]/gu;
// The layout of each element; an element that is not here is inline (layout 0).
const LAYOUT: Record<string, number> = {
  p: 5,
  h1: 5,
  h2: 5,
  h3: 5,
  h4: 5,
  h5: 5,
  h6: 5,
  blockquote: 15,
  ul: 7,
  ol: 7,
  li: 5,
  pre: 5,
  table: 7,
  thead: 7,
  tbody: 7,
  tr: 7,
  th: 1,
  td: 1,
  hr: 5,
  br: 1,
};
// The open and close strings of each element, made the first time it is seen.
const TAG = new Map<string, [string, string, number]>();
function tag(a: string): [string, string, number] {
  let t = TAG.get(a);
  if (!t) {
    const l = LAYOUT[a]! | 0;
    TAG.set(
      a,
      (t = [`<${a}>${l & L.AFTER_OPEN ? "\n" : ""}`, `</${a}>${l & L.AFTER_CLOSE ? "\n" : ""}`, l]),
    );
  }
  return t;
}
const ALL_ESC = /[&<>"]/g;
// The replace starts over from the beginning whatever the test left in lastIndex.
const esc = (s: string) => (ALL_ESC.test(s) ? s.replace(ALL_ESC, (c) => he(c.charCodeAt(0))) : s);

function href(s: string): string {
  // Most URLs have nothing to escape, and the test is much cheaper than a replace that finds
  // nothing. The replace starts over from the beginning whatever the test left in lastIndex.
  return URL_CHAR_ALL.test(s)
    ? s.replace(URL_CHAR_ALL, (c) =>
        c === "&"
          ? "&amp;"
          : c === "'"
            ? "&#x27;"
            : // A lone surrogate is written as U+FFFD, which is what an encoder makes of it.
              /^[\ud800-\udfff]$/.test(c)
              ? "%EF%BF%BD"
              : encodeURIComponent(c),
      )
    : s;
}

/** False for javascript:, vbscript:, file: and data: other than safe images. */
function safe(url = ""): boolean {
  // A first character above space that is not d, f, j or v (either case) makes the URL safe.
  const c = url.charCodeAt(0);
  if (c > 32 && !"dfjv".includes(String.fromCharCode(c | 32))) return true;
  const u = url.replace(/^[^\x21-\uFFFF]+|[\t\n\r]/g, "");
  return !UNSAFE.test(u);
}

function attrs(props: Record<string, string>): string {
  let s = "";
  for (const k in props) {
    const v = props[k]!;
    s += ` ${k}="${k === "href" || k === "src" ? href(v) : esc(v)}"`;
  }
  return s;
}

/** The HTML of one top-level block, in cmark's layout (see the design's HTML sink). */
export function toHtml(): string {
  let o = "";
  let nl = true;
  // Whether each open link was dropped because its URL is unsafe, the innermost in bit 0. Links nest
  // at most two deep (an autolink can sit in a link's text), so the bits never outgrow an integer.
  let dropped = 0;
  // An inline text's events go after the end of the tape (`top`); `back` is its INL event, where
  // the block's own events go on once those are output.
  let end = st.end;
  let back = -1;
  let top = 0;
  for (let i = st.base; ; i++) {
    if (i === end) {
      if (back < 0) break;
      rewind(top);
      i = back;
      end = st.end;
      back = -1;
      continue;
    }
    const k = tk[i];
    const a = ta[i];
    if (k === E.TEXT) {
      if (a) {
        const p = tp[i];
        o += p ? (p === 1 ? a : p) : esc(a);
        nl = false;
      }
    } else if (k === E.OPEN) {
      const p = tp[i];
      if (a === "a") {
        dropped = (dropped << 1) | +!safe(p.href);
        if (dropped & 1) continue;
      }
      const t = tag(a);
      const l = t[2];
      if (l & L.START && !nl) o += "\n";
      o += p ? `<${a}${attrs(p)}>${l & L.AFTER_OPEN ? "\n" : ""}` : t[0];
      nl = !!(l & L.AFTER_OPEN);
    } else if (k === E.CLOSE) {
      if (a === "a") {
        const gone = dropped & 1;
        dropped >>= 1;
        if (gone) continue;
      }
      const t = tag(a);
      const l = t[2];
      if (l & L.BEFORE_CLOSE && !nl) o += "\n";
      o += t[1];
      nl = !!(l & L.AFTER_CLOSE);
    } else if (k === E.VOID) {
      const p = tp[i];
      if (a === "img") {
        if (safe(p.src)) o += `<img${attrs(p)} />`;
        else o += esc(p.alt ?? "");
        nl = false;
      } else {
        const t = tag(a);
        const l = t[2];
        if (l & L.START && !nl) o += "\n";
        o += `<${a}${attrs(p)} />${l & L.AFTER_CLOSE ? "\n" : ""}`;
        nl = !!(l & L.AFTER_CLOSE);
      }
    } else if (k === E.INL) {
      top = tn;
      if (inline(a, tp[i])) {
        back = i;
        i = top - 1;
        end = tn;
      } else if (a) {
        o += a;
        nl = false;
      }
    }
  }
  return o;
}
