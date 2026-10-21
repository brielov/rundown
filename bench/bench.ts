// Benchmarks: parse only, render only, and parse + HTML end to end, against Bun.markdown
// (Bun only), markdown-it, marked and micromark. Runs under Bun (`bun run bench`) and Node
// (`bun run bench:node`, which runs a bundle of this file).
//
//   --mode parse|render|e2e|pathological|all   (default all)
//   --record "label"                           append the results to BENCHMARKS.md
//   --filter <substring>                       only run matching benchmark names
import { appendFileSync, readdirSync, readFileSync } from "node:fs";

import MarkdownIt from "markdown-it";
import { Lexer, marked, Parser as MarkedParser } from "marked";
import { micromark } from "micromark";
import { gfm, gfmHtml } from "micromark-extension-gfm";
import { bench, group, run } from "mitata";

import { createParser, parse, toElements, toHtml, toText } from "../src/index.ts";
import { directHtml } from "./direct-html.ts";
import { PATHOLOGICAL } from "./pathological.ts";

const args = process.argv.slice(2);
const arg = (name: string) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const mode = arg("--mode") ?? "all";
const record = arg("--record");
const filter = arg("--filter");
const isBun = typeof (globalThis as { Bun?: unknown }).Bun !== "undefined";
const engine = isBun
  ? `Bun ${process.versions.bun} (JavaScriptCore)`
  : `Node ${process.versions.node} (V8)`;

const corpusDir = new URL("./corpus/", import.meta.url);
const corpus = readdirSync(corpusDir)
  .filter((f) => f.endsWith(".md") && f !== "SOURCES.md")
  .sort()
  .map((f) => readFileSync(new URL(f, corpusDir), "utf8"));
const large = corpus.join("\n\n");
const bytes = (s: string) => Buffer.byteLength(s, "utf8");
const corpusBytes = corpus.reduce((n, s) => n + bytes(s), 0);

const md = new MarkdownIt({ html: true, linkify: true });
// A registry that has to visit every directive (cost of the post-parse pass).
const registryParser = createParser({ directives: { note: {} }, unknownDirectives: "error" });
const bunMarkdown = isBun
  ? (globalThis as unknown as { Bun: { markdown: { html(s: string, o?: object): string } } }).Bun
      .markdown
  : null;
const bunOptions = {
  tables: true,
  strikethrough: true,
  tasklists: true,
  autolinks: true,
  tagFilter: true,
};
const micromarkOptions = {
  allowDangerousHtml: true,
  extensions: [gfm()],
  htmlExtensions: [gfmHtml()],
};

interface Case {
  group: string;
  name: string;
  input: string;
  bytes: number;
}
const sizeOf = new Map<string, number>();

function add(groupName: string, name: string, bytesPerOp: number, fn: () => unknown) {
  const full = `${groupName} :: ${name}`;
  if (filter !== undefined && !full.includes(filter)) return;
  sizeOf.set(full, bytesPerOp);
  bench(full, fn);
}

const inputs: Case[] = [
  { group: "corpus (24 files)", name: "corpus", input: "", bytes: corpusBytes },
  {
    group: `large (${(bytes(large) / 1e6).toFixed(2)} MB)`,
    name: "large",
    input: large,
    bytes: bytes(large),
  },
];
/**
 * Forces a string flat. Renderers build ropes; whoever consumes the HTML (writes it out,
 * encodes it) pays for flattening, so the "flattened output" groups include that cost.
 */
let flatSink = 0;
const flat = (s: string) => {
  flatSink ^= s.length === 0 ? 0 : s.charCodeAt(s.length >> 1);
};

const each = (input: Case, f: (s: string) => unknown) =>
  input.name === "corpus"
    ? () => {
        for (let i = 0; i < corpus.length; i++) f(corpus[i]!);
      }
    : () => f(input.input);

if (mode === "all" || mode === "parse") {
  for (const input of inputs) {
    group(`parse · ${input.group}`, () => {
      add(
        `parse · ${input.group}`,
        "ours",
        input.bytes,
        each(input, (s) => parse(s)),
      );
      add(
        `parse · ${input.group}`,
        "ours (with a directive registry)",
        input.bytes,
        each(input, (s) => registryParser.parse(s)),
      );
      add(
        `parse · ${input.group}`,
        "markdown-it",
        input.bytes,
        each(input, (s) => md.parse(s, {})),
      );
      add(
        `parse · ${input.group}`,
        "marked (lexer)",
        input.bytes,
        each(input, (s) => Lexer.lex(s)),
      );
    });
  }
}

