// Profiles one workload of one engine with the runtime's own profilers and prints summaries.
//
//   bun bench/v2/profile.ts <workload> [--runtime node|bun] [--engine v2] [--seconds 4]
//                           [--heap] [--gc] [--deopt] [--top 30] [--lines 40] [--fn name]
//
//   (default)  CPU samples (node --cpu-prof, the profiler behind Chrome DevTools; or
//              bun --cpu-prof): self time by function, and on Node by source line
//   --heap     sampled allocations (node --heap-prof): bytes by allocating function
//   --gc       node --trace-gc: how many collections, and how long they took
//   --deopt    node --trace-opt --trace-deopt: which functions were deoptimized, and why
//   --fn name  line-level time for one function only
//
// The profile files stay in bench/.profiles/<runtime>-<engine>-<workload>/ and open in
// Chrome DevTools (Performance and Memory panels). The engine runs from the same bundle
// that bench/v2/perf.ts measures, not minified, so frames have names. Workloads are those of
// bench/v2/perf-run.ts. Run through scripts/cap.sh, alone on the machine.
import { readdirSync } from "node:fs";
import { mkdir, rm } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../", import.meta.url));
const args = process.argv.slice(2);
const flag = (name: string) => args.includes(name);
const value = (name: string, fallback: string) =>
  flag(name) ? args[args.indexOf(name) + 1]! : fallback;
const workload = args[0]!;
const runtime = value("--runtime", "node");
const engine = value("--engine", "v2");
const seconds = Number(value("--seconds", "4"));
const top = Number(value("--top", "30"));
const lineCount = Number(value("--lines", "40"));
const id = engine.replace(/[^\w]+/g, "_");
const dir = `${root}bench/.profiles/${runtime}-${id}-${workload.replace(/[^\w]+/g, "_")}/`;

// perf.ts builds the bundle (and checks that the workload exists by running it once, briefly).
const built = Bun.spawnSync(
  [
    "bun",
    `${root}bench/v2/perf.ts`,
    "--engines",
    engine,
    "--runtime",
    runtime,
    "--only",
    workload,
    "--runs",
    "1",
    "--quick",
  ],
  { stdout: "pipe", stderr: "pipe" },
);
if (built.exitCode !== 0) throw new Error(built.stderr.toString() || built.stdout.toString());
const script = `${root}bench/.profiles/perf/run-${id}.mjs`;
await rm(dir, { recursive: true, force: true });
await mkdir(dir, { recursive: true });

const env = {
  ...(process.env as Record<string, string>),
  PERF_ROOT: root,
  PERF_LOOP: workload,
  PERF_SAMPLE: String(seconds * 1000),
};
function run(flags: string[]): string {
  const cmd =
    runtime === "node"
      ? ["node", "--max-old-space-size=2048", ...flags, script]
      : ["bun", ...flags, script];
  const p = Bun.spawnSync(cmd, { env, stdout: "pipe", stderr: "pipe" });
  if (p.exitCode !== 0) throw new Error(p.stderr.toString().slice(0, 2000));
  return p.stdout.toString() + p.stderr.toString();
}
const newest = (ext: string) => {
  const f = readdirSync(dir)
    .filter((x) => x.endsWith(ext))
    .sort()
    .pop();
  if (!f) throw new Error(`no ${ext} file in ${dir}`);
  return dir + f;
};
const pct = (x: number, total: number) => `${((100 * x) / total).toFixed(1).padStart(5)}%`;
const short = (url: string) =>
  String(url ?? "")
    .split("/")
    .pop() || "(native)";

