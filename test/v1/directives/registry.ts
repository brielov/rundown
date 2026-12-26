// The directive registry: post-parse validation, attribute coercion and transforms for
// registered directive names. It runs only when a parser has registered directives or
// `unknownDirectives !== "keep"`; otherwise the parser records nothing and this never runs.
import {
  paragraph,
  text,
  type Block,
  type ContainerDirective,
  type DirectiveNode,
  type Inline,
  type LeafDirective,
  type Node,
  type Root,
  type TextDirective,
} from "../ast.ts";
import type { Diagnostic } from "../options.ts";
import type { AttributeSchemas, DataOf } from "./schema.ts";

export type DirectiveKind = "text" | "leaf" | "container";

/** The node type of a directive kind, with typed data. */
export type DirectiveNodeOfKind<K extends DirectiveKind, Data> = K extends "text"
  ? TextDirective<Data>
  : K extends "leaf"
    ? LeafDirective<Data>
    : ContainerDirective<Data>;

export interface TransformContext {
  readonly tree: Root;
  readonly source: string;
  /** Reports a diagnostic (defaults: severity "error", the directive's range). */
  report(
    message: string,
    options?: { code?: string; severity?: Diagnostic["severity"]; start?: number; end?: number },
  ): void;
}

/** What a transform returns: a replacement node, `null` to remove the node, or nothing to keep it. */
export type TransformResult = Node | null | undefined | void;

export interface DirectiveSpec<
  A extends AttributeSchemas = AttributeSchemas,
  K extends DirectiveKind = DirectiveKind,
> {
  /** Allowed kinds (default: all). A directive used with another kind gets a diagnostic. */
  kind?: K | readonly K[];
  /** Attribute schemas; coerced values become the node's `data`. */
  attributes?: A;
  /**
   * Whether attributes without a schema are allowed (default true). With `false`, each one
   * gets an `"unknown-attribute"` diagnostic and the node keeps `data: null`.
   */
  additionalAttributes?: boolean;
  /**
   * Whether attribute names may repeat (default true). With false, each repeat gets a
   * "duplicate-attribute" diagnostic, including shorthand for id and class.
   */
  duplicateAttributes?: boolean;
  /** What the directive does. This and the fields below are for `describeDirectives`. */
  description?: string;
  /** What the `[label]` holds. Leave it out if the directive takes no label. */
  label?: string;
  /** What goes inside a container directive. */
  content?: string;
  /** Example uses, in Markdown. */
  examples?: readonly string[];
  /**
   * Replace or annotate the node; runs after coercion succeeded. (Method syntax on purpose:
   * specific specs stay assignable to the general `DirectiveSpec`.)
   */
  transform?(node: DirectiveNodeOfKind<K, DataOf<A>>, ctx: TransformContext): TransformResult;
}

// Specs are heterogeneous by design (each name has its own schema and kinds).
// oxlint-disable-next-line typescript/no-explicit-any
export type DirectiveSpecs = Record<string, DirectiveSpec<any, any>>;

/**
 * Defines a directive spec with its attribute and kind types inferred, so `transform`
 * receives precisely typed nodes. (Inline specs in `createParser` get the general types.)
 */
export function defineDirective<
  const A extends AttributeSchemas = {},
  const K extends DirectiveKind = DirectiveKind,
>(spec: DirectiveSpec<A, K>): DirectiveSpec<A, K> {
  return spec;
}

/** The node a registered spec produces at render time (`data` is null if coercion failed). */
export type RegisteredNode<S> =
  S extends DirectiveSpec<infer A, infer K>
    ? DirectiveNodeOfKind<K, DataOf<A> | null>
    : DirectiveNode;

export type UnknownDirectives = "keep" | "text" | "error";

/** Directives recorded during a parse: node, the array holding it, and its index there. */
export class DirectiveRecord {
  /** `null` marks a reserved entry whose node never turned out to be a directive. */
  readonly nodes: (DirectiveNode | null)[] = [];
  readonly arrays: unknown[][] = [];
  readonly indices: number[] = [];
  /** Source ranges of attribute values by key (last occurrence wins, like the values). */
  readonly ranges = new Map<DirectiveNode, Record<string, [number, number]>>();

  // Allocate only when a directive that disallows repeats actually has one.
  duplicates?: Map<DirectiveNode, Diagnostic[]>;

