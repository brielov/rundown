// Bundle size report for rundown v2 and comparable Markdown libraries.
//
//   bun run size            print minified, gzip and brotli sizes per entry
//   bun run size --check    also exit 1 if a budgeted entry is over budget or fails to build
//
// Budgets live in bench/v2/budgets.json (entry name -> max gzip bytes).
import { mkdir, rm } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { brotliCompressSync, constants } from "node:zlib";

const root = fileURLToPath(new URL("../../", import.meta.url));
const tmpDir = fileURLToPath(new URL("./.tmp/", import.meta.url));
const check = process.argv.includes("--check");

const entries: { name: string; source: string }[] = [
  {
    name: "rundown v2 render",
    source: `import { render } from ${JSON.stringify(root + "src/v2/index.ts")};\nconsole.log(render);\n`,
  },
  {
    name: "rundown v1 parse+toHtml",
    source: `import { parse, toHtml } from ${JSON.stringify(root + "src/index.ts")};\nconsole.log(parse, toHtml);\n`,
  },
  {
    name: "marked",
    source: `import { marked } from "marked";\nconsole.log(marked);\n`,
  },
  {
    name: "markdown-it",
    source: `import MarkdownIt from "markdown-it";\nconsole.log(MarkdownIt);\n`,
  },
  {
    name: "micromark + gfm",
    source: `import { micromark } from "micromark";\nimport { gfm, gfmHtml } from "micromark-extension-gfm";\nconsole.log(micromark, gfm, gfmHtml);\n`,
  },
  {
    name: "commonmark",
    source: `import { Parser, HtmlRenderer } from "commonmark";\nconsole.log(Parser, HtmlRenderer);\n`,
  },
  {
    name: "@tanstack/markdown",
    source: `import { renderHtml } from "@tanstack/markdown/html";\nconsole.log(renderHtml);\n`,
  },
];

type Result = { name: string; min?: number; gzip?: number; brotli?: number; error?: string };

async function measure(entry: { name: string; source: string }, index: number): Promise<Result> {
  const file = `${tmpDir}entry-${index}.ts`;
  await Bun.write(file, entry.source);
  try {
    const build = await Bun.build({
      entrypoints: [file],
      minify: true,
      target: "browser",
      format: "esm",
    });
    if (!build.success || build.outputs.length === 0) {
      const message = build.logs.map((log) => log.message).join("; ");
      return { name: entry.name, error: message || "build failed" };
    }
    const bytes = new Uint8Array(await build.outputs[0]!.arrayBuffer());
    const gzip = Bun.gzipSync(bytes, { level: 9 });
    const brotli = brotliCompressSync(bytes, {
      params: { [constants.BROTLI_PARAM_QUALITY]: constants.BROTLI_MAX_QUALITY },
    });
    return { name: entry.name, min: bytes.length, gzip: gzip.length, brotli: brotli.length };
  } catch (error) {
    return { name: entry.name, error: error instanceof Error ? error.message : String(error) };
  }
}

const fmt = (n: number) => n.toLocaleString("en-US");

await mkdir(tmpDir, { recursive: true });
let results: Result[];
try {
  results = await Promise.all(entries.map(measure));
} finally {
  await rm(tmpDir, { recursive: true, force: true });
}

results.sort((a, b) => (a.gzip ?? Infinity) - (b.gzip ?? Infinity) || a.name.localeCompare(b.name));

const width = Math.max(...results.map((r) => r.name.length));
const numWidth = Math.max(
  ...results.flatMap((r) =>
    r.error ? [3] : [fmt(r.min!).length, fmt(r.gzip!).length, fmt(r.brotli!).length],
  ),
  5,
);
console.log(
  `${"entry".padEnd(width)}  ${"min".padStart(numWidth)}  ${"gzip".padStart(numWidth)}  ${"brotli".padStart(numWidth)}`,
);
for (const r of results) {
  if (r.error) {
    console.log(
      `${r.name.padEnd(width)}  ${"n/a".padStart(numWidth)}  ${"n/a".padStart(numWidth)}  ${"n/a".padStart(numWidth)}  (${r.error.split("\n")[0]})`,
    );
  } else {
    console.log(
      `${r.name.padEnd(width)}  ${fmt(r.min!).padStart(numWidth)}  ${fmt(r.gzip!).padStart(numWidth)}  ${fmt(r.brotli!).padStart(numWidth)}`,
    );
  }
}

if (check) {
  const budgets: Record<string, number> = await Bun.file(
    new URL("./budgets.json", import.meta.url),
  ).json();
  const failures: string[] = [];
  for (const [name, budget] of Object.entries(budgets)) {
    const r = results.find((x) => x.name === name);
    if (!r) failures.push(`${name}: no such entry`);
    else if (r.error) failures.push(`${name}: could not be built`);
    else if (r.gzip! > budget)
      failures.push(`${name}: ${fmt(r.gzip!)} gzip bytes exceeds budget of ${fmt(budget)}`);
  }
  if (failures.length > 0) {
    console.error("\nBudget check failed:");
    for (const f of failures) console.error(`  ${f}`);
    process.exit(1);
  }
  console.log("\nBudget check passed.");
}
