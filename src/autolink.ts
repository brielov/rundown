// GFM autolink literals (cmark-gfm's autolink.c, as in v1's src/gfm/autolink.ts): `http(s)://` and
// `ftp://` URLs, `www.` domains and e-mail addresses become links. An extension: a build that does
// not import this file carries none of this code (see the design's "Extensions").
import {
  E,
  emit,
  flush,
  nb,
  put,
  rewind,
  ta,
  tk,
  tn,
  tp,
  pun,
  use,
  ws,
  type Rule,
} from "./inline.ts";

const PUNCT = /\p{P}/u;
const WSR = /[^ \t\n\v\f\r<]*/y;
const SAFE_TAIL = "?!.,:*_~'\"";
const alpha = (c: number) => (c | 32) >= 97 && (c | 32) <= 122;
const alnum = (c: number) => alpha(c) || (c >= 48 && c <= 57);
/** cmark-gfm's is_valid_hostchar; a vertical tab is accepted inside a domain. */
const hostChar = (c: number) =>
  c === 11 || ((c > 65535 || !ws(c)) && (c < 128 ? !pun(c) : !PUNCT.test(String.fromCodePoint(c))));
/** A character of an e-mail local part. */
const local = (c: number) => alnum(c) || c === 46 || c === 43 || c === 45 || c === 95;

/** cmark-gfm's check_domain at `p`: the length of the domain-like run, or 0 if there is none. */
function dom(s: string, p: number, short: boolean): number {
  let np = 0,
    us1 = 0,
    us2 = 0,
    i = 1;
  // cmark scans bytes from byte 1. A UTF-8 continuation byte stops the domain scan.
  if (short && s.charCodeAt(p) >= 128) return 1;
  const size = s.length - p;
  for (; i < size - 1; i++) {
    let c = s.charCodeAt(p + i);
    if (c === 92 && i < size - 2) c = s.charCodeAt(p + ++i);
    if (c === 95) us2++;
    else if (c === 46) {
      us1 = us2;
      us2 = 0;
      np++;
    } else if (c >= 128) {
      // A valid non-ASCII character is part of the domain; the scan ends after it.
      if (hostChar(s.codePointAt(p + i)!)) i++;
      break;
    } else if (c !== 45 && !hostChar(c)) break;
  }
  if ((us1 || us2) && np <= 10) return 0;
  return short || np ? i : 0;
}

/** cmark-gfm's autolink_delim: the end of the link `s[a, e)` without its trailing punctuation. */
function trimLink(s: string, a: number, e: number): number {
  const part = s.slice(a, e);
  let open = part.split("(").length - 1;
  let close = part.split(")").length - 1;
  while (e > a) {
    const c = s.charCodeAt(e - 1);
    if (c === 41) {
      if (close <= open) break;
      close--;
      e--;
    } else if (c === 59) {
      let j = e - 2;
      while (j > a && alpha(s.charCodeAt(j))) j--;
      e = j < e - 2 && s.charCodeAt(j) === 38 ? j : e - 1;
    } else if (SAFE_TAIL.includes(s[e - 1]!)) e--;
    else break;
  }
  return e;
}

/** Emits the pending text up to `a`, then the link from `a` to the first whitespace or `<` after its domain `d`. */
function link(s: string, last: number, a: number, d: number, pre: string): number {
  WSR.lastIndex = d;
  WSR.test(s);
  const e = trimLink(s, a, WSR.lastIndex);
  const t = s.slice(a, e);
  flush(s, last, a);
  emit(E.OPEN, "a", { href: pre + t });
  emit(E.TEXT, t);
  emit(E.CLOSE, "a");
  return e;
}

/** `scheme://` with the second slash at `i`: the colon is at `i - 2`. */
const url: Rule = (s, i, last) => {
  const k = i - 2;
  let a = k;
  while (a > last && alpha(s.charCodeAt(a - 1))) a--;
  const sch = s.slice(a, k);
  if (
    nb ||
    a === k ||
    !/^(https?|ftp)$/i.test(sch) ||
    i + 1 >= s.length ||
    !hostChar(s.codePointAt(i + 1)!)
  )
    return 0;
  const d = dom(s, i + 1, true);
  return d ? link(s, last, a, i + 1 + d, "") : 0;
};

/** `www.` with the period at `i`. */
const www: Rule = (s, i, last) => {
  const a = i - 3;
  if (nb || (a > 0 && !" \t\n\v\f\r*_~(".includes(s[a - 1]!))) return 0;
  const d = dom(s, a, false);
  return d ? link(s, last, a, a + d, "http://") : 0;
};

