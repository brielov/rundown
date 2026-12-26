// The output primitive: walks a tree and folds it into any output type `T` through
// user callbacks. Iterative (explicit frame stack), so arbitrarily deep trees render
// without growing the JS call stack.
import type {
  Definition,
  DirectiveNode,
  FootnoteDefinition,
  Node,
  NodeOf,
  NodeType,
  Parent,
  Root,
  Text,
} from "../ast.ts";
import { lineIndex, type Point } from "../position.ts";
import { normalizeLabel } from "../util/normalize.ts";

/**
 * What a callback sees besides the node and its rendered children. One context object is
 * reused for the whole walk: read from it during the callback, don't keep it.
 */
export interface RenderContext<T> {
  readonly root: Root;
  readonly source: string;
  /** Ancestors of the current node, root first. Live view: copy it to keep it. */
  readonly parents: readonly Parent[];
  /** The direct parent, or `null` for the root. */
  readonly parent: Parent | null;
  /** Index of the current node among its parent's children (or a directive's label). */
  readonly index: number;
  /** `true` when the current node is a direct child of an item in a tight list. */
  readonly tight: boolean;
  /** 1-based line/column of a source offset (built lazily, cached per tree). */
  point(offset: number): Point;
  /** Link reference definition by label (normalized for you). */
  definition(label: string): Definition | undefined;
  /** Footnote definition by label (normalized for you). */
  footnote(label: string): FootnoteDefinition | undefined;
  /**
   * Renders other nodes (e.g. a container directive's `label`, or footnote definitions)
   * as if they were children of the current node. Results omit `null`s.
   */
  render(nodes: readonly Node[]): T[];
}

export type NodeCallback<K extends NodeType, T> = (
  node: NodeOf<K>,
  children: T[],
  ctx: RenderContext<T>,
) => T | null;

export type DirectiveCallback<T> = (
  node: DirectiveNode,
  children: T[],
  ctx: RenderContext<T>,
) => T | null;

export type NodeCallbacks<T> = { [K in Exclude<NodeType, "text">]?: NodeCallback<K, T> };

/**
 * Callbacks for `render`. For a node without a callback, its rendered children are combined
 * with `fragment`. A callback returning `null` omits the node from its parent's children.
 *
 * Children of text and leaf directives are their rendered `label`; children of container
 * directives are their rendered body (render the label with `ctx.render(node.label)`).
 * Directive dispatch order: `directives[name]`, then `unknownDirective`, then `nodes[type]`.
 */
export interface Renderer<T> {
  text(value: string, node: Text): T;
  fragment(children: T[]): T;
  nodes?: NodeCallbacks<T>;
  directives?: Record<string, DirectiveCallback<T>>;
  unknownDirective?: DirectiveCallback<T>;
}

type AnyCallback<T> = (node: Node, children: T[], ctx: RenderContext<T>) => T | null;

interface Compiled<T> {
  renderer: Renderer<T>;
  nodes: Record<string, AnyCallback<T> | undefined>;
  directives: Map<string, AnyCallback<T>>;
  unknownDirective: AnyCallback<T> | undefined;
}

const compiledCache = new WeakMap<object, Compiled<unknown>>();

function compile<T>(renderer: Renderer<T>): Compiled<T> {
  let c = compiledCache.get(renderer) as Compiled<T> | undefined;
  if (c !== undefined) return c;
  // A `__proto__: null` literal stays a fast-mode object on V8 (`Object.create(null)` is a
  // hash table), and has no inherited keys like `constructor`.
  const nodes: Record<string, AnyCallback<T> | undefined> = { __proto__: null } as never;
  if (renderer.nodes) {
    for (const key of Object.keys(renderer.nodes)) {
      const fn = (renderer.nodes as Record<string, unknown>)[key];
      if (typeof fn === "function") nodes[key] = fn as AnyCallback<T>;
    }
  }
  const directives = new Map<string, AnyCallback<T>>();
  if (renderer.directives) {
    for (const key of Object.keys(renderer.directives)) {
      const fn = renderer.directives[key];
      if (typeof fn === "function") directives.set(key, fn as AnyCallback<T>);
    }
  }
  const unknownDirective = renderer.unknownDirective as AnyCallback<T> | undefined;
  // Directive dispatch (by name, then unknownDirective, then the type callback) is folded
  // into the type table here, so the per-node `call` stays a plain table lookup.
  if (directives.size > 0 || unknownDirective !== undefined) {
    for (const type of ["textDirective", "leafDirective", "containerDirective"]) {
      const base = nodes[type];
      nodes[type] = (node, children, ctx) => {
        const fn = directives.get((node as DirectiveNode).name) ?? unknownDirective ?? base;
        return fn === undefined ? renderer.fragment(children) : fn(node, children, ctx);
      };
    }
  }
  c = { renderer, nodes, directives, unknownDirective };
  compiledCache.set(renderer, c as Compiled<unknown>);
  return c;
}

const EMPTY: never[] = Object.freeze([]) as unknown as never[];

/** Nesting depth rendered by recursion before switching to the explicit stack. */
const MAX_RECURSION = 256;

/** Children a renderer walks for a node: `label` for text/leaf directives. */
function childrenOf(node: Node): readonly Node[] | undefined {
  if (node.type === "textDirective" || node.type === "leafDirective") return node.label;
  return (node as { children?: Node[] }).children;
}

class Walker<T> implements RenderContext<T> {
  readonly root: Root;
  readonly source: string;
  readonly parents: Parent[];
  index = 0;
  private readonly c: Compiled<T>;
  /** The node whose callback is running (for `render`). */
  private current: Node | null = null;

