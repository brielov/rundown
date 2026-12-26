// Scores the v2 core against the spec examples. This file is the yardstick: implementers
// run it, they don't edit it.
//
//   bun scripts/v2-score.ts            summary per group and section
//   bun scripts/v2-score.ts --fail     also print every failing example
//   bun scripts/v2-score.ts --fail 5   print at most 5 failures
//   bun scripts/v2-score.ts --only "Emphasis"   one section (substring match)
//   bun scripts/v2-score.ts --autolink  load src/v2/autolink.ts first (the optional extension)
//
// Groups:
//   core   CommonMark examples that need no raw HTML: the core must pass these.
//   gfm    Tables, task list items and strikethrough: the core must pass these too.
//   auto   The "Autolinks (extension)" section: needs --autolink. With it, the few core
//          examples that say a bare URL or address is not a link are judged against v1
//          with GFM on, because the extension overrides them.
//   html   examples whose v1 tree has raw HTML nodes: they need the rundown/html rule pack.
import type { Node } from "../src/ast.ts";
import { parse as v1parse, toHtml } from "../src/index.ts";
import { readExamples } from "../test/harness/examples.ts";
import { normalizeHtml } from "../test/harness/normalize.ts";
import { flatStrong } from "./v2-strong.ts";

const root = new URL("..", import.meta.url).pathname.replace(/\/$/, "");
const args = process.argv.slice(2);
const showFail = args.includes("--fail");
const failLimit = Number(args[args.indexOf("--fail") + 1]) || Infinity;
const only = args.includes("--only") ? args[args.indexOf("--only") + 1]!.toLowerCase() : null;

const { render } = (await import("../src/v2/index.ts")) as { render: (src: string) => string };
const auto = args.includes("--autolink");
if (auto) await import("../src/v2/autolink.ts");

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

type Group = "core" | "gfm" | "auto" | "html";
const totals: Record<Group, { pass: number; total: number }> = {
  core: { pass: 0, total: 0 },
  gfm: { pass: 0, total: 0 },
  auto: { pass: 0, total: 0 },
  html: { pass: 0, total: 0 },
};
const sections = new Map<string, { group: Group; pass: number; total: number }>();
let printed = 0;
let overridden = 0;
let nested = 0;

for (const e of readExamples(`${root}/test/vendor/spec.txt`, "spec.txt")) {
  if (only !== null && !e.section.toLowerCase().includes(only)) continue;
  const gfm = e.section.includes("(extension)") || e.extensions.length > 0;
  const tree = v1parse(e.markdown).tree;
  const group: Group = hasRawHtml(tree)
    ? "html"
    : e.section.startsWith("Autolinks (extension)")
      ? "auto"
      : gfm
        ? "gfm"
        : "core";
  if (group === "auto" && !auto) continue;
  // With the extension, v1 with GFM on is the reference where it links a literal the core spec leaves alone.
  let expected = e.html;
  if (auto && group === "core") {
    const plain = toHtml(v1parse(e.markdown, { gfm: { autolinks: false } }).tree);
    const linked = toHtml(tree);
    if (plain !== linked) {
      expected = linked;
      overridden++;
    }
  }
  let actual: string;
  try {
    actual = render(e.markdown);
  } catch (err) {
    actual = `THROWN: ${(err as Error).stack ?? String(err)}`;
  }
  // An example that only passes once nested strong is written cmark-gfm's way is counted too.
  const exact = normalizeHtml(actual) === normalizeHtml(expected);
  const pass = exact || normalizeHtml(flatStrong(actual)) === normalizeHtml(expected);
  if (pass && !exact) nested++;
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
    console.log(`expected: ${JSON.stringify(expected)}`);
    console.log(`actual:   ${JSON.stringify(actual)}`);
  }
}

for (const [key, s] of sections) {
  if (s.pass !== s.total)
    console.log(`${String(s.pass).padStart(3)}/${String(s.total).padEnd(3)} ${key}`);
}
for (const g of ["core", "gfm", "auto", "html"] as const) {
  if (g === "auto" && !auto) console.log("AUTO  not run (needs --autolink)");
  else console.log(`${g.toUpperCase().padEnd(5)} ${totals[g].pass}/${totals[g].total}`);
}
if (auto) console.log(`(${overridden} core examples judged against v1 with GFM autolinks)`);
if (nested)
  console.log(
    `(${nested} examples nest <strong> in <strong>, as CommonMark does; the GFM spec text flattens them)`,
  );
