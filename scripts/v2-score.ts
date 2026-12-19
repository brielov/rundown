// Scores the v2 core against the spec examples. This file is the yardstick: implementers
// run it, they don't edit it.
//
//   bun scripts/v2-score.ts            summary per group and section
//   bun scripts/v2-score.ts --fail     also print every failing example
//   bun scripts/v2-score.ts --fail 5   print at most 5 failures
//   bun scripts/v2-score.ts --only "Emphasis"   one section (substring match)
//
// Groups:
//   core   CommonMark examples that need no raw HTML: the prototype must pass these.
//   gfm    GFM extension sections (tables, task lists, strikethrough, autolinks): phase 2.
//   html   examples whose v1 tree has raw HTML nodes: they need the rundown/html rule pack.
import type { Node } from "../src/ast.ts";
import { parse as v1parse } from "../src/index.ts";
import { readExamples } from "../test/harness/examples.ts";
import { normalizeHtml } from "../test/harness/normalize.ts";

const root = new URL("..", import.meta.url).pathname.replace(/\/$/, "");
const args = process.argv.slice(2);
const showFail = args.includes("--fail");
const failLimit = Number(args[args.indexOf("--fail") + 1]) || Infinity;
const only = args.includes("--only") ? args[args.indexOf("--only") + 1]!.toLowerCase() : null;

const { render } = (await import("../src/v2/index.ts")) as { render: (src: string) => string };

function hasRawHtml(node: Node): boolean {
  const stack: Node[] = [node];
  while (stack.length > 0) {
    const n = stack.pop()!;
    if (n.type === "htmlBlock" || n.type === "htmlInline") return true;
    if ("children" in n) for (const c of n.children as Node[]) stack.push(c);
    if ("label" in n && Array.isArray(n.label)) for (const c of n.label as Node[]) stack.push(c);
  }
  return false;
}

type Group = "core" | "gfm" | "html";
const totals: Record<Group, { pass: number; total: number }> = {
  core: { pass: 0, total: 0 },
  gfm: { pass: 0, total: 0 },
  html: { pass: 0, total: 0 },
};
const sections = new Map<string, { group: Group; pass: number; total: number }>();
let printed = 0;

for (const e of readExamples(`${root}/test/vendor/spec.txt`, "spec.txt")) {
  if (only !== null && !e.section.toLowerCase().includes(only)) continue;
  const gfm = e.section.includes("(extension)") || e.extensions.length > 0;
  const group: Group = hasRawHtml(v1parse(e.markdown).tree) ? "html" : gfm ? "gfm" : "core";
  let actual: string;
  try {
    actual = render(e.markdown);
  } catch (err) {
    actual = `THROWN: ${(err as Error).stack ?? String(err)}`;
  }
  const pass = normalizeHtml(actual) === normalizeHtml(e.html);
  totals[group].total++;
  const key = `${group}  ${e.section}`;
  let s = sections.get(key);
  if (!s) sections.set(key, (s = { group, pass: 0, total: 0 }));
  s.total++;
  if (pass) {
    totals[group].pass++;
    s.pass++;
  } else if (showFail && group !== "html" && printed < failLimit) {
    printed++;
    console.log(`--- FAIL [${group}] example ${e.number} (${e.section}), spec.txt line ${e.line}`);
    console.log(`markdown: ${JSON.stringify(e.markdown)}`);
    console.log(`expected: ${JSON.stringify(e.html)}`);
    console.log(`actual:   ${JSON.stringify(actual)}`);
  }
}

for (const [key, s] of sections) {
  if (s.pass !== s.total)
    console.log(`${String(s.pass).padStart(3)}/${String(s.total).padEnd(3)} ${key}`);
}
for (const g of ["core", "gfm", "html"] as const) {
  console.log(`${g.toUpperCase().padEnd(5)} ${totals[g].pass}/${totals[g].total}`);
}
