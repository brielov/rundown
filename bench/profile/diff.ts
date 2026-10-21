// Differential check for optimizations: the working tree's src/ must produce the same AST
// (positions included), HTML, text and element tree as a snapshot (`cp -r src <dir>`), over the corpus, every
// spec example and seeded fuzz inputs, in three configurations.
// Usage: bun bench/profile/diff.ts <snapshot-src-dir> [fuzz inputs, default 30000]
import { readdirSync, readFileSync } from "node:fs";

import { generate } from "../../test/fuzz/generate.ts";
import { readExamples, specFiles } from "../../test/harness/examples.ts";

type Lib = typeof import("../../src/index.ts");
type Emoji = typeof import("../../src/emoji/index.ts");
const [baseDir, count] = process.argv.slice(2);
const root = new URL("../../", import.meta.url).pathname;
const cur: Lib = await import(`${root}src/index.ts`);
const curEmoji: Emoji = await import(`${root}src/emoji/index.ts`);
const base: Lib = await import(`${baseDir}/index.ts`);
const baseEmoji: Emoji = await import(`${baseDir}/emoji/index.ts`);

const corpus = new URL("../corpus/", import.meta.url);
const inputs = readdirSync(corpus)
  .filter((f) => f.endsWith(".md") && f !== "SOURCES.md")
  .map((f) => readFileSync(new URL(f, corpus), "utf8"));
const samples: string[] = [];
for (const f of specFiles(root))
  for (const e of readExamples(f.path, f.name)) samples.push(e.markdown);
inputs.push(...samples);
const n = Number(count ?? 30_000);
for (let seed = 1; seed <= n; seed++) inputs.push(generate(seed, samples, 600));

const configs: [string, ReturnType<Lib["createParser"]>, ReturnType<Lib["createParser"]>][] = [
  ["default", cur.createParser(), base.createParser()],
  [
    "reference+emoji",
    cur.createParser({ textDirectives: "reference", emoji: curEmoji.gemoji }),
    base.createParser({ textDirectives: "reference", emoji: baseEmoji.gemoji }),
  ],
  [
    "commonmark",
    cur.createParser({ gfm: false, alerts: false }),
    base.createParser({ gfm: false, alerts: false }),
  ],
];
const replacer = (k: string, v: unknown) =>
  k === "source" ? undefined : v instanceof Map ? [...v.keys()] : v;
let differences = 0;
for (const src of inputs) {
  for (const [name, a, b] of configs) {
    const ta = a.parse(src).tree;
    const tb = b.parse(src).tree;
    if (
      JSON.stringify(ta, replacer) !== JSON.stringify(tb, replacer) ||
      cur.toHtml(ta) !== base.toHtml(tb) ||
      cur.toText(ta) !== base.toText(tb) ||
      JSON.stringify(cur.toElements(ta)) !== JSON.stringify(base.toElements(tb))
    ) {
      if (differences++ < 5) console.log(`${name}: ${JSON.stringify(src).slice(0, 200)}`);
    }
  }
}
console.log(
  `${inputs.length} inputs × ${configs.length} configurations: ${differences} differences`,
);
process.exitCode = differences === 0 ? 0 : 1;
