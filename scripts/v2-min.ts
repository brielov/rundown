// Shrinks generated documents on which v1 and v2 disagree to minimal ones, so the cause can
// be read off. A companion of scripts/v2-oracle.ts (same generator, same v1 options, same
// scope); implementers run it, they don't edit it.
//
//   bun scripts/v2-min.ts <size> <seed>… [--no-autolink]
//
// `size` and the seeds are the ones the oracle prints. Each seed gets at most 12 seconds.
import { parse as v1parse, toHtml } from "../src/index.ts";
import { generate } from "../test/fuzz/generate.ts";
import { readExamples, specFiles } from "../test/harness/examples.ts";
import { normalizeHtml } from "../test/harness/normalize.ts";
import { flatStrong } from "./v2-strong.ts";

const args = process.argv.slice(2);
const auto = !args.includes("--no-autolink");
const [size, ...seeds] = args.filter((x) => /^\d+$/.test(x)).map(Number);
const { render } = (await import("../src/v2/index.ts")) as { render: (src: string) => string };
if (auto) await import("../src/v2/autolink.ts");

const root = new URL("..", import.meta.url).pathname.replace(/\/$/, "");
const samples = specFiles(root).flatMap((f) => readExamples(f.path, f.name).map((e) => e.markdown));
const V1 = { alerts: false, gfm: { footnotes: false, autolinks: auto } };
type Tree = { type: string; children?: Tree[] };
const inScope = (n: Tree): boolean =>
  !/directive|footnote|html|emoji/i.test(n.type) && (n.children ?? []).every(inScope);
const v1 = (s: string) => normalizeHtml(toHtml(v1parse(s, V1).tree));
const v2 = (s: string) => normalizeHtml(flatStrong(render(s)));
const differs = (s: string) => inScope(v1parse(s, V1).tree as Tree) && v1(s) !== v2(s);

for (const seed of seeds) {
  let doc = [...generate(seed, samples, size!)];
  if (!differs(doc.join(""))) {
    console.log(`${seed}: v1 and v2 agree`);
    continue;
  }
  // Remove ever smaller pieces for as long as the two still disagree.
  const deadline = Date.now() + 12000;
  for (let n = Math.ceil(doc.length / 2); n >= 1 && Date.now() < deadline;) {
    let cut = false;
    for (let i = 0; i + n <= doc.length && Date.now() < deadline;) {
      const shorter = doc.slice(0, i).concat(doc.slice(i + n));
      if (differs(shorter.join(""))) {
        doc = shorter;
        cut = true;
      } else i += n;
    }
    if (n > 1) n = Math.ceil(n / 2);
    else if (!cut) break;
  }
  const s = doc.join("");
  console.log(
    `${seed}: ${JSON.stringify(s)}\n  v1: ${JSON.stringify(v1(s))}\n  v2: ${JSON.stringify(v2(s))}`,
  );
}
