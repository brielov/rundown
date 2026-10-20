// A hand-written HTML renderer that walks the tree directly (cmark's enter/exit style with a
// single string accumulator and `cr()`), used to measure the overhead of `toHtml`, which is
// built on the generic `render`. Must produce byte-identical output (checked in tests).
// Covers every node type with toHtml's default markup.
import type { DirectiveNode, FootnoteDefinition, Node, Root } from "../src/ast.ts";
import { escapeHref, escapeHtml, filterTags } from "../src/index.ts";

function plain(nodes: readonly Node[]): string {
  let s = "";
  const stack: Node[] = [];
  for (let i = nodes.length - 1; i >= 0; i--) stack.push(nodes[i]!);
  while (stack.length > 0) {
    const n = stack.pop()!;
    if (
      n.type === "text" ||
      n.type === "inlineCode" ||
      n.type === "htmlInline" ||
      n.type === "emoji"
    ) {
      s += escapeHtml(n.value);
    } else if (n.type === "break") s += " ";
    else if (n.type === "textDirective")
      for (let i = n.label.length - 1; i >= 0; i--) stack.push(n.label[i]!);
    else if ("children" in n)
      for (let i = n.children.length - 1; i >= 0; i--) stack.push(n.children[i] as Node);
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

function attrs(node: DirectiveNode): string {
  let s = ` data-directive="${escapeHtml(node.name)}"`;
  for (const key in node.attributes) {
    const value = escapeHtml(node.attributes[key]!);
    s +=
      key === "id" || key === "class"
        ? ` ${key}="${value}"`
        : ` data-${escapeHtml(key)}="${value}"`;
  }
  return s;
}

function backrefs(def: FootnoteDefinition): string {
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

export function directHtml(tree: Root): string {
  // Track the last emitted char instead of reading `out` (reading a rope flattens it).
  let out = "";
  let last = 10;
  const emit = (s: string) => {
    if (s.length > 0) {
      out += s;
      last = s.charCodeAt(s.length - 1);
    }
  };
  const cr = () => {
    if (last !== 10) {
      out += "\n";
      last = 10;
    }
  };
  let inSection = false;
  let tbody = false;
  let cellIndex = 0;
  let align: (string | null)[] = [];

  const walk = (start: Node[], startParents: Node[]) => {
    const nodes: Node[] = [];
    const exits: boolean[] = [];
    for (let i = start.length - 1; i >= 0; i--) {
      nodes.push(start[i]!);
      exits.push(false);
    }
    const parents: Node[] = startParents.slice();
    while (nodes.length > 0) {
      const n = nodes.pop()!;
      const exit = exits.pop()!;
      if (exit) {
        parents.pop();
        switch (n.type) {
          case "paragraph": {
            const p = parents[parents.length - 1];
            const gp = parents[parents.length - 2];
            if (p?.type === "listItem" && gp?.type === "list" && gp.tight) break;
            if (p?.type === "footnoteDefinition" && p.children[p.children.length - 1] === n) {
              emit(` ${backrefs(p)}`);
            }
            emit("</p>\n");
            break;
          }
          case "heading":
            emit(`</h${n.depth}>\n`);
            break;
          case "blockquote":
            cr();
            emit("</blockquote>\n");
            break;
          case "list":
            emit(n.ordered ? "</ol>\n" : "</ul>\n");
            break;
          case "listItem":
            emit("</li>\n");
            break;
          case "table":
            if (tbody) emit("</tbody>\n");
            emit("</table>\n");
            break;
          case "tableRow":
            emit("</tr>\n");
            if (n.head) emit("</thead>\n");
            break;
          case "tableCell": {
            const row = parents[parents.length - 1];
            emit(row?.type === "tableRow" && row.head ? "</th>\n" : "</td>\n");
            cellIndex++;
            break;
          }
          case "footnoteDefinition": {
            const lastChild = n.children[n.children.length - 1];
            if (lastChild === undefined || lastChild.type !== "paragraph") emit(`${backrefs(n)}\n`);
            emit("</li>\n");
            break;
          }
          case "containerDirective":
          case "leafDirective":
            emit("</div>\n");
            break;
          case "textDirective":
            emit("</span>");
            break;
          case "emphasis":
            emit("</em>");
            break;
          case "strong":
            if (parents[parents.length - 1]?.type !== "strong") emit("</strong>");
            break;
          case "delete":
            emit("</del>");
            break;
          case "link":
            emit("</a>");
            break;
        }
        continue;
      }
      let descend = true;
      switch (n.type) {
        case "root":
          break;
        case "paragraph": {
          const p = parents[parents.length - 1];
          const gp = parents[parents.length - 2];
          if (!(p?.type === "listItem" && gp?.type === "list" && gp.tight)) {
            cr();
            emit("<p>");
          }
          break;
        }
        case "heading":
          cr();
          emit(`<h${n.depth}>`);
          break;
        case "thematicBreak":
          cr();
          emit("<hr />\n");
          break;
        case "blockquote":
          cr();
          emit("<blockquote>\n");
          break;
        case "list":
          cr();
          emit(
            !n.ordered
              ? "<ul>\n"
              : n.startNumber === 1
                ? "<ol>\n"
                : `<ol start="${n.startNumber}">\n`,
          );
          break;
        case "listItem":
          cr();
          emit("<li>");
          if (n.checked !== null) {
            emit(
              n.checked
                ? '<input type="checkbox" checked="" disabled="" /> '
                : '<input type="checkbox" disabled="" /> ',
            );
          }
          break;
        case "code": {
          cr();
          const sp = n.info.search(/[ \t\n\v\f\r]/);
          const lang = sp < 0 ? n.info : n.info.slice(0, sp);
          emit(n.info === "" ? "<pre><code>" : `<pre><code class="language-${escapeHtml(lang)}">`);
          emit(`${escapeHtml(n.value)}</code></pre>\n`);
          descend = false;
          break;
        }
        case "htmlBlock":
          cr();
          emit(filterTags(n.value));
          cr();
          descend = false;
          break;
        case "definition":
          descend = false;
          break;
        case "table":
          cr();
          emit("<table>\n");
          tbody = false;
          align = n.align;
          break;
        case "tableRow":
          if (n.head) emit("<thead>\n");
          else if (!tbody) {
            emit("<tbody>\n");
            tbody = true;
          }
          emit("<tr>\n");
          cellIndex = 0;
          break;
        case "tableCell": {
          const row = parents[parents.length - 1];
          const tag = row?.type === "tableRow" && row.head ? "th" : "td";
          const a = align[cellIndex];
          emit(a ? `<${tag} align="${a}">` : `<${tag}>`);
          break;
        }
        case "footnoteDefinition":
          if (!inSection) {
            descend = false;
            break;
          }
          emit(`<li id="fn-${escapeHref(n.label)}">\n`);
          break;
        case "footnoteReference": {
          const label = escapeHref(n.label);
          const id = n.occurrence > 1 ? `${label}-${n.occurrence}` : label;
          emit(
            `<sup class="footnote-ref"><a href="#fn-${label}" id="fnref-${id}" data-footnote-ref>${n.index}</a></sup>`,
          );
          break;
        }
        case "containerDirective":
          cr();
          if (n.source === "alert") {
            emit(`<div class="markdown-alert markdown-alert-${escapeHtml(n.name)}">\n`);
            emit(
              `<p class="markdown-alert-title">${escapeHtml(ALERT_TITLES[n.name] ?? n.name)}</p>\n`,
            );
          } else emit(`<div${attrs(n)}>\n`);
          break;
        case "leafDirective":
          cr();
          emit(`<div${attrs(n)}>`);
          break;
        case "textDirective":
          emit(`<span${attrs(n)}>`);
          break;
        case "emoji":
          emit(escapeHtml(n.value));
          break;
        case "text":
          emit(escapeHtml(n.value));
          break;
        case "emphasis":
          emit("<em>");
          break;
        case "strong":
          if (parents[parents.length - 1]?.type !== "strong") emit("<strong>");
          break;
        case "delete":
          emit("<del>");
          break;
        case "inlineCode":
          emit(`<code>${escapeHtml(n.value)}</code>`);
          break;
        case "break":
          emit(n.hard ? "<br />\n" : "\n");
          break;
        case "link":
          emit(
            `<a href="${escapeHref(n.url)}"${n.title === "" ? "" : ` title="${escapeHtml(n.title)}"`}>`,
          );
          break;
        case "image":
          emit(
            `<img src="${escapeHref(n.url)}" alt="${plain(n.children)}"${n.title === "" ? "" : ` title="${escapeHtml(n.title)}"`} />`,
          );
          descend = false;
          break;
        case "htmlInline":
          emit(filterTags(n.value));
          break;
        default:
          throw new Error(`directHtml: unsupported node ${(n as Node).type}`);
      }
      if (descend && "children" in n) {
        nodes.push(n);
        exits.push(true);
        parents.push(n);
        const ch = (
          n.type === "textDirective" || n.type === "leafDirective" ? n.label : n.children
        ) as Node[];
        for (let i = ch.length - 1; i >= 0; i--) {
          nodes.push(ch[i]!);
          exits.push(false);
        }
      }
    }
  };

  walk([tree], []);
  const defs = [...tree.footnotes.values()]
    .filter((d) => d.index > 0)
    .sort((a, b) => a.index - b.index);
  if (defs.length > 0) {
    inSection = true;
    emit('<section class="footnotes" data-footnotes>\n<ol>\n');
    walk(defs, [tree]);
    emit("</ol>\n</section>\n");
  }
  return out;
}
