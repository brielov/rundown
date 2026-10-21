import { describe, expect, test } from "bun:test";

import {
  createParser,
  text,
  toHtml,
  type Block,
  type BlockExtension,
  type Inline,
  type InlineExtension,
  type NodeCallbacks,
} from "../src/index.ts";
import { checkInvariants } from "./harness/invariants.ts";

// Custom node types are cast here; real code would add them by declaration merging
// (see README). Augmenting in a test file would change `Inline` for the whole program.
interface Mark {
  type: "mark";
  start: number;
  end: number;
  children: Inline[];
}
const html = (callbacks: Record<string, unknown>) => callbacks as NodeCallbacks<string>;

/** `==text==` → mark. */
const mark: InlineExtension = {
  name: "mark",
  triggers: "=",
  tokenize(ctx, pos) {
    const t = ctx.text;
    if (t.charCodeAt(pos + 1) !== 61) return -1;
    const close = ctx.find("==", pos + 2);
    if (close < 0 || close === pos + 2) return -1;
    const node: Mark = {
      type: "mark",
      start: ctx.sourceOffset(pos),
      end: ctx.sourceOffset(close + 2),
      children: ctx.parseInline(pos + 2, close),
    };
    ctx.add(node as unknown as Inline, pos, close + 2);
    return close + 2;
  },
  html: html({ mark: (_n: Mark, c: string[]) => `<mark>${c.join("")}</mark>` }),
};

/** `[[Page]]` wiki links, before built-in links. */
const wiki: InlineExtension = {
  name: "wiki",
  triggers: "[",
  before: "link",
  tokenize(ctx, pos) {
    const t = ctx.text;
    if (t.charCodeAt(pos + 1) !== 91) return -1;
    const close = t.indexOf("]]", pos + 2);
    if (close < 0 || close >= ctx.end) return -1;
    const page = t.slice(pos + 2, close);
    const start = ctx.sourceOffset(pos);
    const end = ctx.sourceOffset(close + 2);
    ctx.add(
      {
        type: "link",
        start,
        end,
        kind: "inline",
        url: `/wiki/${page}`,
        title: "",
        label: null,
        children: [text(start + 2, end - 2, page)],
      },
      pos,
      close + 2,
    );
    return close + 2;
  },
};

/** `word@` → claims the pending word before the trigger (a contrived "mention"). */
const mention: InlineExtension = {
  name: "mention",
  triggers: "@",
  tokenize(ctx, pos) {
    let start = pos;
    while (start > ctx.textStart && /[a-z]/.test(ctx.text[start - 1]!)) start--;
    if (start === pos) return -1;
    const name = ctx.text.slice(start, pos);
    const node = {
      type: "mention",
      start: ctx.sourceOffset(start),
      end: ctx.sourceOffset(pos + 1),
      children: [],
    };
    ctx.add(node as unknown as Inline, start, pos + 1);
    void name;
    return pos + 1;
  },
  html: html({ mention: (n: { start: number }) => `<b>@${n.start}</b>` }),
};

const boom: InlineExtension = {
  name: "boom",
  triggers: "%",
  tokenize() {
    throw new Error("extension bug");
  },
};

describe("inline extensions", () => {
  test("new syntax with nested inline content and default html", () => {
    const md = createParser({ inline: [mark] });
    const src = "a ==b *c*== d";
    const { tree } = md.parse(src);
    expect(checkInvariants(tree)).toEqual([]);
    expect(toHtml(tree, { extensions: [mark] })).toBe("<p>a <mark>b <em>c</em></mark> d</p>\n");
    const p = tree.children[0]!;
    if (p.type !== "paragraph") throw new Error();
    const m = p.children[1] as unknown as Mark;
    expect(src.slice(m.start, m.end)).toBe("==b *c*==");
  });

  test("built-ins win on shared triggers unless `before`", () => {
    const eq: InlineExtension = { ...mark, triggers: "*" };
    // `*` is emphasis: the extension never sees a delimiter run that can open/close.
    expect(toHtml(createParser({ inline: [eq] }).parse("*x*").tree)).toBe("<p><em>x</em></p>\n");
    const md = createParser({ inline: [wiki] });
    expect(toHtml(md.parse("[[Home]] and [link](/u)").tree)).toBe(
      '<p><a href="/wiki/Home">Home</a> and <a href="/u">link</a></p>\n',
    );
  });

  test("an extension may claim pending text before its trigger", () => {
    const md = createParser({ inline: [mention] });
    const src = "hi bob@ there";
    const { tree } = md.parse(src);
    expect(checkInvariants(tree)).toEqual([]);
    expect(toHtml(tree, { extensions: [mention] })).toBe("<p>hi <b>@3</b> there</p>\n");
  });

  test("a throwing extension is ignored, parsing never throws", () => {
    expect(toHtml(createParser({ inline: [boom] }).parse("100% sure").tree)).toBe(
      "<p>100% sure</p>\n",
    );
  });

  test("ctx.text[ctx.start, ctx.end) is the leaf's text; ctx.find stays inside it", () => {
    const seen: string[] = [];
    const probe: InlineExtension = {
      name: "probe",
      triggers: "%",
      tokenize(ctx, pos) {
        seen.push(ctx.text.slice(ctx.start, ctx.end), String(ctx.find("%", pos + 1)));
        return -1;
      },
    };
    const md = createParser({ inline: [probe] });
    // Verbatim leaves are parsed in place, so positions are source offsets: a paragraph, a
    // list item's paragraph, a quote with a lazy line. Prefixed lines are joined instead.
    const src = "a % b\n\n- c %\n\n> d %\ne %\n\n> f %\n> g %";
    md.parse(src);
    expect(seen).toEqual([
      "a % b",
      "-1",
      "c %",
      "-1",
      "d %\ne %",
      String(src.indexOf("e %") + 2),
      "d %\ne %",
      "-1",
      "f %\ng %",
      String("f %\ng ".length),
      "f %\ng %",
      "-1",
    ]);
  });
});

