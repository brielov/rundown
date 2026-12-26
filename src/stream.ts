import { blocks as parse } from "./block.ts";
import { toHtml } from "./html.ts";
import { st } from "./inline.ts";

/** Renders a text that arrives in pieces: see "Streaming" in docs/v2-design.md. */
export function stream<T = string>(sink: () => T = toHtml as any) {
  const blocks: T[] = [];
  // This stream's link definitions. The core clears st.refs when a parse starts: not this map.
  const refs: typeof st.refs = new Map();
  refs.clear = () => {};
  // Final blocks whose references a later write can change, by index: their source.
  const late = new Map<number, string>();
  let text = ""; // the pending text
  let done = 0; // number of final blocks
  let kept = 0; // number of definitions that come from final text
  let cr = ""; // a held-back "\r"
  let was = false; // the previous parse had definitions in pending text
  return {
    blocks,
    write(piece: string): number {
      const all = cr + piece;
      cr = all.at(-1) === "\r" ? "\r" : "";
      text += (cr ? all.slice(0, -1) : all).replace(/\r\n?/g, "\n");
      if (refs.size > kept) for (const k of [...refs.keys()].slice(kept)) refs.delete(k);
      const prev = st.refs;
      st.refs = refs;
      let at = blocks.length;
      const notes: [number, number, number, number, number][] = [];
      let res: T[];
      try {
        res = parse(text, (start, end, size, closed) => {
          const v = sink();
          notes.push([start, end, st.miss, size, closed]);
          return v;
        }) as T[];
        const now = refs.size > kept;
        if (now || was) {
          for (const [j, src] of late) {
            const [v] = parse(src, sink) as T[];
            if (v !== blocks[j]) {
              blocks[j] = v!;
              at = Math.min(at, j);
            }
          }
        }
        was = now;
      } finally {
        st.refs = prev;
      }
      let j = 0;
      while (j < res.length && done + j < blocks.length && res[j] === blocks[done + j]) j++;
      at = Math.min(at, done + j);
      for (let q = 0; q < res.length; q++) blocks[done + q] = res[q]!;
      // Setting a length is a call into the engine: only when the text now has fewer blocks.
      if (blocks.length > done + res.length) blocks.length = done + res.length;
      const nl = text.lastIndexOf("\n");
      let k = 0;
      let cut = 0;
      while (k < notes.length && notes[k]![4] <= nl) {
        const [start, end, miss, size] = notes[k]!;
        // A block that looked up an undefined reference, or that had definitions after it: a
        // later write can change what its references find.
        // With its last line ending: the block's last line can be a blank line of its own (in
        // a code block that the end of a list item closes).
        if (miss >= 0 || size < refs.size) late.set(done + k, "\n" + text.slice(start, end + 1));
        kept = size;
        cut = end;
        k++;
      }
      if (k) {
        done += k;
        text = text.slice(cut);
      }
      return at;
    },
  };
}
