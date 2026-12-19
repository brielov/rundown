import type { Builder } from "./block.ts";

const ESC: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
const BLOCK = /^(p|h[1-6]|blockquote|ul|ol|li|pre)$/;
const CONTAINER = /^(blockquote|ul|ol)$/;
const UNSAFE_SCHEME = /^(javascript|vbscript|file):/i;
const SAFE_DATA = /^data:image\/(png|gif|jpeg|webp)[;,]/i;
const URL_CHAR = /[^-_.+!*(),%#@?=;:/$~0-9A-Za-z]/gu;
const enc = new TextEncoder();

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ESC[c]!);

function href(s: string): string {
  return s.replace(URL_CHAR, (c) =>
    c === "&"
      ? "&amp;"
      : c === "'"
        ? "&#x27;"
        : [...enc.encode(c)]
            .map((b) => `%${b.toString(16).toUpperCase().padStart(2, "0")}`)
            .join(""),
  );
}

/** False for javascript:, vbscript:, file: and data: other than safe images. */
function safe(url: string): boolean {
  const u = url.replace(/^[\x00-\x20]+/, "").replace(/[\t\n\r]/g, "");
  return !UNSAFE_SCHEME.test(u) && (!/^data:/i.test(u) || SAFE_DATA.test(u));
}

/** The built-in builder: HTML text in cmark's layout (a newline after each block element). */
export const html: Builder<string> = {
  text: esc,
  element(tag, props, children) {
    const url = props?.href ?? props?.src;
    if (typeof url === "string" && !safe(url))
      return tag === "a" ? children!.join("") : esc(String(props!.alt ?? ""));
    let attrs = "";
    if (props)
      for (const k in props) {
        const v = props[k]!;
        attrs +=
          v === true
            ? ` ${k}`
            : ` ${k}="${k === "href" || k === "src" ? href(v as string) : esc(String(v))}"`;
      }
    if (children === null) return `<${tag}${attrs} />${tag === "hr" || tag === "br" ? "\n" : ""}`;
    const open = `<${tag}${attrs}>${CONTAINER.test(tag) ? "\n" : ""}`;
    let body = open;
    for (const c of children) body += c;
    body += `</${tag}>`;
    return BLOCK.test(tag) ? `${body}\n` : body;
  },
};
