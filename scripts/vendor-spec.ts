// Vendors the GFM spec files from github/cmark-gfm at a pinned commit.
// Usage: bun scripts/vendor-spec.ts
const SHA = "27d942c8b0a62d192f616e5bf3578f4b6a89e180";
const FILES = ["test/spec.txt", "test/extensions.txt", "test/normalize.py"];

for (const file of FILES) {
  const url = `https://raw.githubusercontent.com/github/cmark-gfm/${SHA}/${file}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  const out = `test/vendor/${file.slice("test/".length)}`;
  await Bun.write(out, await res.text());
  console.log(`${out} <- ${url}`);
}
await Bun.write(
  "test/vendor/README.md",
  `Vendored from https://github.com/github/cmark-gfm at commit \`${SHA}\`.\n` +
    "Licensed under the cmark-gfm license (BSD-2-Clause / CC-BY-SA 4.0 for the spec text).\n" +
    "Regenerate with `bun scripts/vendor-spec.ts`.\n",
);
