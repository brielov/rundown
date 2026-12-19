import { describe, expect, test } from "bun:test";

import { isSafeUrl, parse, toElements, toHtml } from "../src/index.ts";

const html = (src: string, options?: Parameters<typeof toHtml>[1]) =>
  toHtml(parse(src).tree, options);

describe("isSafeUrl", () => {
  test.each([
    "",
    "page",
    "/abs/path",
    "./a:b",
    "#frag",
    "?q=a:b",
    "//host/path",
    "https://example.com",
    "HTTP://EXAMPLE.COM",
    "mailto:a@b.c",
  ])("allows %p", (url) => expect(isSafeUrl(url)).toBe(true));

  test.each([
    "javascript:alert(1)",
    "JavaScript:alert(1)",
    " \u0001javascript:alert(1)",
    "java\tscript:alert(1)",
    "java\nscript:alert(1)",
    "java\rscript:alert(1)",
    "vbscript:msgbox",
    "data:text/html,<script>alert(1)</script>",
    "file:///etc/passwd",
    "a b:c", // not a valid scheme, but refusing an odd URL is the safe mistake
  ])("refuses %p", (url) => expect(isSafeUrl(url)).toBe(false));
});

describe("toHtml safety", () => {
  test("default output is unchanged: raw HTML and every URL pass through", () => {
    expect(html("[x](javascript:a) <b>y</b>\n\n<div>z</div>")).toBe(
      '<p><a href="javascript:a">x</a> <b>y</b></p>\n<div>z</div>\n',
    );
  });

  test("safe: unsafe links render as their content, images as their alt text", () => {
    const src =
      "[a *b*](javascript:alert(1)) [c](&#106;avascript:x) <javascript:y>\n\n" +
      "[d][ref] ![alt *e*](vbscript:z) [ok](https://x.y) ![ok](/i.png)\n\n" +
      '[ref]: data:text/html,"x"';
    expect(html(src, { safe: true })).toBe(
      "<p>a <em>b</em> c javascript:y</p>\n" +
        '<p>d alt e <a href="https://x.y">ok</a> <img src="/i.png" alt="ok" /></p>\n',
    );
  });

  test("safe: raw HTML is escaped, which also covers the tagfilter's tags", () => {
    expect(
      html("<div onclick=x>\n<script>a</script>\n</div>\n\nhi <img src=x onerror=y>", {
        safe: true,
      }),
    ).toBe(
      "&lt;div onclick=x&gt;\n&lt;script&gt;a&lt;/script&gt;\n&lt;/div&gt;\n" +
        "<p>hi &lt;img src=x onerror=y&gt;</p>\n",
    );
  });

  test('rawHtml: "drop" removes raw HTML', () => {
    expect(html("<div>x</div>\n\na <b>b</b>", { rawHtml: "drop" })).toBe("<p>a b</p>\n");
  });

  test("explicit options win over safe", () => {
    const src = "<b>x</b> ![i](data:image/png;base64,AA) [l](javascript:a)";
    const allowUrl = (url: string, kind: string) =>
      kind === "image" ? url.startsWith("data:image/") : isSafeUrl(url);
    expect(html(src, { safe: true, rawHtml: "keep", allowUrl })).toBe(
      '<p><b>x</b> <img src="data:image/png;base64,AA" alt="i" /> l</p>\n',
    );
  });
});

describe("toElements safety", () => {
  test("default keeps #raw elements and every URL", () => {
    expect(toElements(parse("[x](javascript:a) <b>").tree)).toEqual([
      {
        tag: "p",
        props: {},
        children: [
          { tag: "a", props: { href: "javascript:a" }, children: ["x"] },
          " ",
          { tag: "#raw", props: { html: "<b>" }, children: [] },
        ],
      },
    ]);
  });

  test("safe: no #raw elements, unsafe links unwrapped, unsafe images as alt text", () => {
    const { tree } = parse("[x *y*](javascript:a) <b> ![alt](vbscript:b)\n\n<div>\n");
    expect(toElements(tree, { safe: true })).toEqual([
      {
        tag: "p",
        props: {},
        children: ["x ", { tag: "em", props: {}, children: ["y"] }, " ", "<b>", " ", "alt"],
      },
      "<div>\n",
    ]);
    expect(toElements(tree, { rawHtml: "drop" })[1]).toBeUndefined();
  });
});
