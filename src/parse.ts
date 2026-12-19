// Parser entry points. `createParser` compiles options, extensions and the directive
// registry once; `parse` uses a cached default parser.
import type { Root } from "./ast.ts";
import { buildTree, type BuildConfig } from "./block/build.ts";
import { BlockParser } from "./block/parser.ts";
import { containerDirectiveBlock, leafDirectiveBlock } from "./directives/blocks.ts";
import { describeDirectives, type DescribeOptions } from "./directives/describe.ts";
import {
  applyRegistry,
  DirectiveRecord,
  type DirectiveSpec,
  type DirectiveSpecs,
  type RegisteredNode,
  type UnknownDirectives,
} from "./directives/registry.ts";
import type { BlockExtension, InlineExtension } from "./extension.ts";
import { emojiExtension } from "./inline/emoji.ts";
import { resolveOptions, type Diagnostic, type ParseOptions } from "./options.ts";
import type { DirectiveCallback, RenderContext } from "./render/render.ts";
import { createStream, type MarkdownStream, type RangeResult } from "./stream.ts";
import { withNulMode } from "./util/unescape.ts";

export interface ParseResult {
  tree: Root;
  diagnostics: Diagnostic[];
}

export interface ParserConfig<D extends DirectiveSpecs = DirectiveSpecs> extends ParseOptions {
  /**
   * Registered directives by name. Use `defineDirective` for transforms typed from the
   * spec; inline specs get the general node types.
   */
  directives?: D & Record<string, DirectiveSpec>;
  /**
   * What to do with directives whose name isn't registered: `"keep"` (default) leaves them
   * as nodes, `"text"` turns them back into their literal source text, `"error"` keeps them
   * and adds a diagnostic. GitHub alerts are never "unknown".
   */
  unknownDirectives?: UnknownDirectives;
  /** Inline syntax extensions (after built-ins on shared triggers, unless `before`). */
  inline?: readonly InlineExtension[];
  /** Block syntax extensions (tried after built-in block starts). */
  // oxlint-disable-next-line typescript/no-explicit-any
  block?: readonly BlockExtension<any>[];
}

/** Render callbacks for registered directives, with `node.data` typed from their schemas. */
export type DirectiveRenderers<D extends DirectiveSpecs, T> = {
  [K in keyof D]?: (node: RegisteredNode<D[K]>, children: T[], ctx: RenderContext<T>) => T | null;
};

export interface Parser<D extends DirectiveSpecs = DirectiveSpecs> {
  /** Parses a document. Never throws; problems are returned as diagnostics. */
  parse(src: string): ParseResult;
  /**
   * Starts an incremental parse for a document that arrives in chunks. Each update equals
   * `parse` of the source so far; top-level blocks that can't change are parsed only once.
   */
  stream(): MarkdownStream;
  /**
   * Types render callbacks for the registered directives (identity at runtime): pass the
   * result as `directives` to `render`/`toHtml`.
   */
  renderers<T>(callbacks: DirectiveRenderers<D, T>): Record<string, DirectiveCallback<T>>;
  /**
   * Markdown describing the registered directives for a language model's prompt (see
   * `describeDirectives`), with this parser's `textDirectives` and `unknownDirectives`.
   */
  describeDirectives(
    options?: Omit<DescribeOptions, "textDirectives" | "unknownDirectives">,
  ): string;
}

export function createParser<const D extends DirectiveSpecs = {}>(
  config: ParserConfig<D> = {},
): Parser<D> {
  const options = resolveOptions(config);
  const inline: InlineExtension[] = [...(config.inline ?? [])];
  if (options.emoji !== null) inline.push(emojiExtension(options.emoji));
  // Directives are built on the public block extension interface; user extensions follow.
  const block: BlockExtension[] = [
    leafDirectiveBlock as BlockExtension,
    containerDirectiveBlock as BlockExtension,
    ...((config.block ?? []) as BlockExtension[]),
  ];
  const specs = new Map<string, DirectiveSpec>();
  if (config.directives !== undefined) {
    for (const name of Object.keys(config.directives)) {
      specs.set(name, config.directives[name] as DirectiveSpec);
    }
  }
  const described: Record<string, DirectiveSpec> = Object.create(null);
  for (const [name, spec] of specs) described[name] = spec;
  const unknown = config.unknownDirectives ?? "keep";
  // Zero cost unless something has to happen to directives after parsing.
  const registry = specs.size > 0 || unknown !== "keep";

  function parseRange(src: string, from: number, to: number): RangeResult {
    const diagnostics: Diagnostic[] = [];
    const record = registry ? new DirectiveRecord(specs) : null;
    const build: BuildConfig = { options, inline, record };
    return withNulMode(
      src,
      () => {
        const blocks = new BlockParser(src, options, block, from, to);
        blocks.parse();
        const cut = lastCut(src, from, to, blocks.root.children);
        const tree = buildTree(blocks, build);
        if (record !== null) applyRegistry(tree, record, unknown, diagnostics);
        return { tree, diagnostics, cut };
      },
      from,
      to,
    );
  }

  return {
    parse(src: string): ParseResult {
      const { tree, diagnostics } = parseRange(src, 0, src.length);
      return { tree, diagnostics };
    },
    stream() {
      return createStream(parseRange);
    },
    renderers<T>(callbacks: DirectiveRenderers<D, T>) {
      return callbacks as unknown as Record<string, DirectiveCallback<T>>;
    },
    describeDirectives(describe = {}) {
      // From what `parse` uses, not `config`, which the caller may change afterwards.
      return describeDirectives(described, {
        ...describe,
        textDirectives: options.strictTextDirectives ? "strict" : "reference",
        unknownDirectives: unknown,
      });
    },
  };
}

const defaultParser = createParser();

/** Parses with default options (or the given ones). Never throws. */
export function parse(src: string, options?: ParserConfig): ParseResult {
  return options === undefined ? defaultParser.parse(src) : createParser(options).parse(src);
}

/**
 * The line start of the last top-level block whose first line is complete, or -1. Blocks
 * before it are final: a complete line that starts a block can't become part of an earlier
 * one, whatever follows. (An incomplete one can: "```" opens a fence, "```a`" doesn't.)
 */
function lastCut(
  s: string,
  from: number,
  to: number,
  children: readonly { start: number }[],
): number {
  let i = children.length - 1;
  if (i < 0) return -1;
  if (!lineComplete(s, children[i]!.start, to)) i--;
  if (i < 0) return -1;
  let p = children[i]!.start;
  while (p > from) {
    const c = s.charCodeAt(p - 1);
    if (c === 10 || c === 13) break;
    p--;
  }
  return p;
}

function lineComplete(s: string, at: number, to: number): boolean {
  for (let i = at; i < to; i++) {
    const c = s.charCodeAt(i);
    if (c === 10 || c === 13) return true;
  }
  return false;
}
