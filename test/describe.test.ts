import { describe, expect, test } from "bun:test";

import {
  boolean,
  createParser,
  custom,
  defineDirective,
  describeDirectives,
  directiveJsonSchema,
  formatDiagnostics,
  integer,
  oneOf,
  optional,
  parse,
  string,
  withDefault,
  withDescription,
} from "../src/index.ts";

const chart = defineDirective({
  kind: "leaf",
  description: "Render a chart from a CSV file.",
  label: "The chart's caption.",
  additionalAttributes: false,
  attributes: {
    type: withDescription(oneOf("pie", "bar", "line"), "Chart type."),
    src: withDescription(string(), "URL of a CSV file."),
    height: withDefault(integer(), 200),
  },
  examples: ["::chart[Revenue]{type=bar src=/r.csv}"],
});

describe("attribute schema metadata", () => {
  test("types, enum values and descriptions survive the wrappers", () => {
    const s = withDefault(withDescription(oneOf("a", "b"), "Pick one."), "a");
    expect([s.type, s.values, s.description, s.optional, s.default]).toEqual([
      "string",
      ["a", "b"],
      "Pick one.",
      true,
      "a",
    ]);
    expect([integer().type, boolean().type, custom("x", String).type]).toEqual([
      "integer",
      "boolean",
      "string",
    ]);
    expect(string().description).toBe("");
    expect(string().values).toBeNull();
  });
});

describe("describeDirectives", () => {
  test("only strict directives ask for unique attribute names", () => {
    const unique = { ...chart, duplicateAttributes: false };
    const hint = "Use each attribute at most once.";
    expect(createParser({ directives: { unique } }).describeDirectives()).toContain(hint);
    expect(describeDirectives({ chart })).not.toContain(hint);
    expect(directiveJsonSchema(unique)).toEqual(directiveJsonSchema(chart));
  });

  test("a full section", () => {
    expect(describeDirectives({ chart })).toBe(
      [
        "## Directives",
        "",
        "You can use the directives below in your Markdown.",
        "",
        "Directive syntax:",
        "",
        '- Leaf directive, on a line of its own: `::name[label]{key="value"}`.',
        "- `[label]` and `{…}` are optional. Separate attributes with spaces and put values in double quotes; write `&quot;` for a double quote inside a value. A key on its own (`{autoplay}`) means true.",
        "",
        "### chart",
        "",
        "Render a chart from a CSV file.",
        "",
        "Use it as a leaf directive: `::chart[…]{…}` on a line of its own.",
        "",
        "- Label: The chart's caption.",
        "- Attributes:",
        '  - `type` (one of "pie", "bar", "line", required): Chart type.',
        "  - `src` (a string, required): URL of a CSV file.",
        "  - `height` (an integer, default 200)",
        "  - No other attributes.",
        "",
        "Example:",
        "",
        "```markdown",
        "::chart[Revenue]{type=bar src=/r.csv}",
        "```",
        "",
      ].join("\n"),
    );
  });

  test("the syntax primer covers the kinds in use, and its snippets are real directives", () => {
    const out = describeDirectives({ a: { kind: ["text", "container"] } });
    expect(out).toContain("Text directive");
    expect(out).toContain("Container directive");
    expect(out).not.toContain("Leaf directive");
    expect(out).toContain("not directly after a letter or digit");
    expect(
      describeDirectives({ a: { kind: "text" } }, { textDirectives: "reference" }),
    ).not.toContain("letter or digit");
    const { tree } = parse(
      'See :name[label]{key="value"}.\n\n:::name[label]{key="value"}\nContent, in **Markdown**.\n:::\n\n::::outer\n:::inner\nx\n:::\n::::',
    );
    const [p, container, outer] = tree.children;
    expect(p!.type === "paragraph" && p.children[1]!.type).toBe("textDirective");
    expect(container!.type === "containerDirective" && container.attributes.key).toBe("value");
    expect(outer!.type === "containerDirective" && outer.children[0]!.type).toBe(
      "containerDirective",
    );
    const quoted = parse(':a{t="say &quot;hi&quot;" autoplay}').tree.children[0]!;
    expect(quoted.type === "paragraph" && quoted.children[0]).toMatchObject({
      attributes: { t: 'say "hi"', autoplay: "" },
    });
  });

  test("every kind, labels, content, and examples with backtick fences", () => {
    const out = describeDirectives(
      {
        note: {
          description: "A note.",
          content: "Markdown.",
          examples: [":::note\n```js\nx\n```\n:::", ":note[short]"],
        },
        bare: { kind: "leaf", additionalAttributes: false },
      },
      { heading: "Tools", level: 3, syntax: false },
    );
    expect(out.startsWith("### Tools\n")).toBe(true);
    expect(out).not.toContain("Directive syntax");
    expect(out).toContain(
      "Use it as a text directive: `:note[…]{…}` inside a line of text, leaf directive: `::note[…]{…}` on a line of its own or container directive: `:::note[…]{…}` … `:::` around Markdown content.",
    );
    expect(out).toContain("#### note");
    expect(out).toContain("- Content: Markdown.");
    expect(out).toContain("Examples:\n\n````markdown\n:::note\n```js\nx\n```\n:::\n````");
    expect(out).toContain(
      "#### bare\n\nUse it as a leaf directive: `::bare[…]{…}` on a line of its own.\n\n- No attributes.",
    );
    expect(describeDirectives({}, { heading: false })).toBe("No directives are available.\n");
  });

  test("Parser.describeDirectives uses the parser's options", () => {
    const strict = createParser({ directives: { chart }, unknownDirectives: "error" });
    expect(strict.describeDirectives()).toContain(
      "Use only these: any other directive is an error.",
    );
    const text = createParser({
      directives: { t: { kind: "text" } },
      unknownDirectives: "text",
      textDirectives: "reference",
    }).describeDirectives();
    expect(text).toContain("any other directive is shown as plain text");
    expect(text).not.toContain("letter or digit");
  });

  test("the examples in a description parse cleanly with the same parser", () => {
    const md = createParser({ directives: { chart }, unknownDirectives: "error" });
    for (const ex of chart.examples!) expect(md.parse(ex).diagnostics).toEqual([]);
  });
});

