// `toHtml`: spec-conformant HTML (cmark-gfm's output format), built only on `render`.
import type {
  ContainerDirective,
  DirectiveNode,
  FootnoteDefinition,
  Inline,
  Node,
  Root,
} from "../ast.ts";
import { ALERT_ICONS } from "./alert-icons.ts";
import { escapeHref, escapeHtml } from "./escape.ts";
import {
  render,
  type DirectiveCallback,
  type NodeCallbacks,
  type RenderContext,
  type Renderer,
} from "./render.ts";
import { resolveSafety, type SafetyOptions } from "./safety.ts";
import { createStringRenderer, join } from "./string.ts";

export interface HtmlOptions extends SafetyOptions {
  /** GFM's disallowed raw HTML filter (`<script>` → `&lt;script>` etc.). Default `true`. */
  tagfilter?: boolean;
  /** Add GitHub's Octicon to alert titles. Default `false`. */
  alertIcons?: boolean;
  /** Per-node-type overrides. */
  nodes?: NodeCallbacks<string>;
  /** Per-directive-name overrides (also applies to alerts, e.g. `note`). */
  directives?: Record<string, DirectiveCallback<string>>;
  /** Fallback for directives without an entry in `directives`. */
  unknownDirective?: DirectiveCallback<string>;
  /** Syntax extensions whose `html` callbacks render their node types (before `nodes`). */
  extensions?: readonly { readonly html?: NodeCallbacks<string> }[];
}

// ---------------------------------------------------------------------------
// Tag filter

const FILTERED_TAGS = [
  "title",
  "textarea",
  "style",
  "xmp",
  "iframe",
  "noembed",
  "noframes",
  "script",
  "plaintext",
];

/** Lowercase first letters of the filtered names, for a quick reject. */
const FILTERED_FIRST = /* @__PURE__ */ (() => {
  const t = new Uint8Array(128);
  for (const name of FILTERED_TAGS) t[name.charCodeAt(0)] = 1;
  return t;
})();

function isFilteredTag(s: string, lt: number): boolean {
  let i = lt + 1;
  if (s.charCodeAt(i) === 47) i++; // `/`
  const first = s.charCodeAt(i) | 0x20;
  if (first >= 128 || FILTERED_FIRST[first] === 0) return false;
  for (const name of FILTERED_TAGS) {
    let j = 0;
    while (j < name.length && (s.charCodeAt(i + j) | 0x20) === name.charCodeAt(j)) j++;
    if (j !== name.length) continue;
    const c = s.charCodeAt(i + j);
    if (c === 62 || c === 32 || c === 9 || c === 10 || c === 11 || c === 12 || c === 13)
      return true;
    if (c === 47 && s.charCodeAt(i + j + 1) === 62) return true;
  }
  return false;
}

/** Applies the GFM tagfilter to raw HTML. */
export function filterTags(html: string): string {
  let lt = html.indexOf("<");
  if (lt < 0) return html;
  let out = "";
  let last = 0;
  while (lt >= 0) {
    if (isFilteredTag(html, lt)) {
      out += `${html.slice(last, lt)}&lt;`;
      last = lt + 1;
    }
    lt = html.indexOf("<", lt + 1);
  }
  return last === 0 ? html : out + html.slice(last);
}

// ---------------------------------------------------------------------------
// Helpers

/** Plain-text rendering of inline content, for `alt` attributes (cmark's "plain" mode). */
export function plainText(
  nodes: readonly Inline[],
  escape: (s: string) => string = escapeHtml,
): string {
  let out = "";
  const stack: (readonly Node[])[] = [nodes];
  const pos: number[] = [0];
  while (stack.length > 0) {
    const top = stack.length - 1;
    const list = stack[top]!;
    const i = pos[top]!;
    if (i >= list.length) {
      stack.pop();
      pos.pop();
      continue;
    }
    pos[top] = i + 1;
    const n = list[i]!;
    switch (n.type) {
      case "text":
      case "inlineCode":
      case "htmlInline":
      case "emoji":
        out += escape(n.value);
        break;
      case "break":
        out += " ";
        break;
      case "textDirective":
        stack.push(n.label);
        pos.push(0);
        break;
      default:
        if ("children" in n && n.children.length > 0) {
          stack.push(n.children as readonly Node[]);
          pos.push(0);
        }
    }
  }
  return out;
}

function directiveAttributes(node: DirectiveNode): string {
  let s = ` data-directive="${escapeHtml(node.name)}"`;
  const attrs = node.attributes;
  for (const key in attrs) {
    const value = escapeHtml(attrs[key]!);
    if (key === "id" || key === "class") s += ` ${key}="${value}"`;
    else s += ` data-${escapeHtml(key)}="${value}"`;
  }
  return s;
}

const ALERT_TITLES: Record<string, string> = {
  note: "Note",
  tip: "Tip",
  important: "Important",
  warning: "Warning",
  caution: "Caution",
};

const ALERT_OPEN = new Map<string, string>();

