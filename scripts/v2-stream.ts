// Checks src/v2/stream.ts against `render`. This file is a yardstick: implementers run it,
// they don't edit it.
//
//   bun scripts/v2-stream.ts [--count N] [--seed N] [--size N] [--fail N] [--autolink]
//
// A generated document is fed to a stream in random pieces. After every piece:
//   1. the stream's blocks, joined, must be exactly `render` of the text fed so far (a text
//      that ends in a lone "\r" is compared without it: it may be half of a "\r\n");
//   2. every block before the index `write` returned must be the very block it was before.
// Then REFS: documents made of lines that define and use link references (before, after and
// inside every kind of block), fed in random pieces, and a few fixed shapes fed at every
// piece size; the same check 1. A definition that arrives late, or in pieces, must change
// every block that uses it, final or not.
// Then timing: the corpus streamed in pieces of 4, 32 and 256 characters, and documents of
// doubling length to show that the cost of a piece does not grow with the document.
import { writeSync } from "node:fs";
import { readdirSync, readFileSync } from "node:fs";

import { generate } from "../test/fuzz/generate.ts";
import { readExamples, specFiles } from "../test/harness/examples.ts";

const say = (line: string) => void writeSync(1, `${line}\n`);
const args = process.argv.slice(2);
const opt = (name: string, d: number) =>
  args.includes(name) ? Number(args[args.indexOf(name) + 1]) : d;
const count = opt("--count", 1500);
const seed0 = opt("--seed", 1);
const size = opt("--size", 200);
const failLimit = opt("--fail", 3);

const root = new URL("..", import.meta.url).pathname.replace(/\/$/, "");
// V2_TREE: another copy of src/v2 (with a trailing slash), to try the yardstick itself.
const v2 = process.env.V2_TREE ?? "../src/v2/";
const { render } = (await import(`${v2}index.ts`)) as { render: (src: string) => string };
const { stream } = (await import(`${v2}stream.ts`)) as {
  stream: () => { blocks: string[]; write(chunk: string): number };
};
if (args.includes("--autolink")) await import(`${v2}autolink.ts`);
const samples = specFiles(root).flatMap((f) => readExamples(f.path, f.name).map((e) => e.markdown));

