// Runs one spec example through parse → toHtml and compares normalized HTML.
import { gemoji } from "../../src/emoji/index.ts";
import { parse, toHtml, type HtmlOptions, type ParseOptions } from "../../src/index.ts";
import type { Example } from "./examples.ts";
import { normalizeHtml } from "./normalize.ts";

export interface Outcome {
  pass: boolean;
  expected: string;
  actual: string;
  error: string | null;
}

export interface ExampleOptions {
  parse: ParseOptions;
  html: HtmlOptions;
}

/**
 * Options for an example, mirroring cmark-gfm's spec_tests.py:
 * - spec.txt: only the extensions named on the example's fence are enabled (untagged
 *   examples are plain CommonMark). `disabled` marks the task list examples, which
 *   cmark-gfm skips; we run them with task lists enabled.
 * - extensions.txt: every GFM extension is enabled.
 * - our spec files (spec/*.md): library defaults, plus fence words for our own options:
 *   `emoji` (gemoji table), `icons` (alert icons), `reference` (micromark directive starts),
 *   `micromark` (ported reference fixtures: reference starts, no GFM, no alerts).
 */
export function optionsFor(e: Example): ExampleOptions {
  const ext = e.extensions;
  if (e.file === "spec.txt") {
    return {
      parse: {
        gfm: {
          tables: ext.includes("table"),
          strikethrough: ext.includes("strikethrough"),
          autolinks: ext.includes("autolink"),
          tasklists: ext.includes("disabled") || ext.includes("tasklist"),
          footnotes: ext.includes("footnotes"),
        },
        alerts: false,
      },
      html: { tagfilter: ext.includes("tagfilter") },
    };
  }
  if (e.file === "extensions.txt") return { parse: { alerts: false }, html: {} };
  const parse: ParseOptions = {};
  const html: HtmlOptions = {};
  if (ext.includes("reference")) parse.textDirectives = "reference";
  if (ext.includes("micromark")) {
    // Ported reference fixtures: exact micromark behavior over plain CommonMark.
    parse.textDirectives = "reference";
    parse.gfm = false;
    parse.alerts = false;
  }
  if (ext.includes("emoji")) parse.emoji = gemoji;
  if (ext.includes("icons")) html.alertIcons = true;
  return { parse, html };
}

export function runExample(e: Example): Outcome {
  const expected = normalizeHtml(e.html);
  try {
    const o = optionsFor(e);
    const { tree } = parse(e.markdown, o.parse);
    const actual = normalizeHtml(toHtml(tree, o.html));
    // Like spec_tests.py: `<IGNORE>` examples only check that parsing doesn't fail.
    if (e.html.trim() === "<IGNORE>") return { pass: true, expected, actual, error: null };
    return { pass: actual === expected, expected, actual, error: null };
  } catch (err) {
    const msg = err instanceof Error ? `${err.message}\n${err.stack ?? ""}` : String(err);
    return { pass: false, expected, actual: "", error: msg };
  }
}
