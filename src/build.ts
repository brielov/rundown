import { blocks, type Builder } from "./block.ts";
import { E, inline, rewind, st, ta, tk, tn, tp } from "./inline.ts";

/** Finish reading the shared tape before a builder can start another parse. */
export function build<T>(src: string, B: Builder<T>): T[] {
  const events: any[] = [];
  const walk = (i: number, end: number) => {
    for (; i < end; i++) {
      const k = tk[i];
      if (k === E.INL) {
        const b = tn;
        if (inline(ta[i], tp[i])) {
          walk(b, tn);
          rewind(b);
        } else events.push(ta[i]);
      } else if (k === E.TEXT) events.push(ta[i]);
      else if (k === E.OPEN || k === E.VOID) events.push(k, ta[i], tp[i]);
      else if (k === E.CLOSE) events.push(k);
    }
  };
  blocks(src, () => walk(st.base, st.end));

  const stack: any[] = [];
  let cur: T[] = [];
  for (let i = 0; i < events.length;) {
    const k = events[i++];
    if (k === E.OPEN) {
      stack.push(cur, events[i++], events[i++]);
      cur = [];
    } else if (k === E.CLOSE) {
      const props = stack.pop();
      const name = stack.pop();
      const node = B.element(name, props, cur);
      cur = stack.pop();
      cur.push(node);
    } else if (k === E.VOID) cur.push(B.element(events[i++], events[i++], null));
    else {
      let text = k;
      while (typeof events[i] === "string") text += events[i++];
      if (text) cur.push(B.text(text));
    }
  }
  return cur;
}
