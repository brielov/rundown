import { describe, expect, test } from "bun:test";

import * as ast from "../src/ast.ts";
import { render, toHtml, type Renderer } from "../src/index.ts";

// Hand-built trees: the render core is tested independently of the parser.
const src = "Hello *world*\n\n- a\n- b\n";
function sample(): ast.Root {
  const tree = ast.root(src, [
    ast.paragraph(0, 13, [
      ast.text(0, 6, "Hello "),
      ast.emphasis(6, 13, [ast.text(7, 12, "world")]),
    ]),
    ast.list(15, 23, false, null, true, [
      ast.listItem(15, 18, null, [ast.paragraph(17, 18, [ast.text(17, 18, "a")])]),
      ast.listItem(19, 22, null, [ast.paragraph(21, 22, [ast.text(21, 22, "b")])]),
    ]),
  ]);
  return tree;
}

const strings: Renderer<string> = { text: (v) => v, fragment: (c) => c.join("") };

describe("render", () => {
  test("missing callbacks pass children through fragment", () => {
    expect(render(sample(), strings)).toBe("Hello worldab");
  });

  test("callbacks receive rendered children; null omits the node", () => {
    const out = render(sample(), {
      ...strings,
      nodes: {
        emphasis: (_n, c) => `_${c.join("")}_`,
        listItem: (_n, c, ctx) => (ctx.index === 0 ? null : `[${c.join("")}]`),
      },
    });
    expect(out).toBe("Hello _world_[b]");
  });

  test("generic over the output type", () => {
    type El = { tag: string; children: (El | string)[] } | string;
    const out = render<El>(sample(), {
      text: (v) => v,
      fragment: (c) => ({ tag: "#fragment", children: c }),
      nodes: {
        paragraph: (_n, c) => ({ tag: "p", children: c }),
        emphasis: (_n, c) => ({ tag: "em", children: c }),
      },
    });
    expect(out).toMatchSnapshot();
  });

  test("ctx exposes parents, parent, index and tight", () => {
    const seen: string[] = [];
    render(sample(), {
      ...strings,
      nodes: {
        paragraph: (_n, c, ctx) => {
          seen.push(
            `${c.join("")} parents=${ctx.parents.map((p) => p.type).join(">")} ` +
              `parent=${ctx.parent?.type} index=${ctx.index} tight=${ctx.tight}`,
          );
          return null;
        },
      },
    });
    expect(seen).toEqual([
      "Hello world parents=root parent=root index=0 tight=false",
      "a parents=root>list>listItem parent=listItem index=0 tight=true",
      "b parents=root>list>listItem parent=listItem index=0 tight=true",
    ]);
  });

  test("ctx.point maps offsets to 1-based line/column lazily", () => {
    const points: string[] = [];
    render(sample(), {
      ...strings,
      nodes: {
        listItem: (n, _c, ctx) => {
          const p = ctx.point(n.start);
          points.push(`${p.line}:${p.column}`);
          return null;
        },
      },
    });
    expect(points).toEqual(["3:1", "4:1"]);
  });

  test("directive dispatch: directives[name], then unknownDirective, then nodes[type]", () => {
    const d = (name: string) => ast.textDirective(0, 0, name, {}, [ast.text(0, 0, name)]);
    const tree = ast.root("", [ast.paragraph(0, 0, [d("known"), d("other"), d("constructor")])]);
    const base: Renderer<string> = {
      ...strings,
      nodes: { textDirective: (n) => `node:${n.name} ` },
    };
    expect(render(tree, base)).toBe("node:known node:other node:constructor ");
    const withDirs: Renderer<string> = {
      ...base,
      directives: { known: (_n, c) => `dir:${c.join("")} ` },
    };
    expect(render(tree, withDirs)).toBe("dir:known node:other node:constructor ");
    const withUnknown: Renderer<string> = {
      ...withDirs,
      unknownDirective: (n) => `unknown:${n.name} `,
    };
    expect(render(tree, withUnknown)).toBe("dir:known unknown:other unknown:constructor ");
  });

  test("text and leaf directives render their label as children; ctx.render renders others", () => {
    const tree = ast.root("", [
      ast.containerDirective(
        0,
        0,
        "directive",
        "box",
        {},
        [ast.text(0, 0, "Title")],
        [ast.paragraph(0, 0, [ast.text(0, 0, "body")])],
      ),
      ast.leafDirective(0, 0, "leaf", {}, [ast.text(0, 0, "leaf label")]),
    ]);
    const out = render(tree, {
      ...strings,
      nodes: {
        containerDirective: (n, c, ctx) => {
          const label = ctx.render(n.label).join("");
          return `<${label}|${c.join("")}>`;
        },
        leafDirective: (_n, c) => `{${c.join("")}}`,
      },
    });
    expect(out).toBe("<Title|body>{leaf label}");
  });

  test("ctx.render treats nodes as children of the current node", () => {
    const tree = ast.root("", [
      ast.containerDirective(0, 0, "directive", "x", {}, [ast.text(0, 0, "L")], []),
    ]);
    let parents = "";
    render(tree, {
      text: (v) => v,
      fragment: (c) => c.join(""),
      nodes: {
        containerDirective: (n, _c, ctx) => ctx.render([ast.paragraph(0, 0, n.label)]).join(""),
        paragraph: (_n, c, ctx) => {
          parents = ctx.parents.map((p) => p.type).join(">");
          return c.join("");
        },
      },
    });
    expect(parents).toBe("root>containerDirective");
  });

  test("deep nesting does not overflow the stack", () => {
    const depth = 200_000;
    let node: ast.Block = ast.paragraph(0, 0, [ast.text(0, 0, "x")]);
    for (let i = 0; i < depth; i++) node = ast.blockquote(0, 0, [node]);
    const tree = ast.root("", [node]);
    let count = 0;
    const out = render(tree, {
      ...strings,
      nodes: {
        blockquote: (_n, c) => {
          count++;
          return c[0]!;
        },
      },
    });
    expect(out).toBe("x");
    expect(count).toBe(depth);
    expect(toHtml(tree).length).toBeGreaterThan(depth * 20);
  });
});

