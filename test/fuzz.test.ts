// Fuzz regressions (minimized failures found by `bun run fuzz`) and a small fixed-seed fuzz
// run, so every `bun test` exercises the fuzz checks. Long campaigns: `bun run fuzz`.
import { describe, expect, test } from "bun:test";

import { checkInput } from "./fuzz/check.ts";
import { generate } from "./fuzz/generate.ts";
import { readExamples, specFiles } from "./harness/examples.ts";
import cases from "./regressions/cases.json";

const root = new URL("..", import.meta.url).pathname.replace(/\/$/, "");

describe("fuzz regressions", () => {
  for (const c of cases as { input: string; note: string }[]) {
    test(c.note, () => {
      expect(checkInput(c.input)).toBeNull();
    });
  }
});

test("fixed-seed fuzz smoke run", () => {
  const samples: string[] = [];
  for (const f of specFiles(root))
    for (const e of readExamples(f.path, f.name)) samples.push(e.markdown);
  const failures: string[] = [];
  for (let seed = 1; seed <= 400; seed++) {
    const f = checkInput(generate(seed, samples, 1500));
    if (f !== null) failures.push(`seed ${seed}: ${f.check}: ${f.message.split("\n")[0]}`);
  }
  expect(failures).toEqual([]);
});
