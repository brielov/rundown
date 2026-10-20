import { describe, expect, test } from "bun:test";

import type { Inline, Node } from "../src/ast.ts";
import { parse, toHtml } from "../src/index.ts";
import { checkInvariants } from "./harness/invariants.ts";

/** Inline outline of the first paragraph: type and the source slice each node covers. */
function inlines(src: string): string[] {
  const { tree } = parse(src);
  const p = tree.children.find((n) => n.type === "paragraph" || n.type === "heading");
  if (!p || !("children" in p)) return [];
  const lines: string[] = [];
  const stack: [Node, number][] = [];
  const kids = p.children as Inline[];
  for (let i = kids.length - 1; i >= 0; i--) stack.push([kids[i]!, 0]);
  while (stack.length > 0) {
    const [n, d] = stack.pop()!;
    let extra = "";
    if (n.type === "text" || n.type === "inlineCode" || n.type === "htmlInline") {
      // Only show the value when it differs from the source it covers.
      if (n.value !== src.slice(n.start, n.end)) extra = ` ${JSON.stringify(n.value)}`;
    }
    if (n.type === "link" || n.type === "image")
      extra = ` ${n.kind} url=${JSON.stringify(n.url)} label=${n.label}`;
    if (n.type === "break") extra = n.hard ? " hard" : " soft";
    lines.push(`${"  ".repeat(d)}${n.type} ${JSON.stringify(src.slice(n.start, n.end))}${extra}`);
    if ("children" in n) {
      const ch = n.children as Node[];
      for (let i = ch.length - 1; i >= 0; i--) stack.push([ch[i]!, d + 1]);
    }
  }
  expect(checkInvariants(parse(src).tree)).toEqual([]);
  return lines;
}

describe("inline AST", () => {
  test("emphasis ranges cover their delimiters", () => {
    expect(inlines("a *b **c** d* e")).toEqual([
      'text "a "',
      'emphasis "*b **c** d*"',
      '  text "b "',
      '  strong "**c**"',
      '    text "c"',
      '  text " d"',
      'text " e"',
    ]);
  });

  test("leftover delimiters stay text; adjacent text merges", () => {
    expect(inlines("***a* b")).toEqual(['text "**"', 'emphasis "*a*"', '  text "a"', 'text " b"']);
    expect(inlines("a \\* b &amp; c")).toEqual(['text "a \\\\* b &amp; c" "a * b & c"']);
  });

  test("nested strong is kept in the AST (toHtml collapses it)", () => {
    expect(inlines("****foo****")).toEqual([
      'strong "****foo****"',
      '  strong "**foo**"',
      '    text "foo"',
    ]);
    expect(toHtml(parse("****foo****").tree)).toBe("<p><strong>foo</strong></p>\n");
  });

  test("links record their kind and normalized label", () => {
    const src = "[a](/u) [B][r] [r][] [r] <http://x.y>\n\n[R]: /ref";
    expect(inlines(src)).toEqual([
      'link "[a](/u)" inline url="/u" label=null',
      '  text "a"',
      'text " "',
      'link "[B][r]" full url="/ref" label=R',
      '  text "B"',
      'text " "',
      'link "[r][]" collapsed url="/ref" label=R',
      '  text "r"',
      'text " "',
      'link "[r]" shortcut url="/ref" label=R',
      '  text "r"',
      'text " "',
      'link "<http://x.y>" autolink url="http://x.y" label=null',
      '  text "http://x.y"',
    ]);
  });

  test("images, code spans, raw HTML", () => {
    expect(inlines("![alt *x*](i.png) `c  d` <b>")).toEqual([
      'image "![alt *x*](i.png)" inline url="i.png" label=null',
      '  text "alt "',
      '  emphasis "*x*"',
      '    text "x"',
      'text " "',
      'inlineCode "`c  d`" "c  d"',
      'text " "',
      'htmlInline "<b>"',
    ]);
  });

  test("breaks cover trailing spaces / backslash and the line ending", () => {
    expect(inlines("a  \nb\\\nc\nd")).toEqual([
      'text "a"',
      'break "  \\n" hard',
      'text "b"',
      'break "\\\\\\n" hard',
      'text "c"',
      'break "\\n" soft',
      'text "d"',
    ]);
  });

  test("offsets map through container prefixes and tabs", () => {
    const src = "> *a*\n> b `c`";
    const { tree } = parse(src);
    expect(checkInvariants(tree)).toEqual([]);
    const bq = tree.children[0]!;
    if (bq.type !== "blockquote") throw new Error("expected blockquote");
    const para = bq.children[0]!;
    if (para.type !== "paragraph") throw new Error("expected paragraph");
    expect(para.children.map((n) => src.slice(n.start, n.end))).toEqual(["*a*", "\n", "b ", "`c`"]);
  });

  test("CRLF sources: breaks include the full line ending", () => {
    const src = "a\r\nb";
    const { tree } = parse(src);
    const para = tree.children[0]!;
    if (para.type !== "paragraph") throw new Error("expected paragraph");
    expect(para.children.map((n) => src.slice(n.start, n.end))).toEqual(["a", "\r\n", "b"]);
  });
});
