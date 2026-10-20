// Type-level checks (bun check): spec inference for transforms and render callbacks.
import { createParser, defineDirective, number } from "../../src/index.ts";
const note = defineDirective({
  kind: "container",
  transform: (node) => {
    const s: "alert" | "directive" = node.source;
    void s;
  },
});
const n = defineDirective({
  kind: ["text", "leaf"],
  attributes: { x: number() },
  transform: (node) => {
    const v: number = node.data.x;
    void v;
  },
});
const md = createParser({
  directives: {
    note,
    n,
    inline: {
      kind: "text",
      transform: (node) => {
        void node.name;
      },
    },
  },
});
md.renderers<string>({
  n: (node) => {
    const v: number | undefined = node.data?.x;
    void v;
    return null;
  },
});
