// A stream's every update must equal `parse` of the source written so far, however the
// source is chunked, and blocks it reports as stable must keep their identity.
import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";

import type { Block } from "../src/ast.ts";
import { createParser, integer, type Parser } from "../src/index.ts";
import { generate } from "./fuzz/generate.ts";
import { readExamples, specFiles } from "./harness/examples.ts";

const root = new URL("..", import.meta.url).pathname.replace(/\/$/, "");
const plain = createParser();
const registry = createParser({
  unknownDirectives: "text",
  directives: {
    drop: { transform: () => null },
    n: { attributes: { v: integer() } },
  },
});

/** Feeds `src` in chunks from `sizes`; returns a description of the first mismatch, or null. */
function feed(md: Parser, src: string, sizes: () => number): string | null {
  const stream = md.stream();
  let stable: Block[] = [];
  for (let pos = 0; pos < src.length;) {
    const n = Math.max(1, sizes());
    stream.write(src.slice(pos, pos + n));
    pos += n;
    const u = stream.flush();
    const ref = md.parse(stream.source);
    if (!Bun.deepEquals(u.tree, ref.tree, true)) return `tree at ${pos}`;
    if (!Bun.deepEquals(u.diagnostics, ref.diagnostics, true)) return `diagnostics at ${pos}`;
    // Definitions and footnotes can change any block: the stream starts over.
    const global = u.tree.definitions.size > 0 || u.tree.footnotes.size > 0;
    for (let i = 0; i < stable.length && !global; i++) {
      if (u.tree.children[i] !== stable[i]) return `stable block ${i} replaced at ${pos}`;
    }
    if (u.stable > u.tree.children.length) return `stable past the end at ${pos}`;
    stable = u.tree.children.slice(0, u.stable);
  }
  const end = stream.end();
  const ref = md.parse(src);
  if (!Bun.deepEquals(end.tree, ref.tree, true)) return "tree at end";
  const global = end.tree.definitions.size > 0 || end.tree.footnotes.size > 0;
  for (let i = 0; i < stable.length && !global; i++) {
    if (end.tree.children[i] !== stable[i]) return `stable block ${i} replaced at end`;
  }
  return null;
}

function rng(seed: number) {
  return (n: number) => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed % n;
  };
}

const examples = specFiles(root).flatMap((f) => readExamples(f.path, f.name));

describe("stream equals parse", () => {
  test("spec examples, one character at a time", () => {
    for (const md of [plain, registry]) {
      for (const e of examples) {
        const r = feed(md, e.markdown, () => 1);
        if (r !== null)
          expect({ markdown: e.markdown, r }).toEqual({ markdown: e.markdown, r: null as never });
      }
    }
  }, 30_000);

  test("spec examples joined, in random chunks", () => {
    const r = rng(7);
    const all = examples.map((e) => e.markdown);
    for (let i = 0; i < 300; i++) {
      let src = "";
      const k = 2 + r(5);
      for (let j = 0; j < k; j++) src += `${all[r(all.length)]!}${r(2) === 0 ? "\n" : ""}`;
      for (const md of [plain, registry]) {
        const res = feed(md, src, () => 1 + r(12));
        if (res !== null) expect({ src, res }).toEqual({ src, res: null as never });
      }
    }
  }, 30_000);

  test("fuzz documents, in random chunks", () => {
    const r = rng(11);
    const samples = examples.map((e) => e.markdown);
    for (let seed = 0; seed < 200; seed++) {
      const src = generate(seed, samples, 600);
      const res = feed(registry, src, () => 1 + r(24));
      if (res !== null) expect({ seed, res }).toEqual({ seed, res: null as never });
    }
  }, 30_000);

  test("corpus documents, in model-sized chunks", () => {
    const r = rng(3);
    const dir = `${root}/bench/corpus/`;
    for (const f of readdirSync(dir).filter((f) => f.endsWith(".md") && f !== "SOURCES.md")) {
      const src = readFileSync(dir + f, "utf8").slice(0, 8_000);
      const res = feed(plain, src, () => 1 + r(40));
      if (res !== null) expect({ f, res }).toEqual({ f, res: null as never });
    }
  }, 30_000);
});

describe("stream", () => {
  test("finished blocks become stable; the last one stays provisional", () => {
    const s = plain.stream();
    s.write("# Title\n\nSome **bold");
    let u = s.flush();
    // The heading waits for the next block's first line to be complete: an incomplete line
    // can still turn out to continue an earlier block ("```" opens a fence, "```a`" doesn't).
    expect(u.stable).toBe(0);
    s.write("** text\n");
    u = s.flush();
    expect(u.stable).toBe(1);
    const title = u.tree.children[0];
    s.write("\n- a\n- b\n");
    u = s.flush();
    expect(u.tree.children[0]).toBe(title!);
    expect(u.stable).toBe(2); // the list can still grow
    expect(s.flush()).toBe(u); // nothing written: same update
    const end = s.end();
    expect(end.stable).toBe(3);
    expect(() => s.write("x")).toThrow();
  });

  test("a later definition reaches back: documents with references stay exact", () => {
    const s = plain.stream();
    s.write("see [docs]\n\nmore\n\n");
    expect(s.flush().stable).toBe(1);
    s.write("[docs]: https://example.com\n");
    const u = s.flush();
    expect(u.tree).toEqual(plain.parse(s.source).tree);
    expect(u.stable).toBe(0);
  });
});
