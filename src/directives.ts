import { useBlock } from "./block.ts";
import { E, emit, flush, unesc, use } from "./inline.ts";

export type Attrs = Record<string, string>;
export type Handler = (
  attrs: Attrs,
  label: string | undefined,
  kind: 1 | 2 | 3,
  name: string,
) => [tag: string, props?: Attrs | null, isVoid?: boolean] | undefined | void;

const handlers = new Map<string, Handler>();

/** Registers the handler of a directive name; "*" is the catch-all for names without one. */
export function directive(name: string, handler: Handler): void {
  handlers.set(name, handler);
}

// The grammar, as in docs/v2-design.md ("Directives"): every token has a lookahead that forbids
// a shorter match, so a list that fails is given up in linear time.
const V = `[^ \\t\\n"'<=>\\x60}`; // a value character class, left open
const ITEM = `[#.](${V}#.]+)(?!${V}#.])|([\\w-][\\w:.-]*)(?![\\w:.-])(?:[ \\t\\n]*=[ \\t\\n]*(?:"([^"]*)"(?=[ \\t\\n}])|'([^']*)'(?=[ \\t\\n}])|(${V}]+)(?!${V}])))?`;
const ATT = `\\{(?:[ \\t\\n]*(?:${ITEM}))*[ \\t\\n]*\\}`;
const lab = (d: number): string => `\\[(?:[^\\\\[\\]]|\\\\[^]${d ? `|${lab(d - 1)}` : ""})*\\]`;
const NAME = `([A-Za-z][\\w-]*)(?![\\w-])(?<![-_])`;
// A text directive from the character after its colon: name, label, attributes.
const TEXT = new RegExp(`${NAME}(?!:)(${lab(3)})?(${ATT})?`, "y");
// A leaf or container line, from its first colon to the end of the line (run it on the line's slice).
const LINE = new RegExp(`^(:{2,})${NAME}(${lab(3)})?(${ATT})?[ \\t]*$`);
// A closing line of a container, from a line's position in the whole text.
const FENCE = / {0,3}(:{3,})[ \t]*(?![^\n])/y;
const ITEMS = new RegExp(ITEM, "g");

/** The element of a directive with this name, or undefined when it is not one (or its handler declines). */
function element(name: string, label: string | undefined, att = "", kind: 1 | 2 | 3) {
  const h = handlers.get(name) ?? handlers.get("*");
  if (!h) return;
  // Attributes: the values have their character references decoded; a backslash stays.
  const a: Attrs = Object.create(null);
  for (const m of att.matchAll(ITEMS)) {
    const k = m[2] ?? (m[0][0] === "#" ? "id" : "class");
    const v = unesc((m[1] ?? m[3] ?? m[4] ?? m[5] ?? "").replaceAll("\\", "\\\\"));
    a[k] = k === "class" && a[k] !== undefined ? `${a[k]} ${v}` : v;
  }
  return h(a, label, kind, name);
}

// A text directive. Every colon comes here: one character keeps the scan a plain class.
use(":", (s, i, last) => {
  const b = s[i - 1];
  if (b !== undefined && /[A-Za-z\d:]/.test(b)) return 0;
  TEXT.lastIndex = i + 1;
  const m = TEXT.exec(s);
  if (!m) return 0;
  const e = TEXT.lastIndex;
  const label = m[2]?.slice(1, -1);
  const el = element(m[1]!, label, m[3], 1);
  if (!el) return 0;
  flush(s, last, i);
  const [tag, props, isVoid] = el;
  emit(isVoid ? E.VOID : E.OPEN, tag, props || {});
  if (!isVoid) {
    if (label) emit(E.TEXT, unesc(label));
    emit(E.CLOSE, tag);
  }
  return e;
});

// A leaf (`::name`) or container (`:::name`) line. Only the lines of a registered name start one.
useBlock(":", (s, pos, end, depth) => {
  if (s.charCodeAt(pos + 1) !== 58) return;
  const m = LINE.exec(s.slice(pos, end));
  if (!m) return;
  const colons = m[1]!.length;
  const label = m[3]?.slice(1, -1);
  if (colons === 2) {
    const el = element(m[2]!, label, m[4], 2);
    if (!el) return;
    const [tag, props, isVoid] = el;
    return [
      () => {
        emit(isVoid ? E.VOID : E.OPEN, tag, props || {});
        if (!isVoid) {
          if (label) emit(E.INL, label, false);
          emit(E.CLOSE, tag);
        }
      },
    ];
  }
  const el = depth < 16 && element(m[2]!, label, m[4], 3);
  if (!el) return;
  const [tag, props] = el;
  return [
    () => void emit(E.OPEN, tag, props || {}),
    (s2, p) => {
      FENCE.lastIndex = p;
      const f = FENCE.exec(s2);
      return (f?.[1]?.length as number) >= colons;
    },
    () => void emit(E.CLOSE, tag),
  ];
});
