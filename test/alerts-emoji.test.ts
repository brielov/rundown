import { describe, expect, test } from "bun:test";

import { gemoji } from "../src/emoji/index.ts";
import { parse, render, toHtml } from "../src/index.ts";
import { checkInvariants } from "./harness/invariants.ts";

describe("alerts", () => {
  test("are container directives with source 'alert'", () => {
    const src = "> [!Warning]\n> Be careful.\n>\n> - item";
    const { tree } = parse(src);
    expect(checkInvariants(tree)).toEqual([]);
    const alert = tree.children[0]!;
    if (alert.type !== "containerDirective") throw new Error(alert.type);
    expect(alert.source).toBe("alert");
    expect(alert.name).toBe("warning");
    expect(alert.attributes).toEqual({});
    expect(alert.label).toEqual([]);
    expect(alert.data).toBeNull();
    expect(src.slice(alert.start, alert.end)).toBe(src);
    expect(alert.children.map((c) => c.type)).toEqual(["paragraph", "list"]);
    expect(src.slice(alert.children[0]!.start, alert.children[0]!.end)).toBe("Be careful.");
  });

  test("alerts: false leaves block quotes", () => {
    const { tree } = parse("> [!NOTE]\n> x", { alerts: false });
    expect(tree.children[0]!.type).toBe("blockquote");
  });

  test("renderer directive callbacks receive alerts by type name", () => {
    const { tree } = parse("> [!TIP]\n> hi");
    const html = toHtml(tree, {
      directives: {
        tip: (node, children) => `<aside class="${node.name}">${children.join("")}</aside>`,
      },
    });
    expect(html).toBe('<aside class="tip"><p>hi</p>\n</aside>');
    const sources: string[] = [];
    render(tree, {
      text: (v) => v,
      fragment: (c) => c.join(""),
      nodes: {
        containerDirective: (node) => {
          sources.push(`${node.source}:${node.name}`);
          return null;
        },
      },
    });
    expect(sources).toEqual(["alert:tip"]);
  });

  test("icons are opt-in", () => {
    const { tree } = parse("> [!CAUTION]\n> x");
    expect(toHtml(tree)).not.toContain("<svg");
    expect(toHtml(tree, { alertIcons: true })).toContain('<svg class="octicon octicon-stop mr-2"');
  });
});

describe("emoji", () => {
  test("nodes carry name, value and the shortcode's range", () => {
    const src = "hi :wave: there";
    const { tree } = parse(src, { emoji: gemoji });
    expect(checkInvariants(tree)).toEqual([]);
    const p = tree.children[0]!;
    if (p.type !== "paragraph") throw new Error(p.type);
    const e = p.children[1]!;
    expect(e.type).toBe("emoji");
    if (e.type !== "emoji") throw new Error();
    expect([e.name, e.value, src.slice(e.start, e.end)]).toEqual(["wave", "👋", ":wave:"]);
  });

  test("custom tables; prototype keys are not shortcodes", () => {
    const table = { party: "🥳" };
    const { tree } = parse(":party: :constructor: :toString:", { emoji: table });
    expect(toHtml(tree)).toBe("<p>🥳 :constructor: :toString:</p>\n");
  });

  test("gemoji is frozen and has no prototype", () => {
    expect(Object.isFrozen(gemoji)).toBe(true);
    expect(Object.getPrototypeOf(gemoji)).toBeNull();
    expect(gemoji.smile).toBe("😄");
  });
});
