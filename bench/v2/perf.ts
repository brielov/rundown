// Throughput of rundown v2 and other Markdown engines, one engine per process.
//
//   bun bench/v2/perf.ts                       every engine and workload, on Bun
//   bun bench/v2/perf.ts --runtime node        the same on Node (V8)
//   bun bench/v2/perf.ts --engines v2,v1       some engines (see ENGINES below)
//   bun bench/v2/perf.ts --runs 5              processes per engine (default 3)
//   bun bench/v2/perf.ts --only files,corpus   some workloads
//   bun bench/v2/perf.ts --quick               shorter warm-up and sampling
//   bun bench/v2/perf.ts --scale               also the corpus 2, 4 and 8 times over
//   bun bench/v2/perf.ts --cold                the first call in a fresh process
//   bun bench/v2/perf.ts --ab <dirA> <dirB>    two copies of src/v2 against each other,
//                                              in alternating processes
//   bun bench/v2/perf.ts --minify              measure minified bundles
//   bun bench/v2/perf.ts --json out.json       also write the numbers to a file
//
// How it measures. Each engine is bundled on its own (what ships is a bundle) and runs in
// its own process, so no engine sees another's JIT state. A workload is warmed up for
// PERF_WARM ms, then sampled for PERF_SAMPLE ms in batches of at least 4 ms; the process
// reports the median batch. The table shows the median over the processes of one engine and
// the spread between them (highest minus lowest, as a share of the median): that spread is
// the noise a difference has to beat. On Node the share of time spent in the collector is
// shown too. Workloads are described in bench/v2/perf-run.ts.
//
// Run it alone on the machine and through scripts/cap.sh, e.g.
//   scripts/cap.sh 580 4G bun bench/v2/perf.ts --runtime node
import { mkdir, rm } from "node:fs/promises";
import { fileURLToPath } from "node:url";

import type { Stat } from "./perf-run.ts";

const root = fileURLToPath(new URL("../../", import.meta.url));
const tmp = `${root}bench/.profiles/perf/`;
const args = process.argv.slice(2);
const flag = (name: string) => args.includes(name);
const value = (name: string) => (flag(name) ? args[args.indexOf(name) + 1] : undefined);
const runtime = value("--runtime") ?? "bun";
const runs = Number(value("--runs") ?? 3);
const quick = flag("--quick");
const J = JSON.stringify;

const v2 = (dir: string, extra = "", fields = "") =>
  `import { render } from ${J(`${dir}/index.ts`)};\nimport { stream } from ${J(`${dir}/stream.ts`)};\n${extra}export const engine = { render, stream${fields} };\n`;
const directives = (dir: string) =>
  `import { directive } from ${J(`${dir}/directives.ts`)};\ndirective("note", () => ["div", { class: "note" }]);\ndirective("badge", () => ["span", { class: "badge" }]);\n`;
// PERF_V2: another copy of src/v2 to measure or profile as "v2" (an experiment not yet applied).
const src = process.env.PERF_V2 ?? `${root}src/v2`;
const ENGINES: Record<string, string> = {
  v2: v2(src),
  "v2+directives": v2(src, directives(src), ", directives: true"),
  "v2+autolink": v2(src, `import ${J(`${src}/autolink.ts`)};\n`),
  v1: `import { parse, toHtml } from ${J(`${root}src/index.ts`)};\nexport const engine = { render: (s) => toHtml(parse(s).tree) };\n`,
  marked: `import { marked } from "marked";\nexport const engine = { render: (s) => marked.parse(s, { async: false }) };\n`,
  "markdown-it": `import MarkdownIt from "markdown-it";\nconst md = new MarkdownIt({ html: true });\nexport const engine = { render: (s) => md.render(s) };\n`,
  // markdown-it as it comes: raw HTML is escaped, which is the work rundown v2 does too.
  "markdown-it (no html)": `import MarkdownIt from "markdown-it";\nconst md = new MarkdownIt();\nexport const engine = { render: (s) => md.render(s) };\n`,
  commonmark: `import { Parser, HtmlRenderer } from "commonmark";\nconst p = new Parser();\nconst w = new HtmlRenderer();\nexport const engine = { render: (s) => w.render(p.parse(s)) };\n`,
  tanstack: `import { renderHtml } from "@tanstack/markdown/html";\nexport const engine = { render: (s) => renderHtml(s) };\n`,
  micromark: `import { micromark } from "micromark";\nimport { gfm, gfmHtml } from "micromark-extension-gfm";\nconst o = { extensions: [gfm()], htmlExtensions: [gfmHtml()], allowDangerousHtml: true };\nexport const engine = { render: (s) => micromark(s, o) };\n`,
};
if (runtime === "bun")
  ENGINES["Bun.markdown (native)"] =
    `export const engine = { render: (s) => Bun.markdown.html(s) };\n`;

