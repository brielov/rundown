// Profiling driver: `bun --cpu-prof bench/profile/run.ts parse|render|render-flat|elements|text|e2e|e2e-flat [seconds]`, or the
// Node bundle (`bun run profile:node`). Loops over the corpus so the profile is dominated by
// steady-state work.
import { readdirSync, readFileSync } from "node:fs";

// `LIB` (env) points at another src/ tree, for process-level A/B (bench/profile/abp.ts).
const lib: typeof import("../../src/index.ts") = await import(
  process.env.LIB
    ? `${process.env.LIB}/index.ts`
    : new URL("../../src/index.ts", import.meta.url).href
);
const { parse, toHtml } = lib;

const mode = process.argv[2] ?? "e2e";
const seconds = Number(process.argv[3] ?? 5);
const dir = new URL("../corpus/", import.meta.url);
const docs = readdirSync(dir)
  .filter((f) => f.endsWith(".md") && f !== "SOURCES.md")
  .map((f) => readFileSync(new URL(f, dir), "utf8"));
const trees = docs.map((d) => parse(d).tree);
let bytes = 0;
const t0 = performance.now();
let sink = 0;
while (performance.now() - t0 < seconds * 1000) {
  for (let i = 0; i < docs.length; i++) {
    if (mode === "parse") sink += parse(docs[i]!).tree.children.length;
    else if (mode === "render") sink += toHtml(trees[i]!).length;
    else if (mode === "elements") sink += lib.toElements(trees[i]!).length;
    else if (mode === "text") sink += lib.toText(trees[i]!).length;
    else if (mode === "render-flat") {
      // `charCodeAt` forces the output rope flat, as any consumer of the HTML would.
      const s = toHtml(trees[i]!);
      sink += s.charCodeAt(s.length >> 1);
    } else if (mode === "e2e-flat") {
      const s = toHtml(parse(docs[i]!).tree);
      sink += s.charCodeAt(s.length >> 1);
    } else sink += toHtml(parse(docs[i]!).tree).length;
    bytes += docs[i]!.length;
  }
}
const ms = performance.now() - t0;
console.log(`${mode}: ${(bytes / 1e6 / (ms / 1000)).toFixed(1)} MB/s (${sink})`);
