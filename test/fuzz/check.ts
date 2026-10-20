// Fuzz checks: one input through several parser configurations and every renderer, plus
// equivalence properties. Returns the first failure (null if all hold).
import { directHtml } from "../../bench/direct-html.ts";
import { gemoji } from "../../src/emoji/index.ts";
import {
  createParser,
  number,
  render,
  toElements,
  toHtml,
  toText,
  type Block,
  type BlockExtension,
  type Inline,
  type InlineExtension,
  type Parser,
  type Root,
} from "../../src/index.ts";
import { checkInvariants } from "../harness/invariants.ts";

export interface Failure {
  /** Which configuration or property failed. */
  check: string;
  message: string;
}

// Small extensions so fuzzing reaches the extension code paths.
const mark: InlineExtension = {
  name: "mark",
  triggers: "=",
  tokenize(ctx, pos) {
    if (ctx.text.charCodeAt(pos + 1) !== 61) return -1;
    const close = ctx.text.indexOf("==", pos + 2);
    if (close < 0 || close >= ctx.end) return -1;
    const node = {
      type: "mark",
      start: ctx.sourceOffset(pos),
      end: ctx.sourceOffset(close + 2),
      children: ctx.parseInline(pos + 2, close),
    };
    ctx.add(node as unknown as Inline, pos, close + 2);
    return close + 2;
  },
};
const math: BlockExtension<true> = {
  name: "math",
  triggers: "$",
  kind: "leaf",
  open(line) {
    if (!line.source.startsWith("$$", line.firstNonspace)) return null;
    line.skipRest();
    return true;
  },
  continue: (line) =>
    line.source.slice(line.firstNonspace, line.lineEnd).trim() === "$$" ? "close" : "continue",
  finish: (_s, b) =>
    ({ type: "math", start: b.start, end: b.end, value: b.lines.length }) as unknown as Block,
};

export const CONFIGS: readonly [string, Parser][] = [
  ["default", createParser()],
  ["commonmark", createParser({ gfm: false, alerts: false })],
  ["reference+emoji", createParser({ textDirectives: "reference", emoji: gemoji })],
  [
    "registry",
    createParser({
      unknownDirectives: "text",
      directives: {
        n: { attributes: { v: number() } },
        drop: { transform: () => null },
        note: { kind: "container" },
      },
    }),
  ],
  ["extensions", createParser({ inline: [mark], block: [math] })],
];

const minimal = { text: (v: string) => v, fragment: (c: string[]) => c.join("") };

function renderAll(tree: Root, config: string): void {
  toHtml(tree);
  toHtml(tree, { tagfilter: false, alertIcons: true });
  toText(tree);
  toElements(tree);
  render(tree, minimal);
  if (config === "default" || config === "commonmark" || config === "reference+emoji") {
    const a = toHtml(tree);
    const b = directHtml(tree);
    if (a !== b) throw new Error("toHtml differs from the direct walker");
  }
}

/** Runs all checks. `budgetMs` applies per configuration (parse + render). */
export function checkInput(
  input: string,
  budgetMs = Math.max(100, (input.length / 10_000) * 100),
): Failure | null {
  for (const [name, parser] of CONFIGS) {
    let tree: Root;
    try {
      const t0 = performance.now();
      tree = parser.parse(input).tree;
      renderAll(tree, name);
      const ms = performance.now() - t0;
      if (ms > budgetMs) {
        // Retry: rule out GC pauses and JIT warm-up.
        const t1 = performance.now();
        renderAll(parser.parse(input).tree, name);
        const again = performance.now() - t1;
        if (again > budgetMs)
          return {
            check: `${name}: time`,
            message: `${again.toFixed(1)} ms > ${budgetMs.toFixed(0)} ms budget`,
          };
      }
    } catch (err) {
      return {
        check: `${name}: throws`,
        message: err instanceof Error ? (err.stack ?? err.message) : String(err),
      };
    }
    const violations = checkInvariants(tree);
    if (violations.length > 0) {
      return {
        check: `${name}: invariants`,
        message: violations
          .slice(0, 3)
          .map((v) => `${v.path}: ${v.message}`)
          .join("; "),
      };
    }
  }
  return checkProperties(input);
}

/** Equivalence properties over the default parser. */
function checkProperties(input: string): Failure | null {
  const md = CONFIGS[0]![1];
  try {
    const html = toHtml(md.parse(input).tree);
    if (!input.includes("\r")) {
      const crlf = md.parse(input.replaceAll("\n", "\r\n")).tree;
      if (toHtml(crlf) !== html) return { check: "CRLF ≡ LF", message: "different HTML" };
      const v = checkInvariants(crlf);
      if (v.length > 0)
        return { check: "CRLF invariants", message: `${v[0]!.path}: ${v[0]!.message}` };
      const cr = md.parse(input.replaceAll("\n", "\r")).tree;
      if (toHtml(cr) !== html) return { check: "CR ≡ LF", message: "different HTML" };
    }
    if (input.charCodeAt(0) !== 0xfeff && toHtml(md.parse(`\ufeff${input}`).tree) !== html) {
      return { check: "BOM ignored", message: "different HTML" };
    }
    if (input.includes("\0") && toHtml(md.parse(input.replaceAll("\0", "\ufffd")).tree) !== html) {
      return { check: "NUL ≡ U+FFFD", message: "different HTML" };
    }
  } catch (err) {
    return {
      check: "properties: throws",
      message: err instanceof Error ? (err.stack ?? err.message) : String(err),
    };
  }
  return null;
}