  readonly specs: ReadonlyMap<string, DirectiveSpec>;

  constructor(specs: ReadonlyMap<string, DirectiveSpec>) {
    this.specs = specs;
  }

  add(node: DirectiveNode, array: unknown[], index: number): void {
    this.nodes.push(node);
    this.arrays.push(array);
    this.indices.push(index);
  }

  /**
   * Reserves an entry at the current position, for a container built after its children:
   * filling it later with `set` keeps entries in document order.
   */
  reserve(): number {
    this.nodes.push(null);
    this.arrays.push([]);
    this.indices.push(-1);
    return this.nodes.length - 1;
  }

  set(slot: number, node: DirectiveNode, array: unknown[], index: number): void {
    this.nodes[slot] = node;
    this.arrays[slot] = array;
    this.indices[slot] = index;
  }
}

/** Records attribute value ranges from scanner output (pairs + ranges, mapped by `toSource`). */
export function recordRanges(
  record: DirectiveRecord,
  node: DirectiveNode,
  pairs: readonly string[],
  ranges: readonly number[],
  toSource: (offset: number) => number,
): void {
  if (pairs.length === 0) return;
  const out: Record<string, [number, number]> = Object.create(null);
  let duplicates: Diagnostic[] | undefined;
  for (let i = 0; i < pairs.length / 2; i++) {
    const key = pairs[i * 2]!;
    if (out[key] !== undefined && record.specs.get(node.name)?.duplicateAttributes === false) {
      duplicates ??= [];
      duplicates.push({
        severity: "error",
        code: "duplicate-attribute",
        message: `Directive "${node.name}" repeats attribute "${key}". Use it only once.`,
        start: toSource(ranges[i * 4]!),
        end: toSource(ranges[i * 4 + 1]!),
      });
    }
    out[key] = [toSource(ranges[i * 4 + 2]!), toSource(ranges[i * 4 + 3]!)];
  }
  if (duplicates) {
    record.duplicates ??= new Map();
    record.duplicates.set(node, duplicates);
  }
  record.ranges.set(node, out);
}

function kindOf(node: DirectiveNode): DirectiveKind {
  return node.type === "textDirective"
    ? "text"
    : node.type === "leafDirective"
      ? "leaf"
      : "container";
}

/** Literal source replacement for an unknown directive (`unknownDirectives: "text"`). */
function literal(node: DirectiveNode, source: string): Node[] {
  const raw = (start: number, end: number): Inline => text(start, end, source.slice(start, end));
  if (node.type === "textDirective") return [raw(node.start, node.end)];
  if (node.type === "leafDirective")
    return [paragraph(node.start, node.end, [raw(node.start, node.end)])];
  // Container: the opening fence line, the content, and the closing fence line if closed.
  let openEnd = node.start;
  while (
    openEnd < node.end &&
    source.charCodeAt(openEnd) !== 10 &&
    source.charCodeAt(openEnd) !== 13
  )
    openEnd++;
  const out: Node[] = [paragraph(node.start, openEnd, [raw(node.start, openEnd)])];
  const last = node.children[node.children.length - 1];
  const contentEnd = last === undefined ? openEnd : last.end;
  let closeStart = node.end;
  while (closeStart > contentEnd && source.charCodeAt(closeStart - 1) === 58) closeStart--;
  const closed = node.end - closeStart >= 3 && closeStart > openEnd;
  for (const child of node.children as Block[]) out.push(child); // no spread: may be huge
  if (closed) out.push(paragraph(closeStart, node.end, [raw(closeStart, node.end)]));
  return out;
}

/** `array.splice(index, 1, ...items)` without spreading (items may be huge). */
function replaceAt(array: unknown[], index: number, items: readonly unknown[]): void {
  const n = items.length;
  if (n === 1) {
    array[index] = items[0];
    return;
  }
  const tail = array.length - index - 1;
  const oldLength = array.length;
  array.length = oldLength + n - 1;
  if (n > 1) for (let i = tail - 1; i >= 0; i--) array[index + n + i] = array[index + 1 + i];
  else for (let i = 0; i < tail; i++) array[index + i] = array[index + 1 + i];
  for (let i = 0; i < n; i++) array[index + i] = items[i];
}