/** Opening markup of an alert; precomputed for the five GitHub types. */
function alertOpen(name: string, icons: boolean): string {
  const key = icons ? `${name}\u0001` : name;
  let open = ALERT_OPEN.get(key);
  if (open === undefined) {
    const known = Object.hasOwn(ALERT_TITLES, name);
    // Known names and titles are plain ASCII words: no escaping.
    const safeName = known ? name : escapeHtml(name);
    const title = known ? ALERT_TITLES[name]! : escapeHtml(name);
    const icon = icons ? (ALERT_ICONS[name] ?? "") : "";
    open =
      `<div class="markdown-alert markdown-alert-${safeName}">\n` +
      `<p class="markdown-alert-title">${icon}${title}</p>\n`;
    if (known) ALERT_OPEN.set(key, open);
  }
  return open;
}

function footnoteBackrefs(def: FootnoteDefinition): string {
  const label = escapeHref(def.label);
  const ix = def.index;
  let s =
    `<a href="#fnref-${label}" class="footnote-backref" data-footnote-backref ` +
    `data-footnote-backref-idx="${ix}" aria-label="Back to reference ${ix}">↩</a>`;
  for (let i = 2; i <= def.referenceCount; i++) {
    s +=
      ` <a href="#fnref-${label}-${i}" class="footnote-backref" data-footnote-backref ` +
      `data-footnote-backref-idx="${ix}-${i}" aria-label="Back to reference ${ix}-${i}">` +
      `↩<sup class="footnote-ref">${i}</sup></a>`;
  }
  return s;
}

// ---------------------------------------------------------------------------
// The renderer

