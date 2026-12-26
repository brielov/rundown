// Describes registered directives for a language model: a Markdown section for a prompt
// (`describeDirectives`) and JSON Schema for tool or structured-output definitions
// (`directiveJsonSchema`). Both read only the specs, so they always match what the parser
// accepts.
import type { DirectiveKind, DirectiveSpec, UnknownDirectives } from "./registry.ts";
import type { AttributeSchema } from "./schema.ts";

export interface DescribeOptions {
  /** Section heading (default `"Directives"`); `false` for none. */
  heading?: string | false;
  /** Heading level of the section (default 2); each directive gets the next level. */
  level?: number;
  /** Explain the directive syntax before the list (default true). */
  syntax?: boolean;
  /** Matches the parser option, for the text directive placement rule (default `"strict"`). */
  textDirectives?: "strict" | "reference";
  /** Matches the parser option, to tell the model what happens to other names. */
  unknownDirectives?: UnknownDirectives;
}

const ALL_KINDS: readonly DirectiveKind[] = ["text", "leaf", "container"];

function kindsOf(spec: DirectiveSpec): readonly DirectiveKind[] {
  if (spec.kind === undefined) return ALL_KINDS;
  return typeof spec.kind === "string" ? [spec.kind] : spec.kind;
}

const KIND_NAME = { text: "text", leaf: "leaf", container: "container" } as const;

function form(kind: DirectiveKind, name: string): string {
  if (kind === "text") return `\`:${name}[…]{…}\` inside a line of text`;
  if (kind === "leaf") return `\`::${name}[…]{…}\` on a line of its own`;
  return `\`:::${name}[…]{…}\` … \`:::\` around Markdown content`;
}

function or(items: readonly string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} or ${items[items.length - 1]}`;
}

/** A fenced `markdown` block whose fence is longer than any backtick run inside. */
function fenced(body: string): string {
  let longest = 0;
  let run = 0;
  for (let i = 0; i < body.length; i++) {
    run = body.charCodeAt(i) === 96 ? run + 1 : 0;
    if (run > longest) longest = run;
  }
  const fence = "`".repeat(Math.max(3, longest + 1));
  return `${fence}markdown\n${body.replace(/\n+$/, "")}\n${fence}`;
}

function attributeLine(key: string, s: AttributeSchema<unknown>): string {
  let facts = s.expected;
  if (!s.optional) facts += ", required";
  else if (s.default !== undefined) facts += `, default ${JSON.stringify(s.default)}`;
  else facts += ", optional";
  const desc = s.description === "" ? "" : `: ${s.description}`;
  return `- \`${key}\` (${facts})${desc}`;
}

function syntaxSection(kinds: ReadonlySet<DirectiveKind>, options: DescribeOptions): string[] {
  const out: string[] = ["Directive syntax:", ""];
  if (kinds.has("text")) {
    let line = '- Text directive, inside a line of text: `:name[label]{key="value"}`.';
    if (options.textDirectives !== "reference")
      line += " Put it after a space or punctuation, not directly after a letter or digit.";
    out.push(line);
  }
  if (kinds.has("leaf"))
    out.push('- Leaf directive, on a line of its own: `::name[label]{key="value"}`.');
  if (kinds.has("container")) {
    out.push(
      "- Container directive, around Markdown content, with the closing `:::` on its own line:",
      "",
      fenced(':::name[label]{key="value"}\nContent, in **Markdown**.\n:::')
        .split("\n")
        .map((l) => `  ${l}`)
        .join("\n"),
      "",
      "  To nest containers, give the outer one more colons (`::::outer` … `::::`).",
    );
  }
  out.push(
    "- `[label]` and `{…}` are optional. Separate attributes with spaces and put values in double quotes; write `&quot;` for a double quote inside a value. A key on its own (`{autoplay}`) means true.",
  );
  return out;
}

/**
 * Markdown describing the given directives, for a system prompt: the syntax, then for each
 * directive its forms, label, content, attributes and examples. `Parser.describeDirectives`
 * fills in the parser's own options.
 */
