import { describe, expect, test } from "bun:test";

import { PATHOLOGICAL } from "../bench/pathological.ts";
import type { Node } from "../src/ast.ts";
import { parse, toHtml } from "../src/index.ts";
import { checkInvariants } from "./harness/invariants.ts";

const BOM = String.fromCharCode(0xfeff);
const NUL = String.fromCharCode(0);
const REPLACEMENT = String.fromCharCode(0xfffd);

/** Compact outline: one line per node with its range and source slice. */
function outline(src: string): string {
  const { tree } = parse(src);
  const lines: string[] = [];
  const stack: [Node, number][] = [[tree, 0]];
  while (stack.length > 0) {
    const [n, depth] = stack.pop()!;
    const extra =
      n.type === "list"
        ? ` ordered=${n.ordered} start=${n.startNumber} tight=${n.tight}`
        : n.type === "heading"
          ? ` depth=${n.depth}`
          : n.type === "code"
            ? ` fenced=${n.fenced} info=${JSON.stringify(n.info)} value=${JSON.stringify(n.value)}`
            : n.type === "definition"
              ? ` label=${JSON.stringify(n.label)} url=${JSON.stringify(n.url)} title=${JSON.stringify(n.title)}`
              : "";
    lines.push(
      `${"  ".repeat(depth)}${n.type} [${n.start},${n.end}] ${JSON.stringify(src.slice(n.start, n.end))}${extra}`,
    );
    if ("children" in n && n.type !== "paragraph" && n.type !== "heading") {
      for (let i = n.children.length - 1; i >= 0; i--)
        stack.push([n.children[i] as Node, depth + 1]);
    }
  }
  return lines.join("\n");
}

describe("block AST", () => {
  test("representative document", () => {
    const src = [
      "# Title #",
      "",
      "Intro paragraph",
      "continued.",
      "",
      "> quote",
      "lazy",
      "",
      "- [ref]: /url 'T'",
      "- item two",
      "",
      "  second para",
      "",
      "3) three",
      "",
      "```js",
      "code",
      "```",
      "",
      "    indented",
      "",
      "<div>",
      "html",
      "</div>",
      "",
      "***",
      "Setext",
      "===",
    ].join("\n");
    expect(outline(src)).toMatchSnapshot();
  });

  test("definitions keep their position; duplicates stay as nodes, first wins", () => {
    const src = "[a]: /one\n[A]: /two 'x'\n\n[b]: </b c>\npara";
    const { tree } = parse(src);
    expect(tree.children.map((n) => n.type)).toEqual([
      "definition",
      "definition",
      "definition",
      "paragraph",
    ]);
    expect(tree.definitions.get("A")!.url).toBe("/one");
    const [d1, d2, d3, p] = tree.children;
    expect(src.slice(d1!.start, d1!.end)).toBe("[a]: /one");
    expect(src.slice(d2!.start, d2!.end)).toBe("[A]: /two 'x'");
    expect(src.slice(d3!.start, d3!.end)).toBe("[b]: </b c>");
    expect(src.slice(p!.start, p!.end)).toBe("para");
  });
});

describe("robustness", () => {
  test("empty and whitespace-only input", () => {
    expect(parse("").tree.children).toEqual([]);
    expect(toHtml(parse("").tree)).toBe("");
    expect(toHtml(parse("   \n\n\t\n").tree)).toBe("");
  });

  test("CRLF and CR line endings parse like LF", () => {
    const src = "# h\n\n- a\n- b\n\n> q\n> r\n\n```\nx\n\ny\n```\n\n    code\n\npara\nline\n";
    const lf = toHtml(parse(src).tree);
    for (const eol of ["\r\n", "\r"]) {
      const other = src.replaceAll("\n", eol);
      const { tree } = parse(other);
      expect(toHtml(tree)).toBe(lf);
      expect(checkInvariants(tree)).toEqual([]);
    }
  });

  test("a leading BOM is skipped", () => {
    const src = `${BOM}# Title`;
    const { tree } = parse(src);
    expect(toHtml(tree)).toBe("<h1>Title</h1>\n");
    expect(tree.children[0]!.start).toBe(1);
    expect(checkInvariants(tree)).toEqual([]);
  });

  test("NUL becomes U+FFFD in values, offsets unchanged", () => {
    const src = `a${NUL}b\n\n\`\`\`x${NUL}\n${NUL}\n\`\`\``;
    const { tree } = parse(src);
    expect(toHtml(tree)).toBe(
      `<p>a${REPLACEMENT}b</p>\n<pre><code class="language-x${REPLACEMENT}">${REPLACEMENT}\n</code></pre>\n`,
    );
    expect(tree.children[0]!.end).toBe(3);
  });

  test("astral characters", () => {
    const src = "# 😀 x\n\n> 𝄞";
    const { tree } = parse(src);
    expect(toHtml(tree)).toBe("<h1>😀 x</h1>\n<blockquote>\n<p>𝄞</p>\n</blockquote>\n");
    expect(checkInvariants(tree)).toEqual([]);
  });

  test("deep nesting does not overflow", () => {
    for (const src of [
      "> ".repeat(50_000) + "a",
      "- ".repeat(5_000) + "a",
      PATHOLOGICAL["deeply nested lists"]!(40_000),
    ]) {
      const { tree } = parse(src);
      expect(checkInvariants(tree)).toEqual([]);
      expect(toHtml(tree).length).toBeGreaterThan(0);
    }
  });
});

describe("linearity", () => {
  // Doubling the input must not much more than double the time.
  const cases = [
    "nested block quotes",
    "deeply nested lists",
    "many references",
    "unclosed html comments",
    "many <a",
    "many backtick runs",
  ];
  for (const name of cases) {
    test(name, () => {
      const gen = PATHOLOGICAL[name]!;
      const time = (n: number) => {
        const src = gen(n);
        const t0 = performance.now();
        for (let i = 0; i < 3; i++) toHtml(parse(src).tree);
        return (performance.now() - t0) / 3;
      };
      time(5_000); // warm up
      const a = time(20_000);
      const b = time(40_000);
      expect(b).toBeLessThan(Math.max(a * 3.5, 5));
    });
  }
});
