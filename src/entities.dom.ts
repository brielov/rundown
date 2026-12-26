// Browser build: the DOM decodes named and numeric references, so they decode exactly as HTML parses them.
const cache = new Map<string, string | undefined>();
let el: any;
declare const document: any;

/** Decodes the name between `&` and `;` with the DOM; undefined when the reference does not decode. */
export function decodeEntity(name: string): string | undefined {
  if (!cache.has(name)) {
    el ??= document.createElement("div");
    el.innerHTML = `&${name};`;
    const text: string = el.textContent;
    // What does not decode, or decodes only a legacy prefix (`&notit;`), still ends with ";"
    // after something else. Alone, ";" is `&semi;` or `&#59;`.
    cache.set(name, /.;$/s.test(text) ? undefined : text);
  }
  return cache.get(name);
}
