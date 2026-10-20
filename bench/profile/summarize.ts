// Summarizes a .cpuprofile: self time by function, top N.
// Usage: bun bench/profile/summarize.ts <file.cpuprofile> [N]
const file = process.argv[2]!;
const top = Number(process.argv[3] ?? 25);
const p = JSON.parse(await Bun.file(file).text());
const self = new Map<number, number>();
for (const s of p.samples as number[]) self.set(s, (self.get(s) ?? 0) + 1);
const byName = new Map<string, number>();
for (const n of p.nodes) {
  const c = self.get(n.id) ?? 0;
  const url = String(n.callFrame.url ?? "")
    .split("/")
    .pop();
  const k = `${n.callFrame.functionName || "(anonymous)"} ${url}:${n.callFrame.lineNumber + 1}`;
  byName.set(k, (byName.get(k) ?? 0) + c);
}
const total = p.samples.length;
for (const [k, v] of [...byName].sort((a, b) => b[1] - a[1]).slice(0, top)) {
  console.log(`${((100 * v) / total).toFixed(1).padStart(5)}%  ${k}`);
}
