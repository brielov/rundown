// Parser options.

/** Shortcode name (without colons) → emoji character(s). See `markdown-parser/emoji`. */
export type EmojiTable = Readonly<Record<string, string>>;

export interface ParseOptions {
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
