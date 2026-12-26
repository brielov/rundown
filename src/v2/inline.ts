import { decodeEntity } from "./entities.ts";

/**
 * Link definitions by normalized label; `miss` is 0 once a lookup has failed; the events of the
 * block being output are those from `base` to `end` on the tape.
 */
export const st = { refs: new Map<string, { d: string; t?: string }>(), miss: -1, base: 0, end: 0 };

const NORM_NEEDED = /^ |[\t-\r]|  | $/;
export function norm(label: string): string {
  if (NORM_NEEDED.test(label)) label = label.replace(/[ \t-\r]+/g, " ").replace(/^ | $/g, "");
  return label.toLowerCase().toUpperCase();
}

const UNESC = /\\([!-/:-@[-`{-~])|&(#[xX][\da-fA-F]{1,6}|#\d{1,7}|[A-Za-z][A-Za-z\d]{1,31});/g;
export function unesc(s: string): string {
  return s.replace(UNESC, (m, e, ent) => e ?? decodeEntity(ent) ?? m);
}

/** The HTML of one of the four characters that HTML escapes, by character code. */
export const he = (c: number) =>
  c === 38 ? "&amp;" : c === 60 ? "&lt;" : c === 62 ? "&gt;" : "&quot;";
// The HTML of the pending text up to `al`, once that text has a `>`, a `"`, or a literal `&` or
// `<`: the scan escapes them as it meets them, so no text is scanned a second time.
let acc = "";
let al = 0;

/** Emits the pending text `s[from, to)` as one TEXT event, with its HTML if it is not the text itself. */
export function flush(s: string, from: number, to: number) {
  if (to > from) emit(E.TEXT, s.slice(from, to), acc ? acc + s.slice(al, to) : 1);
  acc = "";
}

// The special characters of the core. `use` adds an extension's characters and patterns.
let CLASS = '\\\\`&*_\\[\\]<!>"~';
let ALTS = "";
let SPECIAL: RegExp;
/** Also a line break: only needed where a space or tab comes before one. */
let SPECIAL_NL: RegExp;
const ENT = /&(?:#[xX][\da-fA-F]{1,6}|#\d{1,7}|[A-Za-z][A-Za-z\d]{1,31});/y;
const AUTO =
  /<(?:([A-Za-z][A-Za-z\d+.-]{1,31}:[\x21-\x3b\x3d\x3f-\uFFFF]*)|([A-Za-z\d.!#$%&'*+/=?^_`{|}~-]+@([A-Za-z\d.-]+)))>/y;
// Only repeat single character classes without a bound. A repeated group can exhaust
// the regexp stack on a long destination or title, even without backtracking.
const SPACE = /[ \t\n]*/y;
const REST = /[ \t]*(?:\n|$)/y;
function skip(s: string, i: number, re = SPACE) {
  re.lastIndex = i;
  re.test(s);
  return re.lastIndex;
}

// A quoted title, parenthesized title or angle destination.
function quoted(s: string, i: number) {
  const open = s[i++];
  const close = open === "<" ? ">" : open === "(" ? ")" : open;
  for (; i < s.length; i++) {
    const c = s[i];
    if (c === close) return i + 1;
    if (c === open || (open === "<" && c === "\n")) break;
    if (c === "\\" && s[i + 1] !== "\n") i++;
  }
  return 0;
}

/** Destination and optional title after a definition colon or an inline opening parenthesis. */
export function link(s: string, i: number, def = false) {
  let a = skip(s, i + 1);
  let e = a;
  if (s[a] === "<") {
    e = quoted(s, a);
    if (!e) return;
  } else {
    let depth = 0;
    for (; e < s.length; e++) {
      const c = s.charCodeAt(e);
      if (c === 92 && /[()\\]/.test(s[e + 1]!)) e++;
      else if (c === 40) {
        if (++depth > 32) return;
      } else if (c === 41) {
        if (!depth) break;
        depth--;
      } else if (c <= 32 || c === 127) break;
    }
    if (depth || (def && e === a)) return;
  }
  const d = s[a] === "<" ? s.slice(a + 1, e - 1) : s.slice(a, e);
  a = skip(s, e);
  let t;
  if (a > e && /["'(]/.test(s[a]!)) {
    const b = quoted(s, a);
    if (b && (!def || skip(s, b, REST))) {
      t = unesc(s.slice(a + 1, b - 1));
      e = b;
      a = skip(s, b);
    }
  }
  e = def ? skip(s, e, REST) : s[a] === ")" ? a + 1 : 0;
  if (e) return { d: unesc(d), t, e };
}

/** The common destination `(url)`: no space, parenthesis, escape, entity, angle bracket or title. */
const FAST = /\([^\0- &()<>\\\x7f]*\)/y;
// Bound the scan, then count both characters in an escape against the label limit.
export const LBL = /\[((?:[^\\[\]]|\\[^]){0,1000})\]/uy;
export const fits = (s: string) => s.length <= 1000 || !/^.{1001}/su.test(s);
const WS = /[\p{Zs}\t\n\f\r]/u;
const PUN = /[\p{P}\p{S}]/u;
/** Unicode whitespace and punctuation for flanking; code units out of range read as a space. */
export const ws = (c: number) =>
  c < 128 ? c === 32 || (c > 8 && c < 14 && c !== 11) : WS.test(String.fromCodePoint(c));
export const pun = (c: number) =>
  c < 128
    ? (c > 32 && c < 48) || (c > 57 && c < 65) || (c > 90 && c < 97) || (c > 122 && c < 127)
    : PUN.test(String.fromCodePoint(c));

// In flanking order, text < punctuation < whitespace.
const flank = (c: number) => (ws(c) ? 2 : +pun(c));

export const enum E {
  TEXT,
  OPEN,
  CLOSE,
  VOID,
  NONE,
  /** Inline content not parsed yet: the text, and whether a line of it may end with a space. */
  INL,
}

// The tape: one event per index, in document order. The block phase writes a whole text's block
// events on it. A sink then reads one block's events; at an INL event it has `inline` write the
// text's events after the end of the tape, reads those, and rewinds.
export const tk: E[] = [];
export const ta: any[] = [];
export const tp: any[] = [];
export let tn = 0;
let peak = 0;

export function put(i: number, k: E, a: any = "", p: any = null) {
  tk[i] = k;
  ta[i] = a;
  tp[i] = p;
}

export function emit(k: E, a: any = "", p: any = null): number {
  put(tn, k, a, p);
  return tn++;
}

/** At document end, clear even the inline and image slots already rewound. */
export function rewind(n: number) {
  peak = Math.max(peak, tn);
  if (!n) while (peak) ta[--peak] = tp[peak] = 0;
  tn = n;
}

/** An extension rule: `s[i]` is its character, `last` the start of the pending text. 0 means literal. */
export type Rule = (s: string, i: number, last: number) => number;
const RULE: Rule[] = [];
let DONE: ((base: number, s: string) => void) | undefined;

function build() {
  SPECIAL = new RegExp(`${ALTS}[${CLASS}]`, "g");
  SPECIAL_NL = new RegExp(`${ALTS}[${CLASS}\\n]`, "g");
}
build();

/**
 * Adds a pattern to the scan: one character joins the class, a longer pattern is an alternative
 * that is tried before the class (so it can start with a character of the class). A class alone
 * is what the regex engines scan fastest: on V8 one alternative costs a tenth of the whole parse.
 */
export function use(pattern: string, rule: Rule, done?: (base: number, s: string) => void) {
  if (pattern.length === 1) CLASS += pattern;
  else ALTS += `${pattern}|`;
  RULE[pattern.charCodeAt(pattern.length - 1)] = rule;
  if (done) DONE = done;
  build();
}

// Delimiter runs: a list in document order (ids increase along it); id 0 is the head.
let top = 0;
let nd = 0;
const dprev: number[] = [];
const dnext: number[] = [];
const dpos: number[] = []; // first reserved slot
const dch: number[] = [];
const drem: number[] = []; // characters not yet used
const dorg: number[] = []; // original length
const dcl: number[] = []; // characters used by closes (from the left)
const dopen: boolean[] = [];
const dclose: boolean[] = [];
// Bracket openers, a stack: reserved slot, source offset after the bracket, image, floor. Links
// deactivate the `[` openers below `dead`, which is the stack height when the last link closed.
export let nb = 0;
let dead = 0;
const bs: number[] = [];
const bo: number[] = [];
const bi: boolean[] = [];
const bf: number[] = [];

function unlink(d: number) {
  const p = dprev[d]!;
  const q = dnext[d]!;
  dnext[p] = q;
  if (q >= 0) dprev[q] = p;
  else top = p;
}

/** Writes the characters left in a run as one TEXT, into the slot after its closes. */
function spill(d: number) {
  if (drem[d]) put(dpos[d]! + dcl[d]!, E.TEXT, String.fromCharCode(dch[d]!).repeat(drem[d]!));
}

/** Matches emphasis among the delimiters after `floor` (CommonMark's delimiter-stack algorithm). */
function emph(floor: number) {
  // Per closer kind (char, length mod 3, can open), the opener before which a search found nothing.
  let bot: number[] | undefined;
  let c = dnext[floor]!;
  while (c >= 0) {
    const next = dnext[c]!;
    if (!dclose[c]) {
      c = next;
      continue;
    }
    const key =
      (dch[c] === 42 ? 0 : dch[c] === 95 ? 6 : 12) + (dorg[c]! % 3) * 2 + (dopen[c] ? 1 : 0);
    const lim = bot?.[key] ?? floor;
    let o = dprev[c]!;
    for (; o > lim; o = dprev[o]!)
      if (
        dopen[o] &&
        dch[o] === dch[c] &&
        !(
          (dclose[o] || dopen[c]) &&
          (dorg[o]! + dorg[c]!) % 3 === 0 &&
          !(dorg[o]! % 3 === 0 && dorg[c]! % 3 === 0)
        )
      )
        break;
    if (o <= lim) {
      (bot ??= [])[key] = dprev[c]!;
      c = next;
      continue;
    }
    // Delimiters between the matched pair can no longer match: they become text.
    for (let x = dnext[o]!; x !== c; x = dnext[x]!) spill(x);
    dnext[o] = c;
    dprev[c] = o;
    // Strikethrough: runs of one or two tildes match only when equally long; otherwise both are text.
    const tilde = dch[c] === 126;
    if (tilde && dorg[o] !== dorg[c]) {
      spill(o);
      spill(c);
      drem[o] = drem[c] = 0;
    } else {
      const use = tilde ? dorg[c]! : drem[c]! > 1 && drem[o]! > 1 ? 2 : 1;
      const name = tilde ? "del" : use === 2 ? "strong" : "em";
      put(dpos[c]! + dcl[c]!, E.CLOSE, name);
      put(dpos[o]! + drem[o]! + dcl[o]! - 1, E.OPEN, name);
      dcl[c]! += use;
      drem[o]! -= use;
      drem[c]! -= use;
    }
    if (!drem[o]) unlink(o);
    if (!drem[c]) {
      unlink(c);
      c = next;
    }
  }
}

/** Append inline events, or return false so the sink can take plain text directly. */
export function inline(s: string, nl: boolean) {
  const base = tn;
  const R = nl ? SPECIAL_NL : SPECIAL;
  R.lastIndex = 0;
  if (!R.test(s)) return false;
  top = 0;
  nd = 0;
  nb = 0;
  dead = 0;
  // A rule that threw may have left the pending text's HTML behind.
  acc = "";
  let bl: number[] | undefined;
  dnext[0] = -1;
  let last = 0;
  do {
    const i = R.lastIndex - 1;
    const c = s.charCodeAt(i);
    // A special character that is literal emits nothing: it stays in the pending text from `last`.
    // `p` is where the scan goes on after an event; 0 for a literal character that HTML escapes.
    let p = i + 1;
    if (c === 62 || c === 34) p = 0;
    else if (c === 92) {
      const d = s.charCodeAt(i + 1);
      if (d < 128 && pun(d)) {
        flush(s, last, i);
        emit(E.TEXT, s[i + 1]);
        p = i + 2;
      } else if (d === 10) {
        flush(s, last, i);
        emit(E.VOID, "br");
        p = i + 2;
      } else continue;
    } else if (c === 96) {
      let r = i;
      while (s.charCodeAt(r) === 96) r++;
      const k = r - i;
      let close = -1;
      // Once a search has failed, `bl` says whether a run of this length comes after the opener.
      if (!bl || bl[k]! > i)
        for (let q = s.indexOf("`", r); q >= 0;) {
          let e = q;
          while (s.charCodeAt(e) === 96) e++;
          if (e - q === k) {
            close = q;
            break;
          }
          q = s.indexOf("`", e);
        }
      if (close < 0) {
        // The first search that fails notes the last run of each length: no search fails twice.
        if (!bl) {
          bl = [];
          for (let q = s.indexOf("`", r); q >= 0;) {
            let e = q;
            while (s.charCodeAt(e) === 96) e++;
            bl[e - q] = q;
            q = s.indexOf("`", e);
          }
        }
        R.lastIndex = r;
        continue;
      } else {
        flush(s, last, i);
        let code = s.slice(r, close);
        if (code.includes("\n")) code = code.replaceAll("\n", " ");
        if (
          code.charCodeAt(0) === 32 &&
          code.charCodeAt(code.length - 1) === 32 &&
          /[^ ]/.test(code)
        )
          code = code.slice(1, -1);
        emit(E.OPEN, "code");
        emit(E.TEXT, code);
        emit(E.CLOSE, "code");
        p = close + k;
      }
    } else if (c === 38) {
      ENT.lastIndex = i;
      const v = ENT.test(s) ? decodeEntity(s.slice(i + 1, ENT.lastIndex - 1)) : undefined;
      if (v === undefined) p = 0;
      else {
        flush(s, last, i);
        emit(E.TEXT, v, false);
        p = ENT.lastIndex;
      }
    } else if (c === 60) {
      AUTO.lastIndex = i;
      const a = AUTO.exec(s);
      // Validate domain labels without stacking a regexp frame per dot.
      if (a && !/(^|\.)[.-]|[.-](\.|$)|[^.]{64}/.test(a[3]!)) {
        flush(s, last, i);
        // A URI autolink decodes its entities but not its backslashes: double them, so unesc keeps them.
        const u = a[1] && unesc(a[1].replace(/\\/g, "\\\\"));
        emit(E.OPEN, "a", { href: u ?? "mailto:" + a[2] });
        emit(E.TEXT, u ?? a[2]!);
        emit(E.CLOSE, "a");
        p = AUTO.lastIndex;
      } else p = 0;
    } else if (c === 10) {
      // A line break takes the spaces and tabs before it; two spaces right before it make a hard break.
      let j = i;
      while (j > last && (s.charCodeAt(j - 1) === 32 || s.charCodeAt(j - 1) === 9)) j--;
      flush(s, last, j);
      if (i >= 2 && s.charCodeAt(i - 1) === 32 && s.charCodeAt(i - 2) === 32) emit(E.VOID, "br");
      else emit(E.TEXT, "\n", 1);
    } else if (c === 42 || c === 95 || c === 126) {
      let r = i;
      while (s.charCodeAt(r) === c) r++;
      // Only a supplementary code point starting two units back touches the run.
      const pair = s.codePointAt(i - 2)!;
      const bc = flank(pair > 65535 ? pair : i ? s.charCodeAt(i - 1) : 32);
      const af = flank(s.codePointAt(r) ?? 32);
      const o = af < 2 && af <= bc && (c !== 95 || bc > 0);
      const e = bc < 2 && bc <= af && (c !== 95 || af > 0);
      // A run that can neither open nor close is literal text: it stays in the pending text.
      if ((!o && !e) || (c === 126 && r - i > 2)) {
        R.lastIndex = r;
        continue;
      }
      flush(s, last, i);
      const id = ++nd;
      dprev[id] = top;
      dnext[id] = -1;
      dnext[top] = id;
      top = id;
      dpos[id] = tn;
      for (let k = i; k < r; k++) emit(E.NONE);
      dch[id] = c;
      drem[id] = dorg[id] = r - i;
      dcl[id] = 0;
      dopen[id] = o;
      dclose[id] = e;
      p = r;
    } else if (c === 91 || (c === 33 && s.charCodeAt(i + 1) === 91)) {
      flush(s, last, i);
      if (c === 33) p = i + 2;
      bs[nb] = emit(E.NONE);
      bo[nb] = p;
      bi[nb] = c === 33;
      bf[nb] = top;
      nb++;
    } else if (c === 93) {
      const b = nb ? --nb : -1;
      const act = b >= 0 && (bi[b]! || b >= dead);
      if (nb < dead) dead = nb;

      if (act) {
        const img = bi[b]!;
        let dest: string | undefined;
        let title: string | undefined;
        let q = i + 1;
        const at = s.charCodeAt(q);
        let mi;
        if (at === 40) {
          FAST.lastIndex = q;
          if (FAST.test(s)) {
            dest = s.slice(q + 1, FAST.lastIndex - 1);
            q = FAST.lastIndex;
          } else mi = link(s, q);
        }
        if (mi) {
          dest = mi.d;
          title = mi.t;
          q = mi.e;
        } else if (dest === undefined) {
          const ml = at === 91 && ((LBL.lastIndex = q), LBL.exec(s));
          // Only [] is collapsed. A nonempty second label replaces the first.
          let label = i - bo[b]! <= 2000 ? s.slice(bo[b], i) : "";
          if (ml && fits(ml[1]!)) {
            label = ml[1] || label;
            q = LBL.lastIndex;
          }
          if (label) {
            const r = st.refs.size && fits(label) && st.refs.get(norm(label));
            if (r) [dest, title] = [r.d, r.t];
            else st.miss = 0;
          }
        }
        if (dest !== undefined) {
          const props: Record<string, string> = img ? { src: dest, alt: "" } : { href: dest };
          if (title) props["title"] = title;
          flush(s, last, i);
          emph(bf[b]!);
          for (let d = top; d > bf[b]!; d = dprev[d]!) spill(d);
          dnext[bf[b]!] = -1;
          top = bf[b]!;
          if (img) {
            let alt = "";
            for (let x = bs[b]! + 1; x < tn; x++)
              // A line break (a text, or a hard break) is one space; an entity's newline is text.
              if (tk[x] === E.TEXT) alt += tp[x] === false ? ta[x] : ta[x].replaceAll("\n", " ");
              else if (tk[x] === E.VOID) alt += tp[x]?.alt ?? " ";
            props["alt"] = alt;
            rewind(bs[b]!);
            emit(E.VOID, "img", props);
          } else {
            put(bs[b]!, E.OPEN, "a", props);
            emit(E.CLOSE, "a");
            dead = nb;
          }
          last = R.lastIndex = q;
          continue;
        }
      }
      if (b >= 0) put(bs[b]!, E.TEXT, bi[b] ? "![" : "[");
      continue;
    } else {
      // An extension's character: its rule emits the literal and returns where to go on, or 0.
      const q = RULE[c]?.(s, i, last);
      if (!q) continue;
      p = q;
    }
    if (!p) {
      acc += s.slice(acc ? al : last, i) + he(c);
      al = i + 1;
      continue;
    }
    last = p;
    R.lastIndex = p;
  } while (R.test(s));
  flush(s, last, s.length);
  if (nd) {
    emph(0);
    for (let d = top; d > 0; d = dprev[d]!) spill(d);
  }
  for (let x = 0; x < nb; x++) put(bs[x]!, E.TEXT, bi[x] ? "![" : "[");
  if (DONE) DONE(base, s);
  return true;
}
