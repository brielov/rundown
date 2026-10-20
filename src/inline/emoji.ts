// Emoji shortcodes (`:smile:`), built on the public inline extension interface. Registered by
// the parser when an emoji table is given; runs after the built-in `:` constructs.
import { emoji } from "../ast.ts";
import type { InlineExtension } from "../extension.ts";
import type { EmojiTable } from "../options.ts";

function isNameChar(c: number): boolean {
  return (
    (c >= 97 && c <= 122) ||
    (c >= 65 && c <= 90) ||
    (c >= 48 && c <= 57) ||
    c === 95 ||
    c === 43 ||
    c === 45
  );
}

/** `:name:` with a name (ASCII letters, digits, `_`, `+`, `-`; at most 64) in `table`. */
export function emojiExtension(table: EmojiTable): InlineExtension {
  return {
    name: "emoji",
    triggers: ":",
    tokenize(ctx, pos) {
      const t = ctx.text;
      const end = ctx.end;
      let p = pos + 1;
      while (p < end && p - pos <= 64 && isNameChar(t.charCodeAt(p))) p++;
      if (p === pos + 1 || p >= end || t.charCodeAt(p) !== 58) return -1;
      const name = t.slice(pos + 1, p);
      if (!Object.hasOwn(table, name)) return -1;
      const value = table[name];
      if (typeof value !== "string") return -1;
      ctx.add(emoji(ctx.sourceOffset(pos), ctx.sourceOffset(p + 1), name, value), pos, p + 1);
      return p + 1;
    },
  };
}
