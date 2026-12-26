// The part of bench/v2/perf.ts that runs inside the measured process: one engine, every
// workload, one JSON line on stdout. It imports no engine itself, so a process holds only
// the engine under test (engines that share a process share JIT state, and the order in
// which they are loaded changes their numbers).
import { readdirSync, readFileSync } from "node:fs";

export type Engine = {
  render: (src: string) => string;
  /** rundown's incremental stream. Without it a stream is rendered again in full at each piece. */
  stream?: () => { blocks: unknown[]; write: (piece: string) => number };
  /** The directive extension is loaded: also run the directive workload. */
  directives?: boolean;
};
export type Stat = {
  median: number;
  min: number;
  p25: number;
  p75: number;
  n: number;
  gc: number | null;
  chars: number;
};

const env = process.env;
const root = env.PERF_ROOT!;
const warmMs = Number(env.PERF_WARM ?? 500);
const sampleMs = Number(env.PERF_SAMPLE ?? 1000);
const only = env.PERF_ONLY ? new Set(env.PERF_ONLY.split(",")) : null;
/** PERF_LOOP=<workload>: run that one workload for PERF_SAMPLE ms and print nothing (for profilers). */
const loop = env.PERF_LOOP;

const corpusDir = `${root}bench/corpus/`;
const files = readdirSync(corpusDir)
  .filter((f) => f.endsWith(".md") && f !== "SOURCES.md")
  .sort()
  .map((f) => readFileSync(corpusDir + f, "utf8"));
const corpus = files.join("\n\n");

