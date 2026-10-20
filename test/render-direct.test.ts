// `toHtml` (built on the generic `render`) must match the hand-written direct walker used
// as its performance baseline, byte for byte.
import { expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";

import { directHtml } from "../bench/direct-html.ts";
import { parse, toHtml } from "../src/index.ts";
import { readExamples } from "./harness/examples.ts";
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

test("spec.txt and extensions.txt examples", () => {
  for (const file of ["spec.txt", "extensions.txt"]) {
    for (const e of readExamples(`${root}test/vendor/${file}`, file)) {
      const { tree } = parse(e.markdown, optionsFor(e).parse);
      expect(directHtml(tree)).toBe(toHtml(tree));
    }
  }
});
