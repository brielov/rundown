// Fuzzer. Generates inputs from seeds (soup, nesting, mutated spec/corpus samples), runs all
// checks in a worker with a watchdog (hangs are failures), minimizes failures and saves them
// to test/regressions/cases.json.
//
//   bun run fuzz [--seed N] [--count N] [--seconds N] [--size N] [--save]
import { readdirSync, readFileSync } from "node:fs";

import type { Failure } from "../test/fuzz/check.ts";
import { generate } from "../test/fuzz/generate.ts";
import { minimize } from "../test/fuzz/minimize.ts";
import { readExamples, specFiles } from "../test/harness/examples.ts";

const args = process.argv.slice(2);
const opt = (name: string, d: number) =>
  args.includes(name) ? Number(args[args.indexOf(name) + 1]) : d;
const seed0 = opt("--seed", Date.now() % 1_000_000);
const count = opt("--count", 1000);
const seconds = opt("--seconds", 0);
const size = opt("--size", 2000);
const save = args.includes("--save");
const HANG_MS = 5000;

const root = new URL("..", import.meta.url).pathname.replace(/\/$/, "");
const samples: string[] = [];
for (const f of specFiles(root))
  for (const e of readExamples(f.path, f.name)) samples.push(e.markdown);
for (const f of readdirSync(`${root}/bench/corpus`).filter(
  (f) => f.endsWith(".md") && f !== "SOURCES.md",
)) {
  // Corpus fragments of ~2 KB.
  const text = readFileSync(`${root}/bench/corpus/${f}`, "utf8");
  for (let i = 0; i < text.length; i += 2000) samples.push(text.slice(i, i + 2000));
}

let worker = new Worker(new URL("../test/fuzz/worker.ts", import.meta.url).href);
let nextId = 0;

/** Checks one input in the worker; a hang kills and restarts the worker. */
function run(input: string): Promise<Failure | null> {
  const id = nextId++;
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      worker.terminate();
      worker = new Worker(new URL("../test/fuzz/worker.ts", import.meta.url).href);
      resolve({ check: "hang", message: `no result after ${HANG_MS} ms` });
    }, HANG_MS);
    worker.onmessage = (e: MessageEvent<{ id: number; failure: Failure | null }>) => {
      if (e.data.id !== id) return;
      clearTimeout(timer);
      resolve(e.data.failure);
    };
    worker.postMessage({ id, input });
  });
}

const found: { seed: number; check: string; message: string; input: string }[] = [];
const start = Date.now();
let n = 0;
for (let i = 0; seconds > 0 ? Date.now() - start < seconds * 1000 : i < count; i++) {
  const seed = seed0 + i;
  const input = generate(seed, samples, size);
  n++;
  const failure = await run(input);
  if (failure === null) continue;
  console.log(`seed ${seed}: ${failure.check} — ${failure.message.split("\n")[0]}`);
  // Minimize while the same check keeps failing.
  const small = await minimize(input, async (s) => (await run(s))?.check === failure.check);
  console.log(`  minimized (${input.length} → ${small.length}): ${JSON.stringify(small)}`);
  found.push({
    seed,
    check: failure.check,
    message: failure.message.split("\n")[0]!,
    input: small,
  });
}
worker.terminate();
console.log(
  `${n} inputs from seed ${seed0}, ${found.length} failure(s), ${((Date.now() - start) / 1000).toFixed(1)} s`,
);

if (save && found.length > 0) {
  const path = `${root}/test/regressions/cases.json`;
  const file = Bun.file(path);
  const existing: { input: string; note: string }[] = (await file.exists())
    ? await file.json()
    : [];
  for (const f of found)
    existing.push({ input: f.input, note: `fuzz seed ${f.seed}: ${f.check}: ${f.message}` });
  await Bun.write(path, `${JSON.stringify(existing, null, 2)}\n`);
  console.log(`saved to ${path}`);
}
process.exit(found.length > 0 ? 1 : 0);