/** Builds an HTML renderer. Reuse the result across calls to `render` for best speed. */
export function createHtmlRenderer(options: HtmlOptions = {}): Renderer<string> {
  const tagfilter = options.tagfilter !== false;
  const alertIcons = options.alertIcons === true;
  const { rawHtml, allowUrl } = resolveSafety(options);
  const raw = (html: string): string =>
    rawHtml === "escape" ? escapeHtml(html) : tagfilter ? filterTags(html) : html;
  // Footnote definitions render in place as nothing, and inside the footnotes section
  // (rendered from the root callback) as list items.
  let inFootnoteSection = 0;

  const defaults: NodeCallbacks<string> = {
    root(node: Root, children, ctx) {
      let html = join(children);
      const defs: FootnoteDefinition[] = [];
      for (const def of node.footnotes.values()) if (def.index > 0) defs.push(def);
      if (defs.length > 0) {
        defs.sort((a, b) => a.index - b.index);
        inFootnoteSection++;
        try {
          html += `<section class="footnotes" data-footnotes>\n<ol>\n${join(ctx.render(defs))}</ol>\n</section>\n`;
        } finally {
          inFootnoteSection--;
        }
      }
      return html;
    },
    paragraph(_node, children, ctx) {
      if (ctx.tight) return join(children);
      const parent = ctx.parent;
      if (
        parent !== null &&
        parent.type === "footnoteDefinition" &&
        ctx.index === parent.children.length - 1
      ) {
        return `<p>${join(children)} ${footnoteBackrefs(parent)}</p>\n`;
      }
      return `<p>${join(children)}</p>\n`;
    },
    heading(node, children) {
      return `<h${node.depth}>${join(children)}</h${node.depth}>\n`;
    },
    thematicBreak() {
      return "<hr />\n";
    },
    blockquote(_node, children) {
      return `<blockquote>\n${join(children)}</blockquote>\n`;
    },
    list(node, children) {
      if (!node.ordered) return `<ul>\n${join(children)}</ul>\n`;
      const open = node.startNumber === 1 ? "<ol>\n" : `<ol start="${node.startNumber}">\n`;
      return `${open}${join(children)}</ol>\n`;
    },
    listItem(node, children, ctx) {
      let s = "<li>";
      if (node.checked !== null) {
        s += node.checked
          ? '<input type="checkbox" checked="" disabled="" /> '
          : '<input type="checkbox" disabled="" /> ';
      }
      const parent = ctx.parent;
      const tight = parent !== null && parent.type === "list" && parent.tight;
      // Rendered children omit nodes that render as nothing (definitions, footnote
      // definitions in place); line them up with the nodes that do render.
      const kids = node.children;
      let rendered = kids;
      if (children.length !== kids.length) {
        rendered = kids.filter((k) => k.type !== "definition" && k.type !== "footnoteDefinition");
      }
      const aligned = children.length === rendered.length;
      for (let i = 0; i < children.length; i++) {
        // cmark's cr(): blocks start on a new line; tight paragraphs are inline content.
        const inlineContent = aligned && tight && rendered[i]!.type === "paragraph";
        if (!inlineContent && !s.endsWith("\n")) s += "\n";
        s += children[i]!;
      }
      return `${s}</li>\n`;
    },
    code(node) {
      const value = escapeHtml(node.value);
      if (node.info === "") return `<pre><code>${value}</code></pre>\n`;
      let end = 0;
      const info = node.info;
      while (end < info.length) {
        const c = info.charCodeAt(end);
        if (c === 32 || c === 9 || c === 10 || c === 11 || c === 12 || c === 13) break;
        end++;
      }
      return `<pre><code class="language-${escapeHtml(info.slice(0, end))}">${value}</code></pre>\n`;
    },
    htmlBlock(node) {
      if (rawHtml === "drop") return null;
      const value = raw(node.value);
      return value.endsWith("\n") ? value : `${value}\n`;
    },
    definition() {
      return null;
    },
    table(node, children) {
      let s = "<table>\n";
      const head = node.children.length > 0 && node.children[0]!.head ? 1 : 0;
      if (head === 1 && children.length > 0) s += `<thead>\n${children[0]!}</thead>\n`;
      if (children.length > head) {
        s += "<tbody>\n";
        for (let i = head; i < children.length; i++) s += children[i]!;
        s += "</tbody>\n";
      }
      return `${s}</table>\n`;
    },
    tableRow(_node, children) {
      return `<tr>\n${join(children)}</tr>\n`;
    },
    tableCell(_node, children, ctx) {
      const row = ctx.parent;
      const table = ctx.parents[ctx.parents.length - 2];
      const tag = row !== null && row.type === "tableRow" && row.head ? "th" : "td";
      const align =
        table !== undefined && table.type === "table" ? (table.align[ctx.index] ?? null) : null;
      const open = align ? `<${tag} align="${align}">` : `<${tag}>`;
      return `${open}${join(children)}</${tag}>\n`;
    },
    footnoteDefinition(node, children) {
      if (inFootnoteSection === 0) return null;
      let s = `<li id="fn-${escapeHref(node.label)}">\n${join(children)}`;
      const last = node.children[node.children.length - 1];
      if (last === undefined || last.type !== "paragraph") s += `${footnoteBackrefs(node)}\n`;
      return `${s}</li>\n`;
    },
    leafDirective(node, children) {
      return `<div${directiveAttributes(node)}>${join(children)}</div>\n`;
    },
    containerDirective(node: ContainerDirective, children) {
      if (node.source === "alert") {
        // Known types use constant markup: no escaping needed (see alertOpen).
        const open = alertOpen(node.name, alertIcons);
        return `${open}${join(children)}</div>\n`;
      }
      return `<div${directiveAttributes(node)}>\n${join(children)}</div>\n`;
    },
    emphasis(_node, children) {
      return `<em>${join(children)}</em>`;
    },
    strong(_node, children, ctx) {
      // cmark-gfm renders a strong directly inside a strong as a single <strong>.
      const parent = ctx.parent;
      if (parent !== null && parent.type === "strong") return join(children);
      return `<strong>${join(children)}</strong>`;
    },
    delete(_node, children) {
      return `<del>${join(children)}</del>`;
    },
    inlineCode(node) {
      return `<code>${escapeHtml(node.value)}</code>`;
    },
    break(node) {
      return node.hard ? "<br />\n" : "\n";
    },
    link(node, children) {
      if (allowUrl !== null && !allowUrl(node.url, "link")) return join(children);
      const title = node.title === "" ? "" : ` title="${escapeHtml(node.title)}"`;
      return `<a href="${escapeHref(node.url)}"${title}>${join(children)}</a>`;
    },
    image(node) {
      if (allowUrl !== null && !allowUrl(node.url, "image")) return plainText(node.children);
      const title = node.title === "" ? "" : ` title="${escapeHtml(node.title)}"`;
      return `<img src="${escapeHref(node.url)}" alt="${plainText(node.children)}"${title} />`;
    },
    htmlInline(node) {
      return rawHtml === "drop" ? null : raw(node.value);
    },
    footnoteReference(node) {
      const label = escapeHref(node.label);
      const id = node.occurrence > 1 ? `${label}-${node.occurrence}` : label;
      return (
        `<sup class="footnote-ref"><a href="#fn-${label}" id="fnref-${id}" data-footnote-ref>` +
        `${node.index}</a></sup>`
      );
    },
    textDirective(node, children) {
      return `<span${directiveAttributes(node)}>${join(children)}</span>`;
    },
    emoji(node) {
      return escapeHtml(node.value);
    },
  };

  return createStringRenderer({
    text: escapeHtml,
    nodes: Object.assign(
      {},
      defaults,
      ...(options.extensions ?? []).map((e) => e.html ?? {}),
      options.nodes,
    ),
    directives: options.directives,
    unknownDirective: options.unknownDirective,
  });
}

let defaultRenderer: Renderer<string> | null = null;

/** Renders a tree to HTML. */
export function toHtml(tree: Root, options?: HtmlOptions): string {
  if (options === undefined) {
    defaultRenderer ??= createHtmlRenderer();
    return render(tree, defaultRenderer);
  }
  return render(tree, createHtmlRenderer(options));
}

export type { RenderContext };
