// Leaf (`::name`) and container (`:::name` … `:::`) directives, built on the public block
// extension interface. Both can interrupt a paragraph; containers don't take lazy lines.
import { containerDirective, leafDirective } from "../ast.ts";
import type { BlockExtension, BlockLine } from "../extension.ts";
import {
  attributePairs,
  attributeRanges,
  attributesFrom,
  scanDirectiveAttributes,
  scanDirectiveLabel,
  scanDirectiveName,
} from "./scan.ts";

export interface DirectiveBlockState {
  name: string;
  attributes: Record<string, string>;
  labelStart: number;
  labelEnd: number;
  /** Container: opening fence length and indentation (content lines lose up to that much). */
  fence: number;
  indent: number;
  /** Attribute pairs and their source ranges (for registry diagnostics). */
  pairs: string[] | null;
  ranges: number[] | null;
}

function restIsBlank(s: string, p: number, end: number): boolean {
  for (; p < end; p++) {
    const c = s.charCodeAt(p);
    if (c !== 32 && c !== 9) return false;
  }
  return true;
}

/** Parses `::…` (2 colons) or `:::…` (3+) on a line of its own. */
function open(line: BlockLine, container: boolean): DirectiveBlockState | null {
  const s = line.source;
  const fns = line.firstNonspace;
  const end = line.lineEnd;
  let colons = 0;
  while (fns + colons < end && s.charCodeAt(fns + colons) === 58) colons++;
  if (container ? colons < 3 : colons !== 2) return null;
  const nameStart = fns + colons;
  const nameEnd = scanDirectiveName(s, nameStart, end);
  if (nameEnd < 0) return null;
  let p = nameEnd;
  let labelStart = -1;
  let labelEnd = -1;
  if (p < end && s.charCodeAt(p) === 91) {
    const e = scanDirectiveLabel(s, p, end, true);
    if (e >= 0) {
      labelStart = p + 1;
      labelEnd = e - 1;
      p = e;
    }
  }
  let attributes: Record<string, string> | null = null;
  let pairs: string[] | null = null;
  let ranges: number[] | null = null;
  if (p < end && s.charCodeAt(p) === 123) {
    const e = scanDirectiveAttributes(s, p, end, true);
    if (e >= 0) {
      attributes = attributesFrom(attributePairs);
      if (attributePairs.length > 0) {
        pairs = attributePairs.slice();
        ranges = attributeRanges.slice();
      }
      p = e;
    }
  }
  if (!restIsBlank(s, p, end)) return null;
  const state: DirectiveBlockState = {
    name: s.slice(nameStart, nameEnd),
    attributes: attributes ?? Object.create(null),
    labelStart,
    labelEnd,
    fence: colons,
    indent: fns - line.offset,
    pairs,
    ranges,
  };
  line.skipRest();
  return state;
}

export const leafDirectiveBlock: BlockExtension<DirectiveBlockState> = {
  name: "leafDirective",
  triggers: ":",
  kind: "leaf",
  interruptsParagraph: true,
  open: (line) => open(line, false),
  continue: () => "end",
  finish(st, b) {
    const label = st.labelStart >= 0 ? b.parseInline(st.labelStart, st.labelEnd) : [];
    return leafDirective(b.start, b.end, st.name, st.attributes, label);
  },
};

export const containerDirectiveBlock: BlockExtension<DirectiveBlockState> = {
  name: "containerDirective",
  triggers: ":",
  kind: "container",
  interruptsParagraph: true,
  lazy: false,
  open: (line) => open(line, true),
  continue(line, st) {
    // Closing fence: up to 3 spaces, at least as many colons as the opener, nothing else.
    const s = line.source;
    const fns = line.firstNonspace;
    if (line.indent <= 3 && s.charCodeAt(fns) === 58) {
      let q = fns;
      while (q < line.lineEnd && s.charCodeAt(q) === 58) q++;
      if (q - fns >= st.fence && restIsBlank(s, q, line.lineEnd)) return "close";
    }
    // Content lines lose up to the opener's indentation.
    for (let i = st.indent; i > 0; i--) {
      const c = s.charCodeAt(line.offset);
      if (line.offset >= line.lineEnd || (c !== 32 && c !== 9)) break;
      line.advance(1);
    }
    return "continue";
  },
  finish(st, b) {
    const label = st.labelStart >= 0 ? b.parseInline(st.labelStart, st.labelEnd) : [];
    return containerDirective(
      b.start,
      b.end,
      "directive",
      st.name,
      st.attributes,
      label,
      b.children,
    );
  },
};
