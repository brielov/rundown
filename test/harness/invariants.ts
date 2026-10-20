// AST invariants, checked over every spec example and fuzz input:
// - offsets within source bounds, start <= end;
// - children (a directive's label, then its children) ordered, non-overlapping, contained;
// - every node of a type has the same own-key order (one hidden class per type).
import type { Node, Root } from "../../src/ast.ts";

export interface Violation {
  path: string;
  message: string;
}

/** Key order per node type, as built by the factories in src/ast.ts. */
export const SHAPES: Record<string, string> = {};

function childLists(n: Node): Node[][] {
  const lists: Node[][] = [];
  if ("label" in n && Array.isArray(n.label)) lists.push(n.label as Node[]);
  if ("children" in n) lists.push(n.children as Node[]);
  return lists;
}

export function checkInvariants(tree: Root, shapes: Map<string, string> = new Map()): Violation[] {
  const out: Violation[] = [];
  const len = tree.source.length;
  if (tree.start !== 0 || tree.end !== len) {
    out.push({
      path: "root",
      message: `root range ${tree.start}-${tree.end}, source length ${len}`,
    });
  }
  const stack: [Node, string][] = [[tree, "root"]];
  while (stack.length > 0) {
    const [node, path] = stack.pop()!;
    const keys = Object.keys(node).join(",");
    const known = shapes.get(node.type);
    if (known === undefined) shapes.set(node.type, keys);
    else if (known !== keys) out.push({ path, message: `shape ${keys} != ${known}` });
    if (!(node.start >= 0 && node.end <= len && node.start <= node.end)) {
      out.push({ path, message: `bad range ${node.start}-${node.end} (source length ${len})` });
    }
    let prevEnd = node.start;
    let i = 0;
    for (const list of childLists(node)) {
      for (const child of list) {
        const p = `${path}/${i++}:${child.type}`;
        if (child.start < prevEnd) {
          out.push({
            path: p,
            message: `starts at ${child.start}, before previous end ${prevEnd}`,
          });
        }
        if (child.end > node.end) {
          out.push({ path: p, message: `ends at ${child.end}, after parent end ${node.end}` });
        }
        prevEnd = Math.max(prevEnd, child.end);
        stack.push([child, p]);
      }
    }
  }
  return out;
}
