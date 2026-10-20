// Parser entry points. Phase 1 stub: produces an empty tree.
import { root, type Root } from "./ast.ts";
import type { Diagnostic, ParseOptions } from "./options.ts";

export interface ParseResult {
  tree: Root;
  diagnostics: Diagnostic[];
}

export interface Parser {
  parse(src: string): ParseResult;
}

export function createParser(options: ParseOptions = {}): Parser {
  void options;
  return {
    parse(src: string): ParseResult {
      return { tree: root(src, []), diagnostics: [] };
    },
  };
}

const defaultParser = createParser();

export function parse(src: string, options?: ParseOptions): ParseResult {
  return options === undefined ? defaultParser.parse(src) : createParser(options).parse(src);
}
