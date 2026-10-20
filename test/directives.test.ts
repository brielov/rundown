import { describe, expect, test } from "bun:test";

import type { Inline, Node } from "../src/ast.ts";
import { parse, render, toHtml } from "../src/index.ts";
import { checkInvariants } from "./harness/invariants.ts";

function tree(src: string, options?: Parameters<typeof parse>[1]) {
  const { tree } = parse(src, options);
  expect(checkInvariants(tree)).toEqual([]);
  return tree;
}

const slice = (src: string, n: Node) => src.slice(n.start, n.end);

describe("text directives", () => {
  test("node shape, ranges and label", () => {
    const src = "see :abbr[*HT*ML]{#x .a .b title='T'} now";
    const p = tree(src).children[0]!;
    if (p.type !== "paragraph") throw new Error();
    const d = p.children[1]!;
    if (d.type !== "textDirective") throw new Error(d.type);
    expect(d.name).toBe("abbr");
    expect({ ...d.attributes }).toEqual({ id: "x", class: "a b", title: "T" });
    expect(Object.getPrototypeOf(d.attributes)).toBeNull();
    expect(d.children).toEqual([]);
    expect(d.data).toBeNull();
    expect(slice(src, d)).toBe(":abbr[*HT*ML]{#x .a .b title='T'}");
    expect(d.label.map((n) => n.type)).toEqual(["emphasis", "text"]);
    expect(d.label.map((n) => slice(src, n))).toEqual(["*HT*", "ML"]);
  });

  test("prototype-like attribute names are plain keys", () => {
    const p = tree(":a{__proto__=x constructor=y}").children[0]!;
    if (p.type !== "paragraph" || p.children[0]!.type !== "textDirective") throw new Error();
    const attrs = p.children[0]!.attributes;
    expect(Object.keys(attrs)).toEqual(["__proto__", "constructor"]);
    expect(attrs["__proto__"]).toBe("x");
  });

  test("labels may contain directives and links", () => {
    const src = ":a[:b[c] [d](/e)]";
    const p = tree(src).children[0]!;
    if (p.type !== "paragraph") throw new Error();
    const a = p.children[0]!;
    if (a.type !== "textDirective") throw new Error();
    expect(a.label.map((n: Inline) => n.type)).toEqual(["textDirective", "text", "link"]);
  });
});

describe("leaf and container directives", () => {
  test("leaf: range covers the line; label parsed", () => {
    const src = "::video[**Intro**]{src=a.mp4}  \n\nnext";
    const d = tree(src).children[0]!;
    if (d.type !== "leafDirective") throw new Error(d.type);
    expect(slice(src, d)).toBe("::video[**Intro**]{src=a.mp4}");
    expect(d.label[0]!.type).toBe("strong");
    expect({ ...d.attributes }).toEqual({ src: "a.mp4" });
  });

  test("container: label, children, range to the closing fence", () => {
    const src = ":::note[A *title*]{.c}\npara\n\n- item\n:::\nafter";
    const t = tree(src);
    const d = t.children[0]!;
    if (d.type !== "containerDirective") throw new Error(d.type);
    expect(d.source).toBe("directive");
    expect(d.name).toBe("note");
    expect(d.label.map((n) => n.type)).toEqual(["text", "emphasis"]);
    expect(d.children.map((n) => n.type)).toEqual(["paragraph", "list"]);
    expect(slice(src, d)).toBe(":::note[A *title*]{.c}\npara\n\n- item\n:::");
    expect(t.children[1]!.type).toBe("paragraph");
  });

  test("the label renders through ctx.render", () => {
    const { tree: t } = parse(":::box[Title]\nbody\n:::");
    const html = toHtml(t, {
      directives: {
        box: (node, children, ctx) =>
          `<section><h3>${ctx.render(node.label).join("")}</h3>${children.join("")}</section>`,
      },
    });
    expect(html).toBe("<section><h3>Title</h3><p>body</p>\n</section>");
  });

  test("unknown names are still nodes; dispatch by name", () => {
    const { tree: t } = parse(":x :y\n\n::z");
    const names: string[] = [];
    render(t, {
      text: () => "",
      fragment: () => "",
      unknownDirective: (node) => {
        names.push(`${node.type}:${node.name}`);
        return null;
      },
    });
    expect(names).toEqual(["textDirective:x", "textDirective:y", "leafDirective:z"]);
  });

  test("closing fence closes nested open blocks", () => {
    const src = ":::a\n> quote\n> ```\n> code\n:::\nafter";
    const t = tree(src);
    expect(t.children.map((n) => n.type)).toEqual(["containerDirective", "paragraph"]);
  });
});

describe("text directive starts", () => {
  test("strict default vs reference", () => {
    const src = "a:b x:1 é:c 9:d";
    expect(toHtml(tree(src))).toBe("<p>a:b x:1 é:c 9:d</p>\n");
    expect(toHtml(tree(src, { textDirectives: "reference" }))).toBe(
      '<p>a<span data-directive="b"></span> x<span data-directive="1"></span> é<span data-directive="c"></span> 9<span data-directive="d"></span></p>\n',
    );
  });

  test("not after a colon, unless escaped", () => {
    expect(toHtml(tree("::a b"))).toBe("<p>::a b</p>\n");
    expect(toHtml(tree("x \\::a"))).toBe('<p>x :<span data-directive="a"></span></p>\n');
  });
});
