// Runs every spec example (spec.txt, extensions.txt, spec/*.md) through parse → toHtml.
//
// Ratchet: examples listed in spec-baseline.json must pass; the rest are reported as todo
// until they pass. `bun run scoreboard --update` refreshes the baseline and SCOREBOARD.md.
// Set SPEC_ALL=1 to run every example as a real test.
import { describe, expect, test } from "bun:test";

import { exampleId, readExamples, specFiles, type Example } from "./harness/examples.ts";
import { runExample } from "./harness/run.ts";
import baselineJson from "./spec-baseline.json";

const root = new URL("..", import.meta.url).pathname.replace(/\/$/, "");
const baseline = new Set<string>(baselineJson as string[]);
const all = process.env.SPEC_ALL === "1";

for (const file of specFiles(root)) {
  const examples = readExamples(file.path, file.name);
  const sections = new Map<string, Example[]>();
  for (const e of examples) {
    let list = sections.get(e.section);
    if (!list) sections.set(e.section, (list = []));
    list.push(e);
  }
  describe(file.name, () => {
    for (const [section, list] of sections) {
      describe(section, () => {
        for (const e of list) {
          const name = `example ${e.number} (line ${e.line})`;
          const check = () => {
            const outcome = runExample(e);
            if (outcome.error !== null) throw new Error(outcome.error);
            if (!outcome.pass) expect(outcome.actual).toBe(outcome.expected);
          };
          if (all || baseline.has(exampleId(e))) test(name, check);
          else test.todo(name, check);
        }
      });
    }
  });
}