if (mode === "all" || mode === "render") {
  for (const input of inputs) {
    const srcs = input.name === "corpus" ? corpus : [input.input];
    const ourTrees = srcs.map((s) => parse(s).tree);
    const mdTokens = srcs.map((s) => md.parse(s, {}));
    const markedTokens = srcs.map((s) => Lexer.lex(s));
    group(`render · ${input.group}`, () => {
      add(`render · ${input.group}`, "ours (toHtml)", input.bytes, () => {
        for (const t of ourTrees) toHtml(t);
      });
      add(`render · ${input.group}`, "ours (toText)", input.bytes, () => {
        for (const t of ourTrees) toText(t);
      });
      add(`render · ${input.group}`, "ours (toElements)", input.bytes, () => {
        for (const t of ourTrees) toElements(t);
      });
      add(`render · ${input.group}`, "ours (direct walker baseline)", input.bytes, () => {
        for (const t of ourTrees) directHtml(t);
      });
      add(`render · ${input.group}`, "markdown-it", input.bytes, () => {
        for (const t of mdTokens) md.renderer.render(t, md.options, {});
      });
      add(`render · ${input.group}`, "marked (parser)", input.bytes, () => {
        for (const t of markedTokens) MarkedParser.parse(t);
      });
    });
    const g = `render, flattened output · ${input.group}`;
    group(g, () => {
      add(g, "ours (toHtml)", input.bytes, () => {
        for (const t of ourTrees) flat(toHtml(t));
      });
      add(g, "ours (direct walker baseline)", input.bytes, () => {
        for (const t of ourTrees) flat(directHtml(t));
      });
      add(g, "markdown-it", input.bytes, () => {
        for (const t of mdTokens) flat(md.renderer.render(t, md.options, {}));
      });
      add(g, "marked (parser)", input.bytes, () => {
        for (const t of markedTokens) flat(MarkedParser.parse(t));
      });
    });
  }
}

if (mode === "all" || mode === "e2e") {
  for (const input of inputs) {
    group(`e2e · ${input.group}`, () => {
      add(
        `e2e · ${input.group}`,
        "ours",
        input.bytes,
        each(input, (s) => toHtml(parse(s).tree)),
      );
      if (bunMarkdown) {
        add(
          `e2e · ${input.group}`,
          "Bun.markdown (native)",
          input.bytes,
          each(input, (s) => bunMarkdown.html(s, bunOptions)),
        );
      }
      add(
        `e2e · ${input.group}`,
        "markdown-it",
        input.bytes,
        each(input, (s) => md.render(s)),
      );
      add(
        `e2e · ${input.group}`,
        "marked",
        input.bytes,
        each(input, (s) => marked.parse(s, { async: false })),
      );
      add(
        `e2e · ${input.group}`,
        "micromark",
        input.bytes,
        each(input, (s) => micromark(s, micromarkOptions)),
      );
    });
    const g = `e2e, flattened output · ${input.group}`;
    group(g, () => {
      add(
        g,
        "ours",
        input.bytes,
        each(input, (s) => flat(toHtml(parse(s).tree))),
      );
      if (bunMarkdown) {
        add(
          g,
          "Bun.markdown (native)",
          input.bytes,
          each(input, (s) => flat(bunMarkdown.html(s, bunOptions))),
        );
      }
      add(
        g,
        "markdown-it",
        input.bytes,
        each(input, (s) => flat(md.render(s))),
      );
      add(
        g,
        "marked",
        input.bytes,
        each(input, (s) => flat(marked.parse(s, { async: false }) as string)),
      );
    });
  }
}

if (mode === "all" || mode === "pathological") {
  group("pathological · e2e (n = 10k)", () => {
    for (const [name, gen] of Object.entries(PATHOLOGICAL)) {
      const src = gen(10_000);
      add("pathological", `${name} · ours`, bytes(src), () => toHtml(parse(src).tree));
      add("pathological", `${name} · markdown-it`, bytes(src), () => md.render(src));
    }
  });
}

const result = await run({ format: "quiet", throw: true });

// ---------------------------------------------------------------------------
// Report

interface Line {
  name: string;
  avgMs: number;
  opsPerSec: number;
  mbPerSec: number;
  heap: number | null;
}
const lines: Line[] = [];
for (const b of result.benchmarks) {
  for (const r of b.runs) {
    if (!r.stats) continue;
    const avgNs = r.stats.avg;
    const size = sizeOf.get(r.name) ?? 0;
    lines.push({
      name: r.name,
      avgMs: avgNs / 1e6,
      opsPerSec: 1e9 / avgNs,
      mbPerSec: size / 1e6 / (avgNs / 1e9),
      heap: r.stats.heap?.avg ?? null,
    });
  }
}

const fmtBytes = (n: number | null) =>
  n === null ? "—" : n > 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${(n / 1e3).toFixed(0)} KB`;
let table = `| Benchmark | avg | ops/s | MB/s | heap/op |\n|---|---:|---:|---:|---:|\n`;
for (const l of lines) {
  table += `| ${l.name} | ${l.avgMs.toFixed(3)} ms | ${l.opsPerSec.toFixed(1)} | ${l.mbPerSec.toFixed(1)} | ${fmtBytes(l.heap)} |\n`;
}
console.log(`\n${engine}\n\n${table}`);

if (record !== undefined) {
  const date = new Date().toISOString().slice(0, 10);
  const header = `\n## ${record} — ${engine} — ${date}\n\n`;
  appendFileSync(new URL("../BENCHMARKS.md", import.meta.url), header + table);
  console.log(`appended to BENCHMARKS.md`);
}