describe("toHtml", () => {
  test("renders CommonMark nodes in cmark-gfm's format", () => {
    expect(toHtml(sample())).toBe(
      "<p>Hello <em>world</em></p>\n<ul>\n<li>a</li>\n<li>b</li>\n</ul>\n",
    );
  });

  test("overrides per node type", () => {
    const html = toHtml(sample(), { nodes: { emphasis: (_n, c) => `<i>${c.join("")}</i>` } });
    expect(html).toContain("<i>world</i>");
  });

  test("default directive markup; id/class real attributes, others data-*", () => {
    const tree = ast.root("", [
      ast.paragraph(0, 0, [
        ast.textDirective(0, 0, "abbr", { id: "x", class: "a b", title: 'say "hi"' }, [
          ast.text(0, 0, "HTML"),
        ]),
      ]),
      ast.leafDirective(0, 0, "video", { src: "v.mp4" }, []),
      ast.containerDirective(
        0,
        0,
        "directive",
        "note",
        {},
        [],
        [ast.paragraph(0, 0, [ast.text(0, 0, "hi")])],
      ),
    ]);
    expect(toHtml(tree)).toBe(
      '<p><span data-directive="abbr" id="x" class="a b" data-title="say &quot;hi&quot;">HTML</span></p>\n' +
        '<div data-directive="video" data-src="v.mp4"></div>\n' +
        '<div data-directive="note">\n<p>hi</p>\n</div>\n',
    );
  });

  test("tagfilter applies to raw HTML by default", () => {
    const tree = ast.root("", [ast.htmlBlock(0, 0, "<script>x</script>\n<b>ok</b>\n")]);
    expect(toHtml(tree)).toBe("&lt;script>x&lt;/script>\n<b>ok</b>\n");
    expect(toHtml(tree, { tagfilter: false })).toBe("<script>x</script>\n<b>ok</b>\n");
  });
});