let names = (value("--engines") ?? Object.keys(ENGINES).join(",")).split(",");
if (flag("--ab")) {
  const at = args.indexOf("--ab");
  // --with directives|autolink: both copies with that extension loaded.
  const w = value("--with");
  const make = (dir: string) =>
    w === "directives"
      ? v2(dir, directives(dir), ", directives: true")
      : w === "autolink"
        ? // A dynamic import: package.json's sideEffects list names only src/v2/autolink.ts, so
          // the bundler would drop a plain import of a copy.
          v2(dir, `await import(${J(`${dir}/autolink.ts`)});\n`)
        : v2(dir);
  ENGINES.A = make(args[at + 1]!);
  ENGINES.B = make(args[at + 2]!);
  names = ["A", "B"];
}
for (const n of names)
  if (!ENGINES[n]) throw new Error(`no engine "${n}": ${Object.keys(ENGINES).join(", ")}`);

await rm(tmp, { recursive: true, force: true });
await mkdir(tmp, { recursive: true });
const file = (name: string) => name.replace(/[^\w]+/g, "_");
async function bundle(name: string, mode: "run" | "cold"): Promise<string> {
  const id = file(name);
  await Bun.write(`${tmp}engine-${id}.ts`, ENGINES[name]!);
  const entry = `${tmp}${mode}-${id}.ts`;
  await Bun.write(
    entry,
    mode === "run"
      ? `import { engine } from "./engine-${id}.ts";\nimport { run } from ${J(`${root}bench/v2/perf-run.ts`)};\nawait run(engine);\n`
      : `import { cold } from ${J(`${root}bench/v2/perf-run.ts`)};\nconst t0 = performance.now();\nconst { engine } = await import("./engine-${id}.ts");\ncold(engine, t0);\n`,
  );
  const build = await Bun.build({
    entrypoints: [entry],
    target: runtime === "node" ? "node" : "bun",
    format: "esm",
    minify: flag("--minify"),
  });
  if (!build.success) throw new Error(`${name}: ${build.logs.map((l) => l.message).join("; ")}`);
  const out = `${tmp}${mode}-${id}.mjs`;
  await Bun.write(out, await build.outputs[0]!.text());
  return out;
}

const env: Record<string, string> = {
  ...(process.env as Record<string, string>),
  PERF_ROOT: root,
  PERF_WARM: value("--warm") ?? (quick ? "200" : "500"),
  PERF_SAMPLE: value("--sample") ?? (quick ? "400" : "1000"),
};
if (value("--only")) env.PERF_ONLY = value("--only")!;
if (flag("--scale")) env.PERF_SCALE = "1";
const command = (script: string) =>
  runtime === "node" ? ["node", "--max-old-space-size=2048", script] : ["bun", script];
async function spawn(script: string): Promise<{ result: any; wall: number }> {
  const t = performance.now();
  const p = Bun.spawn(command(script), { env, stdout: "pipe", stderr: "pipe" });
  const [out, err] = await Promise.all([
    new Response(p.stdout).text(),
    new Response(p.stderr).text(),
  ]);
  await p.exited;
  const wall = performance.now() - t;
  const m = /^PERF (\{.*\}) ?$/m.exec(out);
  if (!m) throw new Error(`${script}: no result\n${out.slice(0, 300)}\n${err.slice(0, 600)}`);
  return { result: JSON.parse(m[1]!), wall };
}
const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]!;
const fmt = (n: number, d = 2) =>
  n.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
const saved: Record<string, unknown> = {
  runtime,
  runs,
  version: runtime === "node" ? "" : Bun.version,
};

