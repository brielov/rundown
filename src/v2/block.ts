import { E, LBL, emit, fits, link, norm, rewind, st, tk, tn, unesc } from "./inline.ts";

export interface Builder<T> {
  /** `children` is null for void elements (hr, br, img, input). */
  element(tag: string, props: Record<string, string | boolean> | null, children: T[] | null): T;
  text(value: string): T;
}

const enum K {
  BQ = 1,
  LIST,
  ITEM,
  PARA,
  FENCE,
  CODE,
  TABLE,
  EXT,
}
// Cmark-gfm's cap on the padding cells of one table.
const enum Pad {
  MAX = 0x80000,
}

// The open blocks, one per depth. `kc` counts the closed children of each open block, `pr` holds
// the tape indices of a list's tight paragraphs, and `lo` is the looseness of a list (or, under a
// paragraph, that a line refused to be a table header). `mk` is a list's marker or a table's padding cells.
let S = "";
let pos = 0;
let end = 0;
let col = 0;
let pad = 0;
let n = 0;
let pb = false;
let blk = false;
export let ls = 0;
let ps = 0;
let kind: number[] = [];
let kc: number[] = [];
let wid: number[] = [];
let mk: number[] = [];
let fl: number[] = [];
let ex: any[] = [];
let lines: string[][] = [];
// Text of the open paragraph or fence at each depth: none (0), one source range (1), or `lines` (2).
let tm: number[] = [];
let ts: number[] = [];
let te: number[] = [];
let lo: boolean[] = [];
// Whether a line of the open paragraph at each depth ends with a space or tab before its line end.
let tl: boolean[] = [];
let pr: number[][] = [];
// For each top-level block: where its events end on the tape, its source range, the number of
// definitions when it closed, and the start of the line that closed it.
let marks: number[] = [];
// Set while a table is taken over the paragraph before it: the two are one block.
let hold = false;
// The end of the run of rule characters that failed to be a thematic break on this line.
let hrEnd = 0;
// First nonspace and its column. Nested items consume one indentation run in pieces.
let next = 0;
let column = 0;
// Number of open blocks through the innermost quote or extension.
const barrier: number[] = [0];

const ATX = /#{1,6}(?=[ \t\n]|$)/y;
const SETEXT = /(?:=+|-+)[ \t]*(?=\n|$)/y;
const LI = /\d{1,9}[.)](?=[ \t\n]|$)/y;
const TASK = /^\[([ \txX])\](?=[ \t\n]|$)/;
// Characters that can start block syntax other than a paragraph's text.
const LEAD = new Uint8Array(128);
for (const c of ">#`~-*_=+|:0123456789") LEAD[c.charCodeAt(0)] = 1;
/** An extension's block start; see "The block hook" in docs/v2-design.md. */
export type BlockStart = (
  s: string,
  pos: number,
  end: number,
  depth: number,
) =>
  | [open: () => void, shut?: (s: string, pos: number, end: number) => boolean, close?: () => void]
  | undefined
  | void;
const HOOK: BlockStart[] = [];
export function useBlock(ch: string, start: BlockStart) {
  HOOK[ch.charCodeAt(0)] = start;
  LEAD[ch.charCodeAt(0)] = 1;
}

/** `s` without its trailing cmark whitespace: space, tab, LF, VT, FF, CR. */
function rt(s: string): string {
  let b = s.length;
  for (let c; b && ((c = s.charCodeAt(b - 1)) === 32 || (c > 8 && c < 14)); b--);
  return s.slice(0, b);
}

function run(a: number) {
  for (let b = S.indexOf("\n", a); b >= 0; b = S.indexOf("\n", a)) {
    line(a, b);
    a = b + 1;
  }
  if (a < S.length) line(a, S.length);
}

/**
 * Parses `src`; returns what `sinkFn` made of each top-level block. The blocks of the whole
 * text come first, so every link definition is known when the inline content is parsed.
 */
