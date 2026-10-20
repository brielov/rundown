// One-time fetch of the benchmark corpus into bench/corpus/ (committed; run again to refresh).
// Usage: bun scripts/fetch-corpus.ts
const SOURCES: [repo: string, path: string, license: string][] = [
  ["facebook/react", "README.md", "MIT"],
  ["vuejs/core", "README.md", "MIT"],
  ["microsoft/TypeScript", "README.md", "Apache-2.0"],
  ["nodejs/node", "README.md", "MIT"],
  ["nodejs/node", "doc/api/fs.md", "MIT"],
  ["nodejs/node", "doc/api/stream.md", "MIT"],
  ["denoland/deno", "README.md", "MIT"],
  ["oven-sh/bun", "README.md", "MIT"],
  ["rust-lang/rust", "README.md", "MIT/Apache-2.0"],
  ["rust-lang/book", "src/ch04-01-what-is-ownership.md", "MIT/Apache-2.0"],
  ["kubernetes/kubernetes", "README.md", "Apache-2.0"],
  ["microsoft/vscode", "README.md", "MIT"],
  ["sindresorhus/awesome", "readme.md", "CC0-1.0"],
  ["markdown-it/markdown-it", "README.md", "MIT"],
  ["remarkjs/remark", "readme.md", "MIT"],
  ["micromark/micromark", "readme.md", "MIT"],
  ["expressjs/express", "Readme.md", "MIT"],
  ["axios/axios", "README.md", "MIT"],
  ["nvm-sh/nvm", "README.md", "MIT"],
  ["vitejs/vite", "docs/guide/index.md", "MIT"],
  ["prettier/prettier", "CHANGELOG.md", "MIT"],
  ["jlevy/the-art-of-command-line", "README.md", "CC-BY-SA-4.0"],
  [
    "github/docs",
    "content/get-started/writing-on-github/getting-started-with-writing-and-formatting-on-github/basic-writing-and-formatting-syntax.md",
    "CC-BY-4.0",
  ],
  ["tldr-pages/tldr", "CONTRIBUTING.md", "CC-BY-4.0"],
];

const dir = "bench/corpus";
let notes =
  "# Benchmark corpus\n\nFetched by `bun scripts/fetch-corpus.ts`. Each file keeps its project's license.\n\n";
notes += "| File | Source | License | Bytes |\n|---|---|---|---:|\n";
for (const [repo, path, license] of SOURCES) {
  const url = `https://raw.githubusercontent.com/${repo}/HEAD/${path}`;
  const res = await fetch(url);
  if (!res.ok) {
    console.error(`skip ${url}: ${res.status}`);
    continue;
  }
  const text = await res.text();
  const name = `${repo.replace("/", "__")}__${path.replace(/\//g, "_")}`;
  await Bun.write(`${dir}/${name}`, text);
  notes += `| ${name} | https://github.com/${repo}/blob/HEAD/${path} | ${license} | ${text.length} |\n`;
  console.log(`${name}: ${text.length}`);
}
await Bun.write(`${dir}/SOURCES.md`, notes);