export function describeDirectives(
  specs: Readonly<Record<string, DirectiveSpec>>,
  options: DescribeOptions = {},
): string {
  const level = Math.min(Math.max(options.level ?? 2, 1), 5);
  const names = Object.keys(specs);
  const out: string[] = [];
  const heading = options.heading ?? "Directives";
  if (heading !== false) out.push(`${"#".repeat(level)} ${heading}`, "");
  if (names.length === 0) {
    out.push("No directives are available.");
    return `${out.join("\n")}\n`;
  }
  const policy = options.unknownDirectives ?? "keep";
  out.push(
    policy === "keep"
      ? "You can use the directives below in your Markdown."
      : `You can use the directives below in your Markdown. Use only these: ${
          policy === "text"
            ? "any other directive is shown as plain text"
            : "any other directive is an error"
        }.`,
    "",
  );
  if (options.syntax !== false) {
    const used = new Set<DirectiveKind>();
    for (const name of names) for (const k of kindsOf(specs[name]!)) used.add(k);
    out.push(...syntaxSection(used, options), "");
  }
  for (const name of names) {
    const spec = specs[name]!;
    const kinds = kindsOf(spec);
    out.push(`${"#".repeat(level + 1)} ${name}`, "");
    if (spec.description) out.push(spec.description, "");
    const forms = kinds.map((k) => `${KIND_NAME[k]} directive: ${form(k, name)}`);
    out.push(kinds.length === 1 ? `Use it as a ${forms[0]}.` : `Use it as a ${or(forms)}.`);
    const facts: string[] = [];
    if (spec.label) facts.push(`- Label: ${spec.label}`);
    if (spec.content && kinds.includes("container")) facts.push(`- Content: ${spec.content}`);
    const attrs = spec.attributes ?? {};
    const keys = Object.keys(attrs);
    if (keys.length > 0) {
      facts.push("- Attributes:");
      for (const key of keys) facts.push(`  ${attributeLine(key, attrs[key]!)}`);
      if (spec.additionalAttributes === false) facts.push("  - No other attributes.");
    } else if (spec.additionalAttributes === false) {
      facts.push("- No attributes.");
    }
    if (
      spec.duplicateAttributes === false &&
      (keys.length > 0 || spec.additionalAttributes !== false)
    )
      facts.push("- Use each attribute at most once.");
    if (facts.length > 0) out.push("", ...facts);
    const examples = spec.examples ?? [];
    if (examples.length > 0) {
      out.push("", examples.length === 1 ? "Example:" : "Examples:");
      for (const ex of examples) out.push("", fenced(ex));
    }
    out.push("");
  }
  return `${out.join("\n").replace(/\n+$/, "")}\n`;
}

/** JSON Schema of one attribute. */
export interface AttributeJsonSchema {
  type: "string" | "number" | "integer" | "boolean";
  enum?: string[];
  default?: unknown;
  description?: string;
}

/** JSON Schema (draft 2020-12 subset) of a directive's attributes. */
export interface DirectiveJsonSchema {
  type: "object";
  description?: string;
  properties: Record<string, AttributeJsonSchema>;
  required: string[];
  additionalProperties: boolean;
}

/**
 * JSON Schema for a directive's attributes, e.g. as a tool's input schema. Values are typed
 * as they are after coercion; a `custom` schema is a string described by its expectation.
 */
export function directiveJsonSchema(spec: DirectiveSpec): DirectiveJsonSchema {
  // Null prototype: an attribute may be called `__proto__` (attribute maps are null-prototype too).
  const properties: Record<string, AttributeJsonSchema> = Object.create(null);
  const required: string[] = [];
  const attrs = spec.attributes ?? {};
  for (const key of Object.keys(attrs)) {
    const s = attrs[key]!;
    const p: AttributeJsonSchema = { type: s.type };
    if (s.values !== null) p.enum = [...s.values];
    if (s.default !== undefined) p.default = s.default;
    // Plain types speak for themselves; say what a `custom` schema expects.
    const plain = s.values !== null || /^an? (string|number|integer|boolean)$/.test(s.expected);
    const desc = [plain ? "" : s.expected, s.description].filter(Boolean).join(". ");
    if (desc !== "") p.description = desc;
    properties[key] = p;
    if (!s.optional) required.push(key);
  }
  const additionalProperties = spec.additionalAttributes !== false;
  return spec.description
    ? { type: "object", description: spec.description, properties, required, additionalProperties }
    : { type: "object", properties, required, additionalProperties };
}