/** An answer of a chat assistant: headings, prose with inline markup, lists, code, tables. */
function chat(targetLength: number): string {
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
/** The same answer with a container directive and a text directive in every section. */
const withDirectives = (text: string) =>
  text.replace(/^(Paragraph .*)$/gm, ":::note[Read this]{.tip}\n$1 :badge[new]{.b}\n:::");

/** The first window of `size` characters that starts a line and holds no raw HTML ("<"). */
function proseWindow(text: string, size: number): string {
  for (let at = 0; at >= 0 && at + size <= text.length; at = text.indexOf("\n", at) + 1 || -1) {
    const lt = text.indexOf("<", at);
    if (lt < 0 || lt >= at + size) return text.slice(at, at + size);
    at = lt;
  }
  return text.slice(0, size);
}
const pieces = (text: string, size: number) => {
  const out: string[] = [];
  for (let p = 0; p < text.length; p += size) out.push(text.slice(p, p + size));
  return out;
};

const now = () => performance.now();
let gcMs = 0;
try {
  const { PerformanceObserver } = await import("node:perf_hooks");
  new PerformanceObserver((list) => {
    for (const e of list.getEntries()) gcMs += e.duration;
  }).observe({ entryTypes: ["gc"] });
} catch {
  gcMs = NaN;
}
const tick = () => new Promise((r) => setTimeout(r, 0));

let sink = 0;
/**
 * Reads the last character, which makes the engine finish the string. Engines build output
 * by concatenation, and the runtime keeps such a string as a tree of pieces until it is
 * read; whoever uses the HTML pays for that, so it belongs to the measurement.
 */
const flat = (s: string) => s.charCodeAt(s.length - 1) + s.length;
async function measure(fn: () => number, chars: number): Promise<Stat> {
  const t0 = now();
  let calls = 0;
  do {
    sink += fn();
    calls++;
  } while (now() - t0 < warmMs);
  const per = (now() - t0) / calls;
  const batch = Math.max(1, Math.round(4 / per));
  const least = per > 500 ? 3 : per > 100 ? 5 : 15;
  await tick();
  const gc0 = gcMs;
  const samples: number[] = [];
  const start = now();
  do {
    const t = now();
    for (let i = 0; i < batch; i++) sink += fn();
    samples.push((now() - t) / batch);
  } while (now() - start < sampleMs || samples.length < least);
  const spent = now() - start;
  await tick();
  samples.sort((a, b) => a - b);
  const at = (q: number) => samples[Math.min(samples.length - 1, Math.floor(q * samples.length))]!;
  return {
    median: at(0.5),
    min: samples[0]!,
    p25: at(0.25),
    p75: at(0.75),
    n: samples.length,
    // The share of the measured time that the collector took (Node only).
    gc: Number.isNaN(gcMs) ? null : (gcMs - gc0) / spent,
    chars,
  };
}

export async function run(engine: Engine): Promise<void> {
  const { render } = engine;
  // A part cut out of a longer string stays a view of it in V8, and reading a view character
  // by character is slower. PERF_SLICED=1 keeps the views, to measure that case too; by
  // default the small documents are strings of their own, as a file or a response is.
  const own = (s: string) => (env.PERF_SLICED ? s : s.split("").join(""));
  const prose = own(proseWindow(corpus, 2000));
  const html = own(corpus.slice(0, 2000));
  const chat32 = chat(32 * 1024);
  const chat8 = chat(8 * 1024);
  const readme = files.find((f) => f.length > 30000 && f.length < 60000)!;
  const stream = (text: string, size: number): [() => number, number] => {
    const ps = pieces(text, size);
    if (engine.stream) {
      const make = engine.stream;
      return [
        () => {
          const s = make();
          let n = 0;
          for (let i = 0; i < ps.length; i++) {
            // What a page does with a write: take the blocks from the first one that changed.
            for (let j = s.write(ps[i]!); j < s.blocks.length; j++)
              n += flat(s.blocks[j] as string);
          }
          return n;
        },
        text.length,
      ];
    }
    // No stream of its own: what an application does then is render everything so far again.
    return [
      () => {
        let so = "";
        let n = 0;
        for (let i = 0; i < ps.length; i++) n += flat(render((so += ps[i]!)));
        return n;
      },
      text.length,
    ];
  };
  const workloads: Record<string, [() => number, number]> = {
    // 24 real documents (READMEs, API docs, a changelog, a book chapter), one call each.
    files: [
      () => {
        let n = 0;
        for (let i = 0; i < files.length; i++) n += flat(render(files[i]!));
        return n;
      },
      corpus.length,
    ],
    // The same text as one 1.2 MB document: a large input.
    corpus: [() => flat(render(corpus)), corpus.length],
    // A small document of prose, and one that is mostly raw HTML (which rundown v2 escapes).
    "prose-2k": [() => flat(render(prose)), prose.length],
    "html-2k": [() => flat(render(html)), html.length],
    // One answer of a chat assistant, rendered whole.
    "chat-32k": [() => flat(render(chat32)), chat32.length],
    // The answer arriving in pieces of 4 characters (about a token), the output read after each.
    "stream-chat-8k/4": stream(chat8, 4),
  };
  if (engine.stream) {
    workloads["stream-chat-32k/4"] = stream(chat32, 4);
    workloads["stream-readme/16"] = stream(readme, 16);
  }
  if (engine.directives) {
    const d = withDirectives(chat32);
    workloads["chat-32k-directives"] = [() => flat(render(d)), d.length];
    workloads["stream-chat-directives/4"] = stream(d, 4);
  }
  // Scaling: the corpus twice, four times and eight times over must cost in proportion.
  if (env.PERF_SCALE)
    for (const k of [2, 4, 8]) {
      const big = Array(k).fill(corpus).join("\n\n");
      workloads[`corpus-x${k}`] = [() => flat(render(big)), big.length];
    }

  if (loop) {
    const fn = workloads[loop]![0];
    const end = now() + sampleMs;
    while (now() < end) sink += fn();
    return;
  }
  const out: Record<string, Stat> = {};
  for (const [name, [fn, chars]] of Object.entries(workloads))
    if (!only || only.has(name)) out[name] = await measure(fn, chars);
  console.log(`PERF ${JSON.stringify(out)} ${sink > 0 ? "" : "!"}`);
}

/**
 * The first calls in a fresh process: what a page load or a cold server request pays, and how
 * long the engine takes to get fast (the time of the first call, the first 10, 100 and 300).
 */
export function cold(engine: Engine, t0: number): void {
  const loaded = now();
  const text = chat(8 * 1024);
  const times: number[] = [];
  let n = 0;
  for (let i = 0; i < 300; i++) {
    const t = now();
    n += flat(engine.render(text));
    times.push(now() - t);
  }
  const sum = (k: number) => times.slice(0, k).reduce((x, y) => x + y, 0);
  console.log(
    `PERF ${JSON.stringify({ load: loaded - t0, first: times[0], first10: sum(10), first100: sum(100), first300: sum(300), ok: n > 0 })}`,
  );
}
