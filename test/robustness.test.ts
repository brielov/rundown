// Inputs at the extremes: very wide and very deep trees, huge lines, odd code units. Every
// renderer must cope without throwing or overflowing the stack.
import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";

import { parse, render, toElements, toHtml, toText } from "../src/index.ts";
import { checkInvariants } from "./harness/invariants.ts";

function allOutputs(src: string, options?: Parameters<typeof parse>[1]) {
  const { tree } = parse(src, options);
  expect(checkInvariants(tree)).toEqual([]);
  toHtml(tree);
  toText(tree);
  toElements(tree);
  // Sums text lengths: joining strings would copy the whole subtree at every level, which is
  // quadratic in depth and times out on slow machines with no fault in the renderer.
  render(tree, { text: (v) => v.length, fragment: (c) => c.reduce((a, b) => a + b, 0) });
  return tree;
}

describe("extremes", () => {
  test("very wide trees (no argument spreads)", () => {
    allOutputs("*a* ".repeat(300_000));
    allOutputs("- x\n".repeat(150_000));
    const t = allOutputs(`:::box\n${"x\n\n".repeat(150_000)}:::`, { unknownDirectives: "text" });
    expect(t.children.length).toBe(150_002);
  });

  test("a 1 MB line", () => {
    allOutputs("word ".repeat(200_000));
    allOutputs("`".repeat(500_000));
    allOutputs("[".repeat(500_000));
  });

  test("deep inline nesting", () => {
    allOutputs(`${"*a ".repeat(100_000)}b${" a*".repeat(100_000)}`);
    allOutputs(`${"[".repeat(50_000)}x${"](u)".repeat(50_000)}`);
    allOutputs(`${":a[".repeat(40)}x${"]".repeat(40)}`);
  });

  test("lone surrogates and odd code units survive every renderer", () => {
    const html = toHtml(allOutputs("[\ud800](\udc00) \ud800 `\udfff` <a\ud800>"));
    expect(html).toContain("%EF%BF%BD"); // a lone surrogate in a URL encodes as U+FFFD
  });

  test("a corpus-sized document", () => {
    const dir = new URL("../bench/corpus/", import.meta.url);
    const big = readdirSync(dir)
      .filter((f) => f.endsWith(".md") && f !== "SOURCES.md")
      .map((f) => readFileSync(new URL(f, dir), "utf8"))
      .join("\n\n")
      .repeat(3);
    allOutputs(big);
  });
});
