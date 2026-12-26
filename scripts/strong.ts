// cmark-gfm, and so v1 and the GFM spec text, write a strong that sits directly inside a strong
// without its own tags: `**a **b** c**` is `<strong>a b c</strong>`. v2 nests them, as
// CommonMark and every other parser do. The yardsticks compare v2 with v1 and with the GFM
// spec text after this function, which takes those inner tags out of v2's HTML.
const VOID = /^(?:br|hr|img|input)$/;
const TAG = /<(\/?)([A-Za-z][A-Za-z\d]*)(?:[^>"']|"[^"]*"|'[^']*')*>/g;

export function flatStrong(html: string): string {
  if (html.indexOf("<strong", html.indexOf("<strong") + 1) < 0) return html;
  const names: string[] = [];
  const dropped: boolean[] = [];
  return html.replace(TAG, (tag: string, close: string, name: string) => {
    if (VOID.test(name) || tag.endsWith("/>")) return tag;
    if (close) {
      names.pop();
      return dropped.pop() ? "" : tag;
    }
    const inner = name === "strong" && names.at(-1) === "strong";
    names.push(name);
    dropped.push(inner);
    return inner ? "" : tag;
  });
}
