// Parser options.

/** Shortcode name (without colons) → emoji character(s). See `markdown-parser/emoji`. */
export type EmojiTable = Readonly<Record<string, string>>;

/** GFM extensions, all enabled by default. */
export interface GfmOptions {
  tables?: boolean;
  strikethrough?: boolean;
  /** Extended autolinks: `www.`, `http(s)://` and email literals. */
  autolinks?: boolean;
  tasklists?: boolean;
  footnotes?: boolean;
}

export interface ParseOptions {
  /**
   * GFM extensions. `true` (default) enables all; `false` gives plain CommonMark; an object
   * toggles individual extensions (missing keys default to enabled).
   */
  gfm?: boolean | GfmOptions;
  /** GitHub alerts (`> [!NOTE]`). Default `true`. */
  alerts?: boolean;
  /**
   * Emoji shortcodes. `false` (default) leaves `:smile:` as literal text. Pass a table, such
   * as `gemoji` from `markdown-parser/emoji`, to turn known shortcodes into `emoji` nodes.
   */
  emoji?: false | EmojiTable;
  /**
   * Where text directives may start. `"strict"` (default) forbids a directive directly after a
   * Unicode letter or digit, so `10:30` and `status:error` stay text. `"reference"` follows
   * micromark-extension-directive exactly (only a preceding `:` blocks a directive).
   */
  textDirectives?: "strict" | "reference";
}

export interface Diagnostic {
  severity: "error" | "warning";
  /** Stable machine-readable code, e.g. `"unknown-directive"`. */
  code: string;
  message: string;
  start: number;
  end: number;
}

/** Options resolved to plain booleans, computed once per parser. */
export interface ResolvedOptions {
  tables: boolean;
  strikethrough: boolean;
  autolinks: boolean;
  tasklists: boolean;
  footnotes: boolean;
  alerts: boolean;
  emoji: EmojiTable | null;
  strictTextDirectives: boolean;
}

export function resolveOptions(o: ParseOptions): ResolvedOptions {
  const g = o.gfm;
  const all = g !== false;
  const flag = (key: keyof GfmOptions) => (typeof g === "object" ? g[key] !== false : all);
  return {
    tables: flag("tables"),
    strikethrough: flag("strikethrough"),
    autolinks: flag("autolinks"),
    tasklists: flag("tasklists"),
    footnotes: flag("footnotes"),
    alerts: o.alerts !== false,
    emoji: o.emoji ? o.emoji : null,
    strictTextDirectives: o.textDirectives !== "reference",
  };
}
