// The block parser skips a blank line that follows a blank line when only list items with
// content are open (`blankIsNoop`). Differential check: trees must match with the skip off.
import { expect, test } from "bun:test";

import { BlockParser } from "../src/block/parser.ts";
import { parse } from "../src/index.ts";

const PIECES = [
  "- a\n",
  "  - b\n",
  "    - c\n",
  "1. d\n",
  "   2) e\n",
  "-\n",
  "*   f\n",
  "\n",
  "\n",
  "\n",
  "   \n",
  "\t\n",
  " \t \n",
  "  g\n",
  "    h\n",
  "      i\n",
  "lazy\n",
  "> q\n",
  "  > q\n",
  "```\n",
  "  ```\n",
  "~~~\n",
  "  <div>\n",
  "<!--\n",
  "-->\n",
  "[^n]: note\n",
  "    note body\n",
  "  ---\n",
  "===\n",
  "| a |\n",
  "|---|\n",
  "[x]: /u\n",
  "  [ ] task\n",
];

function* documents(count: number): Generator<string> {
  let seed = 12345;
  const rand = (n: number) => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed % n;
  };
  for (let i = 0; i < count; i++) {
    let s = "";
    const lines = 2 + rand(14);
    for (let j = 0; j < lines; j++) s += PIECES[rand(PIECES.length)];
    yield s;
  }
}

const tree = (src: string) => JSON.stringify(parse(src));

test("skipping repeated blank lines inside lists changes no tree", () => {
  const proto = BlockParser.prototype as unknown as { onlyItemsOpen: () => boolean };
  const original = proto.onlyItemsOpen;
  const inputs = [...documents(20_000)];
  const fast = inputs.map(tree);
  proto.onlyItemsOpen = () => false;
  try {
    for (let i = 0; i < inputs.length; i++) {
      const slow = tree(inputs[i]!);
      if (slow !== fast[i])
        expect({ src: inputs[i], tree: fast[i] }).toEqual({ src: inputs[i], tree: slow });
    }
  } finally {
    proto.onlyItemsOpen = original;
  }
});