export function blocks(
  src: string,
  sinkFn: (start: number, end: number, size: number, closed: number) => any,
): any[] {
  // The parser's state is module-wide and `S` is set while it runs: a directive's handler or a
  // stream's sink that starts another parse is told so, instead of getting broken output.
  if (S) throw Error("nested parse");
  // NUL and CR are normalized once, so the block machine only sees "\n" and no NUL.
  S = src.includes("\r") ? src.replaceAll("\r\n", "\n").replaceAll("\r", "\n") : src;
  if (S.includes("\0")) S = S.replaceAll("\0", "\uFFFD");
  const out: any[] = [];
  n = 0;
  pb = false;
  marks = [];
  try {
    run(S.charCodeAt(0) === 0xfeff ? 1 : 0);
    ls = S.length + 1;
    closeTo(0);
    st.end = 0;
    for (let j = 0; j < marks.length;) {
      st.miss = -1;
      st.base = st.end;
      st.end = marks[j++]!;
      out.push(sinkFn(marks[j++]!, marks[j++]!, marks[j++]!, marks[j++]!));
    }
  } finally {
    // Nothing of the text stays alive, and the next parse starts clean even after a throw.
    S = "";
    lines = [];
    ex = [];
    rewind(0);
    st.refs.clear();
  }
  return out;
}

function line(a: number, b: number) {
  pos = a;
  end = b;
  col = 0;
  pad = 0;
  ls = a;
  next = -1;
  hrEnd = 0;
  step();
  pb = blk && !(n && kind[n - 1] === K.FENCE);
}

