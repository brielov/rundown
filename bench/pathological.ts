// Pathological input generators (after cmark's test/pathological_tests.py plus directive
// and container cases). Shared by benchmarks and linearity tests. Inputs are ~n characters or
// more; generators whose structure is quadratic in its depth use a depth of ~sqrt(n).

export const PATHOLOGICAL: Record<string, (n: number) => string> = {
  "nested strong emph": (n) => `${"*a **a ".repeat(n)}b${" a** a*".repeat(n)}`,
  "many emph closers, no openers": (n) => "a_ ".repeat(n),
  "many emph openers, no closers": (n) => "_a ".repeat(n),
  "many * runs": (n) => "*".repeat(n),
  "many _ runs": (n) => "_".repeat(n),
  "mismatched openers and closers": (n) => "*a_ ".repeat(n),
  "openers and closers multiple of 3": (n) => `a**b${"c* ".repeat(n)}`,
  "link openers and emph closers": (n) => "[ a_".repeat(n),
  "many link closers, no openers": (n) => "a]".repeat(n),
  "many link openers, no closers": (n) => "[a".repeat(n),
  "nested brackets": (n) => `${"[".repeat(n)}a${"]".repeat(n)}`,
  "unclosed links A": (n) => "[a](<b".repeat(n),
  "unclosed links B": (n) => "[a](b".repeat(n),
  "many <": (n) => "<".repeat(n),
  "many <a": (n) => "<a ".repeat(n),
  "unclosed html comments": (n) => "<!--".repeat(n),
  // One per paragraph: each leaf's search for a closer must stop at the leaf.
  "unclosed html constructs per paragraph": (n) =>
    "x <!-- a\n\nx <![CDATA[ b\n\nx <? c\n\nx <!D d\n\n".repeat(Math.max(1, n >> 2)),
  "nested block quotes": (n) => `${"> ".repeat(n)}a\n`,
  "deeply nested lists": (n) => {
    let s = "";
    const depth = Math.ceil(Math.sqrt(n));
    for (let i = 0; i < depth; i++) s += `${"  ".repeat(i)}* a\n`;
    return s;
  },
  backticks: (n) => {
    let s = "";
    const runs = Math.ceil(Math.sqrt(2 * n));
    for (let i = 1; i < runs; i++) s += `e${"`".repeat(i)}`;
    return s;
  },
  "many backtick runs": (n) => "`a``".repeat(n),
  "many references": (n) => {
    let s = "";
    for (let i = 0; i < n; i++) s += `[${i}]: u\n`;
    return `${s}${"[0] ".repeat(n)}\n`;
  },
  // A definition between every pair of blocks: one definition group per child of the root.
  "definitions between blocks": (n) => "[a]: u\n\n# h\n\n".repeat(Math.max(1, n >> 1)),
  "many colons": (n) => ":".repeat(n),
  "text directives with unclosed labels": (n) => " :a[".repeat(n),
  "text directives with unclosed attributes": (n) => " :a{b=".repeat(n),
  "nested container directives": (n) => {
    let s = "";
    const depth = Math.ceil(Math.sqrt(2 * n));
    for (let i = depth + 3; i >= 3; i--) s += `${":".repeat(i)}d\n`;
    return s;
  },
  // Equal fences: each opener nests inside the previous one (an opener with a name never
  // closes), so depth grows with every line.
  "nested container directives (equal fences)": (n) => ":::d\n".repeat(n),
  "www autolink candidates": (n) => "www.x_".repeat(n),
  "url autolink candidates": (n) => "http://x_".repeat(n),
  "email candidates": (n) => "a@".repeat(n),
  "long unclosed directive labels": (n) => `${" :a[".repeat(Math.ceil(n / 100))}${"x".repeat(n)}`,
  "unclosed quoted attributes": (n) => ` :a{b="${"x".repeat(n)}`.repeat(4),
  "reference link label scans": (n) => "a][b".repeat(n),
  "blank lines after a deep list": (n) => `${"- ".repeat(99)}a\n${"\n".repeat(n)}`,
  "table with many columns": (n) => `${"|a".repeat(n)}|\n${"|-".repeat(n)}|\n${"|b".repeat(n)}|\n`,
  "NUL characters": (n) => "a\u0000".repeat(n),
};
