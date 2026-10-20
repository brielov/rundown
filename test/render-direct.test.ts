// `toHtml` (built on the generic `render`) must match the hand-written direct walker used
// as its performance baseline, byte for byte.
import { expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";

import { directHtml } from "../bench/direct-html.ts";
import { parse, toHtml } from "../src/index.ts";
import { readExamples, specFiles } from "./harness/examples.ts";
import { optionsFor } from "./harness/run.ts";

const root = new URL("..", import.meta.url).pathname;

test("corpus", () => {
  for (const f of readdirSync(`${root}bench/corpus`).filter(
    (f) => f.endsWith(".md") && f !== "SOURCES.md",
  )) {
    const { tree } = parse(readFileSync(`${root}bench/corpus/${f}`, "utf8"));
    expect(directHtml(tree)).toBe(toHtml(tree));
  }
});

test("every spec example", () => {
  for (const file of specFiles(root.replace(/\/$/, ""))) {
    for (const e of readExamples(file.path, file.name)) {
      const o = optionsFor(e);
      const { tree } = parse(e.markdown, o.parse);
      // The direct walker has no options; compare against default toHtml output.
      expect(directHtml(tree)).toBe(toHtml(tree));
    }
  }
});
