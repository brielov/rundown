// Every pathological generator must scale linearly: doubling the input may at most ~3.5x
// the time (best of 3 runs, after warm-up), with a small absolute floor for noise.
import { expect, test } from "bun:test";

import { PATHOLOGICAL } from "../bench/pathological.ts";
import { parse, toHtml } from "../src/index.ts";

function best(src: string): number {
  let min = Infinity;
  for (let i = 0; i < 3; i++) {
    const t0 = performance.now();
    toHtml(parse(src).tree);
    min = Math.min(min, performance.now() - t0);
  }
  return min;
}

for (const [name, gen] of Object.entries(PATHOLOGICAL)) {
  test(name, () => {
    best(gen(5_000)); // warm up
    const a = best(gen(20_000));
    const b = best(gen(40_000));
    expect(b).toBeLessThan(Math.max(a * 3.5, 8));
  });
}
