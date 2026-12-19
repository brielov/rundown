import { describe, expect, expectTypeOf, test } from "bun:test";

import {
  boolean,
  createParser,
  custom,
  defineDirective,
  integer,
  number,
  oneOf,
  optional,
  parse,
  string,
  text,
  toHtml,
  withDefault,
  type Node,
} from "../src/index.ts";
import { checkInvariants } from "./harness/invariants.ts";

const chart = defineDirective({
  kind: "leaf",
  attributes: {
    type: oneOf("pie", "bar", "line"),
    src: string(),
    height: withDefault(integer(), 200),
  },
});

describe("directive registry", () => {
  test("coerces attributes into typed data", () => {
    const md = createParser({ directives: { chart } });
    const src = "::chart{type=bar src=data.csv height=300}";
    const { tree, diagnostics } = md.parse(src);
    expect(diagnostics).toEqual([]);
    const node = tree.children[0]!;
    if (node.type !== "leafDirective") throw new Error(node.type);
    expect(node.data).toEqual({ type: "bar", src: "data.csv", height: 300 });
    expect({ ...node.attributes }).toEqual({ type: "bar", src: "data.csv", height: "300" });
  });

  test("defaults, optional attributes and every helper", () => {
    const md = createParser({
      directives: {
        v: {
          attributes: {
            n: number(),
            on: boolean(),
            off: boolean(),
            maybe: optional(string()),
            d: withDefault(number(), 1),
            hex: custom("a hex color", (raw) => {
              if (!/^#[0-9a-f]{6}$/.test(raw)) throw new Error("not a color");
              return raw;
            }),
          },
        },
      },
    });
    const { tree, diagnostics } = md.parse(":v{n=1.5 on off=false hex=#00ff00}");
    expect(diagnostics).toEqual([]);
    const p = tree.children[0]!;
    if (p.type !== "paragraph" || p.children[0]!.type !== "textDirective") throw new Error();
    expect(p.children[0]!.data).toEqual({
      n: 1.5,
      on: true,
      off: false,
      maybe: undefined,
      d: 1,
      hex: "#00ff00",
    });
  });

  test("invalid and missing attributes: diagnostics with offsets; data stays null", () => {
    const md = createParser({ directives: { chart } });
    const src = "::chart{type=donut}";
    const { tree, diagnostics } = md.parse(src);
    expect(diagnostics.map((d) => d.code)).toEqual(["invalid-attribute", "missing-attribute"]);
    const invalid = diagnostics[0]!;
    expect(src.slice(invalid.start, invalid.end)).toBe("donut");
    expect(invalid.message).toContain('expected one of "pie", "bar", "line"');
    expect(diagnostics[1]!.message).toContain('requires attribute "src"');
    const node = tree.children[0]!;
    if (node.type !== "leafDirective") throw new Error();
    expect(node.data).toBeNull();
  });

  test("duplicateAttributes is opt-in per directive and reports each repeated attribute", () => {
    let calls = 0;
    const map = defineDirective({
      kind: "leaf",
      attributes: { ref: string() },
      duplicateAttributes: false,
      transform() {
        calls++;
      },
    });
    const md = createParser({ directives: { map, other: { attributes: map.attributes } } });
    const src = '::map{ref=a ref="b" ref=c}\n::other{ref=x ref=y .one.two}';
    const { tree, diagnostics } = md.parse(src);
    expect(diagnostics.map((d) => [d.code, src.slice(d.start, d.end)])).toEqual([
      ["duplicate-attribute", 'ref="b"'],
      ["duplicate-attribute", "ref=c"],
    ]);
    expect(diagnostics[0]!.message).toContain('"ref"');
    expect(tree.children[0]).toMatchObject({ attributes: { ref: "c" }, data: null });
    expect(tree.children[1]).toMatchObject({
      attributes: { ref: "y", class: "one two" },
      data: { ref: "y" },
    });
    expect(calls).toBe(0);
    expect(md.parse("::map{ref=a}").diagnostics).toEqual([]);
    expect(calls).toBe(1);
  });

  test("duplicate checks track shorthand, flags and source offsets across directive kinds", () => {
    const md = createParser({ directives: { x: { duplicateAttributes: false } } });
    for (const [src, repeated] of [
      ["> a\n> b :x{id=first #second}", "#second"],
      [":::x{.one.two}\nbody\n:::", ".two"],
      ["::x{flag flag}", "flag"],
      ["::x{__proto__=a __proto__=b}", "__proto__=b"],
    ] as const) {
      const { diagnostics } = md.parse(src);
      const start = src.lastIndexOf(repeated);
      expect(diagnostics).toMatchObject([
        { code: "duplicate-attribute", severity: "error", start, end: start + repeated.length },
      ]);
    }
  });

  test("offsets of inline attribute values map through container prefixes", () => {
    const md = createParser({ directives: { x: { attributes: { n: number() } } } });
    const src = "> a\n> b :x{n=abc}";
    const { diagnostics } = md.parse(src);
    expect(diagnostics.length).toBe(1);
    expect(src.slice(diagnostics[0]!.start, diagnostics[0]!.end)).toBe("abc");
  });

  test("wrong kind: diagnostic, node kept as-is", () => {
    const md = createParser({ directives: { chart } });
    const { tree, diagnostics } = md.parse(":chart{type=pie src=a}");
    expect(diagnostics.map((d) => d.code)).toEqual(["directive-kind"]);
    expect(toHtml(tree)).toContain('data-directive="chart"');
  });

  test("transforms replace, annotate or remove nodes", () => {
    const md = createParser({
      directives: {
        kbd: {
          kind: "text",
          transform: (node) =>
            text(
              node.start,
              node.end,
              `[${node.label.map((n) => (n.type === "text" ? n.value : "")).join("")}]`,
            ),
        },
        drop: { transform: () => null },
        mark: {
          transform: (node, ctx) => {
            ctx.report("annotated", { severity: "warning", code: "note" });
          },
        },
      },
    });
    const { tree, diagnostics } = md.parse("press :kbd[Ctrl] :drop :mark[x]\n\n::drop");
    expect(toHtml(tree)).toBe('<p>press [Ctrl]  <span data-directive="mark">x</span></p>\n');
    expect(diagnostics).toEqual([
      expect.objectContaining({ severity: "warning", code: "note", message: "annotated" }),
    ]);
    expect(checkInvariants(tree)).toEqual([]);
  });

  test("a throwing transform becomes a diagnostic", () => {
    const md = createParser({
      directives: {
        boom: {
          transform: () => {
            throw new Error("nope");
          },
        },
      },
    });
    const { diagnostics } = md.parse(":boom");
    expect(diagnostics.map((d) => [d.code, d.message])).toEqual([
      ["transform-error", 'Directive "boom" transform failed: nope'],
    ]);
  });

  test('unknownDirectives: "text" restores literal source', () => {
    const src = "a :x[*b*]{c=d} e\n\n::leaf[l]\n\n:::box\ninside\n:::\n\n> [!NOTE]\n> alerts stay";
    const { tree } = parse(src, { unknownDirectives: "text" });
    expect(checkInvariants(tree)).toEqual([]);
    expect(toHtml(tree)).toBe(
      "<p>a :x[*b*]{c=d} e</p>\n<p>::leaf[l]</p>\n<p>:::box</p>\n<p>inside</p>\n<p>:::</p>\n" +
        '<div class="markdown-alert markdown-alert-note">\n<p class="markdown-alert-title">Note</p>\n<p>alerts stay</p>\n</div>\n',
    );
  });

  test('unknownDirectives: "text" runs before an unknown container is unwrapped', () => {
    // Children are processed before their container (reverse document order), so the
    // container's children are already transformed when it is turned back into text.
    const md = createParser({
      unknownDirectives: "text",
      directives: { drop: { transform: () => null } },
    });
    const cases: [string, string][] = [
      [":::outer\n::drop\n:::", "<p>:::outer</p>\n<p>:::</p>\n"],
      [
        "::::outer\n:::inner\na\n::drop\n:::\n::::",
        "<p>::::outer</p>\n<p>:::inner</p>\n<p>a</p>\n<p>:::</p>\n<p>::::</p>\n",
      ],
    ];
    for (const [src, html] of cases) {
      const { tree } = md.parse(src);
      expect(checkInvariants(tree)).toEqual([]);
      expect(toHtml(tree)).toBe(html);
    }
  });

  test('unknownDirectives: "error" keeps nodes and reports', () => {
    const md = createParser({ directives: { known: {} }, unknownDirectives: "error" });
    const src = ":known :unknown";
    const { tree, diagnostics } = md.parse(src);
    expect(diagnostics.map((d) => [d.code, src.slice(d.start, d.end)])).toEqual([
      ["unknown-directive", ":unknown"],
    ]);
    expect(toHtml(tree)).toContain('data-directive="unknown"');
  });

  test("registered alerts: a note spec sees > [!NOTE] too", () => {
    const seen: string[] = [];
    const md = createParser({
      directives: {
        // defineDirective types the transform's node from the spec (here: a container).
        note: defineDirective({
          kind: "container",
          transform: (node) => {
            seen.push(node.source);
          },
        }),
      },
    });
    md.parse(":::note\nx\n:::\n\n> [!NOTE]\n> y");
    expect(seen.sort()).toEqual(["alert", "directive"]);
  });

  test("render callbacks typed from the schema", () => {
    const md = createParser({ directives: { chart } });
    const directives = md.renderers<string>({
      chart: (node) => {
        expectTypeOf(node.type).toEqualTypeOf<"leafDirective">();
        expectTypeOf(node.data).toEqualTypeOf<{
          type: "pie" | "bar" | "line";
          src: string;
          height: number;
        } | null>();
        return node.data === null
          ? null
          : `<figure data-type="${node.data.type}" height="${node.data.height}"></figure>`;
      },
    });
    const { tree } = md.parse("::chart{type=line src=x}");
    expect(toHtml(tree, { directives })).toBe('<figure data-type="line" height="200"></figure>');
  });

  test("no registry: nothing recorded, data stays null", () => {
    const { tree, diagnostics } = parse(":a{b=1}");
    expect(diagnostics).toEqual([]);
    const p = tree.children[0] as Node & { children: Node[] };
    expect((p.children[0] as { data: unknown }).data).toBeNull();
  });
});