if (flag("--gc")) {
  const out = run(["--trace-gc"]);
  const kinds = new Map<string, { n: number; ms: number }>();
  for (const m of out.matchAll(
    /\d+ ms: (Scavenge|Mark-Compact|Minor Mark-Sweep|Mark-sweep)[^\n]*? (\d+\.?\d*) \/ [\d.]+ ms/gi,
  )) {
    const k = kinds.get(m[1]!) ?? { n: 0, ms: 0 };
    k.n++;
    k.ms += Number(m[2]);
    kinds.set(m[1]!, k);
  }
  console.log(`\nGC of ${engine} on ${workload} (${runtime}, ${seconds} s)`);
  for (const [k, v] of kinds)
    console.log(
      `  ${k.padEnd(18)} ${String(v.n).padStart(6)} collections  ${v.ms.toFixed(1).padStart(8)} ms  ${pct(v.ms, seconds * 1000)} of the run`,
    );
} else if (flag("--deopt")) {
  const out = run(["--trace-opt", "--trace-deopt"]);
  const deopts = new Map<string, number>();
  for (const m of out.matchAll(
    /\[bailout \(kind: ([^,]+), reason: ([^)]+)\): begin\. deoptimizing [^<]*<JSFunction ([^ >]*)/g,
  )) {
    const k = `${m[3] || "(anonymous)"}: ${m[2]} (${m[1]})`;
    deopts.set(k, (deopts.get(k) ?? 0) + 1);
  }
  const opts = new Map<string, number>();
  for (const m of out.matchAll(
    /\[completed optimizing [^<]*<JSFunction ([^ >]*)[^\]]*?\(target (\w+)\)/g,
  )) {
    const k = `${m[1] || "(anonymous)"} (${m[2]})`;
    opts.set(k, (opts.get(k) ?? 0) + 1);
  }
  console.log(
    `\nDeoptimizations of ${engine} on ${workload} (${runtime}, ${seconds} s): ${[...deopts.values()].reduce((a, b) => a + b, 0)}`,
  );
  for (const [k, n] of [...deopts].sort((a, b) => b[1] - a[1]).slice(0, top))
    console.log(`  ${String(n).padStart(4)}  ${k}`);
  console.log(`\nOptimized more than once (a sign of deoptimization loops):`);
  for (const [k, n] of [...opts]
    .sort((a, b) => b[1] - a[1])
    .filter((x) => x[1] > 1)
    .slice(0, top))
    console.log(`  ${String(n).padStart(4)}  ${k}`);
  await Bun.write(`${dir}trace-opt.txt`, out);
} else if (flag("--heap")) {
  run(
    runtime === "node"
      ? ["--heap-prof", `--heap-prof-dir=${dir}`, "--heap-prof-interval=2048"]
      : ["--heap-prof", `--heap-prof-dir=${dir}`],
  );
  const p = JSON.parse(await Bun.file(newest(".heapprofile")).text());
  const by = new Map<string, number>();
  let total = 0;
  const walk = (n: any) => {
    const k = `${n.callFrame.functionName || "(anonymous)"} ${short(n.callFrame.url)}:${n.callFrame.lineNumber + 1}`;
    by.set(k, (by.get(k) ?? 0) + n.selfSize);
    total += n.selfSize;
    for (const c of n.children ?? []) walk(c);
  };
  walk(p.head);
  console.log(
    `\nAllocations of ${engine} on ${workload} (${runtime}, ${seconds} s): ${(total / 1048576).toFixed(1)} MB sampled as live at exit or by size`,
  );
  for (const [k, v] of [...by].sort((a, b) => b[1] - a[1]).slice(0, top))
    console.log(`  ${pct(v, total)}  ${(v / 1024).toFixed(0).padStart(8)} KB  ${k}`);
} else {
  const flags =
    runtime === "node"
      ? ["--cpu-prof", `--cpu-prof-dir=${dir}`, "--cpu-prof-interval=100"]
      : ["--cpu-prof", `--cpu-prof-dir=${dir}`, "--cpu-prof-interval=200"];
  run(flags);
  const p = JSON.parse(await Bun.file(newest(".cpuprofile")).text());
  const nodes = new Map<number, any>();
  for (const n of p.nodes) nodes.set(n.id, n);
  const self = new Map<number, number>();
  let total = 0;
  for (let i = 0; i < p.samples.length; i++) {
    const dt = p.timeDeltas?.[i] ?? 1;
    self.set(p.samples[i], (self.get(p.samples[i]) ?? 0) + dt);
    total += dt;
  }
  const key = (n: any) =>
    `${n.callFrame.functionName || "(anonymous)"} ${short(n.callFrame.url)}:${n.callFrame.lineNumber + 1}`;
  const bySelf = new Map<string, number>();
  for (const n of p.nodes) bySelf.set(key(n), (bySelf.get(key(n)) ?? 0) + (self.get(n.id) ?? 0));
  // Time under each function: its own and that of what it calls (once per stack, so recursion is not counted twice).
  const under = new Map<string, number>();
  const walk = (n: any, seen: Set<string>): number => {
    let t = self.get(n.id) ?? 0;
    const k = key(n);
    const mine = !seen.has(k);
    if (mine) seen.add(k);
    for (const c of n.children ?? []) t += walk(nodes.get(c), seen);
    if (mine) {
      under.set(k, (under.get(k) ?? 0) + t);
      seen.delete(k);
    }
    return t;
  };
  walk(p.nodes[0], new Set());
  console.log(
    `\nCPU of ${engine} on ${workload} (${runtime}, ${seconds} s, ${p.samples.length} samples)`,
  );
  console.log(`   self   total  function`);
  for (const [k, v] of [...bySelf].sort((a, b) => b[1] - a[1]).slice(0, top))
    console.log(`  ${pct(v, total)} ${pct(under.get(k) ?? 0, total)}  ${k}`);
  // Line-level ticks (V8 only).
  const only = flag("--fn") ? value("--fn", "") : null;
  const src = (await Bun.file(script).text()).split("\n");
  const lines = new Map<number, number>();
  let ticks = 0;
  for (const n of p.nodes) {
    for (const t of n.positionTicks ?? []) {
      ticks += t.ticks;
      if (only && n.callFrame.functionName !== only) continue;
      if (!String(n.callFrame.url).endsWith(`run-${id}.mjs`)) continue;
      lines.set(t.line, (lines.get(t.line) ?? 0) + t.ticks);
    }
  }
  if (lines.size) {
    console.log(
      `\nHottest lines${only ? ` of ${only}` : ""} (share of all samples; line of the bundle):`,
    );
    for (const [l, v] of [...lines].sort((a, b) => b[1] - a[1]).slice(0, lineCount))
      console.log(
        `  ${pct(v, ticks)}  ${String(l).padStart(5)}  ${(src[l - 1] ?? "").trim().slice(0, 110)}`,
      );
  }
}
console.log(`\n(files in ${dir})`);
