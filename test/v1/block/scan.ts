// Line-level block start scanners. Each works on `s[pos, end)` where `end` is the end of
// the current line's content (the line ending itself is never included). Positions at or
// past `end` behave like a line ending.
import {
  containsLower,
  isHtmlSpace,
  matchesLower,
  scanClosingTag,
  scanOpenTag,
  scanTagName,
} from "../util/html-scan.ts";

export function isSpaceOrTab(c: number): boolean {
  return c === 32 || c === 9;
}

/** Index of the last non-space/tab character + 1 in `[start, end)`. */
export function trimEnd(s: string, start: number, end: number): number {
  while (end > start) {
    const c = s.charCodeAt(end - 1);
    if (c !== 32 && c !== 9) break;
    end--;
  }
  return end;
}

/** Whether only spaces/tabs remain in `[pos, end)`. */
export function restIsBlank(s: string, pos: number, end: number): boolean {
  for (let i = pos; i < end; i++) {
    const c = s.charCodeAt(i);
    if (c !== 32 && c !== 9) return false;
  }
  return true;
}

/**
 * ATX heading opener: 1–6 `#` followed by space/tab or line end. Returns the number of `#`
 * (the level) or 0.
 */
export function scanAtxHeadingStart(s: string, pos: number, end: number): number {
  let i = pos;
  while (i < end && s.charCodeAt(i) === 35 && i - pos < 7) i++;
  const level = i - pos;
  if (level === 0 || level > 6) return 0;
  if (i < end && !isSpaceOrTab(s.charCodeAt(i))) return 0;
  return level;
}

/** Opening code fence: 3+ backticks (info without backticks) or 3+ tildes. Returns length or 0. */
export function scanOpenCodeFence(s: string, pos: number, end: number): number {
  const c = s.charCodeAt(pos);
  if (c !== 96 && c !== 126) return 0;
  let i = pos;
  while (i < end && s.charCodeAt(i) === c) i++;
  const n = i - pos;
  if (n < 3) return 0;
  if (c === 96) {
    for (let j = i; j < end; j++) if (s.charCodeAt(j) === 96) return 0;
  }
  return n;
}

/** Closing code fence of char `c`: a run of `c` followed only by spaces/tabs. Returns length or 0. */
export function scanCloseCodeFence(s: string, pos: number, end: number, c: number): number {
  let i = pos;
  while (i < end && s.charCodeAt(i) === c) i++;
  const n = i - pos;
  if (n < 3) return 0;
  return restIsBlank(s, i, end) ? n : 0;
}

/** Setext underline: `=+` → 1, `-+` → 2, followed only by spaces/tabs; else 0. */
export function scanSetextHeadingLine(s: string, pos: number, end: number): number {
  const c = s.charCodeAt(pos);
  if (c !== 61 && c !== 45) return 0;
  let i = pos;
  while (i < end && s.charCodeAt(i) === c) i++;
  if (!restIsBlank(s, i, end)) return 0;
  return c === 61 ? 1 : 2;
}

/**
 * Thematic break: 3+ of the same `*`, `-` or `_`, with only spaces/tabs between and after.
 * Returns the index after the last marker on success; on failure returns `-(i + 1)` where
 * `i` is where scanning stopped (for cmark's thematic_break_kill_pos memo).
 */
export function scanThematicBreak(s: string, pos: number, end: number): number {
  const c = s.charCodeAt(pos);
  if (c !== 42 && c !== 45 && c !== 95) return -(pos + 1);
  let count = 0;
  let i = pos;
  while (i < end) {
    const d = s.charCodeAt(i);
    if (d === c) count++;
    else if (d !== 32 && d !== 9) return -(i + 1);
    i++;
  }
  return count >= 3 ? end : -(i + 1);
}

const BLOCK_TAGS = new Set([
  "address",
  "article",
  "aside",
  "base",
  "basefont",
  "blockquote",
  "body",
  "caption",
  "center",
  "col",
  "colgroup",
  "dd",
  "details",
  "dialog",
  "dir",
  "div",
  "dl",
  "dt",
  "fieldset",
  "figcaption",
  "figure",
  "footer",
  "form",
  "frame",
  "frameset",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "head",
  "header",
  "hr",
  "html",
  "iframe",
  "legend",
  "li",
  "link",
  "main",
  "menu",
  "menuitem",
  "nav",
  "noframes",
  "ol",
  "optgroup",
  "option",
  "p",
  "param",
  "section",
  "summary",
  "table",
  "tbody",
  "td",
  "tfoot",
  "th",
  "thead",
  "title",
  "tr",
  "track",
  "ul",
]);

/** HTML block start types 1–6 at `pos` (which is `<`). Returns the type or 0. */
export function scanHtmlBlockStart(s: string, pos: number, end: number): number {
  if (s.charCodeAt(pos) !== 60) return 0;
  const c1 = s.charCodeAt(pos + 1);
  if (c1 === 33) {
    // <!
    if (s.startsWith("--", pos + 2)) return 2;
    if (s.startsWith("[CDATA[", pos + 2)) return 5;
    const c2 = s.charCodeAt(pos + 2);
    if (pos + 2 < end && c2 >= 65 && c2 <= 90) return 4;
    return 0;
  }
  if (c1 === 63) return 3; // <?
  // Type 1: <script, <pre, <style followed by whitespace, `>` or line end.
  for (const name of ["script", "pre", "style"]) {
    if (matchesLower(s, pos + 1, end, name)) {
      const i = pos + 1 + name.length;
      if (i >= end) return 1;
      const c = s.charCodeAt(i);
      if (c === 62 || isHtmlSpace(c)) return 1;
    }
  }
  // Type 6: <tag or </tag from the block tag list.
  const nameStart = c1 === 47 ? pos + 2 : pos + 1;
  const nameEnd = scanTagName(s, nameStart, end);
  if (nameEnd < 0) return 0;
  if (!BLOCK_TAGS.has(s.slice(nameStart, nameEnd).toLowerCase())) return 0;
  if (nameEnd >= end) return 6;
  const c = s.charCodeAt(nameEnd);
  if (c === 62 || isHtmlSpace(c)) return 6;
  if (c === 47 && nameEnd + 1 < end && s.charCodeAt(nameEnd + 1) === 62) return 6;
  return 0;
}

/** HTML block start type 7: a complete open (not script/style/pre) or closing tag, then blank. */
export function scanHtmlBlockStart7(s: string, pos: number, end: number): boolean {
  if (s.charCodeAt(pos) !== 60) return false;
  let after: number;
  if (s.charCodeAt(pos + 1) === 47) {
    after = scanClosingTag(s, pos, end);
  } else {
    after = scanOpenTag(s, pos, end);
    if (after >= 0) {
      const nameEnd = scanTagName(s, pos + 1, end);
      const name = s.slice(pos + 1, nameEnd).toLowerCase();
      if (name === "script" || name === "style" || name === "pre") return false;
    }
  }
  return after >= 0 && restIsBlank(s, after, end);
}

/** Whether the line `[pos, end)` satisfies the end condition of HTML block type 1–5. */
export function htmlBlockEnds(s: string, pos: number, end: number, type: number): boolean {
  switch (type) {
    case 1:
      return (
        containsLower(s, pos, end, "</script>") ||
        containsLower(s, pos, end, "</pre>") ||
        containsLower(s, pos, end, "</style>")
      );
    case 2:
      return containsLower(s, pos, end, "-->");
    case 3:
      return containsLower(s, pos, end, "?>");
    case 4:
      return containsLower(s, pos, end, ">");
    case 5:
      return containsLower(s, pos, end, "]]>");
    default:
      return false;
  }
}