describe("additionalAttributes: false", () => {
  test("each unknown attribute is reported at its value; the node gets no data", () => {
    const md = createParser({ directives: { chart } });
    const src = "::chart{type=pie src=/a.csv color=red #main}";
    const { tree, diagnostics } = md.parse(src);
    expect(diagnostics.map((d) => [d.code, src.slice(d.start, d.end), d.message])).toEqual([
      [
        "unknown-attribute",
        "red",
        'Directive "chart" has no attribute "color" (allowed: type, src, height)',
      ],
      [
        "unknown-attribute",
        "main",
        'Directive "chart" has no attribute "id" (allowed: type, src, height)',
      ],
    ]);
    expect(tree.children[0]!.type === "leafDirective" && tree.children[0].data).toBeNull();
  });

  test("a directive without schemas takes no attributes", () => {
    const md = createParser({ directives: { hr: { additionalAttributes: false } } });
    expect(md.parse("::hr").diagnostics).toEqual([]);
    expect(md.parse("::hr{x=1}").diagnostics[0]!.message).toBe(
      'Directive "hr" has no attribute "x" (it takes no attributes)',
    );
  });

  test("unknown directive messages list the known names", () => {
    const md = createParser({ directives: { chart }, unknownDirectives: "error" });
    expect(md.parse("::map").diagnostics[0]!.message).toBe(
      'Unknown directive "map" (known directives: chart)',
    );
    expect(parse("::map", { unknownDirectives: "error" }).diagnostics[0]!.message).toBe(
      'Unknown directive "map"',
    );
  });
});

