// The v2 core under `bun test`. The long sweeps against v1 stay in scripts/v2-*.ts; these are
// the checks quick enough for every run. Extensions register for the whole process, so the
// autolink extension runs in a process of its own.
import { describe, expect, test } from "bun:test";

import { flatStrong } from "../scripts/v2-strong.ts";
import type { Node } from "../src/ast.ts";
import { parse as v1parse } from "../src/index.ts";
import { directive } from "../src/v2/directives.ts";
import { type Builder, parse, render } from "../src/v2/index.ts";
import { stream } from "../src/v2/stream.ts";
import { readExamples } from "./harness/examples.ts";
import { normalizeHtml } from "./harness/normalize.ts";

const root = new URL("..", import.meta.url).pathname.replace(/\/$/, "");

function hasRawHtml(node: Node): boolean {
  if (node.type === "htmlBlock" || node.type === "htmlInline") return true;
  return "children" in node && (node.children as Node[]).some(hasRawHtml);
}

const examples = readExamples(`${root}/test/vendor/spec.txt`, "spec.txt");
const inScope = examples.filter(
  (e) => !e.section.startsWith("Autolinks (extension)") && !hasRawHtml(v1parse(e.markdown).tree),
);

describe("v2 spec", () => {
  test("covers every example in scope", () => expect(inScope.length).toBe(589));
  for (const e of inScope) {
    test(`example ${e.number} (${e.section})`, () => {
      const html = render(e.markdown);
      const expected = normalizeHtml(e.html);
      // CommonMark nests <strong> in <strong>; the GFM spec text flattens it.
      if (normalizeHtml(html) !== expected) expect(normalizeHtml(flatStrong(html))).toBe(expected);
    });
  }

  test("autolink extension", async () => {
    const p = Bun.spawn(["bun", `${root}/scripts/v2-score.ts`, "--autolink"], { stdout: "pipe" });
    const out = await new Response(p.stdout).text();
    expect(await p.exited).toBe(0);
    expect(out).toContain("CORE  577/577");
    expect(out).toContain("GFM   12/12");
    expect(out).toContain("AUTO  11/11");
  });
});

describe("v2 stream", () => {
  for (const size of [1, 3, 7]) {
    test(`equals render after every piece of ${size}`, () => {
      for (const { markdown } of inScope) {
        const s = stream();
        for (let i = 0; i < markdown.length; i += size) {
          const before = [...s.blocks];
          const at = s.write(markdown.slice(i, i + size));
          const text = markdown.slice(0, i + size);
          if (!text.endsWith("\r")) expect(s.blocks.join("")).toBe(render(text));
          // Nothing before the index that `write` returned has changed.
          expect(s.blocks.slice(0, at)).toEqual(before.slice(0, at));
        }
      }
    });
  }

  test("streams do not share link definitions", () => {
    const a = stream();
    const b = stream();
    a.write("[x]\n\n");
    b.write("[x]: /b\n\n[x]\n");
    a.write("[x]: /a\n");
    expect(a.blocks.join("")).toBe('<p><a href="/a">x</a></p>\n');
    expect(b.blocks.join("")).toBe('<p><a href="/b">x</a></p>\n');
  });
});

describe("v2 output", () => {
  const link = (url: string) => render(`[a](<${url}>) ![b](<${url}>)`);

  test("drops unsafe URLs", () => {
    for (const url of [
      "javascript:x",
      "JaVaScRiPt:x",
      "&#1;javascript:x",
      "java&#10;script:x",
      "java&Tab;script:x",
      "vbscript&colon;x",
      "file:///etc",
      "data:text/html,x",
      "data:image/svg+xml,x",
    ])
      expect(link(url)).toBe("<p>a b</p>\n");
    expect(link("data:image/png;base64,x")).toContain('src="data:image/png;base64,x"');
  });

  test("escapes text and attributes", () => {
    expect(render('<script> & "q"')).toBe("<p>&lt;script&gt; &amp; &quot;q&quot;</p>\n");
    expect(render("[a](/u '\"><b>')")).toBe(
      '<p><a href="/u" title="&quot;&gt;&lt;b&gt;">a</a></p>\n',
    );
  });

  test("entity names of Object.prototype are text", () => {
    expect(render("&constructor; &toString;")).toBe("<p>&amp;constructor; &amp;toString;</p>\n");
  });
});

/** Writes HTML without escaping, to compare the builder's tree with what `render` prints. */
const text: Builder<string> = {
  element: (tag, _props, children) => (children ? `<${tag}>${children.join("")}</${tag}>` : ""),
  text: (value) => value,
};

test("v2 parse gives the elements and text of render", () => {
  expect(parse("# a\n\n- *b* `c`\n- d", text)).toEqual([
    "<h1>a</h1>",
    "<ul><li><em>b</em> <code>c</code></li><li>d</li></ul>",
  ]);
});

describe("v2 regressions", () => {
  const box = '<input type="checkbox" disabled="" />';
  const cases: [name: string, src: string, html: string][] = [
    ["emoji before emphasis", "😀_a_", "<p>😀<em>a</em></p>\n"],
    ["emoji after emphasis", "_a_😀", "<p><em>a</em>😀</p>\n"],
    ["emoji inside asterisks", "a*😀*", "<p>a*😀*</p>\n"],
    ["dashes after a definition", "[a]: u\n---", "<hr />\n"],
    ["interrupting marker with a zero", "a\n01. b", "<p>a</p>\n<ol>\n<li>b</li>\n</ol>\n"],
    ["blank full label", "[a][ ]\n\n[a]: u", "<p>[a][ ]</p>\n"],
    ["no-break space label", "[\u00a0]: u\n\n[\u00a0]", '<p><a href="u">\u00a0</a></p>\n'],
    ["tab in a task marker", "- [\t] a", `<ul>\n<li>${box} a</li>\n</ul>\n`],
    [
      "definition first in an item",
      "- [a]: u\n\n  [a]",
      '<ul>\n<li>\n<p><a href="u">a</a></p>\n</li>\n</ul>\n',
    ],
  ];
  for (const [name, src, html] of cases) test(name, () => expect(render(src)).toBe(html));

  test("very long link parts", () => {
    const x = "a".repeat(1 << 24);
    // Compared outside `expect`: a failure must not print 16 MB.
    const is = (src: string, html: string) => expect(render(src) === html).toBe(true);
    is(`[x](u "${x}")`, `<p><a href="u" title="${x}">x</a></p>\n`);
    is(`[x](<${x}>)`, `<p><a href="${x}">x</a></p>\n`);
    is(`[x]: u "${x}"`, "");
  });

  test("a builder may render inside its callbacks", () => {
    const nested: Builder<string> = { ...text, text: (s) => (render("# b") ? s : "") };
    expect(parse("a\n\nc", nested)).toEqual(["<p>a</p>", "<p>c</p>"]);
  });

  test("a handler or sink that renders gets an error, and the next parse is clean", () => {
    directive("nested-render", () => [render("x")]);
    expect(() => render("*a* :nested-render b")).toThrow("nested parse");
    expect(render("*a*\n\nb")).toBe("<p><em>a</em></p>\n<p>b</p>\n");
    expect(() => stream(() => render("x")).write("a")).toThrow("nested parse");
    expect(render("*a*")).toBe("<p><em>a</em></p>\n");
  });

  test("an empty directive label is not a missing one", () => {
    const labels: (string | undefined)[] = [];
    directive("v2-label", (_attrs, label) => void labels.push(label));
    render(":v2-label[]\n\n:v2-label");
    expect(labels).toEqual(["", undefined]);
  });
});
