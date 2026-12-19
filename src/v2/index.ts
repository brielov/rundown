import { parse } from "./block.ts";
import { html } from "./html.ts";

export { parse, type Builder } from "./block.ts";
export { html } from "./html.ts";

export function render(src: string): string {
  return parse(src, html).join("");
}
