import { inline, norm, st, unesc } from "./inline.ts";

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
}

// The open blocks, one per depth. `kids` holds the finished children of each open block; a
// list's kids are its items (arrays of children), and a paragraph inside an item is `{ p }`
// until the list closes and its looseness is known.
let S = "";
let B: Builder<any> = null!;
let pos = 0;
let end = 0;
let col = 0;
let pad = 0;
let n = 0;
let pb = false;
let blk = false;
let ls = 0;
let ps = 0;
let out: any[] = [];
let kind: number[] = [];
let kids: any[][] = [];
let wid: number[] = [];
let mk: number[] = [];
let fl: number[] = [];
let ex: any[] = [];
let lines: string[][] = [];
let lo: boolean[] = [];
let misses: [number, number, number, number][] = [];
// Per line: last non-space position that is not a rule character (see the thematic break check).
let hrLine = -1;
const hrLast: number[] = [];

const EOL = /\r\n?|\n/g;
const ATX = /#{1,6}(?=[ \t\r\n]|$)/y;
const FENCE_RE = /(`{3,}|~{3,})/y;
const SETEXT = /(?:=+|-+)[ \t]*(?=[\r\n]|$)/y;
const HR = /([-*_])(?:[ \t]*\1){2,}[ \t]*(?=[\r\n]|$)/y;
const LI = /(?:([-+*])|(\d{1,9})([.)]))(?=[ \t\r\n]|$)/y;
const DEF =
  /\[((?:[^\\[\]]|\\.){1,999})\]:[ \t]*\n?[ \t]*(?:<((?:[^<>\n\\]|\\.)*)>|((?:[^\s\\]|\\.)+))/y;
const TITLE =
  /(?:[ \t]*\n[ \t]*|[ \t]+)("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|\((?:[^()\\]|\\.)*\))/y;
const REST = /[ \t]*(?:\n|$)/y;

function run(a0: number, e0: number) {
  let a = a0;
  let m: RegExpExecArray | null;
  EOL.lastIndex = a0;
  while ((m = EOL.exec(S)) && m.index < e0) {
    line(a, m.index);
    a = EOL.lastIndex;
  }
  if (a < e0) line(a, e0);
}

export function parse<T>(src: string, builder: Builder<T>): T[] {
  S = src;
  B = builder;
  out = [];
  n = 0;
  pb = false;
  misses = [];
  hrLine = -1;
  st.refs.clear();
  st.miss = false;
  run(0, src.length);
  ls = src.length + 1;
  closeTo(0);
  const ms = misses;
  misses = [];
  // A top-level block that looked up a reference which was defined later is parsed again.
  const again = new Map<number, any[]>();
  for (const [at, s0, e0, size] of ms) {
    if (st.refs.size === size) continue;
    const keep = out;
    out = [];
    run(s0, e0);
    ls = e0 + 1;
    closeTo(0);
    again.set(at, out);
    out = keep;
  }
  return again.size ? out.flatMap((t, i) => again.get(i) ?? [t]) : out;
}

function line(a: number, b: number) {
  pos = a;
  end = b;
  col = 0;
  pad = 0;
  ls = a;
  step();
  pb = blk && !(n && (kind[n - 1] === K.FENCE || kind[n - 1] === K.CODE));
}

function step() {
  let d = 0;
  while (d < n) {
    const k = kind[d];
    if (k === K.PARA) break;
    if (k === K.CODE) {
      if (!restBlank(pos) && indent() < 4) break;
    } else if (k === K.BQ) {
      if (indent() >= 4) break;
      const sp = pos,
        sc = col,
        spd = pad;
      adv(indent());
      if (S.charCodeAt(pos) !== 62) {
        pos = sp;
        col = sc;
        pad = spd;
        break;
      }
      pos++;
      col++;
      if (pad || S.charCodeAt(pos) === 32 || S.charCodeAt(pos) === 9) adv(1);
    } else if (k === K.ITEM) {
      const b = restBlank(pos);
      if (b ? kids[d]!.length === 0 && d === n - 1 : indent() < wid[d]!) break;
      if (!b) adv(wid[d]!);
    }
    d++;
  }
  // A line that only continues a block quote is not blank for looseness.
  blk = restBlank(pos) && !(d && kind[d - 1] === K.BQ);
  const top = n ? kind[n - 1] : 0;
  if (d === n && top === K.FENCE) {
    const sp = pos,
      sc = col,
      spd = pad;
    if (indent() < 4) {
      adv(indent());
      let r = pos;
      while (r < end && S.charCodeAt(r) === mk[n - 1]) r++;
      if (r - pos >= fl[n - 1]! && restBlank(r)) return closeTop();
    }
    pos = sp;
    col = sc;
    pad = spd;
    adv(Math.min(wid[n - 1]!, indent()));
    lines[n - 1]!.push(" ".repeat(pad) + S.slice(pos, end));
    return;
  }
  if (d === n && top === K.CODE) return codeLine();
  let para = top === K.PARA;
  while (!restBlank(pos)) {
    const w = indent();
    if (w >= 4) {
      if (!para) {
        shut(d, K.CODE);
        push(K.CODE);
        lines[n - 1] = [];
        return codeLine();
      }
      adv(w);
      break;
    }
    const x = col;
    adv(w);
    const c = S.charCodeAt(pos);
    if (c === 62) {
      shut(d, K.BQ);
      push(K.BQ);
      pos++;
      col++;
      if (pad || S.charCodeAt(pos) === 32 || S.charCodeAt(pos) === 9) adv(1);
      d = n;
      para = false;
      continue;
    }
    if (c === 35) {
      ATX.lastIndex = pos;
      if (ATX.test(S)) {
        const level = ATX.lastIndex - pos;
        const t = S.slice(ATX.lastIndex, end)
          .trim()
          .replace(/(^|\s)#+$/, "")
          .trim();
        shut(d, K.PARA);
        if (!n) ps = ls;
        addT(B.element(`h${level}`, null, inline(t, B)), end);
        return;
      }
    }
    if (c === 96 || c === 126) {
      FENCE_RE.lastIndex = pos;
      const f = FENCE_RE.exec(S);
      const info = f ? S.slice(FENCE_RE.lastIndex, end).trim() : "";
      if (f && !(c === 96 && info.includes("`"))) {
        shut(d, K.PARA);
        push(K.FENCE);
        mk[n - 1] = c;
        fl[n - 1] = f[1]!.length;
        wid[n - 1] = w;
        ex[n - 1] = info;
        lines[n - 1] = [];
        return;
      }
    }
    if (para && d === n - 1 && (c === 61 || c === 45)) {
      SETEXT.lastIndex = pos;
      if (SETEXT.test(S)) {
        lines[n - 1] = [defs(lines[n - 1]!.join("\n"))];
        if (lines[n - 1]![0]) {
          wid[n - 1] = c === 61 ? 1 : 2;
          closeTo(n - 1);
          return;
        }
        lines[n - 1] = [];
      }
    }
    if (c === 42 || c === 45 || c === 95) {
      if (hrLine !== ls) {
        hrLine = ls;
        hrLast[42] = hrLast[45] = hrLast[95] = -1;
        for (let q = end - 1; q >= ls; q--) {
          const ch = S.charCodeAt(q);
          if (ch === 32 || ch === 9) continue;
          for (const k of [42, 45, 95]) if (ch !== k && hrLast[k]! < 0) hrLast[k] = q;
        }
      }
    }
    if ((c === 42 || c === 45 || c === 95) && hrLast[c]! < pos) {
      HR.lastIndex = pos;
      if (HR.test(S)) {
        shut(d, K.PARA);
        if (!n) ps = ls;
        addT(B.element("hr", null, null), end);
        return;
      }
    }
    LI.lastIndex = pos;
    const li = c === 42 || c === 43 || c === 45 || (c >= 48 && c <= 57) ? LI.exec(S) : null;
    const inter = para && d === n - 1;
    if (li && !(inter && (restBlank(pos + li[0].length) || (li[2] && li[2] !== "1")))) {
      const mark = li[2] ? li[3]!.charCodeAt(0) : c;
      const empty = restBlank(pos + li[0].length);
      closeTo(d);
      if (n && kind[n - 1] === K.LIST && mk[n - 1] !== mark) closeTo(n - 1);
      if (!(n && kind[n - 1] === K.LIST)) {
        push(K.LIST);
        mk[n - 1] = mark;
        ex[n - 1] = li[2] ? +li[2] : -1;
      }
      push(K.ITEM);
      adv(li[0].length);
      if (empty) wid[n - 1] = col - x + 1;
      else {
        const sp = indent();
        if (sp >= 5) {
          wid[n - 1] = col - x + 1;
          adv(1);
        } else {
          adv(sp);
          wid[n - 1] = col - x;
        }
      }
      d = n;
      para = false;
      continue;
    }
    break;
  }
  if (restBlank(pos)) return closeTo(d);
  if (para) {
    lines[n - 1]!.push(" ".repeat(pad) + S.slice(pos, end));
    return;
  }
  shut(d, K.PARA);
  push(K.PARA);
  lines[n - 1] = [" ".repeat(pad) + S.slice(pos, end)];
}

