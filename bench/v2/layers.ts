// Where v2's time goes, in milliseconds per megabyte of Markdown, next to v1.
//
//   scripts/cap.sh 120 2G bun bench/v2/layers.ts
//
// "parse" runs the block and inline layers and discards the tape; "render" adds the HTML sink.
// The difference is the cost of the sink. Best of 15 rounds, so run-to-run noise is about 2%.
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { parse as v1parse, toHtml } from "../../src/index.ts";
import { blocks } from "../../src/v2/block.ts";
import { render } from "../../src/v2/index.ts";

const dir = fileURLToPath(new URL("../corpus/", import.meta.url));
const corpus = readdirSync(dir)
  .filter((f) => f.endsWith(".md") && f !== "SOURCES.md")
  .sort()
  .map((f) => readFileSync(dir + f, "utf8"))
  .join("\n\n");

function bench(label: string, fn: (src: string) => unknown): number {
  for (let i = 0; i < 8; i++) fn(corpus);
  let best = Infinity;
  for (let round = 0; round < 15; round++) {
    const t = performance.now();
    for (let i = 0; i < 4; i++) fn(corpus);
    best = Math.min(best, (performance.now() - t) / 4);
  }
  const perMb = (best * 1048576) / corpus.length;
  console.log(
    `  ${label.padEnd(22)} ${perMb.toFixed(2).padStart(6)} ms/MB  ${(1000 / perMb).toFixed(0).padStart(4)} MB/s`,
  );
  return perMb;
}

// `--autolink` loads the optional extension; v1 then links URL and e-mail literals too.
const auto = process.argv.includes("--autolink");
if (auto) await import("../../src/v2/autolink.ts");
const V1 = { gfm: { autolinks: auto } };
const discard = () => "";
console.log(
  `corpus (${corpus.length.toLocaleString("en-US")} chars), autolink literals ${auto ? "on" : "off"}`,
);
const p2 = bench("v2 parse (no sink)", (s) => blocks(s, discard));
// Reading a character forces the engine to finish building the string (it concatenates lazily),
// which is what any real use of the result does.
const flat = (html: string) => html.charCodeAt(html.length - 1);
const r2 = bench("v2 render", (s) => flat(render(s)));
const p1 = bench("v1 parse", (s) => v1parse(s, V1));
const r1 = bench("v1 parse + toHtml", (s) => flat(toHtml(v1parse(s, V1).tree)));
console.log(
  `  v2 sink ${(r2 - p2).toFixed(2)} ms/MB, v1 toHtml ${(r1 - p1).toFixed(2)} ms/MB; v2 render is ${(r1 / r2).toFixed(2)}x v1`,
);