function step() {
  // A line of an unindented top-level fence that cannot close it: the same as the slow path below.
  if (n === 1 && kind[0] === K.FENCE && !wid[0]) {
    const c = S.charCodeAt(pos);
    if (c !== 32 && c !== 9 && c !== mk[0]) {
      blk = pos === end;
      addText(pos);
      return;
    }
  }
  // A line that starts a paragraph with no block syntax.
  if (!n && pos < end) {
    const c = S.charCodeAt(pos);
    if (c !== 32 && c !== 9 && !LEAD[c]) {
      blk = false;
      push(K.PARA);
      addText(pos);
      return;
    }
  }
  // A paragraph continuation that starts with no block syntax (the common case).
  if (n === 1 && kind[0] === K.PARA) {
    const w = indent();
    if (next < end && (w > 3 || !LEAD[S.charCodeAt(next)])) {
      addText(next);
      return;
    }
  }
  let d = 0;
  let dp = 0;
  while (d < n) {
    const k = kind[d];
    if (k === K.PARA || k === K.TABLE) break;
    if (k === K.CODE) {
      if (!restBlank(pos) && indent() < 4) break;
    } else if (k === K.BQ) {
      if (indent() >= 4 || S.charCodeAt(next) !== 62) break;
      pos = next + 1;
      col = column + 1;
      pad = 0;
      if (S.charCodeAt(pos) === 32 || S.charCodeAt(pos) === 9) adv(1);
    } else if (k === K.ITEM) {
      const w = indent();
      // A blank line with no indentation left continues all intervening lists.
      if (!w && pos === end && d >= barrier[n]! && d < n - 1) {
        d = n - 1;
        continue;
      }
      if (next === end ? !kc[d] && d === n - 1 : w < wid[d]!) break;
      adv(Math.min(wid[d]!, w));
    } else if (k === K.EXT && ex[d][1](S, pos, end)) {
      // The container's closing line: it closes the container with everything inside it.
      blk = false;
      closeTo(d + 1);
      return closeTop(end);
    }
    d++;
  }
  // A line that only continues a block quote is not blank for looseness.
  blk = restBlank(pos) && !(d && kind[d - 1] === K.BQ);
  const top = n && kind[n - 1];
  if (d === n && top === K.FENCE) {
    if (indent() < 4) {
      let r = next;
      while (r < end && S.charCodeAt(r) === mk[n - 1]) r++;
      if (r - next >= fl[n - 1]! && restBlank(r)) return closeTop(end);
    }
    adv(Math.min(wid[n - 1]!, indent()));
    addText(pos);
    return;
  }
  if (d === n && top === K.CODE) return codeLine();
  let para = top === K.PARA;
  let w = 0;
  while (!restBlank(pos)) {
    w = indent();
    if (w >= 4 && !para) {
      shut(d);
      push(K.CODE);
      lines[n - 1] = [];
      return codeLine();
    }
    const x = col;
    pos = next;
    col = column;
    pad = 0;
    if (w >= 4) break;
    const c = S.charCodeAt(pos);
    if (c === 62) {
      shut(d);
      push(K.BQ);
      emit(E.OPEN, "blockquote");
      pos++;
      col++;
      if (S.charCodeAt(pos) === 32 || S.charCodeAt(pos) === 9) adv(1);
      dp++;
      d = n;
      para = false;
      continue;
    }
    if (c === 35) {
      ATX.lastIndex = pos;
      if (ATX.test(S)) {
        const level = ATX.lastIndex - pos;
        const t = rt(
          rt(S.slice(ATX.lastIndex, end).replace(/^[ \t]+/, "")).replace(/(^|[ \t])#+$/, ""),
        );
        leaf(d);
        emit(E.OPEN, `h${level}`);
        emit(E.INL, t, false);
        emit(E.CLOSE, `h${level}`);
        return addT(end);
      }
    }
    if (c === 96 || c === 126) {
      // A fence: three or more of the character, and no backtick in the info of a backtick fence.
      let f = pos;
      while (S.charCodeAt(f) === c) f++;
      const info = f - pos > 2 ? S.slice(f, end).trim() : "";
      if (f - pos > 2 && !(c === 96 && info.includes("`"))) {
        shut(d);
        push(K.FENCE);
        mk[n - 1] = c;
        fl[n - 1] = Math.min(255, f - pos);
        wid[n - 1] = w;
        ex[n - 1] = info;
        lines[n - 1] = [];
        return;
      }
    }
    if (para && d === n - 1 && (c === 61 || c === 45)) {
      SETEXT.lastIndex = pos;
      if (SETEXT.test(S)) {
        lines[n - 1] = [defs(ptext(n - 1))];
        tm[n - 1] = 2;
        if (lines[n - 1]![0]) {
          wid[n - 1] = c === 61 ? 1 : 2;
          closeTo(n - 1);
          return;
        }
        // Definitions leave no heading text. A thematic break still applies.
        if (!S.startsWith("---", pos)) {
          lines[n - 1] = [];
          return addText(pos);
        }
      }
    }
    // A thematic break: the rest of the line is three or more of one rule character, with
    // spaces and tabs. A run that failed is not scanned again from a position inside it.
    if ((c === 42 || c === 45 || c === 95) && pos >= hrEnd) {
      let q = pos;
      let k = 0;
      for (let ch; q < end && ((ch = S.charCodeAt(q)) === c || ch === 32 || ch === 9); q++)
        if (ch === c) k++;
      if (q === end && k > 2) {
        leaf(d);
        emit(E.VOID, "hr");
        return addT(end);
      }
      hrEnd = q;
    }
    // The end of a list marker at `pos`, or 0: a bullet before a space, a tab or the end of the
    // line, read by character code; an ordered marker by a test, which makes no match object.
    let le = 0;
    if (c === 42 || c === 43 || c === 45) {
      const b = S.charCodeAt(pos + 1);
      if (b === 32 || b === 9 || pos + 1 === end) le = pos + 1;
    } else if (c > 47 && c < 58) {
      LI.lastIndex = pos;
      if (LI.test(S)) le = LI.lastIndex;
    }
    // An ordered marker starts with a digit; its number is the text before its last character.
    const num = le && c > 47 ? +S.slice(pos, le - 1) : -1;
    const empty = le && restBlank(le);
    if (le && dp < 99 && !(para && d === n - 1 && (empty || (num >= 0 && num !== 1)))) {
      // The bullet, or the delimiter of an ordered marker.
      const mark = S.charCodeAt(le - 1);
      closeTo(d);
      if (n && kind[n - 1] === K.LIST && mk[n - 1] !== mark) closeTo(n - 1);
      if (!(n && kind[n - 1] === K.LIST)) {
        push(K.LIST);
        mk[n - 1] = mark;
        ex[n - 1] = num;
        pr[n - 1] = [];
        emit(E.OPEN, num < 0 ? "ul" : "ol", num === 1 || num < 0 ? null : { start: String(num) });
      }
      dp++;
      push(K.ITEM);
      emit(E.OPEN, "li");
      col += le - pos;
      pos = le;
      const sp = indent();
      const width = empty || sp > 4 ? 1 : sp;
      wid[n - 1] = col - x + width;
      if (!empty) adv(width);
      d = n;
      para = false;
      continue;
    }
    const h = HOOK[c]?.(S, pos, end, d);
    if (h) return hookStart(h, d);
    break;
  }
  if (restBlank(pos)) return closeTo(d);
  const c0 = S.charCodeAt(pos);
  // A delimiter row under a paragraph opens a table whose header is the paragraph's last line.
  if (para && d === n - 1 && w < 4 && !lo[d] && (c0 === 124 || c0 === 45 || c0 === 58)) {
    // A delimiter cell is dashes with an optional colon at either end.
    const cols = cells(S.slice(pos, end));
    if (cols.length && cols.every((x) => /^:?-+:?$/.test(x))) {
      const hs = S.lastIndexOf("\n", ls - 2) + 1;
      const hd = tm[d] === 1 ? S.slice(Math.max(ts[d]!, hs), te[d]) : lines[d]!.at(-1)!;
      const hr = cells(hd);
      if (hr.length === cols.length) {
        if (tm[d] === 1) te[d] = Math.max(ts[d]!, hs - 1);
        else lines[d]!.pop();
        hold = true;
        closeTo(d);
        push(K.TABLE);
        hold = false;
        wid[d] = cols.length;
        mk[d] = 0;
        ex[d] = cols.map((x) =>
          x[0] === ":"
            ? x.at(-1) === ":"
              ? "center"
              : "left"
            : x.at(-1) === ":"
              ? "right"
              : undefined,
        );
        emit(E.OPEN, "table");
        emit(E.OPEN, "thead");
        trow(hr, true);
        emit(E.CLOSE, "thead");
        return;
      }
      lo[d] = true;
    }
  }
  // A line that is a row continues the open table; a line with no cells closes it.
  if (top === K.TABLE && d === n - 1) {
    const cs = mk[n - 1]! <= Pad.MAX ? cells(S.slice(pos, end)) : [];
    if (cs.length) {
      trow(cs, false);
      return;
    }
  }
  if (!para) {
    shut(d);
    push(K.PARA);
  }
  addText(pos);
}

/** The cells of a table row, trimmed; `\|` is a literal pipe (cmark-gfm's row_from_string). */
function cells(s: string): string[] {
  const out: string[] = [];
  // An escaped pipe is a NUL, which no source has, until its cell is cut out. Two backslashes
  // are a pair of their own, so a pipe after them is not escaped.
  const x = s.includes("\\");
  if (x) s = s.replace(/(\\\\)|\\\|/g, (_, a) => a || "\0");
  // From pipe to pipe by index: no regex and no split, and nothing is made for a cell but its
  // text. The spaces before it are skipped here; `rt` drops those after it.
  for (let p = 0, e = 0; e < s.length; p = e + 1) {
    e = s.indexOf("|", p);
    if (e < 0) e = s.length;
    let a = p;
    for (let c; (c = s.charCodeAt(a)) === 32 || (c > 8 && c < 14); a++);
    const t = rt(s.slice(a, e));
    // An empty first cell is the row's leading pipe; an empty last one follows its closing pipe.
    if (t || (p && e < s.length)) out.push(x ? t.replaceAll("\0", "|") : t);
  }
  return out;
}

/** Emits one row of the table at depth n-1, padded to its columns; extra cells are dropped. */
function trow(cs: string[], head: boolean) {
  const d = n - 1;
  const cols = wid[d]!;
  const used = Math.min(cs.length, cols);
  if (!head && kc[d] === 1) emit(E.OPEN, "tbody");
  kc[d]!++;
  mk[d]! += cols - used;
  emit(E.OPEN, "tr");
  for (let i = 0; i < cols; i++) {
    const tag = head ? "th" : "td";
    const al = ex[d]![i];
    emit(E.OPEN, tag, al ? { align: al } : null);
    if (i < used) emit(E.INL, cs[i]!, false);
    emit(E.CLOSE, tag);
  }
  emit(E.CLOSE, "tr");
}

/** Adds the current line's content, from `a`, to the paragraph or fence at depth n-1. */
function addText(a: number) {
  const d = n - 1;
  const last = S.charCodeAt(end - 1);
  if (last === 32 || last === 9) tl[d] = true;
  if (tm[d] === 1 && !pad && a === ls) te[d] = end;
  else if (tm[d] === 0 && !pad) {
    ts[d] = a;
    te[d] = end;
    tm[d] = 1;
  } else {
    if (tm[d] !== 2) lines[d] = tm[d] === 1 ? [S.slice(ts[d]!, te[d])] : [];
    tm[d] = 2;
    lines[d]!.push((pad ? " ".repeat(pad) : "") + S.slice(a, end));
  }
}

/** The text of the open paragraph at depth d, as one source range while its lines need no stripping. */
function ptext(d: number): string {
  return tm[d] === 1 ? S.slice(ts[d]!, te[d]) : lines[d]!.join("\n");
}

function codeLine() {
  adv(Math.min(4, indent()));
  lines[n - 1]!.push((pad ? " ".repeat(pad) : "") + S.slice(pos, end));
}

/** Columns of whitespace from the current position, counting the rest of a split tab. */
function indent(): number {
  if (pos <= next) return column - col;
  let c = col + pad;
  let p = pos;
  for (; p < end; p++) {
    const ch = S.charCodeAt(p);
    if (ch === 32) c++;
    else if (ch === 9) c += 4 - (c % 4);
    else break;
  }
  column = c;
  next = p;
  return c - col;
}

/** Advances k columns of whitespace; a tab that overshoots leaves its rest in `pad`. */
function adv(k: number) {
  const t = col + k;
  col += pad;
  while (col < t) col += S.charCodeAt(pos++) === 9 ? 4 - (col % 4) : 1;
  pad = col - t;
  col = t;
}

function restBlank(p: number): boolean {
  if (p <= next) return next === end;
  for (; p < end; p++) {
    const c = S.charCodeAt(p);
    if (c !== 32 && c !== 9) return false;
  }
  return true;
}

/** Starts the extension block that a block start returned: a leaf, or a container pushed at depth d. */
function hookStart(h: Exclude<ReturnType<BlockStart>, undefined | void>, d: number) {
  if (!h[1]) {
    leaf(d);
    h[0]();
    return addT(end);
  }
  shut(d);
  push(K.EXT);
  ex[n - 1] = h;
  h[0]();
}

/** Starts a block that is one line: closes what it interrupts, and notes its start and a loose list. */
function leaf(d: number) {
  shut(d);
  push(0);
  n--;
}

/** Notes a finished block on its parent; at top level, where its events end on the tape. */
function addT(e = ls - 1) {
  if (n) return void kc[n - 1]!++;
  if (!hold) marks.push(tn, ps, e, st.refs.size, ls);
}

function push(k: number) {
  if (pb && n && kc[n - 1]) {
    if (k === K.ITEM) lo[n - 1] = true;
    else if (kind[n - 1] === K.ITEM) lo[n - 2] = true;
  }
  if (!n && !hold) ps = ls;
  barrier[n + 1] = k === K.BQ || k === K.EXT ? n + 1 : barrier[n]!;
  kind[n] = k;
  kc[n] = 0;
  tm[n] = 0;
  tl[n] = false;
  wid[n] = 0;
  lo[n] = false;
  n++;
}

function closeTo(d: number) {
  while (n > d) closeTop();
}

/** Closes down to depth d, and also a list that is not directly continued by an item. */
function shut(d: number) {
  closeTo(d);
  if (n && kind[n - 1] === K.LIST) closeTo(n - 1);
}

/** Consumes the leading link reference definitions of a paragraph; returns the rest. */
function defs(t: string): string {
  if (t.charCodeAt(0) !== 91 || !t.includes("]:")) return t;
  for (;;) {
    LBL.lastIndex = 0;
    const label = LBL.exec(t)?.[1];
    if (!label || !fits(label) || t[LBL.lastIndex] !== ":") return t;
    const key = norm(label);
    const m = link(t, LBL.lastIndex, true);
    if (!key || !m) return t;
    if (!st.refs.has(key)) st.refs.set(key, m);
    t = t.slice(m.e);
  }
}

function closeTop(e?: number) {
  const d = --n;
  const k = kind[d];
  if (k === K.ITEM) {
    emit(E.CLOSE, "li");
    return void kc[d - 1]!++;
  }
  if (k === K.PARA) {
    const raw = ptext(d);
    const cut = rt(raw);
    let text = defs(cut);
    // A GFM task marker opens the first paragraph of an item.
    const box =
      !wid[d] && n && kind[n - 1] === K.ITEM && !kc[n - 1] && text.charCodeAt(0) === 91
        ? TASK.exec(text)
        : null;
    if (box) text = text.slice(3).replace(/^[ \t\n]+/, "");
    // Dropped: a paragraph that was nothing but link reference definitions, or whose lines all went to a table.
    if (!wid[d] && !text && !box && (cut || !raw)) {
      if (cut && n) kc[n - 1]!++;
      return;
    }
    if (box) {
      emit(
        E.VOID,
        "input",
        box[1]! <= " "
          ? { type: "checkbox", disabled: "" }
          : { type: "checkbox", checked: "", disabled: "" },
      );
      emit(E.TEXT, " ");
      if (!text) return addT();
    }
    const tag = wid[d] ? `h${wid[d]}` : "p";
    const at = emit(E.OPEN, tag);
    emit(E.INL, text, tl[d]!);
    emit(E.CLOSE, tag);
    // A paragraph directly in an item is tight or loose once its list closes.
    if (wid[d] || !n || kind[n - 1] !== K.ITEM) return addT(wid[d] ? end : ls - 1);
    pr[n - 2]!.push(at, tn - 1);
    return void kc[n - 1]!++;
  }
  if (k === K.BQ) {
    emit(E.CLOSE, "blockquote");
  } else if (k === K.TABLE) {
    if (kc[d]! > 1) emit(E.CLOSE, "tbody");
    emit(E.CLOSE, "table");
  } else if (k === K.LIST) {
    emit(E.CLOSE, ex[d] < 0 ? "ul" : "ol");
    // A tight list drops the <p> tags of its items' paragraphs.
    if (!lo[d]) for (const i of pr[d]!) tk[i] = E.NONE;
  } else if (k === K.EXT) ex[d][2]();
  else {
    // A fence, or an indented code block, which has no language and drops its last blank lines.
    const lang = k === K.FENCE && unesc(ex[d]).split(/[ \t\n\v\f\r]/)[0];
    const ls2 = lines[d]!;
    if (k === K.CODE) while (ls2.length && /^[ \t]*$/.test(ls2[ls2.length - 1]!)) ls2.pop();
    emit(E.OPEN, "pre");
    emit(E.OPEN, "code", lang ? { class: `language-${lang}` } : null);
    emit(E.TEXT, tm[d] === 1 ? S.slice(ts[d]!, te[d]) + "\n" : ls2.map((l) => l + "\n").join(""));
    emit(E.CLOSE, "code");
    emit(E.CLOSE, "pre");
  }
  addT(e);
}
