// `toHtml` (built on the generic `render`) must match the hand-written direct walker used
// as its performance baseline, byte for byte.
import { expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";

import { directHtml } from "../bench/direct-html.ts";
import { parse, toHtml } from "../src/index.ts";
import { readExamples } from "./harness/examples.ts";

const root = new URL("..", import.meta.url).pathname;
// The direct walker covers CommonMark nodes; keep GFM block extensions out of its inputs.
const options = { gfm: { tables: false, footnotes: false, tasklists: false } };

test("corpus", () => {
  for (const f of readdirSync(`${root}bench/corpus`).filter(
    (f) => f.endsWith(".md") && f !== "SOURCES.md",
  )) {
    const { tree } = parse(readFileSync(`${root}bench/corpus/${f}`, "utf8"), options);
    expect(directHtml(tree)).toBe(toHtml(tree));
  }
});

test("spec.txt examples", () => {
  for (const e of readExamples(`${root}test/vendor/spec.txt`, "spec.txt")) {
    const { tree } = parse(e.markdown, options);
    expect(directHtml(tree)).toBe(toHtml(tree));
  }
});
