// Runs the browser build in a real browser and compares it with the server build, byte for
// byte. This file is a yardstick: implementers run it, they don't edit it.
//
//   bun scripts/v2-dom.ts                    all documents
//   bun scripts/v2-dom.ts --fail 10          print at most 10 differences per line (default 5)
//   bun scripts/v2-dom.ts --seed 7 --count 20000   the random documents
//   V2_BROWSER=/path/to/chrome bun scripts/v2-dom.ts
//
// Why: the browser build decodes character references with the DOM (src/v2/entities.dom.ts),
// which cannot run in Bun, and it runs on another JavaScript engine than every other
// yardstick. Here the bundles that bench/v2/size.ts measures (minified ESM, the entity table
// swapped for the DOM decoder) run in headless Chromium:
//
//   core   render() of the core alone
//   all    render() with autolink, stream and directives loaded, and the same documents written
//          to a stream five characters at a time
//
// What each must print is what the server build prints for the same document in Bun.
// Exit code: 0 all same, 1 a difference, 2 no browser found.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

import { ENTITY_NAMES } from "../src/util/entity-table.ts";
import { readExamples } from "../test/harness/examples.ts";

const root = new URL("..", import.meta.url).pathname;
const args = process.argv.slice(2);
const opt = (name: string, fallback: number) =>
  args.includes(name) ? Number(args[args.indexOf(name) + 1]) : fallback;
const failLimit = opt("--fail", 5);
const count = opt("--count", 20000);
let seed = opt("--seed", 1);

