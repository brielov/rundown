import { PATHOLOGICAL } from "../bench/pathological.ts";
// Differential check of the v2 core against v1 on generated documents. This file is a
// yardstick: implementers run it, they don't edit it.
//
//   bun scripts/v2-oracle.ts [--count N] [--seed N] [--size N] [--fail N] [--no-gfm] [--full]
//
// A document is compared only when v1 sees nothing outside v2's current scope in it (raw
// HTML, directives, and with --no-gfm any GFM construct). Also reports throws and timing.
import type { Node } from "../src/ast.ts";
import { parse as v1parse, toHtml } from "../src/index.ts";
import { generate } from "../test/fuzz/generate.ts";
import { readExamples, specFiles } from "../test/harness/examples.ts";
import { normalizeHtml } from "../test/harness/normalize.ts";

const args = process.argv.slice(2);
const opt = (name: string, d: number) =>
  args.includes(name) ? Number(args[args.indexOf(name) + 1]) : d;
const count = opt("--count", 3000);
const seed0 = opt("--seed", 1);
const size = opt("--size", 400);
const failLimit = opt("--fail", 3);
const gfm = !args.includes("--no-gfm");

const root = new URL("..", import.meta.url).pathname.replace(/\/$/, "");
const { render } = (await import("../src/v2/index.ts")) as { render: (src: string) => string };
const samples = specFiles(root).flatMap((f) => readExamples(f.path, f.name).map((e) => e.markdown));

const OUT_OF_SCOPE = new Set([
  "htmlBlock",
  "htmlInline",
  "textDirective",
  "leafDirective",
  "containerDirective",
  "footnoteDefinition",
  "footnoteReference",
  "emoji",
]);
const GFM = new Set(["table", "delete"]);
function inScope(tree: Node): boolean {
  const stack: Node[] = [tree];
  while (stack.length > 0) {
    const n = stack.pop()!;
    if (OUT_OF_SCOPE.has(n.type) || (!gfm && GFM.has(n.type))) return false;
    if (!gfm && n.type === "listItem" && n.checked !== null) return false;
    if (!gfm && n.type === "link" && n.kind === "literal") return false;
    if ("children" in n) for (const c of n.children as Node[]) stack.push(c);
  }
  return true;
}
// The same rule as the v2 design: these schemes lose their URL.
const allowUrl = (url: string) => {
  const u = url.replace(/^[\x00-\x20]+/, "").replace(/[\t\n\r]/g, "");
  return (
    !/^(javascript|vbscript|file):/i.test(u) &&
    (!/^data:/i.test(u) || /^data:image\/(png|gif|jpeg|webp)[;,]/i.test(u))
  );
};

const full = args.includes("--full");
const show = (label: string, text: string) =>
  `${label}: ${full || text.length <= 300 ? JSON.stringify(text) : `${JSON.stringify(text.slice(0, 300))}… (${text.length} chars, --full shows all)`}`;
/** The outputs around their first difference. */
function diff(a: string, b: string): string {
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  const from = Math.max(0, i - 60);
  return `first difference at ${i}:\n  v1: ${JSON.stringify(a.slice(from, i + 100))}\n  v2: ${JSON.stringify(b.slice(from, i + 100))}`;
}
let compared = 0,
  skipped = 0,
  mismatched = 0,
  thrown = 0,
  printed = 0;
for (let i = 0; i < count; i++) {
  const src = generate(seed0 + i, samples, size);
  const tree = v1parse(src, gfm ? { alerts: false } : { gfm: false, alerts: false }).tree;
  let actual: string;
  try {
    actual = render(src);
  } catch (err) {
    thrown++;
    if (printed++ < failLimit)
      console.log(
        `--- THROW seed ${seed0 + i}: ${(err as Error).message}\n${JSON.stringify(src.slice(0, 300))}`,
      );
    continue;
  }
  if (!inScope(tree)) {
    skipped++;
    continue;
  }
  compared++;
  const expected = toHtml(tree, { allowUrl });
  if (normalizeHtml(actual) !== normalizeHtml(expected)) {
    mismatched++;
    if (printed++ < failLimit)
      console.log(
        `--- MISMATCH seed ${seed0 + i} (rerun: --seed ${seed0 + i} --count 1 --size ${size}${gfm ? "" : " --no-gfm"}${full ? "" : " --full"})\n${show("markdown", src)}\n${diff(normalizeHtml(expected), normalizeHtml(actual))}`,
      );
  }
}
console.log(
  `ORACLE compared ${compared}, mismatched ${mismatched}, thrown ${thrown}, skipped ${skipped} (out of scope)`,
);

// Pathological shapes: must not throw, and doubling the input may at most ~3.5x the time.
let slow = 0;
for (const [name, gen] of Object.entries(PATHOLOGICAL)) {
  const time = (n: number) => {
    const s = gen(n);
    let best = Infinity;
    for (let k = 0; k < 3; k++) {
      const t = performance.now();
      render(s);
      best = Math.min(best, performance.now() - t);
    }
    return best;
  };
  try {
    time(5_000);
    const a = time(20_000);
    const b = time(40_000);
    if (b > Math.max(a * 3.5, 8)) {
      slow++;
      console.log(`--- NOT LINEAR ${name}: ${a.toFixed(1)} ms -> ${b.toFixed(1)} ms`);
    }
  } catch (err) {
    slow++;
    console.log(`--- THROW on pathological "${name}": ${(err as Error).message.slice(0, 100)}`);
  }
}
console.log(
  `PATHOLOGICAL ${Object.keys(PATHOLOGICAL).length - slow}/${Object.keys(PATHOLOGICAL).length} linear and safe`,
);
