import { describe, expect, test } from "bun:test";

import {
  createStringRenderer,
  parse,
  render,
  toElements,
  toText,
  type ElementChild,
} from "../src/index.ts";

describe("createStringRenderer", () => {
  test("defaults concatenate; overrides per node type", () => {
    const ansi = createStringRenderer({
      nodes: {
        strong: (_n, c) => `\x1b[1m${c.join("")}\x1b[22m`,
        paragraph: (_n, c) => `${c.join("")}\n`,
        heading: (_n, c) => `\x1b[4m${c.join("")}\x1b[24m\n`,
      },
    });
    const { tree } = parse("# Title\n\nSome **bold** text.");
    expect(render(tree, ansi)).toBe("\x1b[4mTitle\x1b[24m\nSome \x1b[1mbold\x1b[22m text.\n");
  });

  test("text override", () => {
    const upper = createStringRenderer({ text: (v) => v.toUpperCase() });
    expect(render(parse("a *b*").tree, upper)).toBe("A B");
  });
});

describe("toText", () => {
  test("blocks, lists, code, tables, footnotes", () => {
    const src = [
      "# Title",
      "",
      "Para with *emphasis*, `code`, [a link](/u) and ![alt](i.png).",
      "soft break",
      "",
      "- one",
      "- two",
      "",
      "```",
      "code block",
      "```",
      "",
      "| a | b |",
      "|---|---|",
      "| 1 | 2 |",
      "",
      "<div>raw</div>",
      "",
      "Note[^1].",
      "",
      "[^1]: The note.",
    ].join("\n");
    expect(toText(parse(src).tree)).toBe(
      [
        "Title",
        "",
        "Para with emphasis, code, a link and alt. soft break",
        "",
        "one",
        "two",
        "",
        "code block",
        "",
        "a\tb",
        "1\t2",
        "",
        "Note[1].",
        "",
        "[1] The note.",
      ].join("\n"),
    );
  });

  test("hard breaks, directives and alerts", () => {
    const src = "a  \nb :abbr[HTML]\n\n> [!TIP]\n> tip\n\n::leaf[label]";
    expect(toText(parse(src).tree)).toBe("a\nb HTML\n\ntip\n\nlabel");
  });
});

describe("toElements", () => {
  test("framework-agnostic element tree", () => {
    const els = toElements(
      parse('# Hi\n\n- [x] done\n\nA [link](/u "t") ![i](i.png)\n\n<div>raw</div>').tree,
    );
    expect(els).toEqual([
      { tag: "h1", props: {}, children: ["Hi"] },
      {
        tag: "ul",
        props: {},
        children: [
          {
            tag: "li",
            props: {},
            children: [
              {
                tag: "input",
                props: { type: "checkbox", checked: true, disabled: true },
                children: [],
              },
              " ",
              "done",
            ],
          },
        ],
      },
      {
        tag: "p",
        props: {},
        children: [
          "A ",
          { tag: "a", props: { href: "/u", title: "t" }, children: ["link"] },
          " ",
          { tag: "img", props: { src: "i.png", alt: "i" }, children: [] },
        ],
      },
      { tag: "#raw", props: { html: "<div>raw</div>\n" }, children: [] },
    ]);
  });

  test("React-style conversion (as in the README)", () => {
    // A stand-in for React.createElement.
    const h = (tag: string, props: object | null, ...children: unknown[]) => ({
      tag,
      props,
      children,
    });
    const toReact = (el: ElementChild): unknown =>
      typeof el === "string"
        ? el
        : el.tag === "#raw"
          ? h("span", { dangerouslySetInnerHTML: { __html: el.props.html } })
          : h(el.tag, toProps(el.props), ...el.children.map(toReact));
    const toProps = (props: Record<string, unknown>) => {
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(props)) out[k === "class" ? "className" : k] = v;
      return out;
    };
    const tree = toElements(parse(":::note{.box}\n*x*\n:::").tree).map(toReact);
    expect(tree).toEqual([
      {
        tag: "div",
        props: { "data-directive": "note", className: "box" },
        children: [{ tag: "p", props: {}, children: [{ tag: "em", props: {}, children: ["x"] }] }],
      },
    ]);
  });
});
