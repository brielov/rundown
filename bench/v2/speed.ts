// Throughput report for rundown v2 against other Markdown engines.
//
//   bun run speed
//
// Each engine is warmed up for 5 calls, then the best of 7 rounds is kept. A round runs
// enough calls to last about 50 ms, estimated from the warm-up. An engine that throws or
// returns an empty string for non-empty input is reported as n/a.
import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { renderHtml } from "@tanstack/markdown/html";
import { Parser as CommonmarkParser, HtmlRenderer } from "commonmark";
import MarkdownIt from "markdown-it";
import { marked } from "marked";

import { parse, toHtml } from "../../src/index.ts";
import { render } from "../../src/v2/index.ts";

const WARMUP_CALLS = 5;
const ROUNDS = 7;
const ROUND_MS = 50;
const MB = 1_048_576;

const corpusDir = fileURLToPath(new URL("../corpus/", import.meta.url));
const corpus = readdirSync(corpusDir)
  .filter((file) => file.endsWith(".md") && file !== "SOURCES.md")
  .sort()
  .map((file) => Bun.file(corpusDir + file).text());
const corpusText = (await Promise.all(corpus)).join("\n\n");

function syntheticChat(targetLength: number): string {
  const parts: string[] = [];
  let length = 0;
  for (let i = 1; length < targetLength; i++) {
    let section = `## Topic ${i} with **bold** text\n\n`;
    section += `Paragraph ${i} with \`inline code\`, a [link](https://example.com/${i}) and *emphasis*.\n\n`;
    section += `- Item one\n- Item two\n  - Nested item\n- Item three\n- [ ] Task item\n\n`;
    if (i % 3 === 0) section += "```ts\nconst value = 42;\nconsole.log(value);\n```\n\n";
    if (i % 4 === 0) {
      section += "| Name | Count | Note |\n| --- | --- | --- |\n";
      section += `| row a${i} | ${i} | first |\n| row b${i} | ${i * 2} | second |\n| row c${i} | ${i * 3} | third |\n\n`;
    }
    parts.push(section);
    length += section.length;
  }
  return parts.join("");
}

/** The first window of `size` characters that starts a line and holds no raw HTML ("<"). */
function proseWindow(text: string, size: number): string {
  for (let at = 0; at >= 0 && at + size <= text.length; at = text.indexOf("\n", at) + 1 || -1) {
    const lt = text.indexOf("<", at);
    if (lt < 0 || lt >= at + size) return text.slice(at, at + size);
    at = lt;
  }
  return text.slice(0, size);
}

const inputs = [
  { name: "corpus", text: corpusText },
  { name: "small", text: corpusText.slice(0, 2000) },
  { name: "small prose", text: proseWindow(corpusText, 2000) },
  { name: "chat", text: syntheticChat(32 * 1024) },
];

const commonmark = { parser: new CommonmarkParser(), writer: new HtmlRenderer() };
const markdownIt = new MarkdownIt({ html: true });

type Engine = { name: string; run: (src: string) => unknown };

const engines: Engine[] = [
  { name: "rundown v2", run: (src) => render(src) },
  { name: "rundown v1", run: (src) => toHtml(parse(src).tree) },
  { name: "marked", run: (src) => marked.parse(src, { async: false }) },
  { name: "markdown-it", run: (src) => markdownIt.render(src) },
  { name: "commonmark", run: (src) => commonmark.writer.render(commonmark.parser.parse(src)) },
  { name: "@tanstack/markdown", run: (src) => renderHtml(src) },
];
if (typeof Bun !== "undefined" && typeof Bun.markdown?.html === "function") {
  engines.push({ name: "Bun.markdown (native)", run: (src) => Bun.markdown.html(src) });
}

type Measurement = { mbPerSecond: number; microseconds: number };

// JavaScript engines concatenate strings lazily. Reading one character makes them finish the
// job, as any real use of the result would; without it the engines that build their output by
// concatenation are timed before their work is done.
const flat = (html: unknown) => (typeof html === "string" ? html.charCodeAt(html.length - 1) : 0);

// Returns null when the engine fails or produces no output for non-empty input.
function measure(engine: Engine, src: string): Measurement | null {
  try {
    const first = engine.run(src);
    if (typeof first !== "string" || (first === "" && src.length > 0)) return null;
    for (let i = 1; i < WARMUP_CALLS; i++) flat(engine.run(src));

    const warmStart = performance.now();
    for (let i = 0; i < WARMUP_CALLS; i++) flat(engine.run(src));
    const estimate = (performance.now() - warmStart) / WARMUP_CALLS;
    const iterations = Math.max(1, Math.round(ROUND_MS / Math.max(estimate, 1e-6)));

    let best = Infinity;
    for (let round = 0; round < ROUNDS; round++) {
      const start = performance.now();
      for (let i = 0; i < iterations; i++) flat(engine.run(src));
      best = Math.min(best, (performance.now() - start) / iterations);
    }
    const seconds = best / 1000;
    return { mbPerSecond: src.length / MB / seconds, microseconds: best * 1000 };
  } catch {
    return null;
  }
}

for (const input of inputs) {
  console.log(`\n${input.name} (${input.text.length.toLocaleString("en-US")} chars)`);
  const rows = engines.map((engine) => ({
    name: engine.name,
    result: measure(engine, input.text),
  }));
  rows.sort((a, b) => (b.result?.mbPerSecond ?? -1) - (a.result?.mbPerSecond ?? -1));
  const width = Math.max(...rows.map((row) => row.name.length), "engine".length);
  console.log(`  ${"engine".padEnd(width)}  ${"MB/s".padStart(10)}  ${"us/call".padStart(12)}`);
  for (const row of rows) {
    const mb = row.result ? row.result.mbPerSecond.toFixed(2) : "n/a";
    const us = row.result ? row.result.microseconds.toFixed(1) : "n/a";
    console.log(`  ${row.name.padEnd(width)}  ${mb.padStart(10)}  ${us.padStart(12)}`);
  }
}
