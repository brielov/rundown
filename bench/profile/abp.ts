// Process-level A/B: runs bench/profile/run.ts in alternating child processes against two
// src/ snapshots (`cp -r src <dir>`; snapshot the working tree too: on Node the same code
// loaded from different paths measured up to 20% apart) and compares median MB/s. Slower
// than ab.ts but free of in-process bias (shared heap, JIT state, load order); Node runs are
// also bimodal from run to run, so use 8+ runs.
// Usage: bun bench/profile/abp.ts <base-src-dir> <new-src-dir> bun|node <mode> [runs, default 8] [seconds, default 2]
const [base, current, runtime, mode, runsArg, secsArg] = process.argv.slice(2);
const runs = Number(runsArg ?? 8);
const secs = secsArg ?? "2";
const script = new URL("./run.ts", import.meta.url).pathname;

function once(lib: string): number {
  const p = Bun.spawnSync([runtime!, script, mode!, secs], { env: { ...process.env, LIB: lib } });
  const out = p.stdout.toString();
  const m = /([\d.]+) MB\/s/.exec(out);
  if (!m) throw new Error(`no result: ${out}${p.stderr.toString()}`);
  return Number(m[1]);
}

const a: number[] = [];
const b: number[] = [];
for (let i = 0; i < runs; i++) {
  if (i % 2 === 0) {
    a.push(once(base!));
    b.push(once(current!));
  } else {
    b.push(once(current!));
    a.push(once(base!));
  }
}
const median = (xs: number[]) => [...xs].sort((x, y) => x - y)[xs.length >> 1]!;
const ma = median(a);
const mb = median(b);
console.log(
  `${runtime} ${mode}: base ${ma.toFixed(1)} MB/s, new ${mb.toFixed(1)} MB/s, ` +
    `${((mb / ma - 1) * 100).toFixed(1)}% (base ${a.map((x) => x.toFixed(0)).join(" ")}; new ${b.map((x) => x.toFixed(0)).join(" ")})`,
);