  // Frame stack (struct of arrays). The node of frame i is `parents[base + i]`.
  private readonly kids: (readonly Node[])[] = [];
  private readonly pos: number[] = [];
  private readonly out: T[][] = [];
  private readonly idx: number[] = [];

  constructor(c: Compiled<T>, root: Root, parents: Parent[]) {
    this.c = c;
    this.root = root;
    this.source = root.source;
    this.parents = parents;
  }

  get parent(): Parent | null {
    const p = this.parents;
    return p.length === 0 ? null : p[p.length - 1]!;
  }

  get tight(): boolean {
    const p = this.parents;
    const n = p.length;
    if (n < 2) return false;
    const item = p[n - 1]!;
    const list = p[n - 2]!;
    return item.type === "listItem" && list.type === "list" && list.tight;
  }

  point(offset: number): Point {
    return lineIndex(this.root).point(offset);
  }

  definition(label: string): Definition | undefined {
    return this.root.definitions.get(normalizeLabel(label));
  }

  footnote(label: string): FootnoteDefinition | undefined {
    return this.root.footnotes.get(normalizeLabel(label));
  }

  render(nodes: readonly Node[]): T[] {
    const parents = this.parents.slice();
    const cur = this.current;
    if (cur !== null && childrenOf(cur) !== undefined) parents.push(cur as Parent);
    return new Walker(this.c, this.root, parents).walk(nodes);
  }

  /** Calls the callback for one node whose children are already rendered. */
  private call(node: Node, children: T[], index: number): T | null {
    const c = this.c;
    this.index = index;
    this.current = node;
    const type = node.type;
    if (type === "text") return c.renderer.text(node.value, node);
    const fn = c.nodes[type];
    return fn === undefined ? c.renderer.fragment(children) : fn(node, children, this);
  }

  /** Renders `nodes` as siblings; returns the non-null results. */
  walk(nodes: readonly Node[]): T[] {
    return this.list(nodes, 0);
  }

  /**
   * Renders siblings recursively while shallow (no frame-stack bookkeeping); subtrees deeper
   * than `MAX_RECURSION` continue on the explicit stack of `deep`.
   */
  private list(nodes: readonly Node[], depth: number): T[] {
    const result: T[] = [];
    const renderer = this.c.renderer;
    const parents = this.parents;
    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i]!;
      const type = node.type;
      let r: T | null;
      if (type === "text") {
        // Text is the most common node: skip the children lookup and the dispatch.
        this.index = i;
        this.current = node;
        r = renderer.text(node.value, node);
      } else {
        // `childrenOf`, with the type already read (each read is a megamorphic load).
        const ch =
          type === "textDirective" || type === "leafDirective"
            ? (node as DirectiveNode).label
            : (node as { children?: Node[] }).children;
        let rendered: T[] = EMPTY;
        if (ch !== undefined && ch.length > 0) {
          parents.push(node as Parent);
          rendered = depth < MAX_RECURSION ? this.list(ch, depth + 1) : this.deep(ch);
          parents.pop();
        }
        this.index = i;
        this.current = node;
        const fn = this.c.nodes[type];
        r = fn === undefined ? renderer.fragment(rendered) : fn(node, rendered, this);
      }
      if (r !== null) result.push(r);
    }
    this.current = null;
    return result;
  }

  /** `walk` on an explicit frame stack: any depth. */
  private deep(nodes: readonly Node[]): T[] {
    const result: T[] = [];
    const parents = this.parents;
    const kids = this.kids;
    const pos = this.pos;
    const out = this.out;
    const idx = this.idx;
    const renderer = this.c.renderer;
    const base = kids.length;
    let top = base - 1;

    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i]!;
      const ch = childrenOf(node);
      if (ch === undefined || ch.length === 0) {
        const r = this.call(node, EMPTY, i);
        if (r !== null) result.push(r);
        continue;
      }
      // Descend iteratively.
      parents.push(node as Parent);
      kids.push(ch);
      pos.push(0);
      out.push([]);
      idx.push(i);
      top++;
      while (top >= base) {
        const list = kids[top]!;
        const p = pos[top]!;
        if (p < list.length) {
          pos[top] = p + 1;
          const child = list[p]!;
          // Text is the most common node: skip the children lookup and the dispatch.
          if (child.type === "text") {
            this.index = p;
            this.current = child;
            const r = renderer.text(child.value, child);
            if (r !== null) out[top]!.push(r);
            continue;
          }
          const cc = childrenOf(child);
          if (cc === undefined || cc.length === 0) {
            const r = this.call(child, EMPTY, p);
            if (r !== null) out[top]!.push(r);
          } else {
            parents.push(child as Parent);
            kids.push(cc);
            pos.push(0);
            out.push([]);
            idx.push(p);
            top++;
          }
          continue;
        }
        // Exit frame `top`.
        const done = parents.pop()!;
        const rendered = out.pop()!;
        const at = idx.pop()!;
        kids.pop();
        pos.pop();
        top--;
        const r = this.call(done, rendered, at);
        if (r !== null) {
          if (top >= base) out[top]!.push(r);
          else result.push(r);
        }
      }
    }
    this.current = null;
    return result;
  }
}

/** Renders a tree with `renderer`. Never recurses on the JS stack. */
export function render<T>(tree: Root, renderer: Renderer<T>): T {
  const c = compile(renderer);
  const w = new Walker(c, tree, []);
  const r = w.walk([tree]);
  return r.length === 0 ? renderer.fragment([]) : r[0]!;
}
