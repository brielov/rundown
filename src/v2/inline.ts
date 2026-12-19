import type { Builder } from "./block.ts";
import { decodeEntity } from "./entities.ts";

/** Link definitions by normalized label; `miss` is set when a reference lookup fails. */
export const st = { refs: new Map<string, { d: string; t?: string }>(), miss: false };

export function norm(label: string): string {
  return label.trim().replace(/\s+/g, " ").toLowerCase().toUpperCase();
}

export function unesc(s: string): string {
  return s.replace(
    /\\([!-/:-@[-`{-~])|&(#[xX][\da-fA-F]{1,6}|#\d{1,7}|[A-Za-z][A-Za-z\d]{1,31});/g,
    (m, e, ent) => e ?? decodeEntity(ent) ?? m,
  );
}

const SPECIAL = /[\\`&*_[\]<!\n]/g;
const ESC = /[!-/:-@[-`{-~]/;
const ENT = /&(?:#[xX][\da-fA-F]{1,6}|#\d{1,7}|[A-Za-z][A-Za-z\d]{1,31});/y;
const BT = /`+/g;
const AUTO =
  /<(?:([A-Za-z][A-Za-z\d+.-]{1,31}:[^<>\x00-\x20]*)|([A-Za-z\d.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z\d](?:[A-Za-z\d-]{0,61}[A-Za-z\d])?(?:\.[A-Za-z\d](?:[A-Za-z\d-]{0,61}[A-Za-z\d])?)*))>/y;
const INL =
  /\([ \t\n]*(?:<((?:[^<>\n\\]|\\.)*)>|(?!<)((?:[^ \t\n()\\]|\\.|\((?:[^ \t\n()\\]|\\.|\((?:[^ \t\n()\\]|\\.)*\))*\))*))(?:[ \t\n]+("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|\((?:[^()\\]|\\.)*\)))?[ \t\n]*\)/y;
const LBL = /\[((?:[^\\[\]]|\\.)*)\]/y;
const WS = /[\p{Zs}\t\n\f\r]/u;
const PUN = /[\p{P}\p{S}]/u;

/** Plain text of inline content, for image alt text. */
const PLAIN: Builder<string> = {
  text: (v) => v,
  element: (_tag, props, children) => (children ? children.join("") : String(props?.alt ?? "")),
};

/**
 * The items of one paragraph as a linked list of indices (node 0 is the head). Items are
 * finished `T`s, delimiter runs (`R`), bracket openers (`R` with `c` "[" or "![") or wrappers
 * waiting for `toT` (`W`).
 */
interface List {
  v: any[];
  n: number[];
  p: number[];
  t: number;
}

function app(L: List, x: any): number {
  const id = L.v.length;
  L.v.push(x);
  L.n.push(-1);
  L.p.push(L.t);
  L.n[L.t] = id;
  L.t = id;
  return id;
}

function unlink(L: List, id: number) {
  const p = L.p[id]!;
  const q = L.n[id]!;
  L.n[p] = q;
  if (q >= 0) L.p[q] = p;
  else L.t = p;
}

function toT<T>(x: any, B: Builder<T>): T {
  if (x.W) return B.element(x.W, null, x.k);
  if (!x.R) return x;
  x.a = false;
  return B.text(x.c.repeat(x.n));
}

/** Matches emphasis among the nodes after `from` (CommonMark's delimiter-stack algorithm). */
function emph<T>(L: List, from: number, B: Builder<T>) {
  // Per closer kind, the opener before which an earlier search found nothing.
  const bottom = new Map<string, number>();
  let c = L.n[from]!;
  while (c >= 0) {
    const cv = L.v[c];
    if (!cv.R || !cv.e || cv.x) {
      c = L.n[c]!;
      continue;
    }
    const key = cv.c + (cv.k % 3) + (cv.o ? 1 : 0);
    const stop = bottom.get(key) ?? -2;
    let o = L.p[c]!;
    for (; o !== from && o !== stop; o = L.p[o]!) {
      const ov = L.v[o];
      if (
        ov.R &&
        ov.o &&
        ov.c === cv.c &&
        !((ov.e || cv.o) && (ov.k + cv.k) % 3 === 0 && !(ov.k % 3 === 0 && cv.k % 3 === 0))
      )
        break;
    }
    if (o === from || o === stop) {
      bottom.set(key, L.p[c]!);
      cv.x = 1;
      c = L.n[c]!;
      continue;
    }
    const ov = L.v[o];
    const use = cv.n > 1 && ov.n > 1 ? 2 : 1;
    const kids: T[] = [];
    for (let x = L.n[o]!; x !== c; x = L.n[x]!) {
      const xv = L.v[x];
      // cmark-gfm renders a strong directly inside a strong without its own tags.
      if (use === 2 && xv.W === "strong") for (const y of xv.k) kids.push(y);
      else kids.push(toT(xv, B));
    }
    const w = L.v.length;
    L.v.push({ W: use === 2 ? "strong" : "em", k: kids });
    L.n.push(c);
    L.p.push(o);
    L.n[o] = w;
    L.p[c] = w;
    ov.n -= use;
    cv.n -= use;
    const next = L.n[c]!;
    if (!ov.n) unlink(L, o);
    if (!cv.n) {
      unlink(L, c);
      c = next;
    }
  }
}

/** Parses the inline content of one block. Re-entrant: all state is local. */
export function inline<T>(
  s: string,
  B: Builder<T>,
  memo = new Map<number, [number, string]>(),
  base = 0,
): T[] {
  // `memo` maps the absolute offset of a closed image's `!` to its end and alt text, so an
  // enclosing image's alt skips it instead of parsing it again.
  const L: List = { v: [null], n: [-1], p: [-1], t: 0 };
  const brk: any[] = [];
  let last = 0;
  let m: RegExpExecArray | null;
  SPECIAL.lastIndex = 0;
  while ((m = SPECIAL.exec(s))) {
    const i = m.index;
    const c = s[i]!;
    // A line break takes the spaces before it; two or more make a hard break.
    let j = i;
    if (c === "\n") while (j > last && s[j - 1] === " ") j--;
    if (j > last) app(L, B.text(s.slice(last, j)));
    let p = i + 1;
    if (c === "\\") {
      const d = s[i + 1];
      if (d !== undefined && ESC.test(d)) {
        app(L, B.text(d));
        p = i + 2;
      } else if (d === "\n") {
        app(L, B.element("br", null, null));
        p = i + 2;
      } else app(L, B.text("\\"));
    } else if (c === "`") {
      let r = i;
      while (s[r] === "`") r++;
      const k = r - i;
      BT.lastIndex = r;
      let close = -1;
      for (let mm; (mm = BT.exec(s));)
        if (mm[0].length === k) {
          close = mm.index;
          break;
        }
      if (close < 0) {
        app(L, B.text(s.slice(i, r)));
        p = r;
      } else {
        let code = s.slice(r, close).replace(/\n/g, " ");
        if (/^ .*\S.* $/.test(code)) code = code.slice(1, -1);
        app(L, B.element("code", null, [B.text(code)]));
        p = close + k;
      }
    } else if (c === "&") {
      ENT.lastIndex = i;
      const v = ENT.test(s) ? decodeEntity(s.slice(i + 1, ENT.lastIndex - 1)) : undefined;
      if (v === undefined) app(L, B.text("&"));
      else {
        app(L, B.text(v));
        p = ENT.lastIndex;
      }
    } else if (c === "<") {
      AUTO.lastIndex = i;
      const a = AUTO.exec(s);
      if (a) {
        app(L, B.element("a", { href: a[1] ?? "mailto:" + a[2] }, [B.text(a[1] ?? a[2]!)]));
        p = AUTO.lastIndex;
      } else app(L, B.text("<"));
    } else if (c === "\n") {
      app(L, i - j >= 2 ? B.element("br", null, null) : B.text("\n"));
    } else if (c === "*" || c === "_") {
      let r = i;
      while (s[r] === c) r++;
      const bef = i ? s[i - 1]! : " ";
      const aft = s[r] ?? " ";
      const lf = !WS.test(aft) && (!PUN.test(aft) || WS.test(bef) || PUN.test(bef));
      const rf = !WS.test(bef) && (!PUN.test(bef) || WS.test(aft) || PUN.test(aft));
      const o = c === "*" ? lf : lf && (!rf || PUN.test(bef));
      const e = c === "*" ? rf : rf && (!lf || PUN.test(aft));
      app(L, { R: 1, c, n: r - i, k: r - i, o, e });
      p = r;
    } else if (c === "!" && memo.has(base + i)) {
      const [e, alt] = memo.get(base + i)!;
      app(L, B.text(alt));
      p = e - base;
    } else if (c === "[" || (c === "!" && s[i + 1] === "[")) {
      if (c === "!") p = i + 2;
      const b = { R: 1, c: c === "[" ? "[" : "![", n: 1, s: p, a: true, i: 0 };
      b.i = app(L, b);
      brk.push(b);
    } else if (c === "]") {
      const ob = brk.pop();
      let done = false;
      if (ob && ob.a) {
        const img = ob.c === "![";
        let dest: string | undefined;
        let title: string | undefined;
        let q = i + 1;
        INL.lastIndex = q;
        const mi = INL.exec(s);
        if (mi) {
          dest = unesc(mi[1] ?? mi[2] ?? "");
          title = mi[3] && unesc(mi[3].slice(1, -1));
          q = INL.lastIndex;
        } else {
          // Labels are at most 999 characters, so longer brackets need no lookup.
          LBL.lastIndex = q;
          const ml = LBL.exec(s);
          let label = i - ob.s <= 999 ? s.slice(ob.s, i) : "";
          if (ml) {
            if (ml[1]) label = ml[1];
            q = LBL.lastIndex;
          }
          if (label) {
            const r = st.refs.get(norm(label));
            if (r) [dest, title] = [r.d, r.t];
            else st.miss = true;
          }
        }
        if (dest !== undefined) {
          const props: Record<string, string> = img ? { src: dest } : { href: dest };
          if (img) {
            props.alt = inline(s.slice(ob.s, i), PLAIN, memo, base + ob.s).join("");
            memo.set(base + ob.s - 2, [base + q, props.alt]);
          }
          if (title !== undefined) props.title = title;
          if (img) {
            L.n[ob.i] = -1;
            L.t = ob.i;
            unlink(L, ob.i);
            app(L, B.element("img", props, null));
          } else {
            emph(L, ob.i, B);
            const kids: T[] = [];
            for (let x = L.n[ob.i]!; x >= 0; x = L.n[x]!) kids.push(toT(L.v[x], B));
            L.n[ob.i] = -1;
            L.t = ob.i;
            unlink(L, ob.i);
            app(L, B.element("a", props, kids));
            for (const b of brk) if (b.c === "[") b.a = false;
          }
          p = q;
          done = true;
        }
      }
      if (!done) app(L, B.text("]"));
    } else app(L, B.text(c));
    last = p;
    SPECIAL.lastIndex = p;
  }
  if (s.length > last) app(L, B.text(s.slice(last)));
  emph(L, 0, B);
  const res: T[] = [];
  for (let x = L.n[0]!; x >= 0; x = L.n[x]!) res.push(toT(L.v[x], B));
  return res;
}
