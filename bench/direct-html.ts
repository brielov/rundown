// A hand-written HTML renderer that walks the tree directly (cmark's enter/exit style with a
// single string accumulator and `cr()`), used to measure the overhead of `toHtml`, which is
// built on the generic `render`. Must produce byte-identical output (checked in tests).
import type { Node, Root } from "../src/ast.ts";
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
  // Stack entries: node to enter, or a node to exit (negative marker via parallel array).
  const nodes: Node[] = [tree];
  const exits: boolean[] = [false];
  const parents: Node[] = [];
  while (nodes.length > 0) {
    const n = nodes.pop()!;
    const exit = exits.pop()!;
    if (exit) {
      parents.pop();
      switch (n.type) {
        case "paragraph": {
          const p = parents[parents.length - 1];
          const gp = parents[parents.length - 2];
          if (!(p?.type === "listItem" && gp?.type === "list" && gp.tight)) emit("</p>\n");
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
        throw new Error(`directHtml: unsupported node ${n.type}`);
    }
    if (descend && "children" in n && n.children.length > 0) {
      nodes.push(n);
      exits.push(true);
      parents.push(n);
      const ch = n.children as Node[];
      for (let i = ch.length - 1; i >= 0; i--) {
        nodes.push(ch[i]!);
        exits.push(false);
      }
    } else if (descend && "children" in n) {
      // Empty container: emit its exit now.
      nodes.push(n);
      exits.push(true);
      parents.push(n);
    }
  }
  return out;
}