describe("directiveJsonSchema", () => {
  test("types, enums, defaults, required, descriptions", () => {
    expect(directiveJsonSchema(chart)).toEqual({
      type: "object",
      description: "Render a chart from a CSV file.",
      properties: {
        type: { type: "string", enum: ["pie", "bar", "line"], description: "Chart type." },
        src: { type: "string", description: "URL of a CSV file." },
        height: { type: "integer", default: 200 },
      },
      required: ["type", "src"],
      additionalProperties: false,
    });
    const hex = custom("a hex color", String);
    expect(
      directiveJsonSchema({
        attributes: { c: withDescription(hex, "Text color."), on: optional(boolean()) },
      }),
    ).toEqual({
      type: "object",
      properties: {
        c: { type: "string", description: "a hex color. Text color." },
        on: { type: "boolean" },
      },
      required: ["c"],
      additionalProperties: true,
    });
  });
});

describe("formatDiagnostics", () => {
  const md = createParser({ directives: { chart }, unknownDirectives: "error" });

  test("document order, line and column, the source line", () => {
    const src = "Intro\r\n\r\n::map\r\n\r\n::chart{type=donut src=/a.csv}";
    const { tree, diagnostics } = md.parse(src);
    const expected = [
      'error [unknown-directive] line 3, column 1: Unknown directive "map" (known directives: chart)',
      "  ::map",
      'error [invalid-attribute] line 5, column 14: Directive "chart", attribute "type": expected one of "pie", "bar", "line", got "donut"',
      "  ::chart{type=donut src=/a.csv}",
      "",
    ].join("\n");
    expect(formatDiagnostics(diagnostics, src)).toBe(expected);
    expect(formatDiagnostics(diagnostics, tree)).toBe(expected);
    expect(formatDiagnostics(diagnostics, src, { excerpt: false })).toBe(
      expected
        .split("\n")
        .filter((l) => !l.startsWith("  "))
        .join("\n"),
    );
    expect(formatDiagnostics([], src)).toBe("");
  });

  test("long lines are cut around the range", () => {
    const src = `${"word ".repeat(100)}:map ${"tail ".repeat(100)}`;
    const { diagnostics } = md.parse(src);
    const lines = formatDiagnostics(diagnostics, src, { maxExcerpt: 40 }).split("\n");
    expect(lines[1]).toStartWith("  …");
    expect(lines[1]).toEndWith("…");
    expect(lines[1]).toContain(":map");
    expect(lines[1]!.length).toBeLessThanOrEqual(2 + 1 + 40 + 1);
  });

  test("linear in the number of diagnostics on one long line", () => {
    const time = (n: number) => {
      const src = " :map".repeat(n);
      const { diagnostics } = md.parse(src);
      let min = Infinity;
      for (let i = 0; i < 3; i++) {
        const t0 = performance.now();
        formatDiagnostics(diagnostics, src);
        min = Math.min(min, performance.now() - t0);
      }
      return min;
    };
    time(1_000); // warm up
    const a = time(4_000);
    const b = time(8_000);
    expect(b).toBeLessThan(Math.max(a * 3.5, 8));
  });
});

describe("attributes named __proto__", () => {
  const spec = { additionalAttributes: false, attributes: { ["__proto__"]: string() } };

  test("are coerced into data", () => {
    const md = createParser({ directives: { a: spec } });
    const { tree, diagnostics } = md.parse(":a{__proto__=x}");
    expect(diagnostics).toEqual([]);
    const p = tree.children[0]!;
    const node = p.type === "paragraph" ? p.children[0]! : null;
    expect(node?.type === "textDirective" && Object.keys(node.data as object)).toEqual([
      "__proto__",
    ]);
  });

  test("stay in the JSON Schema", () => {
    expect(JSON.parse(JSON.stringify(directiveJsonSchema(spec)))).toEqual({
      type: "object",
      properties: JSON.parse('{"__proto__":{"type":"string"}}'),
      required: ["__proto__"],
      additionalProperties: false,
    });
  });
});

test("Parser.describeDirectives describes what parse uses, not the mutable config", () => {
  const config = {
    directives: { chart } as Record<string, typeof chart>,
    textDirectives: "strict" as "strict" | "reference",
  };
  const md = createParser(config);
  config.directives = {};
  config.textDirectives = "reference";
  const out = md.describeDirectives();
  expect(out).toContain("### chart");
  expect(md.parse("::chart{type=pie src=/a.csv}").diagnostics).toEqual([]);
});
