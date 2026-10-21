// Line-level self time of the hottest functions in a .cpuprofile (V8 positionTicks).
// Usage: bun bench/profile/lines.ts <file.cpuprofile> <bundle.mjs|source.ts> [functions] [N]
// With a source file (Bun profiles), only frames from that file count.
const [file, bundle, fns, n] = process.argv.slice(2);
const p = JSON.parse(await Bun.file(file!).text());
const src = (await Bun.file(bundle!).text()).split("\n");
const want = fns ? new Set(fns.split(",")) : null;
const total = p.samples.length;
const lines = new Map<number, number>();
for (const node of p.nodes) {
  if (want && !want.has(node.callFrame.functionName)) continue;
  if (!String(node.callFrame.url).endsWith(bundle!.replace(/^\.?\//, ""))) continue;
  for (const t of node.positionTicks ?? []) lines.set(t.line, (lines.get(t.line) ?? 0) + t.ticks);
}
for (const [line, ticks] of [...lines].sort((a, b) => b[1] - a[1]).slice(0, Number(n ?? 30))) {
  console.log(
    `${((100 * ticks) / total).toFixed(1).padStart(5)}%  ${String(line).padStart(6)}  ${(src[line - 1] ?? "").trim().slice(0, 100)}`,
  );
}
