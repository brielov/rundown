// Parser entry points.
import type { Root } from "./ast.ts";
import { buildTree } from "./block/build.ts";
import { BlockParser } from "./block/parser.ts";
import { resolveOptions, type Diagnostic, type ParseOptions } from "./options.ts";

export interface ParseResult {
  tree: Root;
  diagnostics: Diagnostic[];
}

export interface Parser {
  parse(src: string): ParseResult;
}

export function createParser(options: ParseOptions = {}): Parser {
  const resolved = resolveOptions(options);
  return {
    parse(src: string): ParseResult {
      const blocks = new BlockParser(src, resolved);
      blocks.parse();
      return { tree: buildTree(blocks, resolved), diagnostics: [] };
    },
  };
}

const defaultParser = createParser();

export function parse(src: string, options?: ParseOptions): ParseResult {
  return options === undefined ? defaultParser.parse(src) : createParser(options).parse(src);
}
