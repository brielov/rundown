export * from "./ast.ts";
export type { Diagnostic, EmojiTable, GfmOptions, ParseOptions } from "./options.ts";
export {
  createParser,
  parse,
  type DirectiveRenderers,
  type ParseResult,
  type Parser,
  type ParserConfig,
} from "./parse.ts";
export type { MarkdownStream, StreamUpdate } from "./stream.ts";
export { LineIndex, lineIndex, pointAt, type Point } from "./position.ts";
export { formatDiagnostics, type FormatDiagnosticsOptions } from "./diagnostics.ts";

// Directive registry and attribute schemas.
export {
  defineDirective,
  type DirectiveKind,
  type DirectiveNodeOfKind,
  type DirectiveSpec,
  type DirectiveSpecs,
  type RegisteredNode,
  type TransformContext,
  type TransformResult,
  type UnknownDirectives,
} from "./directives/registry.ts";
export {
  boolean,
  custom,
  integer,
  number,
  oneOf,
  optional,
  string,
  withDefault,
  withDescription,
  type AttributeSchema,
  type AttributeSchemas,
  type AttributeType,
  type Coerced,
  type DataOf,
  type Infer,
} from "./directives/schema.ts";
export {
  describeDirectives,
  directiveJsonSchema,
  type AttributeJsonSchema,
  type DescribeOptions,
  type DirectiveJsonSchema,
} from "./directives/describe.ts";

// Syntax extensions.
export type {
  BlockContinue,
  BlockExtension,
  BlockLine,
  BuiltinInline,
  FinishedBlock,
  InlineContext,
  InlineExtension,
} from "./extension.ts";

// Rendering.
export {
  render,
  type DirectiveCallback,
  type NodeCallback,
  type NodeCallbacks,
  type RenderContext,
  type Renderer,
} from "./render/render.ts";
export { createStringRenderer, type StringRendererOptions } from "./render/string.ts";
export { createHtmlRenderer, filterTags, toHtml, type HtmlOptions } from "./render/html.ts";
export { toText } from "./render/text.ts";
export {
  createElementRenderer,
  toElements,
  type Element,
  type ElementChild,
  type ElementOutput,
  type Props,
} from "./render/element.ts";
export { escapeHref, escapeHtml } from "./render/escape.ts";
export { isSafeUrl, type SafetyOptions } from "./render/safety.ts";
export { normalizeLabel } from "./util/normalize.ts";