/** Applies registered specs and the unknown-directive policy, in reverse document order. */
export function applyRegistry(
  tree: Root,
  record: DirectiveRecord,
  unknown: UnknownDirectives,
  diagnostics: Diagnostic[],
): void {
  const source = tree.source;
  const specs = record.specs;
  for (let i = record.nodes.length - 1; i >= 0; i--) {
    const node = record.nodes[i];
    if (node == null) continue; // reserved for a container that is not a directive
    const array = record.arrays[i]!;
    const index = record.indices[i]!;
    if (array[index] !== node) continue;
    const spec = specs.get(node.name);
    if (spec === undefined) {
      // Alerts are a built-in concept, never "unknown".
      if (node.type === "containerDirective" && node.source === "alert") continue;
      if (unknown === "error") {
        const known = specs.size > 0 ? ` (known directives: ${[...specs.keys()].join(", ")})` : "";
        diagnostics.push({
          severity: "error",
          code: "unknown-directive",
          message: `Unknown directive "${node.name}"${known}`,
          start: node.start,
          end: node.end,
        });
      } else if (unknown === "text") {
        replaceAt(array, index, literal(node, source));
      }
      continue;
    }
    const kind = kindOf(node);
    if (spec.kind !== undefined) {
      const kinds: readonly DirectiveKind[] =
        typeof spec.kind === "string" ? [spec.kind] : spec.kind;
      if (!kinds.includes(kind)) {
        diagnostics.push({
          severity: "error",
          code: "directive-kind",
          message: `Directive "${node.name}" is a ${kinds.join(" or ")} directive, not a ${kind} directive`,
          start: node.start,
          end: node.end,
        });
        continue;
      }
    }
    // Coerce attributes.
    // Null prototype, like `node.attributes`: an attribute may be called `__proto__`.
    const data: Record<string, unknown> = Object.create(null);
    const duplicates = record.duplicates?.get(node);
    if (duplicates) for (const error of duplicates) diagnostics.push(error);
    let valid = duplicates === undefined;
    const schemas = spec.attributes;
    const ranges = record.ranges.get(node);
    if (spec.additionalAttributes === false) {
      for (const key of Object.keys(node.attributes)) {
        if (schemas !== undefined && Object.hasOwn(schemas, key)) continue;
        valid = false;
        const range = ranges?.[key];
        const allowed = schemas === undefined ? [] : Object.keys(schemas);
        diagnostics.push({
          severity: "error",
          code: "unknown-attribute",
          message: `Directive "${node.name}" has no attribute "${key}" (${allowed.length > 0 ? `allowed: ${allowed.join(", ")}` : "it takes no attributes"})`,
          start: range ? range[0] : node.start,
          end: range ? range[1] : node.end,
        });
      }
    }
    if (schemas !== undefined) {
      for (const key of Object.keys(schemas)) {
        const s = schemas[key]!;
        if (!Object.hasOwn(node.attributes, key)) {
          if (s.optional) data[key] = s.default;
          else {
            valid = false;
            diagnostics.push({
              severity: "error",
              code: "missing-attribute",
              message: `Directive "${node.name}" requires attribute "${key}" (${s.expected})`,
              start: node.start,
              end: node.end,
            });
          }
          continue;
        }
        const r = s.coerce(node.attributes[key]!);
        if (r.ok) data[key] = r.value;
        else {
          valid = false;
          const range = ranges?.[key];
          diagnostics.push({
            severity: "error",
            code: "invalid-attribute",
            message: `Directive "${node.name}", attribute "${key}": ${r.message}`,
            start: range ? range[0] : node.start,
            end: range ? range[1] : node.end,
          });
        }
      }
    }
    if (!valid) continue;
    node.data = data;
    if (spec.transform === undefined) continue;
    const ctx: TransformContext = {
      tree,
      source,
      report(message, options = {}) {
        diagnostics.push({
          severity: options.severity ?? "error",
          code: options.code ?? "directive",
          message,
          start: options.start ?? node.start,
          end: options.end ?? node.end,
        });
      },
    };
    let result: TransformResult;
    try {
      result = spec.transform(node as never, ctx);
    } catch (err) {
      diagnostics.push({
        severity: "error",
        code: "transform-error",
        message: `Directive "${node.name}" transform failed: ${err instanceof Error ? err.message : String(err)}`,
        start: node.start,
        end: node.end,
      });
      continue;
    }
    if (result === null) array.splice(index, 1);
    else if (result !== undefined && result !== node) array[index] = result;
  }
}
