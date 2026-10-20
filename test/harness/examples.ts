// Reads spec-format example files (cmark's spec.txt format), like cmark-gfm's spec_tests.py.
import { readFileSync } from "node:fs";

export interface Example {
  /** Spec file the example comes from, e.g. "spec.txt". */
  file: string;
  /** 1-based example number within its file. */
  number: number;
  /** Most recent heading before the example. */
  section: string;
  /** Words after "example" on the fence line (e.g. "table", "disabled"). */
  extensions: string[];
  markdown: string;
  html: string;
  /** 1-based line of the opening fence. */
  line: number;
}

const FENCE = "`".repeat(32);

export function readExamples(path: string, file = path.split("/").pop()!): Example[] {
  const lines = readFileSync(path, "utf8").split("\n");
  const out: Example[] = [];
  let state = 0;
  let section = "";
  let md: string[] = [];
  let html: string[] = [];
  let extensions: string[] = [];
  let startLine = 0;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    const l = line.trim();
    if (l.startsWith(`${FENCE} example`)) {
      state = 1;
      extensions = l
        .slice(FENCE.length + " example".length)
        .trim()
        .split(/\s+/)
        .filter(Boolean);
      startLine = i + 1;
    } else if (state !== 0 && l === FENCE) {
      out.push({
        file,
        number: out.length + 1,
        section,
        extensions,
        markdown: md.join("").replace(/→/g, "\t"),
        html: html.join("").replace(/→/g, "\t"),
        line: startLine,
      });
      state = 0;
      md = [];
      html = [];
    } else if (state === 1 && l === ".") {
      state = 2;
    } else if (state === 1) {
      md.push(`${line}\n`);
    } else if (state === 2) {
      html.push(`${line}\n`);
    } else if (state === 0 && /^#{1,2} /.test(line)) {
      section = line.replace(/^#{1,2} /, "").trim();
    }
  }
  return out;
}

export interface SpecFile {
  name: string;
  path: string;
}

/** All spec files the harness runs, in scoreboard order. Missing optional files are skipped. */
export function specFiles(root: string): SpecFile[] {
  const files: SpecFile[] = [
    { name: "spec.txt", path: `${root}/test/vendor/spec.txt` },
    { name: "extensions.txt", path: `${root}/test/vendor/extensions.txt` },
    { name: "alerts.md", path: `${root}/spec/alerts.md` },
    { name: "emoji.md", path: `${root}/spec/emoji.md` },
    { name: "directives.md", path: `${root}/spec/directives.md` },
  ];
  return files.filter((f) => {
    try {
      readFileSync(f.path);
      return true;
    } catch {
      return false;
    }
  });
}

export function exampleId(e: Example): string {
  return `${e.file}#${e.number}`;
}
