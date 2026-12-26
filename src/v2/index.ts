import { blocks, type Builder } from "./block.ts";
import { build } from "./build.ts";
import { toHtml } from "./html.ts";

export type { Builder } from "./block.ts";

export function parse<T>(src: string, builder: Builder<T>): T[] {
  return build(src, builder);
}

export function render(src: string): string {
  let o = "";
  for (const x of blocks(src, toHtml)) o += x;
  return o;
}