function findBrowser(): string | undefined {
  const cache = join(homedir(), ".cache/ms-playwright");
  const found: string[] = [];
  if (existsSync(cache))
    for (const d of readdirSync(cache).sort().reverse()) {
      found.push(join(cache, d, "chrome-headless-shell-linux64/chrome-headless-shell"));
      found.push(join(cache, d, "chrome-linux64/chrome"), join(cache, d, "chrome-linux/chrome"));
    }
  return [
    process.env.V2_BROWSER,
    ...found,
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/google-chrome",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  ].find((p): p is string => !!p && existsSync(p));
}
const browser = findBrowser();
if (!browser) {
  console.log("DOM skipped: no Chromium found (set V2_BROWSER to a Chrome or Chromium binary)");
  process.exit(2);
}

// ---- documents ----

const rnd = (n: number) => {
  seed = (seed * 1103515245 + 12345) & 0x7fffffff;
  return (seed >>> 8) % n;
};
const pick = <T>(xs: T[]) => xs[rnd(xs.length)]!;

const names = ENTITY_NAMES.split(",");
const docs: string[] = [];

for (const e of readExamples(`${root}test/vendor/spec.txt`, "spec.txt")) docs.push(e.markdown);
const corpus = `${root}bench/corpus/`;
for (const f of readdirSync(corpus).sort())
  if (f.endsWith(".md") && f !== "SOURCES.md") docs.push(readFileSync(corpus + f, "utf8"));

// Every name, where a reference can stand: text, a destination, a title, an info string, a label.
for (const n of names) {
  docs.push(`&${n}; a&${n};b &${n} &${n};;`);
  docs.push(
    `[t](/u?&${n}; "&${n};")\n\n\`&${n};\`\n\n\`\`\`&${n};\nx\n\`\`\`\n\n[&${n};]: /d\n\n[&${n};]`,
  );
}
// Names that are not in the table: one character more or less, another case, a name cut short.
for (const n of names) {
  const not = new Set([`${n}x`, `${n}1`, n.slice(0, -1), n.toLowerCase(), n.toUpperCase()]);
  docs.push([...not].map((x) => `&${x}; &${x}`).join(" "));
}
// Numeric references: the low code points one by one, then the edges of what is valid.
const edges = [
  0xd7ff, 0xd800, 0xdbff, 0xdc00, 0xdfff, 0xe000, 0xfdd0, 0xfffd, 0xfffe, 0xffff, 0x10000, 0x1f600,
  0x1fffe, 0x10ffff, 0x110000, 0xffffff, 1234567, 9999999,
];
for (const cp of [...Array(0x300).keys(), ...edges]) {
  const hex = cp.toString(16);
  docs.push(
    `&#${cp}; &#x${hex}; &#X${hex.toUpperCase()}; &#0${cp}; &#x0${hex}; [t](/u&#${cp}; "&#x${hex};")`,
  );
}
docs.push(
  "&#; &#x; &#12345678; &#x1234567; &#xg; &#-1; &# 1; &#1 &#x1 &amp &amp;amp; \\&amp; &\\amp;",
);

// Random documents. Different engines know different Unicode versions, so the pieces lean on
// what depends on Unicode: punctuation and space around emphasis, case folding of labels.
const UNI = [
  "é",
  "ß",
  "ẞ",
  "İ",
  "ı",
  "\u212a",
  "Σ",
  "ς",
  "σ",
  "ǅ",
  "ﬃ",
  "\u0345",
  "\u1e9e",
  "\u2028",
  "\u00a0",
  "\u3000",
  "\u200b",
  "\ufeff",
  "\u2014",
  "\u00ab",
  "\u00bb",
  "\u201c",
  "€",
  "\u20bf",
  "\u2e3a",
  "\u{1f600}",
  "\ud83d",
  "\ude00",
  "\ufffd",
  "\u0301",
  "日本",
  "\u{10ffff}",
  "\u1f88",
  "\u{1e900}",
  "\u{16e40}",
  "\u{10d50}",
  "\u1c89",
  "\ua7cb",
  "\u2e5d",
  "\u{1fae8}",
  "\u061c",
];
const TEXT = [
  "a",
  "b",
  " ",
  "  ",
  "*",
  "**",
  "_",
  "__",
  "~~",
  "`",
  "``",
  "[",
  "]",
  "(",
  ")",
  "<",
  ">",
  "!",
  "\\",
  "&",
  ";",
  "#",
  ":",
  "|",
  '"',
  "'",
  "\t",
  "&amp;",
  "&lt;",
  "&#59;",
  "&#x3b;",
  "&semi;",
  "&notit;",
  "&copy;",
  "&nope;",
  "&#128;",
  "&#150;",
  "&#0;",
  "&ngE;",
  "&nbsp;",
  "&AMP;",
  "http://a.b/c",
  "www.a.b",
  "a@b.c",
  "[t]",
  "[t][T]",
  "![i](/u)",
  "<http://x/é>",
  "[x] ",
];
const URLS = [
  "/u",
  "/a b",
  "/é",
  "/\u{1f600}",
  "/\ud83d",
  "/%20%zz",
  "/a'b",
  "/<>",
  "javascript:x",
  "JaVaScRiPt:x",
  "data:image/png;x",
  "data:text/html,x",
  " vbscript:x",
  "file:x",
  "/&amp;&x;",
];
const LINE = [
  "",
  "",
  "# ",
  "## ",
  "> ",
  "- ",
  "* ",
  "1. ",
  "2) ",
  "    ",
  "  ",
  "```",
  "~~~",
  "---",
  "***",
  "===",
  "| a | b |",
  "|---|:-:|",
  "| c | d |",
  "- [x] ",
  "- [ ] ",
  "[t]: /u",
  '[T]: <u> "t"',
  ":a",
  "::a[l]{k=v}",
  ":::a",
  ":::",
  ":pic{src=/x}",
  ":jl[t]{href=/é}",
  "::dec",
  ":zz[l]",
  "\t",
];
const piece = (): string => {
  const k = rnd(10);
  if (k < 5) return pick(TEXT);
  if (k < 7) return pick(UNI);
  if (k < 8) return `&${pick(names)}${pick([";", ";", ";", "", "x;"])}`;
  if (k < 9) return `[${pick(UNI)}${pick(TEXT)}](<${pick(URLS)}>)`;
  return `[${pick(UNI)}]: /u\n\n[${pick(UNI)}]`;
};
const line = (): string => {
  let s = pick(LINE);
  if (rnd(4) === 0) s += pick(LINE);
  for (let n = rnd(7); n > 0; n--) s += piece();
  return s;
};
for (let i = 0; i < count; i++)
  docs.push(Array.from({ length: 1 + rnd(7) }, line).join("\n") + (rnd(2) ? "\n" : ""));

// ---- bundles ----

const dir = await mkdtemp(join(tmpdir(), "rundown-dom-"));
const src = (f: string) => JSON.stringify(`${root}src/v2/${f}`);
const CORE = `export { render } from ${src("index.ts")};\n`;
const ALL = `${CORE}export { stream } from ${src("stream.ts")};\nexport { directive } from ${src("directives.ts")};\nimport ${src("autolink.ts")};\n`;
// The same handlers on both sides.
const HANDLERS = `export function register(directive) {
  directive("a", (attrs, label, kind) => ["d" + kind + "-a", { ...attrs }]);
  directive("pic", (attrs) => ["img", { src: attrs.src ?? "", alt: "" }, true]);
  directive("jl", (attrs) => ["a", { href: attrs.href ?? "" }]);
  directive("dec", () => undefined);
  directive("*", (attrs, label, kind, name) => ["x" + kind + "-" + name]);
}
`;
// Resolves the v2 entity table to the DOM decoder, as bench/v2/size.ts does.
const domEntities = {
  name: "dom-entities",
  setup(build: { onResolve: (...a: any[]) => void }) {
    build.onResolve({ filter: /entities\.ts$/ }, (a: { importer: string }) =>
      a.importer.includes("/src/v2/") ? { path: `${root}src/v2/entities.dom.ts` } : undefined,
    );
  },
};
async function bundle(name: string, source: string, forBrowser: boolean): Promise<string> {
  const entry = join(dir, `${name}.entry.ts`);
  await Bun.write(entry, source);
  const build = await Bun.build({
    entrypoints: [entry],
    minify: forBrowser,
    target: forBrowser ? "browser" : "bun",
    format: "esm",
    plugins: (forBrowser ? [domEntities] : []) as never[],
  });
  if (!build.success) throw new Error(build.logs.map((l) => l.message).join("; "));
  const out = join(dir, `${name}.js`);
  await Bun.write(out, await build.outputs[0]!.text());
  return out;
}

type Line = { wrong: number; thrown: number; first: [string, string, string][] };
let failed = false;
try {
  await Bun.write(join(dir, "handlers.js"), HANDLERS);
  const [, , serverA, serverB] = await Promise.all([
    bundle("a", CORE, true),
    bundle("b", ALL, true),
    bundle("server-a", CORE, false),
    bundle("server-b", ALL, false),
  ]);

  // What the server build prints. Each bundle is its own copy of the parser, so the
  // extensions of one do not reach the other.
  const A = await import(serverA);
  const B = await import(serverB);
  (await import(join(dir, "handlers.js"))).register(B.directive);
  const wantA = docs.map((d) => A.render(d));
  const wantB = docs.map((d) => B.render(d));
  await Bun.write(
    join(dir, "cases.js"),
    `export const docs = ${JSON.stringify(docs)};\nexport const wantA = ${JSON.stringify(wantA)};\nexport const wantB = ${JSON.stringify(wantB)};\n`,
  );
  await Bun.write(
    join(dir, "driver.js"),
    `import * as A from "/a.js";
import * as B from "/b.js";
import { register } from "/handlers.js";
import { docs, wantA, wantB } from "/cases.js";
register(B.directive);
const run = (make, want) => {
  const r = { wrong: 0, thrown: 0, first: [] };
  for (let i = 0; i < docs.length; i++) {
    let got;
    try { got = make(docs[i]); } catch (e) { r.thrown++; got = "THROWN " + e; }
    if (got !== want[i]) { r.wrong++; if (r.first.length < ${failLimit}) r.first.push([docs[i], got, want[i]]); }
  }
  return r;
};
const result = {
  core: run(A.render, wantA),
  all: run(B.render, wantB),
  stream: run((d) => {
    const s = B.stream();
    for (let p = 0; p < d.length; p += 5) s.write(d.slice(p, p + 5));
    return s.blocks.join("");
  }, wantB),
  agent: navigator.userAgent,
};
let bin = "";
for (const x of new TextEncoder().encode(JSON.stringify(result))) bin += String.fromCharCode(x);
document.body.textContent = "RESULT:" + btoa(bin) + ":END";
`,
  );
  const page = `<!doctype html><meta charset="utf-8"><title>rundown</title><body><script>onerror = (m) => { document.title = "ERROR " + m; };</script><script type="module" src="/driver.js"></script>`;

  const server = Bun.serve({
    port: 0,
    hostname: "127.0.0.1",
    fetch(req) {
      const path = new URL(req.url).pathname;
      if (path === "/")
        return new Response(page, { headers: { "content-type": "text/html; charset=utf-8" } });
      if (!/^\/(a|b|handlers|cases|driver)\.js$/.test(path))
        return new Response("", { status: 404 });
      return new Response(Bun.file(join(dir, path)), {
        headers: { "content-type": "text/javascript; charset=utf-8" },
      });
    },
  });
  let stdout = "";
  let stderr = "";
  try {
    const proc = Bun.spawn(
      [
        browser,
        "--headless",
        "--no-sandbox",
        "--disable-gpu",
        "--disable-extensions",
        "--no-first-run",
        `--user-data-dir=${join(dir, "profile")}`,
        "--dump-dom",
        `http://127.0.0.1:${server.port}/`,
      ],
      { stdout: "pipe", stderr: "pipe" },
    );
    [stdout, stderr] = await Promise.all([
      new Response(proc.stdout).text(),
      new Response(proc.stderr).text(),
    ]);
    await proc.exited;
  } finally {
    await server.stop(true);
  }

  const m = /RESULT:([A-Za-z0-9+/=]*):END/.exec(stdout);
  if (!m) {
    console.log(`DOM no result from ${browser}`);
    console.log((/<title>[^<]*<\/title>/.exec(stdout) ?? [stdout.slice(0, 400)])[0]);
    console.log(stderr.split("\n").slice(0, 8).join("\n"));
    failed = true;
  } else {
    const result = JSON.parse(
      new TextDecoder().decode(Uint8Array.from(atob(m[1]!), (c) => c.charCodeAt(0))),
    ) as { core: Line; all: Line; stream: Line; agent: string };
    const show = (label: string, r: Line) => {
      console.log(`DOM ${label}: documents ${docs.length}, wrong ${r.wrong}, thrown ${r.thrown}`);
      for (const [doc, got, want] of r.first)
        console.log(
          `--- ${label}\n  document ${JSON.stringify(doc)}\n  browser  ${JSON.stringify(got)}\n  server   ${JSON.stringify(want)}`,
        );
      if (r.wrong || r.thrown) failed = true;
    };
    show("core", result.core);
    show("all extensions", result.all);
    show("all extensions, streamed", result.stream);
    console.log(`(${/Chrome\/[\d.]+/.exec(result.agent)?.[0] ?? result.agent}, ${browser})`);
  }
} finally {
  await rm(dir, { recursive: true, force: true });
}
process.exit(failed ? 1 : 0);