/** Whether the protocol `p` ends just before `a` in `t`, not starting before `from`. */
function protocol(t: string, p: string, a: number, from: number): boolean {
  const b = a - p.length;
  return b >= from && t.startsWith(p, b) && (b === from || !alnum(t.charCodeAt(b - 1)));
}

/**
 * GFM e-mail literals in `t` (cmark-gfm's postprocess_text, as v1's findEmails). Returns
 * [start, end, prefixed] triples, where prefixed is 1 when a `mailto:` or `xmpp:` is part of it.
 */
function mailSpans(t: string): number[] {
  const out: number[] = [];
  let from = 0;
  let np = 0;
  for (let i = t.indexOf("@"); i >= 0; i = t.indexOf("@", i + 1)) {
    if (i < from) continue;
    // The look-back goes on behind a protocol prefix, as v1's does.
    let a = i;
    let pre = 0;
    for (; a > from; a--) {
      const c = t.charCodeAt(a - 1);
      if (local(c)) continue;
      if (c === 58 && protocol(t, "mailto:", a, from)) {
        pre |= 1;
        continue;
      }
      if (c === 58 && protocol(t, "xmpp:", a, from)) {
        pre |= 3;
        continue;
      }
      break;
    }
    if (a === i) {
      from = i + 1;
      np = 0;
      continue;
    }
    let e = i + 1;
    for (; e < t.length; e++) {
      const d = t.charCodeAt(e);
      if (alnum(d)) continue;
      if (d === 46 && e + 1 < t.length && alnum(t.charCodeAt(e + 1))) np++;
      else if (d === 47 && pre & 2) continue;
      else if (d !== 45 && d !== 95) break;
    }
    if (t.charCodeAt(e) === 64) {
      // Another `@` ends this candidate: the next one may use the text after this `@`.
      from = i + 1;
      continue;
    }
    const last = t.charCodeAt(e - 1);
    if (e - i < 2 || np === 0 || !(alpha(last) || last === 46)) {
      from = e;
      np = 0;
      continue;
    }
    const f = trimLink(t, a, e);
    if (f <= i) {
      from = i + 1;
      np = 0;
      continue;
    }
    out.push(a, f, pre & 1);
    from = f;
    np = 0;
  }
  return out;
}

/** Rewrites the events from `base` with e-mail literals in their text (text merged across unmatched runs). */
function mails(base: number) {
  const K: [E, any, any][] = [];
  let buf = "";
  let esc = false;
  let depth = 0;
  let hit = false;
  const text = (t: string) => {
    if (t) K.push([E.TEXT, t, esc ? null : 1]);
  };
  const pend = () => {
    if (depth) text(buf);
    else {
      const m = mailSpans(buf);
      let pos = 0;
      hit ||= m.length > 0;
      for (let j = 0; j < m.length; j += 3) {
        const raw = buf.slice(m[j], m[j + 1]);
        text(buf.slice(pos, m[j]));
        K.push(
          [E.OPEN, "a", { href: m[j + 2] ? raw : `mailto:${raw}` }],
          [E.TEXT, raw, null],
          [E.CLOSE, "a", null],
        );
        pos = m[j + 1]!;
      }
      text(buf.slice(pos));
    }
    buf = "";
    esc = false;
  };
  for (let i = base; i < tn; i++) {
    const k = tk[i];
    if (k === E.NONE) continue;
    // Only scanner text carries its own HTML. Escapes, entities and plain directive
    // labels containing @ must stay literal even next to a real address.
    if (k === E.TEXT && (tp[i] || !ta[i].includes("@"))) {
      buf += ta[i];
      esc ||= tp[i] !== 1;
      continue;
    }
    pend();
    // Text inside a link or a code span is not searched.
    if ((k === E.OPEN || k === E.CLOSE) && (ta[i] === "a" || ta[i] === "code"))
      depth += k === E.OPEN ? 1 : -1;
    K.push([k!, ta[i], tp[i]]);
  }
  pend();
  if (!hit) return;
  K.forEach(([k, a, p], j) => put(base + j, k, a, p));
  rewind(base + K.length);
}

use(":\\/\\/", url);
use("www\\.", www);
use(
  "@",
  () => 0,
  (base, s) => {
    if (s.includes("@")) mails(base);
  },
);