// ---------------------------------------------------------------------------

interface Math {
  type: "math";
  start: number;
  end: number;
  value: string;
}

/** `$$` … `$$` display math (leaf, multi-line). */
const math: BlockExtension<{ closed: boolean }> = {
  name: "math",
  triggers: "$",
  kind: "leaf",
  open(line) {
    const s = line.source;
    const p = line.firstNonspace;
    if (!s.startsWith("$$", p) || s.slice(p + 2, line.lineEnd).trim() !== "") return null;
    line.skipRest();
    return { closed: false };
  },
  continue(line) {
    const s = line.source;
    return s.slice(line.firstNonspace, line.lineEnd).trim() === "$$" ? "close" : "continue";
  },
  finish(_state, b) {
    const value = b.lines.map(([a, e]) => b.source.slice(a, e)).join("\n");
    return { type: "math", start: b.start, end: b.end, value } as unknown as Block;
  },
  html: html({ math: (n: Math) => `<div class="math">${n.value}</div>\n` }),
};

/** `;;` spoiler container: every line starts with `;;`. */
const spoiler: BlockExtension<true> = {
  name: "spoiler",
  triggers: ";",
  kind: "container",
  interruptsParagraph: true,
  open(line) {
    if (!line.source.startsWith(";;", line.firstNonspace)) return null;
    line.advance(line.indent + 2);
    return true;
  },
  continue(line) {
    if (!line.source.startsWith(";;", line.firstNonspace)) return "end";
    line.advance(line.indent + 2);
    return "continue";
  },
  finish(_state, b) {
    return {
      type: "spoiler",
      start: b.start,
      end: b.end,
      children: b.children,
    } as unknown as Block;
  },
  html: html({ spoiler: (_n: unknown, c: string[]) => `<details>\n${c.join("")}</details>\n` }),
};

describe("block extensions", () => {
  test("a multi-line leaf block with a closing line", () => {
    const md = createParser({ block: [math] });
    const src = "$$\nx^2\n  + y\n$$\nafter";
    const { tree } = md.parse(src);
    expect(checkInvariants(tree)).toEqual([]);
    expect(toHtml(tree, { extensions: [math] })).toBe(
      '<div class="math">x^2\n  + y</div>\n<p>after</p>\n',
    );
    expect(src.slice(tree.children[0]!.start, tree.children[0]!.end)).toBe(
      src.slice(0, src.indexOf("\nafter")),
    );
  });

  test("doesn't interrupt a paragraph unless it says so", () => {
    const md = createParser({ block: [math, spoiler] });
    expect(toHtml(md.parse("para\n$$\nx\n$$").tree, { extensions: [math] })).toBe(
      "<p>para\n$$\nx\n$$</p>\n",
    );
    expect(toHtml(md.parse("para\n;; secret").tree, { extensions: [spoiler] })).toBe(
      "<p>para</p>\n<details>\n<p>secret</p>\n</details>\n",
    );
  });

  test("a container with its own line prefix; content is parsed as blocks", () => {
    const md = createParser({ block: [spoiler] });
    const src = ";; # Title\n;; - item\n;;   more\nnot spoiler";
    const { tree } = md.parse(src);
    expect(checkInvariants(tree)).toEqual([]);
    // Lazy continuation (like block quotes) by default…
    expect(toHtml(tree, { extensions: [spoiler] })).toBe(
      "<details>\n<h1>Title</h1>\n<ul>\n<li>item\nmore\nnot spoiler</li>\n</ul>\n</details>\n",
    );
    // …and none with `lazy: false` (like container directives).
    const strict = createParser({ block: [{ ...spoiler, lazy: false }] });
    expect(toHtml(strict.parse(src).tree, { extensions: [spoiler] })).toBe(
      "<details>\n<h1>Title</h1>\n<ul>\n<li>item\nmore</li>\n</ul>\n</details>\n<p>not spoiler</p>\n",
    );
  });

  test("built-in block starts take precedence on shared characters", () => {
    const quote: BlockExtension<true> = { ...spoiler, name: "quote", triggers: ">" };
    const md = createParser({ block: [quote] });
    expect(toHtml(md.parse(">; quote").tree)).toBe("<blockquote>\n<p>; quote</p>\n</blockquote>\n");
  });
});
