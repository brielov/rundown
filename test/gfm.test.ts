import { describe, expect, test } from "bun:test";

import type { Block, Inline, Node } from "../src/ast.ts";
import { parse, toHtml } from "../src/index.ts";
import { checkInvariants } from "./harness/invariants.ts";

function tree(src: string) {
  const { tree } = parse(src);
  expect(checkInvariants(tree)).toEqual([]);
  return tree;
}

function slice(src: string, n: Node): string {
  return src.slice(n.start, n.end);
}

function firstInlines(src: string): Inline[] {
  const t = tree(src);
  const p = t.children[0]!;
  if (p.type !== "paragraph") throw new Error(`expected paragraph, got ${p.type}`);
  return p.children;
}

describe("tables", () => {
  test("cells, alignment and ranges", () => {
    const src = "Intro\n| a | b \\| c |\n|:--|--:|\n| 1 | `x\\|y` |\n| 2 |";
    const t = tree(src);
    expect(t.children.map((n) => n.type)).toEqual(["paragraph", "table"]);
    const table = t.children[1]!;
    if (table.type !== "table") throw new Error();
    expect(table.align).toEqual(["left", "right"]);
    expect(slice(src, table)).toBe("| a | b \\| c |\n|:--|--:|\n| 1 | `x\\|y` |\n| 2 |");
    const [head, r1, r2] = table.children;
    expect(head!.head).toBe(true);
    expect(head!.children.map((c) => slice(src, c))).toEqual(["a", "b \\| c"]);
    expect(r1!.children.map((c) => slice(src, c))).toEqual(["1", "`x\\|y`"]);
    // Missing cells are padded (empty, zero-width at the row end).
    expect(r2!.children.length).toBe(2);
    expect(r2!.children[1]!.children).toEqual([]);
    const code = r1!.children[1]!.children[0]!;
    expect(code.type === "inlineCode" && code.value).toBe("x|y");
  });

  test("the table ends at a blank line or another block", () => {
    const html = toHtml(tree("| a |\n|---|\n| b |\n> q"));
    expect(html).toContain("</table>\n<blockquote>");
  });

  test("header and delimiter must have the same number of cells", () => {
    expect(tree("| a | b |\n|---|\n").children[0]!.type).toBe("paragraph");
  });
});

describe("task lists", () => {
  test("checked state; marker removed from the paragraph", () => {
    const src = "- [ ] todo\n- [x] done\n- [X] upper\n- [y] no";
    const t = tree(src);
    const list = t.children[0]!;
    if (list.type !== "list") throw new Error();
    expect(list.children.map((i) => i.checked)).toEqual([false, true, true, null]);
    const p = list.children[0]!.children[0]!;
    expect(slice(src, p)).toBe("todo");
  });

  test("inside block quotes (spec definition, unlike cmark-gfm's line-start scan)", () => {
    expect(toHtml(tree("> - [x] done"))).toContain(
      '<input type="checkbox" checked="" disabled="" /> done',
    );
  });

  test("a marker at the end of its line or of the input is a task (DECISIONS G3)", () => {
    const empty = '<li><input type="checkbox" disabled="" /> </li>';
    for (const src of ["- [ ]", "- [ ]\n", "- [ ]\n- b", "- a\n  - [ ]", "> - [ ]"]) {
      expect(toHtml(tree(src))).toContain(empty);
    }
    // After definitions the marker is scanned on the joined text: same rule.
    expect(toHtml(tree("- [d]: /u\n  [ ]"))).toContain(empty);
    expect(toHtml(tree("- [d]: /u\n  [ ]\n  x"))).toContain(
      '<input type="checkbox" disabled="" /> x',
    );
  });
});

describe("footnotes", () => {
  test("numbered by first reference; occurrences counted", () => {
    const src = "a[^x] b[^y] c[^x] d[^none]\n\n[^y]: Y\n[^x]: X\n[^unused]: U";
    const t = tree(src);
    const refs = (t.children[0] as Block & { children: Inline[] }).children.filter(
      (n) => n.type === "footnoteReference",
    );
    expect(
      refs.map((r) => (r.type === "footnoteReference" ? [r.label, r.index, r.occurrence] : [])),
    ).toEqual([
      ["x", 1, 1],
      ["y", 2, 1],
      ["x", 1, 2],
    ]);
    // Unmatched reference stays literal text.
    expect(toHtml(t)).toContain(" d[^none]</p>");
    const defs = [...t.footnotes.values()];
    expect(defs.map((d) => [d.label, d.index, d.referenceCount])).toEqual([
      ["y", 2, 1],
      ["x", 1, 2],
      ["unused", 0, 0],
    ]);
    // Definitions stay in place in the tree.
    expect(t.children.map((n) => n.type)).toEqual([
      "paragraph",
      "footnoteDefinition",
      "footnoteDefinition",
      "footnoteDefinition",
    ]);
    expect(slice(src, t.children[1]!)).toBe("[^y]: Y");
  });

  test("labels match case-insensitively; first definition wins", () => {
    const html = toHtml(tree("x[^A]\n\n[^a]: first\n[^A]: second"));
    expect(html).toContain("first");
    expect(html).not.toContain("second");
  });
});

describe("extended autolinks", () => {
  test("www, http and email literals", () => {
    const src = "see www.example.com/a, https://x.org/(b) and me@ex.com.";
    const links = firstInlines(src).filter((n) => n.type === "link");
    expect(links.map((l) => (l.type === "link" ? [l.kind, l.url, slice(src, l)] : []))).toEqual([
      ["literal", "http://www.example.com/a", "www.example.com/a"],
      ["literal", "https://x.org/(b)", "https://x.org/(b)"],
      ["literal", "mailto:me@ex.com", "me@ex.com"],
    ]);
  });

  test("email offsets map through escapes", () => {
    const src = "a\\* x@y.zz b";
    const inl = firstInlines(src);
    const l = inl.find((n) => n.type === "link")!;
    expect(slice(src, l)).toBe("x@y.zz");
  });

  test("emails whose @ comes from an entity, escape or footnote fallback", () => {
    for (const src of ["a&#64;b.com", "a\\@b.com", "[^a@b.com]"]) {
      expect(toHtml(tree(src))).toContain('<a href="mailto:a@b.com">a@b.com</a>');
    }
  });

  test("not inside link text", () => {
    const html = toHtml(tree("[www.a.com](/u) [x@y.zz](/v)"));
    expect(html).toBe('<p><a href="/u">www.a.com</a> <a href="/v">x@y.zz</a></p>\n');
  });
});

test("GFM can be disabled", () => {
  const src = "| a |\n|---|\n\n- [ ] t\n\nwww.x.com ~~s~~ x[^1]\n\n[^1]: n";
  const html = toHtml(parse(src, { gfm: false }).tree);
  expect(html).not.toContain("<table>");
  expect(html).not.toContain("checkbox");
  expect(html).not.toContain("<del>");
  expect(html).not.toContain('href="http://www.x.com"');
  expect(html).not.toContain("footnote");
});

test("no email literals without GFM, even when the @ comes from an escape or entity", () => {
  for (const src of ["a@b.com", "a\\@b.com", "a&#64;b.com"]) {
    expect(toHtml(parse(src, { gfm: false }).tree)).toBe("<p>a@b.com</p>\n");
  }
});
