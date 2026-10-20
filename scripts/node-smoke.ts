// Runs the whole spec harness under whatever runtime executes the bundle (used for Node:
// `bun run smoke:node`), to check that src/ is runtime-agnostic.
import { readExamples, specFiles } from "../test/harness/examples.ts";
import { runExample } from "../test/harness/run.ts";

const root = process.argv[2] ?? ".";
let pass = 0;
let total = 0;
for (const f of specFiles(root)) {
  for (const e of readExamples(f.path, f.name)) {
    total++;
    if (runExample(e).pass) pass++;
  }
}
const runtime =
  typeof (globalThis as { Bun?: unknown }).Bun !== "undefined"
    ? "bun"
    : `node ${process.versions.node}`;
console.log(`${runtime}: ${pass}/${total} spec examples pass`);
