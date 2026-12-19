// A framework-agnostic element tree (`{ tag, props, children }`), built on `render`. Props
// use HTML attribute names (`class`, not `className`). Raw HTML becomes
// `{ tag: "#raw", props: { html } }`, so each framework decides how (or whether) to inject it.
import type { DirectiveNode, FootnoteDefinition, Root } from "../ast.ts";
import { plainText } from "./html.ts";
import { render, type Renderer } from "./render.ts";
import { resolveSafety, type SafetyOptions } from "./safety.ts";

export type Props = Record<string, string | number | boolean>;

export interface Element {
  tag: string;
  props: Props;
  children: ElementChild[];
}

export type ElementChild = Element | string;

/** What callbacks return: a node, a list of nodes (fragments), or nothing. */
export type ElementOutput = ElementChild | ElementChild[];

function flatten(children: ElementOutput[]): ElementChild[] {
  const out: ElementChild[] = [];
  for (const c of children) {
    if (Array.isArray(c)) for (const x of c) out.push(x); // no spread: may be huge
    else out.push(c);
  }
  return out;
}

function el(tag: string, props: Props, children: ElementOutput[] = []): Element {
  return { tag, props, children: flatten(children) };
}

function directiveProps(node: DirectiveNode): Props {
  const props: Props = { "data-directive": node.name };
  for (const key in node.attributes) {
    props[key === "id" || key === "class" ? key : `data-${key}`] = node.attributes[key]!;
  }
  return props;
}

const ALERT_TITLES: Record<string, string> = {
  note: "Note",
  tip: "Tip",
  important: "Important",
  warning: "Warning",
  caution: "Caution",
};

let elementRenderer: Renderer<ElementOutput> | null = null;

/** The element-tree renderer (the same structure `toHtml` produces, as data). */
export function createElementRenderer(options: SafetyOptions = {}): Renderer<ElementOutput> {
  const { rawHtml, allowUrl } = resolveSafety(options);
  // Escaped raw HTML is a plain string: frameworks render strings as text.
  const raw = (html: string): ElementOutput | null =>
    rawHtml === "drop" ? null : rawHtml === "escape" ? html : el("#raw", { html });
  let inFootnotes = 0;
  return {
    text: (value) => value,
    fragment: flatten,
    nodes: {
      root(node: Root, children, ctx) {
        const out = flatten(children);
        const defs: FootnoteDefinition[] = [];
        for (const d of node.footnotes.values()) if (d.index > 0) defs.push(d);
        if (defs.length > 0) {
          defs.sort((a, b) => a.index - b.index);
          inFootnotes++;
          try {
            out.push(
              el("section", { class: "footnotes", "data-footnotes": true }, [
                el("ol", {}, ctx.render(defs)),
              ]),
            );
          } finally {
            inFootnotes--;
          }
        }
        return out;
      },
      paragraph: (_n, c, ctx) => (ctx.tight ? flatten(c) : el("p", {}, c)),
      heading: (n, c) => el(`h${n.depth}`, {}, c),
      thematicBreak: () => el("hr", {}),
      blockquote: (_n, c) => el("blockquote", {}, c),
      list: (n, c) =>
        n.ordered
          ? el("ol", n.startNumber === 1 ? {} : { start: n.startNumber! }, c)
          : el("ul", {}, c),
      listItem: (n, c) =>
        n.checked === null
          ? el("li", {}, c)
          : el("li", {}, [
              el("input", { type: "checkbox", checked: n.checked, disabled: true }),
              " ",
              ...c,
            ]),
      code(n) {
        const lang = n.info.split(/[ \t]/, 1)[0]!;
        return el("pre", {}, [
          el("code", lang === "" ? {} : { class: `language-${lang}` }, [n.value]),
        ]);
      },
      htmlBlock: (n) => raw(n.value),
      htmlInline: (n) => raw(n.value),
      definition: () => null,
      table(n, c) {
        const rows = flatten(c);
        const head = n.children[0]?.head ? rows.slice(0, 1) : [];
        const body = rows.slice(head.length);
        const parts: Element[] = [];
        if (head.length > 0) parts.push(el("thead", {}, head));
        if (body.length > 0) parts.push(el("tbody", {}, body));
        return el("table", {}, parts);
      },
      tableRow: (_n, c) => el("tr", {}, c),
      tableCell(_n, c, ctx) {
        const row = ctx.parent;
        const table = ctx.parents[ctx.parents.length - 2];
        const align = table?.type === "table" ? table.align[ctx.index] : null;
        return el(row?.type === "tableRow" && row.head ? "th" : "td", align ? { align } : {}, c);
      },
      footnoteDefinition: (n, c) =>
        inFootnotes === 0 ? null : el("li", { id: `fn-${n.label}` }, c),
      footnoteReference: (n) =>
        el("sup", { class: "footnote-ref" }, [
          el(
            "a",
            {
              href: `#fn-${n.label}`,
              id: `fnref-${n.label}${n.occurrence > 1 ? `-${n.occurrence}` : ""}`,
            },
            [String(n.index)],
          ),
        ]),
      emphasis: (_n, c) => el("em", {}, c),
      strong: (_n, c, ctx) => (ctx.parent?.type === "strong" ? flatten(c) : el("strong", {}, c)),
      delete: (_n, c) => el("del", {}, c),
      inlineCode: (n) => el("code", {}, [n.value]),
      break: (n) => (n.hard ? el("br", {}) : "\n"),
      link: (n, c) =>
        allowUrl !== null && !allowUrl(n.url, "link")
          ? flatten(c)
          : el("a", n.title === "" ? { href: n.url } : { href: n.url, title: n.title }, c),
      image: (n) =>
        allowUrl !== null && !allowUrl(n.url, "image")
          ? plainText(n.children, String)
          : el(
              "img",
              n.title === ""
                ? { src: n.url, alt: plainText(n.children, String) }
                : { src: n.url, alt: plainText(n.children, String), title: n.title },
            ),
      emoji: (n) => n.value,
      textDirective: (n, c) => el("span", directiveProps(n), c),
      leafDirective: (n, c) => el("div", directiveProps(n), c),
      containerDirective(n, c) {
        if (n.source === "alert") {
          const title = ALERT_TITLES[n.name] ?? n.name;
          return el("div", { class: `markdown-alert markdown-alert-${n.name}` }, [
            el("p", { class: "markdown-alert-title" }, [title]),
            ...c,
          ]);
        }
        return el("div", directiveProps(n), c);
      },
    },
  };
}

/** Renders a tree to a list of top-level elements. */
export function toElements(tree: Root, options?: SafetyOptions): ElementChild[] {
  if (options !== undefined) return flatten([render(tree, createElementRenderer(options))]);
  elementRenderer ??= createElementRenderer();
  return flatten([render(tree, elementRenderer)]);
}