// A small seeded generator (mulberry32), so a failure can be replayed from its seed.
function random(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** Pieces of 1 to 12 characters mostly, sometimes up to 80, sometimes whole lines. */
function pieces(src: string, rnd: () => number): string[] {
  const out: string[] = [];
  for (let i = 0; i < src.length;) {
    const r = rnd();
    let n = r < 0.75 ? 1 + Math.floor(rnd() * 12) : 1 + Math.floor(rnd() * 80);
    if (r > 0.95) {
      const nl = src.indexOf("\n", i);
      n = (nl < 0 ? src.length : nl + 1) - i;
    }
    out.push(src.slice(i, i + n));
    i += n;
  }
  return out;
}
function diff(a: string, b: string): string {
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  const from = Math.max(0, i - 60);
  return `first difference at ${i}:\n  render: ${JSON.stringify(a.slice(from, i + 100))}\n  stream: ${JSON.stringify(b.slice(from, i + 100))}`;
}

let docs = 0,
  writes = 0,
  wrong = 0,
  unstable = 0,
  thrown = 0,
  printed = 0;
for (let i = 0; i < count; i++) {
  const seed = seed0 + i;
  const src = generate(seed, samples, size);
  const rnd = random(seed);
  docs++;
  let fed = "";
  let before: string[] = [];
  try {
    const s = stream();
    for (const piece of pieces(src, rnd)) {
      const from = s.write(piece);
      fed += piece;
      writes++;
      const expected = render(fed.endsWith("\r") ? fed.slice(0, -1) : fed);
      const actual = s.blocks.join("");
      if (actual !== expected) {
        wrong++;
        if (printed++ < failLimit)
          say(
            `--- WRONG seed ${seed} after ${fed.length} of ${src.length} characters (last piece ${JSON.stringify(piece)})\nfed: ${JSON.stringify(fed.length > 600 ? `…${fed.slice(-600)}` : fed)}\n${diff(expected, actual)}`,
          );
        break;
      }
      let moved = -1;
      for (let j = 0; j < from && moved < 0; j++) if (s.blocks[j] !== before[j]) moved = j;
      if (moved >= 0 || from > before.length) {
        unstable++;
        if (printed++ < failLimit)
          say(
            `--- UNSTABLE seed ${seed} after ${fed.length} characters: write returned ${from} but block ${moved < 0 ? `count was ${before.length}` : `${moved} changed`}\nfed: ${JSON.stringify(fed.length > 600 ? `…${fed.slice(-600)}` : fed)}`,
          );
        break;
      }
      before = s.blocks.slice();
    }
  } catch (err) {
    thrown++;
    if (printed++ < failLimit)
      say(`--- THROW seed ${seed} after ${fed.length} characters: ${(err as Error).stack}`);
  }
  if (i % 64 === 0 && process.memoryUsage.rss() > 1536 * 1024 * 1024) {
    say(`--- ABORT: memory passed 1536 MB at seed ${seed}`);
    process.exit(2);
  }
}
say(
  `STREAM documents ${docs}, writes ${writes}, wrong ${wrong}, unstable ${unstable}, thrown ${thrown}`,
);

// References. The pool mixes uses and definitions with the blocks a reference can stand in or
// after; the shapes are those where a block's last line is a blank line of its own.
const REF_POOL = [
  "# Title [a]",
  "text with [a] and [b][] and [c][a] and ![i][b]",
  "[a]: /first",
  "[b]: /second 'T'",
  "[a]: /dup",
  "[c]: <",
  "[d]:",
  "- item [a]",
  "- [ ] task [b]",
  "  more [c]",
  "> quote [a]",
  "> [b]: /inq",
  "> ```",
  ">",
  "| h [a] | x |",
  "|---|---|",
  "| c [b] | `d` |",
  "```",
  "  ```",
  "   ~~~",
  "  code [a]",
  "[a]: /incode",
  "    [b]: /indented",
  "",
  "",
  "*em [a]* **st** `co`",
  "1. one [zz]",
  "   [zz]: /late",
  "Setext [b]",
  "===",
  "---",
  "[E]",
  "[e]: /e",
  "\\[a]",
  "[a][",
  '[foo]: /f "t"',
  "[Foo]",
  "  [g]: /g  ",
  "[g] [g][] [G]",
];
const REF_SHAPES = [
  "- a [r]\n  ```\n  code\n\n[r]: /u\n",
  "- a [r]\n  ```\n  code\n\n\n[r]: /u\nmore\n",
  "- |a|\n[r]\n   ```\n   [r]: /u\n\n[r]: /u\ntail",
  "> a [r]\n> ```\n> code\n>\n\n[r]: /u\n\ntail\n",
  "1. a [r]\n   ~~~\n   code\n\n\n\n[r]: /u\n\n[r]\n",
  "- a [r]\n\n      code\n\n\n[r]: /u\n\nx\n",
  "[zz]\n\n1. one [zz]\n\n[zz]: /late\n\n[zz]: /later\n",
];
let refDocs = 0,
  refWrites = 0,
  refWrong = 0;
/** Feeds `src` in the given pieces; false at the first piece after which the blocks are not the render. */
function follows(src: string, parts: string[]): boolean {
  const s = stream();
  let fed = "";
  for (const piece of parts) {
    s.write(piece);
    fed += piece;
    refWrites++;
    const expected = render(fed.endsWith("\r") ? fed.slice(0, -1) : fed);
    if (s.blocks.join("") !== expected) {
      refWrong++;
      if (printed++ < failLimit)
        say(
          `--- REFS WRONG after ${fed.length} of ${src.length} characters (last piece ${JSON.stringify(piece)})\nfed: ${JSON.stringify(fed)}\n${diff(expected, s.blocks.join(""))}`,
        );
      return false;
    }
  }
  return true;
}
for (const src of REF_SHAPES) {
  refDocs++;
  for (let n = 1; n <= src.length; n++) {
    const parts: string[] = [];
    for (let i = 0; i < src.length; i += n) parts.push(src.slice(i, i + n));
    if (!follows(src, parts)) break;
  }
}
for (let i = 0; i < count * 4; i++) {
  const rnd = random(seed0 + i + 0x5eed);
  let src = "";
  for (let n = 2 + Math.floor(rnd() * 9); n > 0; n--)
    src +=
      REF_POOL[Math.floor(rnd() * REF_POOL.length)]! +
      ["\n", "\n", "\n", "\n\n", "\r\n"][Math.floor(rnd() * 5)]!;
  if (rnd() < 0.3) src = src.trimEnd();
  refDocs++;
  follows(src, pieces(src, rnd));
}
say(`REFS documents ${refDocs}, writes ${refWrites}, wrong ${refWrong}`);

// Timing. The corpus in fixed pieces: total time, time per piece, and how much of the work
// a consumer may skip (the share of blocks before the returned index).
const dir = `${root}/bench/corpus/`;
const corpus = readdirSync(dir)
  .filter((f) => f.endsWith(".md") && f !== "SOURCES.md")
  .sort()
  .map((f) => readFileSync(dir + f, "utf8"))
  .join("\n\n");
function feed(src: string, n: number): number {
  const s = stream();
  const t = performance.now();
  for (let i = 0; i < src.length; i += n) s.write(src.slice(i, i + n));
  return performance.now() - t;
}
const flat = (html: string) => html.charCodeAt(html.length - 1);
let once = Infinity;
for (let i = 0; i < 12; i++) {
  const t = performance.now();
  flat(render(corpus));
  once = Math.min(once, performance.now() - t);
}
say(
  `TIMING corpus ${corpus.length.toLocaleString("en-US")} characters, one render ${once.toFixed(1)} ms`,
);
for (const n of [256, 32, 4]) {
  let best = Infinity;
  for (let i = 0; i < 3; i++) best = Math.min(best, feed(corpus, n));
  const w = Math.ceil(corpus.length / n);
  say(
    `  pieces of ${String(n).padStart(3)}: ${best.toFixed(0).padStart(6)} ms, ${((best * 1000) / w).toFixed(2).padStart(6)} µs a piece, ${(best / once).toFixed(1)}x one render`,
  );
}
// The cost of a piece must not depend on how much was streamed before: doubling the document
// must about double the time. A stream that keeps or rescans what is finished fails here.
const para = "A paragraph with *emphasis*, `code` and a [link](https://example.com/a) in it.\n\n";
const SHAPES: Record<string, (n: number) => string> = {
  "many paragraphs": (n) => para.repeat(n),
  "many list items in many lists": (n) => "- one\n- two\n\ntext\n\n".repeat(n),
  "many fenced blocks": (n) => "```js\nconst a = 1;\n```\n\n".repeat(n),
  "paragraphs with unresolved references": (n) => "See [a] and [b][c].\n\n".repeat(n),
  "references defined at the end": (n) => `${"See [a].\n\n".repeat(n)}[a]: /url\n`,
  "many tables": (n) => "| a | b |\n|---|---|\n| 1 | 2 |\n\n".repeat(n),
};
let slow = 0;
for (const [name, make] of Object.entries(SHAPES)) {
  const times: number[] = [];
  let bad = "";
  for (let n = 250; n <= 4000 && !bad; n *= 2) {
    const src = make(n);
    let best = Infinity;
    for (let i = 0; i < 3; i++) best = Math.min(best, feed(src, 16));
    times.push(best);
    const k = times.length;
    if (best > 3000) bad = `${best.toFixed(0)} ms at n=${n}`;
    else if (k >= 2 && best > 20 && best > 2.8 * times[k - 2]!)
      bad = `${times[k - 2]!.toFixed(1)} ms then ${best.toFixed(1)} ms at n=${n}`;
  }
  if (bad) {
    slow++;
    say(`--- NOT LINEAR ${name}: ${bad}`);
  }
}
say(
  `SCALING ${Object.keys(SHAPES).length - slow}/${Object.keys(SHAPES).length} shapes linear in the document length`,
);
// For information: one long open block is parsed again with every piece (by design).
for (const [name, src] of [
  [
    "a 2,000-line fenced block",
    `\`\`\`js\n${"const answer = compute(input, options);\n".repeat(2000)}`,
  ],
  ["a 300-item list", "- an item of the list with some words in it\n".repeat(300)],
] as const) {
  const t = feed(src, 16);
  say(
    `  ${name} (${src.length.toLocaleString("en-US")} characters, one open block) in pieces of 16: ${t.toFixed(0)} ms, ${((t * 1000) / Math.ceil(src.length / 16)).toFixed(0)} µs a piece`,
  );
}
if (wrong || unstable || thrown || refWrong || slow) process.exitCode = 1;