function codeLine() {
  adv(Math.min(4, indent()));
  lines[n - 1]!.push(" ".repeat(pad) + S.slice(pos, end));
}

/** Columns of whitespace from the current position, counting the rest of a split tab. */
function indent(): number {
  let c = col + pad;
  for (let p = pos; p < end; p++) {
    const ch = S.charCodeAt(p);
    if (ch === 32) c++;
    else if (ch === 9) c += 4 - (c % 4);
    else break;
  }
  return c - col;
}

/** Advances k columns of whitespace; a tab that overshoots leaves its rest in `pad`. */
function adv(k: number) {
  const t = col + k;
  while (col < t) {
    if (pad) {
      pad--;
      col++;
    } else if (pos < end) {
      if (S.charCodeAt(pos++) === 9) {
        const nc = col + 4 - (col % 4);
        if (nc > t) {
          pad = nc - t;
          col = t;
        } else col = nc;
      } else col++;
    } else break;
  }
}

function restBlank(p: number): boolean {
  for (; p < end; p++) {
    const c = S.charCodeAt(p);
    if (c !== 32 && c !== 9) return false;
  }
  return true;
}

/** Adds a finished block to its parent; at top level, notes it if it looked up a reference. */
function addT(t: any, e = ls - 1) {
  if (n) return void kids[n - 1]!.push(t);
  if (st.miss) misses.push([out.length, ps, e, st.refs.size]);
  st.miss = false;
  out.push(t);
}

