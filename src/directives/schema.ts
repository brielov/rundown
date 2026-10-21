// Attribute schemas for registered directives: coerce raw string attribute values into
// typed data, reporting problems as diagnostics.

/** Result of coercing one raw value. */
export type Coerced<T> = { ok: true; value: T } | { ok: false; message: string };

/** JSON type of a coerced value (a `custom` schema reads a string). */
export type AttributeType = "string" | "number" | "integer" | "boolean";

export interface AttributeSchema<T> {
  /** Missing attributes are fine (and get `default`, if any). */
  readonly optional: boolean;
  readonly default: T | undefined;
  /** Human-readable expectation, used in messages (e.g. `"a number"`). */
  readonly expected: string;
  /** For `describeDirectives` and `directiveJsonSchema`. */
  readonly type: AttributeType;
  /** The allowed values of a `oneOf` schema, otherwise null. */
  readonly values: readonly string[] | null;
  /** What the attribute means, for prompts and JSON Schema (`""` if none). */
  readonly description: string;
  coerce(raw: string): Coerced<T>;
}

/** The value type of a schema. */
export type Infer<S> = S extends AttributeSchema<infer T> ? T : never;

export type AttributeSchemas = Record<string, AttributeSchema<unknown>>;

/** Typed data of a directive with these attribute schemas. */
export type DataOf<A extends AttributeSchemas> = { -readonly [K in keyof A]: Infer<A[K]> };

function schema<T>(
  expected: string,
  type: AttributeType,
  coerce: (raw: string) => Coerced<T>,
  values: readonly string[] | null = null,
): AttributeSchema<T> {
  return { optional: false, default: undefined, expected, type, values, description: "", coerce };
}

const ok = <T>(value: T): Coerced<T> => ({ ok: true, value });
const fail = (message: string): Coerced<never> => ({ ok: false, message });

/** Any string. */
export function string(): AttributeSchema<string> {
  return schema("a string", "string", ok);
}

/** A finite number (`Number(raw)`, not empty). */
export function number(): AttributeSchema<number> {
  return schema("a number", "number", (raw) => {
    const n = raw.trim() === "" ? Number.NaN : Number(raw);
    return Number.isFinite(n) ? ok(n) : fail(`expected a number, got "${raw}"`);
  });
}

/** An integer. */
export function integer(): AttributeSchema<number> {
  return schema("an integer", "integer", (raw) => {
    const n = raw.trim() === "" ? Number.NaN : Number(raw);
    return Number.isInteger(n) ? ok(n) : fail(`expected an integer, got "${raw}"`);
  });
}

/** `true`/`false`; a bare attribute (`{autoplay}`, value `""`) is `true`. */
export function boolean(): AttributeSchema<boolean> {
  return schema("a boolean", "boolean", (raw) => {
    if (raw === "" || raw === "true") return ok(true);
    if (raw === "false") return ok(false);
    return fail(`expected true or false, got "${raw}"`);
  });
}

/** One of the given strings. */
export function oneOf<const V extends readonly string[]>(...values: V): AttributeSchema<V[number]> {
  const list = values.map((v) => `"${v}"`).join(", ");
  return schema(
    `one of ${list}`,
    "string",
    (raw) =>
      (values as readonly string[]).includes(raw)
        ? ok(raw as V[number])
        : fail(`expected one of ${list}, got "${raw}"`),
    values,
  );
}

/** A custom coercion: return the value, or throw an Error whose message becomes the diagnostic. */
export function custom<T>(expected: string, fn: (raw: string) => T): AttributeSchema<T> {
  return schema(expected, "string", (raw) => {
    try {
      return ok(fn(raw));
    } catch (err) {
      return fail(err instanceof Error ? err.message : String(err));
    }
  });
}

/** Makes an attribute optional (`undefined` when missing). */
export function optional<T>(s: AttributeSchema<T>): AttributeSchema<T | undefined> {
  return { ...s, optional: true, default: undefined };
}

/** Makes an attribute optional with a default value. */
export function withDefault<T>(s: AttributeSchema<T>, value: T): AttributeSchema<T> {
  return { ...s, optional: true, default: value };
}

/** Adds a description, shown by `describeDirectives` and `directiveJsonSchema`. */
export function withDescription<T>(s: AttributeSchema<T>, description: string): AttributeSchema<T> {
  return { ...s, description };
}
