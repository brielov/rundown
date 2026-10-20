// Runs one spec example through parse → toHtml and compares normalized HTML.
import { parse, toHtml, type ParseOptions } from "../../src/index.ts";
import type { Example } from "./examples.ts";
import { normalizeHtml } from "./normalize.ts";

export interface Outcome {
  pass: boolean;
  expected: string;
  actual: string;
  error: string | null;
}

/** Parser options for an example, from its file and fence words. */
export function optionsFor(e: Example): ParseOptions {
  const options: ParseOptions = {};
  if (e.extensions.includes("reference")) options.textDirectives = "reference";
  return options;
}

export function runExample(e: Example): Outcome {
  const expected = normalizeHtml(e.html);
  try {
    const { tree } = parse(e.markdown, optionsFor(e));
    const actual = normalizeHtml(toHtml(tree));
    return { pass: actual === expected, expected, actual, error: null };
  } catch (err) {
    const msg = err instanceof Error ? `${err.message}\n${err.stack ?? ""}` : String(err);
    return { pass: false, expected, actual: "", error: msg };
  }
}