function push(k: number) {
  if (pb && n) {
    if (kind[n - 1] === K.LIST && k === K.ITEM && kids[n - 1]!.length) lo[n - 1] = true;
    else if (kind[n - 1] === K.ITEM && kids[n - 1]!.length) lo[n - 2] = true;
  }
  if (!n) ps = ls;
  kind[n] = k;
  kids[n] = [];
  wid[n] = 0;
  lo[n] = false;
  n++;
}

function closeTo(d: number) {
  while (n > d) closeTop();
}

/** Closes down to depth d, and also a list that is not directly continued by an item. */
function shut(d: number, k: number) {
  closeTo(d);
  if (k !== K.ITEM && n && kind[n - 1] === K.LIST) closeTo(n - 1);
}

/** Consumes the leading link reference definitions of a paragraph; returns the rest. */
function defs(t: string): string {
  for (;;) {
    DEF.lastIndex = 0;
    const m = DEF.exec(t);
    if (!m || !/\S/.test(m[1]!)) return t;
    let e = DEF.lastIndex;
    let title: string | undefined;
    TITLE.lastIndex = e;
    const tm = TITLE.exec(t);
    if (tm) {
      REST.lastIndex = TITLE.lastIndex;
      if (REST.test(t)) {
        title = tm[1]!.slice(1, -1);
        e = REST.lastIndex;
      }
    }
    if (title === undefined) {
      REST.lastIndex = e;
      if (!REST.test(t)) return t;
      e = REST.lastIndex;
    }
    const key = norm(m[1]!);
    if (!st.refs.has(key)) st.refs.set(key, { d: unesc(m[2] ?? m[3]!), t: title && unesc(title) });
    t = t.slice(e);
  }
}

function closeTop() {
  const d = --n;
  const k = kind[d];
  const c = kids[d]!;
  let t: any;
  if (k === K.ITEM) return void kids[d - 1]!.push(c);
  if (k === K.PARA) {
    const text = defs(lines[d]!.join("\n").replace(/[ \t]+$/, ""));
    if (!wid[d] && !text) return;
    const inl = inline(text, B);
    if (!wid[d] && n && kind[n - 1] === K.ITEM) return void kids[n - 1]!.push({ p: inl });
    t = B.element(wid[d] ? `h${wid[d]}` : "p", null, inl);
  } else if (k === K.BQ) {
    t = B.element("blockquote", null, c);
  } else if (k === K.LIST) {
    const loose = lo[d];
    const items = c.map((it: any[]) => {
      const r: any[] = [];
      let afterText = false;
      if (it.length && (loose || !it[0].p)) r.push(B.text("\n"));
      for (const x of it) {
        if (!x.p) {
          // A block after tight inline content starts on a new line.
          if (afterText) r.push(B.text("\n"));
          r.push(x);
          afterText = false;
        } else if (loose) r.push(B.element("p", null, x.p));
        else {
          for (const y of x.p) r.push(y);
          afterText = true;
        }
      }
      return B.element("li", null, r);
    });
    const start = ex[d] as number;
    t = B.element(
      start < 0 ? "ul" : "ol",
      start === 1 || start < 0 ? null : { start: String(start) },
      items,
    );
  } else if (k === K.FENCE) {
    const lang = unesc(ex[d]).split(/\s/)[0];
    const code = B.element("code", lang ? { class: `language-${lang}` } : null, [
      B.text(lines[d]!.map((l) => l + "\n").join("")),
    ]);
    t = B.element("pre", null, [code]);
  } else {
    const ls2 = lines[d]!;
    while (ls2.length && !ls2[ls2.length - 1]!.trim()) ls2.pop();
    t = B.element("pre", null, [
      B.element("code", null, [B.text(ls2.map((l) => l + "\n").join(""))]),
    ]);
  }
  addT(t);
}
