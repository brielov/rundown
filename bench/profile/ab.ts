// A/B: the working tree's src/ against a snapshot (`cp -r src <dir>`), in one process with
// interleaved rounds so machine load hits both alike. Prints the median per-round speedup.
// Both sides share one heap, so a change in GC behaviour (survival, retention) shows up on
// both: compare those with `bench/profile/run.ts` in separate processes instead.
// Both sides load the same way (dynamic import of TypeScript), so this also runs unbundled on
// Node 24, which strips types: `node bench/profile/ab.ts <dir> render`.
// Usage: bun bench/profile/ab.ts <snapshot-src-dir> parse|render|render-flat|elements|text|e2e|e2e-flat [rounds]
import { readdirSync, readFileSync } from "node:fs";

type Lib = typeof import("../../src/index.ts");
const args = process.argv.slice(2);
const baseDir = args.shift()!;
const base: Lib = await import(`${baseDir}/index.ts`);
const cur: Lib = await import(new URL("../../src/index.ts", import.meta.url).href);
const mode = args[0] ?? "render";
const rounds = Number(args[1] ?? 15);
const dir = new URL("../corpus/", import.meta.url);
const docs = readdirSync(dir)
  .filter((f) => f.endsWith(".md") && f !== "SOURCES.md")
  .map((f) => readFileSync(new URL(f, dir), "utf8"));
let bytes = 0;
for (const d of docs) bytes += d.length;

function runner(lib: Lib): () => number {
  const trees = docs.map((d) => lib.parse(d).tree);
  if (mode === "parse")
    return () => docs.reduce((n, d) => n + lib.parse(d).tree.children.length, 0);
  if (mode === "render") return () => trees.reduce((n, t) => n + lib.toHtml(t).length, 0);
  if (mode === "elements") return () => trees.reduce((n, t) => n + lib.toElements(t).length, 0);
  if (mode === "text") return () => trees.reduce((n, t) => n + lib.toText(t).length, 0);
  // `charCodeAt` forces the output rope flat, as any consumer of the HTML would.
  if (mode === "render-flat")
    return () =>
      trees.reduce((n, t) => {
        const s = lib.toHtml(t);
        return n + s.charCodeAt(s.length >> 1);
      }, 0);
  if (mode === "e2e-flat")
    return () =>
      docs.reduce((n, d) => {
        const s = lib.toHtml(lib.parse(d).tree);
        return n + s.charCodeAt(s.length >> 1);
      }, 0);
  return () => docs.reduce((n, d) => n + lib.toHtml(lib.parse(d).tree).length, 0);
}
const fa = runner(base);
const fb = runner(cur);
const time = (f: () => number) => {
  const t = performance.now();
  let k = 0;
  while (performance.now() - t < 300) {
    f();
    k++;
  }
  return (bytes * k) / 1e6 / ((performance.now() - t) / 1000);
};
// Warm-up.
for (let i = 0; i < 3; i++) {
  time(fa);
  time(fb);
}
const ratios: number[] = [];
let sa = 0;
let sb = 0;
for (let i = 0; i < rounds; i++) {
  // Alternate which side runs first.
  let a: number;
  let b: number;
  if (i % 2 === 0) {
    a = time(fa);
    b = time(fb);
  } else {
    b = time(fb);
    a = time(fa);
  }
  ratios.push(b / a);
  sa += a;
  sb += b;
}
ratios.sort((x, y) => x - y);
const med = ratios[Math.floor(ratios.length / 2)]!;
console.log(
  `${mode}: base ${(sa / rounds).toFixed(1)} MB/s, new ${(sb / rounds).toFixed(1)} MB/s, ` +
    `median ${((med - 1) * 100).toFixed(1)}% (range ${((ratios[0]! - 1) * 100).toFixed(1)}..${((ratios.at(-1)! - 1) * 100).toFixed(1)}%)`,
);
