import { expect, test } from "bun:test";

import * as ast from "../src/ast.ts";
import { parse } from "../src/index.ts";
import { readExamples, specFiles } from "./harness/examples.ts";
import { checkInvariants } from "./harness/invariants.ts";
import { optionsFor } from "./harness/run.ts";

const root = new URL("..", import.meta.url).pathname.replace(/\/$/, "");

test("AST invariants hold for every spec example", () => {
  const shapes = new Map<string, string>();
  const failures: string[] = [];
  for (const file of specFiles(root)) {
    for (const e of readExamples(file.path, file.name)) {
      const { tree } = parse(e.markdown, optionsFor(e).parse);
      for (const v of checkInvariants(tree, shapes)) {
        failures.push(`${file.name}#${e.number} ${v.path}: ${v.message}`);
      }
    }
  }
  expect(failures.slice(0, 20)).toEqual([]);
});

test("factories produce one key order per type, matching the interfaces", () => {
  const nodes: ast.Node[] = [
    ast.root("", []),
    ast.paragraph(0, 0, []),
    ast.heading(0, 0, 1, []),
    ast.thematicBreak(0, 0),
    ast.blockquote(0, 0, []),
    ast.list(0, 0, false, null, true, []),
    ast.listItem(0, 0, null, []),
    ast.code(0, 0, false, "", ""),
    ast.htmlBlock(0, 0, ""),
    ast.definition(0, 0, "", "", ""),
    ast.table(0, 0, [], []),
    ast.tableRow(0, 0, true, []),
    ast.tableCell(0, 0, []),
    ast.footnoteDefinition(0, 0, "", []),
    ast.leafDirective(0, 0, "", {}, []),
    ast.containerDirective(0, 0, "directive", "", {}, [], []),
    ast.text(0, 0, ""),
    ast.emphasis(0, 0, []),
    ast.strong(0, 0, []),
    ast.del(0, 0, []),
    ast.inlineCode(0, 0, ""),
    ast.lineBreak(0, 0, false),
    ast.link(0, 0, "inline", "", "", null, []),
    ast.image(0, 0, "inline", "", "", null, []),
    ast.htmlInline(0, 0, ""),
    ast.footnoteReference(0, 0, "", 0, 0),
    ast.textDirective(0, 0, "", {}, []),
    ast.emoji(0, 0, "", ""),
  ];
  const shapes = Object.fromEntries(nodes.map((n) => [n.type, Object.keys(n).join(",")]));
  expect(shapes).toMatchSnapshot();
  for (const keys of Object.values(shapes)) expect(keys.startsWith("type,start,end")).toBe(true);
});
