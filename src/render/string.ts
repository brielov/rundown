// String renderers: `render` with string output. `fragment` concatenates; `text` returns the
// value unchanged unless overridden (e.g. escaped, for HTML).
import type { Text } from "../ast.ts";
import type { DirectiveCallback, NodeCallbacks, Renderer } from "./render.ts";

export interface StringRendererOptions {
  text?: (value: string, node: Text) => string;
  nodes?: NodeCallbacks<string>;
  directives?: Record<string, DirectiveCallback<string>>;
  unknownDirective?: DirectiveCallback<string>;
}

/** Concatenates rendered children (a plain loop beats `Array#join` for short arrays). */
export function join(children: string[]): string {
  const n = children.length;
  if (n === 0) return "";
  if (n === 1) return children[0]!;
  let s = children[0]!;
  for (let i = 1; i < n; i++) s += children[i]!;
  return s;
}

const identity = (value: string): string => value;

/**
 * A `Renderer<string>`: missing node callbacks concatenate their children. Same semantics as
 * any `render` renderer; reuse the result across renders.
 */
export function createStringRenderer(overrides: StringRendererOptions = {}): Renderer<string> {
  return {
    text: overrides.text ?? identity,
    fragment: join,
    nodes: overrides.nodes,
    directives: overrides.directives,
    unknownDirective: overrides.unknownDirective,
  };
}