if (flag("--cold")) {
  // The first call in a fresh process, and what the whole process costs over an empty one.
  const empty = `${tmp}empty.mjs`;
  await Bun.write(empty, `console.log("PERF {}");\n`);
  const times = Number(value("--runs") ?? 15);
  const base: number[] = [];
  for (let i = 0; i < times; i++) base.push((await spawn(empty)).wall);
  console.log(
    `\ncold start on ${runtime}: an 8 KB chat answer rendered 300 times, median of ${times} fresh processes (ms)`,
  );
  console.log(
    `  ${"engine".padEnd(26)} ${"first call".padStart(11)} ${"first 10".padStart(9)} ${"first 100".padStart(10)} ${"first 300".padStart(10)} ${"load".padStart(7)} ${"process".padStart(8)}`,
  );
  const keys = ["first", "first10", "first100", "first300", "load"] as const;
  const rows: [string, ...number[]][] = [];
  for (const name of names) {
    const script = await bundle(name, "cold");
    const got: Record<string, number[]> = { wall: [] };
    for (let i = 0; i < times; i++) {
      const r = await spawn(script);
      for (const k of keys) (got[k] ??= []).push(r.result[k]);
      got.wall!.push(r.wall);
    }
    rows.push([name, ...keys.map((k) => median(got[k]!)), median(got.wall!) - median(base)]);
  }
  rows.sort((x, y) => x[1]! - y[1]!);
  for (const [name, ...v] of rows)
    console.log(
      `  ${name.padEnd(26)} ${fmt(v[0]!).padStart(11)} ${fmt(v[1]!).padStart(9)} ${fmt(v[2]!, 1).padStart(10)} ${fmt(v[3]!, 1).padStart(10)} ${fmt(v[4]!).padStart(7)} ${fmt(v[5]!, 1).padStart(8)}`,
    );
  saved.cold = rows;
} else {
  const scripts: Record<string, string> = {};
  for (const name of names) scripts[name] = await bundle(name, "run");
  const all: Record<string, Record<string, Stat>[]> = {};
  for (let r0 = 0; r0 < runs; r0++)
    for (const name of names) {
      const r = await spawn(scripts[name]!);
      (all[name] ??= []).push(r.result);
      console.error(`[${r0 + 1}/${runs}] ${name}: ${(r.wall / 1000).toFixed(1)} s`);
    }
  saved.results = all;

  const workloads = [...new Set(names.flatMap((n) => Object.keys(all[n]![0]!)))];
  const med = (name: string, w: string) => median(all[name]!.map((run) => run[w]!.median));
  const spread = (name: string, w: string) => {
    const xs = all[name]!.map((run) => run[w]!.median);
    return (Math.max(...xs) - Math.min(...xs)) / median(xs);
  };
  if (flag("--ab")) {
    console.log(
      `\nA = ${args[args.indexOf("--ab") + 1]}\nB = ${args[args.indexOf("--ab") + 2]}\n${runtime}, ${runs} processes each, alternating`,
    );
    console.log(
      `  ${"workload".padEnd(26)} ${"A ms".padStart(9)} ${"B ms".padStart(9)} ${"B/A".padStart(7)} ${"A spread".padStart(9)} ${"B spread".padStart(9)}`,
    );
    for (const w of workloads)
      console.log(
        `  ${w.padEnd(26)} ${fmt(med("A", w), 3).padStart(9)} ${fmt(med("B", w), 3).padStart(9)} ${fmt(med("B", w) / med("A", w), 3).padStart(7)} ${`${fmt(spread("A", w) * 100, 1)}%`.padStart(9)} ${`${fmt(spread("B", w) * 100, 1)}%`.padStart(9)}`,
      );
  } else
    for (const w of workloads) {
      const have = names.filter((n) => all[n]![0]![w]);
      const chars = all[have[0]!]![0]![w]!.chars;
      console.log(`\n${w} (${chars.toLocaleString("en-US")} chars) on ${runtime}`);
      console.log(
        `  ${"engine".padEnd(26)} ${"MB/s".padStart(9)} ${"ms/call".padStart(11)} ${"spread".padStart(7)} ${"gc".padStart(6)}`,
      );
      for (const name of have.sort((a, b) => med(a, w) - med(b, w))) {
        const ms = med(name, w);
        const gc = all[name]![0]![w]!.gc;
        console.log(
          `  ${name.padEnd(26)} ${fmt(chars / 1048576 / (ms / 1000)).padStart(9)} ${fmt(ms, 3).padStart(11)} ${`${fmt(spread(name, w) * 100, 1)}%`.padStart(7)} ${(gc === null ? "" : `${fmt(median(all[name]!.map((run) => run[w]!.gc!)) * 100, 1)}%`).padStart(6)}`,
        );
      }
    }
}
if (value("--json")) await Bun.write(value("--json")!, JSON.stringify(saved, null, 1));
