// The inline pass, run once per leaf block (paragraph, heading, table cell). A port of
// cmark-gfm's inlines.c over a reused struct-of-arrays token list:
//
// - The hot loop scans the leaf text with a Uint8Array(128) trigger table; plain text only
//   grows a pending range and allocates nothing.
// - Tokens ("items") form a doubly linked list. Emphasis and links wrap a run of items into
//   a container item by relinking (O(1)); nothing is spliced or copied.
// - Emphasis uses cmark's process_emphasis with openers_bottom (linear); brackets use the
//   spec's active flags; code spans and raw HTML memoize failed scans.
// - Nodes are built iteratively at the end, merging adjacent text.
//
// Handlers return the position after the construct they consumed (>= 0, pending text was
// flushed and items added), or `~p` (< 0) to keep everything up to `p` as literal text.
import {
  del,
  emphasis,
  footnoteReference,
  htmlInline,
  image,
  inlineCode,
  lineBreak,
  link,
  strong,
  text,
  textDirective,
  type Definition,
  type FootnoteDefinition,
  type Inline,
} from "../ast.ts";
import type { LeafText } from "../block/content.ts";
import type { DirectiveRecord } from "../directives/registry.ts";
import { recordRanges } from "../directives/registry.ts";
import {
  attributePairs,
  attributeRanges,
  attributesFrom,
  scanDirectiveAttributes,
  scanDirectiveLabel,
  scanDirectiveName,
} from "../directives/scan.ts";
import type { BuiltinInline, InlineContext, InlineExtension } from "../extension.ts";
import { findEmails, isSpaceChar as isCmarkSpace, matchUrl, matchWww } from "../gfm/autolink.ts";
import {
  codePointAt,
  codePointBefore,
  isAsciiPunct,
  isLetterOrNumber,
  isPunctuation,
  isUnicodeWhitespace,
} from "../util/chars.ts";
import { entityValue, scanEntity } from "../util/entities.ts";
import { scanClosingTag, scanOpenTag } from "../util/html-scan.ts";
import { normalizeLabel } from "../util/normalize.ts";
import { replaceNul, unescapeString } from "../util/unescape.ts";
import { scanAutolinkEmail, scanAutolinkUri } from "./autolink-scan.ts";
import {
  destEnd,
  destStart,
  destPlain,
  scanLinkDestination,
  scanLinkLabel,
  scanLinkTitle,
} from "./link-scan.ts";

// Trigger ids, stored in the trigger table by char code.
const T_NEWLINE = 1;
const T_BACKTICK = 2;
const T_BACKSLASH = 3;
const T_AMP = 4;
const T_LT = 5;
const T_DELIM = 6;
const T_OPEN_BRACKET = 7;
const T_CLOSE_BRACKET = 8;
const T_BANG = 9;
const T_DOT = 10;
const T_COLON = 11;
/** `@`: only noted, so GFM email literals are searched for only in leaves that have one. */
const T_AT = 12;
/** A character only extensions trigger on. */
const T_EXT = 64;

// Built-in names (for `before`) → their trigger characters.
const BUILTIN_TRIGGERS: Record<BuiltinInline, string> = {
  lineBreak: "\n",
  codeSpan: "`",
  escape: "\\",
  entity: "&",
  autolinkOrHtml: "<",
  emphasis: "*_~",
  link: "[]!",
  autolinkLiteral: ".:",
  colon: ":",
};

// Item kinds.
const I_TEXT = 0; // raw text t[s, e)
const I_LIT = 1; // literal string in `val` (escape, entity), spanning t[s, e)
const I_NODE = 2; // finished leaf node in `val`
const I_DELIM = 3; // emphasis delimiter run; remaining text is t[s, e)
const I_BRACKET = 4; // `[` or `![`; text is t[s, e)
const I_WRAP = 5; // container node in `val`; children are the items from `fc`

/** openers_bottom column of a delimiter char: `*` 0, `_` 1, `~` 2. */
function delimSlot(c: number): number {
  return c === 42 ? 0 : c === 95 ? 1 : 2;
}

export interface InlineConfig {
  /** The whole document (for line-ending lengths at break positions). */
  source: string;
  definitions: Map<string, Definition>;
  /** Footnote definitions by normalized label, or null when footnotes are disabled. */
  footnotes: Map<string, FootnoteDefinition> | null;
  strikethrough: boolean;
  autolinks: boolean;
  /** Inline syntax extensions, in priority order. */
  extensions: readonly InlineExtension[];
  /** Records directive nodes for the registry; null when no registry runs. */
  record: DirectiveRecord | null;
  /** D1: text directives can't start right after a letter or digit. */
  strictTextDirectives: boolean;
}

/** State shared by a parser and the child parsers it uses for directive labels. */
interface Shared {
  /** Footnotes are numbered by first reference, document-wide. */
  footnoteCount: number;
}

const NO_ATTRIBUTES: Record<string, string> = Object.freeze(Object.create(null));

export class InlineParser {
  private readonly source: string;
  private readonly definitions: Map<string, Definition>;
  private readonly footnotes: Map<string, FootnoteDefinition> | null;
  private readonly autolinks: boolean;
  private readonly record: DirectiveRecord | null;
  /** Per char: 1 = extensions run before the built-in, 2 = after, 3 = both. */
  private readonly extMask = new Uint8Array(128);
  private readonly extBefore: (InlineExtension[] | undefined)[] = [];
  private readonly extAfter: (InlineExtension[] | undefined)[] = [];
  private readonly ctx: InlineContext;
  /** Pending-text start for the extension call in progress (advanced by `ctx.add`). */
  extTextStart = 0;
  extAdded = false;
  private readonly strict: boolean;
  private readonly trig = new Uint8Array(128);
  private readonly config: InlineConfig;
  private readonly shared: Shared;
  /** Child parser for directive labels (created on first use; it has its own child). */
  private sub: InlineParser | null = null;

  // Current leaf.
  t = "";
  end = 0;
  private from = 0;
  /**
   * Start of the leaf's text in `t`. A leaf that is a verbatim slice of the source is parsed
   * in place (`t` is the source, positions are source offsets, `shift` is the slice start):
   * scanning a flat string is about 1.5x faster on V8 than scanning a sliced one.
   */
  lo = 0;
  private shift = 0;
  private windowed = false;
  private leaf: LeafText | null = null;

  // Items (struct of arrays); `n` in use; head/tail of the top-level list.
  private kind: number[] = [];
  private is: number[] = [];
  private ie: number[] = [];
  private nx: number[] = [];
  private pv: number[] = [];
  /** First child of an `I_WRAP` item (-1: none). */
  private fc: number[] = [];
  private val: unknown[] = [];
  private n = 0;
  private head = -1;
  private tail = -1;

  // Delimiter stack (linked).
  private dItem: number[] = [];
  private dChar: number[] = [];
  private dLen: number[] = [];
  private dOpen: boolean[] = [];
  private dClose: boolean[] = [];
  private dPos: number[] = [];
  private dPrev: number[] = [];
  private dNext: number[] = [];
  private nd = 0;
  private lastDelim = -1;

  // Bracket stack.
  private bItem: number[] = [];
  private bPos: number[] = [];
  private bImage: boolean[] = [];
  private bActive: boolean[] = [];
  private bAfter: boolean[] = [];
  private bPrev: number[] = [];
  private nb = 0;
  lastBracket = -1;

  // Anti-quadratic memos, reset per leaf.
  private backticks: number[] = [];
  private scannedBackticks = false;
  /** The leaf contains `@` (set by the scan; gates the email search). */
  private sawAt = false;
  private skipComment = false;
  private skipPI = false;
  private skipDecl = false;
  private skipCdata = false;

  constructor(config: InlineConfig, shared: Shared = { footnoteCount: 0 }) {
    this.config = config;
    this.shared = shared;
    this.strict = config.strictTextDirectives;
    this.source = config.source;
    this.definitions = config.definitions;
    this.footnotes = config.footnotes;
    this.autolinks = config.autolinks;
    this.record = config.record;
    const trig = this.trig;
    trig[10] = T_NEWLINE;
    trig[96] = T_BACKTICK;
    trig[92] = T_BACKSLASH;
    trig[38] = T_AMP;
    trig[60] = T_LT;
    trig[42] = T_DELIM;
    trig[95] = T_DELIM;
    if (config.strikethrough) trig[126] = T_DELIM;
    trig[91] = T_OPEN_BRACKET;
    trig[93] = T_CLOSE_BRACKET;
    trig[33] = T_BANG;
    if (config.autolinks) {
      // `www.` is matched at its `.`, `http://` at its `:` (letters never leave the hot loop).
      trig[46] = T_DOT;
      trig[58] = T_COLON;
      trig[64] = T_AT;
    }
    // `:` also starts text directives (always on).
    trig[58] = T_COLON;
    for (const ext of config.extensions) {
      const builtinChars = ext.before !== undefined ? BUILTIN_TRIGGERS[ext.before] : "";
      for (let i = 0; i < ext.triggers.length; i++) {
        const c = ext.triggers.charCodeAt(i);
        if (c >= 128) continue; // triggers are ASCII
        const before = builtinChars.includes(ext.triggers[i]!);
        const lists = before ? this.extBefore : this.extAfter;
        (lists[c] ??= []).push(ext);
        this.extMask[c]! |= before ? 1 : 2;
        if (trig[c] === 0) trig[c] = T_EXT;
      }
    }
    this.ctx = new Context(this);
  }

  /** Runs extensions at `pos`; returns the position after a match, or -1. */
  private runExtensions(list: readonly InlineExtension[], textStart: number, pos: number): number {
    for (const ext of list) {
      this.extTextStart = textStart;
      this.extAdded = false;
      let r: number;
      try {
        r = ext.tokenize(this.ctx, pos);
      } catch {
        r = -1; // extensions never make parsing throw
      }
      if (r > pos || (r === pos && this.extAdded)) {
        if (!this.extAdded) this.flushText(textStart, pos);
        return r;
      }
    }
    return -1;
  }

  /**
   * Parses `leaf.text[from, limit)` into nodes. Block content is right-trimmed first (cmark);
   * directive labels are parsed as they are (`trim = false`).
   */
  parse(leaf: LeafText, from: number, limit = leaf.length, trim = true): Inline[] {
    let t: string;
    let shift = 0;
    this.windowed = leaf.base >= 0;
    if (!this.windowed) t = leaf.text;
    else {
      t = leaf.src;
      shift = leaf.base;
      from += shift;
      limit += shift;
    }
    this.lo = shift;
    this.shift = shift;
    let end = limit;
    if (trim) while (end > from && isSpaceChar(t.charCodeAt(end - 1))) end--;
    if (end <= from) return [];
    this.t = t;
    this.end = end;
    this.from = from;
    this.leaf = leaf;
    this.n = 0;
    this.head = this.tail = -1;
    this.nd = 0;
    this.lastDelim = -1;
    this.nb = 0;
    this.lastBracket = -1;
    this.sawAt = false;
    if (this.autolinks && this.extMask[64] === 0) this.trig[64] = T_AT;
    if (this.scannedBackticks || this.backticks.length > 0) {
      // Fresh memo only when the last leaf used it (truncating makes V8 regrow it).
      this.scannedBackticks = false;
      this.backticks = [];
    }
    this.skipComment = this.skipPI = this.skipDecl = this.skipCdata = false;

    const trig = this.trig;
    let pos = from;
    let textStart = from;
    while (pos < end) {
      const c = t.charCodeAt(pos);
      if (c >= 128 || trig[c] === 0) {
        pos++;
        continue;
      }
      const ext = this.extMask[c]!;
      if (ext === 0) {
        // Cheap rejections for the commonest triggers that rarely start anything (exactly
        // the cases their handlers reject first). `@` only marks the leaf (see T_AT).
        if (c === 64) {
          // Once is enough: stop triggering on `@` for the rest of this leaf.
          this.sawAt = true;
          trig[64] = 0;
          pos++;
          continue;
        }
        // `.`: only `www.` (handleWww) uses it.
        if (c === 46 && t.charCodeAt(pos - 1) !== 119) {
          pos++;
          continue;
        }
        // `:` before whitespace or the end: no `://` (handleUrl), no directive name. After an
        // unescaped `:` (pending text, so not `\\:`): no letters for a scheme, no directive.
        if (c === 58) {
          const d = pos + 1 < end ? t.charCodeAt(pos + 1) : 32;
          if (
            d === 32 ||
            d === 9 ||
            d === 10 ||
            (textStart < pos && pos > this.lo && t.charCodeAt(pos - 1) === 58)
          ) {
            pos++;
            continue;
          }
        }
      }
      let r = -1;
      if ((ext & 1) !== 0) r = this.runExtensions(this.extBefore[c]!, textStart, pos);
      if (r < 0)
        switch (trig[c]) {
          case T_NEWLINE:
            r = this.handleNewline(textStart, pos);
            break;
          case T_BACKTICK:
            r = this.handleBackticks(textStart, pos);
            break;
          case T_BACKSLASH:
            r = this.handleBackslash(textStart, pos);
            break;
          case T_AMP:
            r = this.handleEntity(textStart, pos);
            break;
          case T_LT:
            r = this.handlePointyBrace(textStart, pos);
            break;
          case T_DELIM:
            r = this.handleDelim(textStart, pos, c);
            break;
          case T_OPEN_BRACKET:
            this.flushText(textStart, pos);
            this.pushBracket(this.addItem(I_BRACKET, pos, pos + 1, null), pos + 1, false);
            r = pos + 1;
            break;
          case T_CLOSE_BRACKET:
            r = this.handleCloseBracket(textStart, pos);
            break;
          case T_BANG:
            r = this.handleBang(textStart, pos);
            break;
          case T_DOT:
            r = this.handleWww(textStart, pos);
            break;
          case T_COLON:
            r = this.handleColon(textStart, pos);
            break;
          case T_AT:
            this.sawAt = true;
            r = ~(pos + 1);
            break;
          default:
            r = ~(pos + 1);
        }
      if (r < 0 && (ext & 2) !== 0) {
        const e = this.runExtensions(this.extAfter[c]!, textStart, pos);
        if (e >= 0) r = e;
      }
      if (r >= 0) {
        pos = r;
        textStart = r;
      } else {
        pos = ~r;
      }
    }
    this.flushText(textStart, end);
    this.processEmphasis(-1);
    const out = this.build();
    this.leaf = null;
    return out;
  }

  // -------------------------------------------------------------------------
  // Items

  addItem(kind: number, s: number, e: number, val: unknown): number {
    // Literals (escapes, entities, footnote fallbacks) can decode to `@` the scan never saw.
    if (kind === I_LIT && (val as string).indexOf("@") >= 0) this.sawAt = true;
    const i = this.n++;
    this.kind[i] = kind;
    this.is[i] = s;
    this.ie[i] = e;
    this.val[i] = val;
    this.fc[i] = -1; // kept dense: holes would make the array holey (slower on V8)
    this.nx[i] = -1;
    this.pv[i] = this.tail;
    if (this.tail >= 0) this.nx[this.tail] = i;
    else this.head = i;
    this.tail = i;
    return i;
  }

  flushText(start: number, end: number): void {
    if (end > start) this.addItem(I_TEXT, start, end, null);
  }

  private unlink(i: number): void {
    const p = this.pv[i]!;
    const n = this.nx[i]!;
    if (p >= 0) this.nx[p] = n;
    else this.head = n;
    if (n >= 0) this.pv[n] = p;
    else this.tail = p;
  }

  src(offset: number): number {
    return this.windowed ? offset : this.leaf!.toSource(offset);
  }

  /** Length of the line ending at source offset `at`. */
  private eolLength(at: number): number {
    const s = this.source;
    const c = s.charCodeAt(at);
    if (c === 13) return s.charCodeAt(at + 1) === 10 ? 2 : 1;
    return c === 10 ? 1 : 0;
  }

  /** Index after the spaces/tabs that start a line at `i`. */
  private skipLineStart(i: number): number {
    const t = this.t;
    while (i < this.end) {
      const c = t.charCodeAt(i);
      if (c !== 32 && c !== 9) break;
      i++;
    }
    return i;
  }

  // -------------------------------------------------------------------------
  // Handlers

  private handleNewline(textStart: number, pos: number): number {
    const t = this.t;
    // Trailing spaces/tabs before a line ending are dropped; 2+ spaces make a hard break.
    let trimmed = pos;
    while (trimmed > textStart) {
      const c = t.charCodeAt(trimmed - 1);
      if (c !== 32 && c !== 9) break;
      trimmed--;
    }
    this.flushText(textStart, trimmed);
    const lo = this.lo;
    const hard = pos - 2 >= lo && t.charCodeAt(pos - 1) === 32 && t.charCodeAt(pos - 2) === 32;
    let start = pos;
    if (hard) while (start > lo && t.charCodeAt(start - 1) === 32) start--;
    const at = this.src(pos);
    this.addItem(I_NODE, pos, pos + 1, lineBreak(this.src(start), at + this.eolLength(at), hard));
    return this.skipLineStart(pos + 1);
  }

  private handleBackticks(textStart: number, pos: number): number {
    const t = this.t;
    const end = this.end;
    let p = pos;
    while (p < end && t.charCodeAt(p) === 96) p++;
    const open = p - pos;
    const close = this.scanClosingBackticks(p, open);
    if (close < 0) return ~p; // no closer: the opening run is literal
    this.flushText(textStart, pos);
    // Line endings become spaces; one space is stripped from each side unless all spaces.
    // Decided on `t` before slicing: reading a fresh slice makes JavaScriptCore copy it.
    let a = p;
    let b = close - open;
    let newline = false;
    for (let i = a; i < b; i++) {
      if (t.charCodeAt(i) === 10) {
        newline = true;
        break;
      }
    }
    if (
      b - a >= 2 &&
      isSpaceOrNewline(t.charCodeAt(a)) &&
      isSpaceOrNewline(t.charCodeAt(b - 1)) &&
      !allSpacesOrNewlines(t, a, b)
    ) {
      a++;
      b--;
    }
    let content = t.slice(a, b);
    if (newline) content = content.replaceAll("\n", " ");
    this.addItem(
      I_NODE,
      pos,
      close,
      inlineCode(this.src(pos), this.src(close), replaceNul(content)),
    );
    return close;
  }

  /**
   * cmark's scan_to_closing_backticks. `backticks[len]` remembers the last run of each
   * length seen; once the whole leaf has been scanned, openers without a later closer of
   * their length fail in O(1). Unlike cmark there is no cap on run length.
   */
  private scanClosingBackticks(from: number, open: number): number {
    const bt = this.backticks;
    if (this.scannedBackticks && !((bt[open] ?? -1) >= from)) return -1;
    const t = this.t;
    const end = this.end;
    let p = from;
    while (p < end) {
      if (t.charCodeAt(p) !== 96) {
        p++;
        continue;
      }
      const runStart = p;
      while (p < end && t.charCodeAt(p) === 96) p++;
      const len = p - runStart;
      bt[len] = runStart;
      if (len === open) return p;
    }
    this.scannedBackticks = true;
    return -1;
  }

  private handleBackslash(textStart: number, pos: number): number {
    const t = this.t;
    if (pos + 1 >= this.end) return ~(pos + 1);
    const c = t.charCodeAt(pos + 1);
    if (isAsciiPunct(c)) {
      this.flushText(textStart, pos);
      this.addItem(I_LIT, pos, pos + 2, t[pos + 1]);
      return pos + 2;
    }
    if (c === 10) {
      this.flushText(textStart, pos);
      const at = this.src(pos + 1);
      this.addItem(I_NODE, pos, pos + 2, lineBreak(this.src(pos), at + this.eolLength(at), true));
      return this.skipLineStart(pos + 2);
    }
    return ~(pos + 1);
  }

  private handleEntity(textStart: number, pos: number): number {
    const e = scanEntity(this.t, pos, this.end);
    if (e < 0) return ~(pos + 1);
    this.flushText(textStart, pos);
    this.addItem(I_LIT, pos, e, entityValue);
    return e;
  }

  private handlePointyBrace(textStart: number, pos: number): number {
    const t = this.t;
    const end = this.end;
    let e = scanAutolinkUri(t, pos + 1, end);
    let email = false;
    if (e < 0) {
      e = scanAutolinkEmail(t, pos + 1, end);
      email = e >= 0;
    }
    if (e >= 0) {
      this.flushText(textStart, pos);
      const raw = replaceNul(unescapeEntities(t.slice(pos + 1, e - 1)));
      const node = link(
        this.src(pos),
        this.src(e),
        "autolink",
        email ? `mailto:${raw}` : raw,
        "",
        null,
        [text(this.src(pos + 1), this.src(e - 1), raw)],
      );
      this.addItem(I_NODE, pos, e, node);
      return e;
    }
    e = this.scanRawHtml(pos);
    if (e < 0) return ~(pos + 1);
    this.flushText(textStart, pos);
    this.addItem(
      I_NODE,
      pos,
      e,
      htmlInline(this.src(pos), this.src(e), replaceNul(t.slice(pos, e))),
    );
    return e;
  }

  /** Raw inline HTML at `pos` (`<`): open/closing tag, comment, PI, declaration, CDATA. */
  private scanRawHtml(pos: number): number {
    const t = this.t;
    const end = this.end;
    if (pos + 1 >= end) return -1;
    const c = t.charCodeAt(pos + 1);
    if (c === 33) {
      if (pos + 4 <= end && t.startsWith("--", pos + 2)) {
        if (t.charCodeAt(pos + 4) === 62 && pos + 5 <= end) return pos + 5; // <!-->
        if (t.startsWith("->", pos + 4) && pos + 6 <= end) return pos + 6; // <!--->
        if (this.skipComment) return -1;
        const close = indexIn(t, "-->", pos + 4, end);
        if (close < 0) {
          this.skipComment = true;
          return -1;
        }
        return close + 3;
      }
      if (pos + 9 <= end && t.startsWith("[CDATA[", pos + 2)) {
        if (this.skipCdata) return -1;
        const close = indexIn(t, "]]>", pos + 9, end);
        if (close < 0) {
          this.skipCdata = true;
          return -1;
        }
        return close + 3;
      }
      // Declaration: `<!` uppercase letters, whitespace, anything but `>`, `>`.
      let p = pos + 2;
      while (p < end) {
        const d = t.charCodeAt(p);
        if (d < 65 || d > 90) break;
        p++;
      }
      if (p === pos + 2 || p >= end || !isSpaceChar(t.charCodeAt(p))) return -1;
      if (this.skipDecl) return -1;
      const close = indexIn(t, ">", p, end);
      if (close < 0) {
        this.skipDecl = true;
        return -1;
      }
      return close + 1;
    }
    if (c === 63) {
      if (this.skipPI) return -1;
      const close = indexIn(t, "?>", pos + 2, end);
      if (close < 0) {
        this.skipPI = true;
        return -1;
      }
      return close + 2;
    }
    if (c === 47) return scanClosingTag(t, pos, end);
    return scanOpenTag(t, pos, end);
  }

  private handleDelim(textStart: number, pos: number, c: number): number {
    const t = this.t;
    const end = this.end;
    let p = pos;
    while (p < end && t.charCodeAt(p) === c) p++;
    const count = p - pos;
    const before = pos === this.lo ? 10 : codePointBefore(t, pos, this.lo);
    const after = p >= end ? 10 : codePointAt(t, p);
    const beforeWs = isUnicodeWhitespace(before);
    const afterWs = isUnicodeWhitespace(after);
    const beforePunct = isPunctuation(before);
    const afterPunct = isPunctuation(after);
    const left = !afterWs && (!afterPunct || beforeWs || beforePunct);
    const right = !beforeWs && (!beforePunct || afterWs || afterPunct);
    let canOpen = left;
    let canClose = right;
    if (c === 95) {
      canOpen = left && (!right || beforePunct);
      canClose = right && (!left || afterPunct);
    } else if (c === 126 && count > 2) {
      // GFM: only `~` and `~~` delimit strikethrough.
      canOpen = canClose = false;
    }
    if (!canOpen && !canClose) return ~p;
    this.flushText(textStart, pos);
    this.pushDelimiter(this.addItem(I_DELIM, pos, p, null), c, count, canOpen, canClose, p);
    return p;
  }

  private handleBang(textStart: number, pos: number): number {
    const t = this.t;
    if (pos + 1 >= this.end || t.charCodeAt(pos + 1) !== 91) return ~(pos + 1);
    // `![^` starts a footnote reference, not an image, when footnotes are enabled.
    if (this.footnotes !== null && t.charCodeAt(pos + 2) === 94) return ~(pos + 1);
    this.flushText(textStart, pos);
    this.pushBracket(this.addItem(I_BRACKET, pos, pos + 2, null), pos + 2, true);
    return pos + 2;
  }

  /** GFM `www.` literal, detected at its `.` (the `www` is still pending text). */
  private handleWww(textStart: number, pos: number): number {
    const t = this.t;
    const start = pos - 3;
    if (start < textStart || this.lastBracket >= 0) return ~(pos + 1);
    if (
      t.charCodeAt(start) !== 119 ||
      t.charCodeAt(start + 1) !== 119 ||
      t.charCodeAt(start + 2) !== 119
    ) {
      return ~(pos + 1);
    }
    if (start > this.from) {
      // Preceded by whitespace or one of `*_~(`.
      const c = t.charCodeAt(start - 1);
      if (!isCmarkSpace(c) && c !== 42 && c !== 95 && c !== 126 && c !== 40) return ~(pos + 1);
    }
    const len = matchWww(t, start, this.end);
    if (len === 0) return ~(pos + 1);
    this.flushText(textStart, start);
    const raw = replaceNul(t.slice(start, start + len));
    const a = this.src(start);
    const b = this.src(start + len);
    this.addItem(
      I_NODE,
      start,
      start + len,
      link(a, b, "literal", `http://${raw}`, "", null, [text(a, b, raw)]),
    );
    return start + len;
  }

  /** `:` starts a GFM URL literal (`http://…`) or an emoji shortcode, in that order. */
  private handleColon(textStart: number, pos: number): number {
    if (this.autolinks) {
      const r = this.handleUrl(textStart, pos);
      if (r >= 0) return r;
    }
    return this.handleTextDirective(textStart, pos);
  }

  /** Text directive `:name[label]{attributes}` (micromark-extension-directive's directiveText). */
  private handleTextDirective(textStart: number, pos: number): number {
    const t = this.t;
    const end = this.end;
    if (pos > this.from) {
      const prev = codePointBefore(t, pos, this.lo);
      if (prev === 58) {
        // Not after a colon, unless that colon was escaped (`\\:`).
        const last = this.tail;
        const escaped =
          textStart === pos &&
          last >= 0 &&
          this.kind[last] === I_LIT &&
          this.ie[last] === pos &&
          t.charCodeAt(pos - 2) === 92;
        if (!escaped) return ~(pos + 1);
      } else if (this.strict && isLetterOrNumber(prev)) {
        return ~(pos + 1);
      }
    }
    const nameEnd = scanDirectiveName(t, pos + 1, end);
    // A name directly followed by `:` is an emoji shortcode, never a directive.
    if (nameEnd < 0 || (nameEnd < end && t.charCodeAt(nameEnd) === 58)) return ~(pos + 1);
    let p = nameEnd;
    let labelStart = -1;
    let labelEnd = -1;
    if (p < end && t.charCodeAt(p) === 91) {
      const e = scanDirectiveLabel(t, p, end, false);
      if (e >= 0) {
        labelStart = p + 1;
        labelEnd = e - 1;
        p = e;
      }
    }
    let attributes = NO_ATTRIBUTES;
    let pairs: string[] | null = null;
    let ranges: number[] | null = null;
    if (p < end && t.charCodeAt(p) === 123) {
      const e = scanDirectiveAttributes(t, p, end, false);
      if (e >= 0) {
        attributes = attributesFrom(attributePairs);
        // Copy now: parsing the label below reuses the scanner's output arrays.
        if (this.record !== null) {
          pairs = attributePairs.slice();
          ranges = attributeRanges.slice();
        }
        p = e;
      }
    }
    this.flushText(textStart, pos);
    const label = labelStart >= 0 ? this.parseIn(labelStart, labelEnd) : [];
    const node = textDirective(
      this.src(pos),
      this.src(p),
      t.slice(pos + 1, nameEnd),
      attributes === NO_ATTRIBUTES ? Object.create(null) : attributes,
      label,
    );
    if (pairs !== null) recordRanges(this.record!, node, pairs, ranges!, (o) => this.src(o));
    this.addItem(I_NODE, pos, p, node);
    return p;
  }

  /** Drops references to this parse's values (see `release` in block/build.ts). */
  release(): void {
    const val = this.val;
    for (let i = 0; i < val.length; i++) val[i] = undefined;
    this.leaf = null;
    this.sub?.release();
  }

  /** `parseLabel` on the current leaf, for `t` positions. */
  parseIn(start: number, end: number): Inline[] {
    return this.parseLabel(this.leaf!, start - this.shift, end - this.shift);
  }

  /** Inline content of a directive label `leaf.text[start, end)`, with a child parser. */
  parseLabel(leaf: LeafText, start: number, end: number): Inline[] {
    if (end <= start) return [];
    this.sub ??= new InlineParser(this.config, this.shared);
    return this.sub.parse(leaf, start, end, false);
  }

  /** GFM `http://`, `https://` and `ftp://` literals, detected at the `:`. */
  private handleUrl(textStart: number, pos: number): number {
    if (this.lastBracket >= 0) return ~(pos + 1);
    const t = this.t;
    let start = pos;
    while (start > textStart) {
      const c = t.charCodeAt(start - 1);
      if (!((c >= 65 && c <= 90) || (c >= 97 && c <= 122))) break;
      start--;
    }
    if (start === pos) return ~(pos + 1);
    const len = matchUrl(t, start, pos, this.end);
    if (len === 0) return ~(pos + 1);
    const stop = pos + len;
    this.flushText(textStart, start);
    const raw = replaceNul(t.slice(start, stop));
    const a = this.src(start);
    const b = this.src(stop);
    this.addItem(I_NODE, start, stop, link(a, b, "literal", raw, "", null, [text(a, b, raw)]));
    return stop;
  }

  // -------------------------------------------------------------------------
  // Delimiter and bracket stacks

  private pushDelimiter(
    item: number,
    c: number,
    len: number,
    canOpen: boolean,
    canClose: boolean,
    pos: number,
  ): void {
    const d = this.nd++;
    this.dItem[d] = item;
    this.dChar[d] = c;
    this.dLen[d] = len;
    this.dOpen[d] = canOpen;
    this.dClose[d] = canClose;
    this.dPos[d] = pos;
    this.dPrev[d] = this.lastDelim;
    this.dNext[d] = -1;
    if (this.lastDelim >= 0) this.dNext[this.lastDelim] = d;
    this.lastDelim = d;
  }

  private removeDelimiter(d: number): void {
    const prev = this.dPrev[d]!;
    const next = this.dNext[d]!;
    if (next < 0) this.lastDelim = prev;
    else this.dPrev[next] = prev;
    if (prev >= 0) this.dNext[prev] = next;
  }

  private pushBracket(item: number, pos: number, image: boolean): void {
    const b = this.nb++;
    if (this.lastBracket >= 0) this.bAfter[this.lastBracket] = true;
    this.bItem[b] = item;
    this.bPos[b] = pos;
    this.bImage[b] = image;
    this.bActive[b] = true;
    this.bAfter[b] = false;
    this.bPrev[b] = this.lastBracket;
    this.lastBracket = b;
  }

  private popBracket(): void {
    if (this.lastBracket >= 0) this.lastBracket = this.bPrev[this.lastBracket]!;
  }

  /** cmark's process_emphasis over the delimiters with position > `stackBottom`. */
  private processEmphasis(stackBottom: number): void {
    // openers_bottom[len % 3][char]: openers at or below these positions can't match.
    if (this.lastDelim < 0) return;
    const bottom = this.openersBottom;
    bottom.fill(stackBottom);
    let closer = -1;
    let cand = this.lastDelim;
    while (cand >= 0 && this.dPos[cand]! > stackBottom) {
      closer = cand;
      cand = this.dPrev[cand]!;
    }
    while (closer >= 0) {
      if (!this.dClose[closer]) {
        closer = this.dNext[closer]!;
        continue;
      }
      const ch = this.dChar[closer]!;
      const clen = this.dLen[closer]!;
      const slot = (clen % 3) * 3 + delimSlot(ch);
      const floor = bottom[slot]!;
      let opener = this.dPrev[closer]!;
      let found = false;
      while (opener >= 0 && this.dPos[opener]! > floor) {
        if (this.dOpen[opener] && this.dChar[opener] === ch) {
          // Rule 9/10: if either can both open and close, the run lengths must not sum
          // to a multiple of 3 unless both are multiples of 3.
          if (
            !(this.dOpen[closer] || this.dClose[opener]) ||
            clen % 3 === 0 ||
            (this.dLen[opener]! + clen) % 3 !== 0
          ) {
            found = true;
            break;
          }
        }
        opener = this.dPrev[opener]!;
      }
      if (found) {
        closer =
          ch === 126 ? this.insertStrikethrough(opener, closer) : this.insertEmph(opener, closer);
      } else {
        const old = closer;
        closer = this.dNext[closer]!;
        bottom[slot] = this.dPos[old]! - 1;
        if (!this.dOpen[old]) this.removeDelimiter(old);
      }
    }
    while (this.lastDelim >= 0 && this.dPos[this.lastDelim]! > stackBottom) {
      this.removeDelimiter(this.lastDelim);
    }
  }
  private readonly openersBottom = new Float64Array(9);

  /** Moves the items strictly between `oi` and `ci` into a new container item between them. */
  private wrapBetween(oi: number, ci: number, node: unknown): void {
    const first = this.nx[oi]!;
    const last = this.pv[ci]!;
    const w = this.n++;
    this.kind[w] = I_WRAP;
    this.val[w] = node;
    this.is[w] = 0;
    this.ie[w] = 0;
    if (first === ci) {
      this.fc[w] = -1;
    } else {
      this.fc[w] = first;
      this.pv[first] = -1;
      this.nx[last] = -1;
    }
    this.nx[oi] = w;
    this.pv[w] = oi;
    this.nx[w] = ci;
    this.pv[ci] = w;
  }

  private insertEmph(opener: number, closer: number): number {
    const oi = this.dItem[opener]!;
    const ci = this.dItem[closer]!;
    const oChars = this.ie[oi]! - this.is[oi]!;
    const cChars = this.ie[ci]! - this.is[ci]!;
    const use = oChars >= 2 && cChars >= 2 ? 2 : 1;
    // Delimiters between the two can no longer match anything.
    let d = this.dPrev[closer]!;
    while (d >= 0 && d !== opener) {
      const prev = this.dPrev[d]!;
      this.removeDelimiter(d);
      d = prev;
    }
    // The opener gives up its last `use` chars, the closer its first.
    this.ie[oi] = this.ie[oi]! - use;
    this.is[ci] = this.is[ci]! + use;
    const start = this.src(this.ie[oi]!);
    const end = this.src(this.is[ci]!);
    this.wrapBetween(oi, ci, use === 1 ? emphasis(start, end, []) : strong(start, end, []));
    if (oChars === use) {
      this.unlink(oi);
      this.removeDelimiter(opener);
    }
    if (cChars === use) {
      this.unlink(ci);
      const next = this.dNext[closer]!;
      this.removeDelimiter(closer);
      return next;
    }
    return closer;
  }

  /** cmark-gfm's strikethrough `insert`: runs of equal length wrap, others stay text. */
  private insertStrikethrough(opener: number, closer: number): number {
    const oi = this.dItem[opener]!;
    const ci = this.dItem[closer]!;
    const next = this.dNext[closer]!;
    if (this.ie[oi]! - this.is[oi]! === this.ie[ci]! - this.is[ci]!) {
      this.wrapBetween(oi, ci, del(this.src(this.is[oi]!), this.src(this.ie[ci]!), []));
      this.unlink(oi);
      this.unlink(ci);
    }
    let d = closer;
    while (d >= 0 && d !== opener) {
      const prev = this.dPrev[d]!;
      this.removeDelimiter(d);
      d = prev;
    }
    this.removeDelimiter(opener);
    return next;
  }

  // -------------------------------------------------------------------------
  // Links and images

  private handleCloseBracket(textStart: number, pos: number): number {
    const b = this.lastBracket;
    if (b < 0) return ~(pos + 1);
    if (!this.bActive[b]) {
      this.popBracket();
      return ~(pos + 1);
    }
    const t = this.t;
    const end = this.end;
    const after = pos + 1;
    let url = "";
    let title = "";
    let kind: "inline" | "full" | "collapsed" | "shortcut" = "inline";
    let label: string | null = null;
    let matchEnd = -1;

    // Inline link: `(` dest? title? `)`.
    if (after < end && t.charCodeAt(after) === 40) {
      const q = skipSpaceChars(t, after + 1, end);
      const dEnd = scanLinkDestination(t, q, end);
      if (dEnd >= 0) {
        const ds = destStart;
        const de = destEnd;
        const plain = destPlain;
        const titleStart = skipSpaceChars(t, dEnd, end);
        let titleEnd = titleStart;
        if (titleStart !== dEnd) {
          const te = scanLinkTitle(t, titleStart, end);
          if (te >= 0) titleEnd = te;
        }
        const close = skipSpaceChars(t, titleEnd, end);
        if (close < end && t.charCodeAt(close) === 41) {
          if (plain) {
            // Trimmed on `t`, then sliced (see handleBackticks).
            let a = ds;
            let b = de;
            while (a < b && isSpaceChar(t.charCodeAt(a))) a++;
            while (b > a && isSpaceChar(t.charCodeAt(b - 1))) b--;
            url = t.slice(a, b);
          } else url = trimSpaceChars(unescapeString(t, ds, de));
          title = titleEnd > titleStart ? unescapeString(t, titleStart + 1, titleEnd - 1) : "";
          matchEnd = close + 1;
        }
      }
    }

    if (matchEnd < 0 && this.definitions.size > 0) {
      // Reference: `[text][label]`, `[text][]` or `[text]` (only if there are definitions).
      let rawStart = -1;
      let rawEnd = -1;
      let refEnd = after;
      let foundLabel = false;
      if (after < end && t.charCodeAt(after) === 91) {
        const le = scanLinkLabel(t, after, end);
        if (le >= 0) {
          foundLabel = true;
          let ls = after + 1;
          let lend = le - 1;
          while (ls < lend && isSpaceChar(t.charCodeAt(ls))) ls++;
          while (lend > ls && isSpaceChar(t.charCodeAt(lend - 1))) lend--;
          refEnd = le;
          if (lend > ls) {
            rawStart = ls;
            rawEnd = lend;
            kind = "full";
          } else {
            kind = "collapsed";
          }
        }
      }
      if (rawStart < 0 && !this.bAfter[b]) {
        // Collapsed or shortcut: the link text is the label.
        if (!foundLabel) {
          kind = "shortcut";
          refEnd = after;
        }
        rawStart = this.bPos[b]!;
        rawEnd = pos;
      }
      if (rawStart >= 0 && rawEnd - rawStart <= 1000) {
        const key = normalizeLabel(t.slice(rawStart, rawEnd));
        const def = key === "" ? undefined : this.definitions.get(key);
        if (def !== undefined) {
          url = def.url;
          title = def.title;
          label = key;
          matchEnd = refEnd;
        }
      }
    }

    if (matchEnd < 0) {
      // GFM footnote reference: `[^label]` that isn't a link.
      const bp = this.bPos[b]!;
      if (this.footnotes !== null && !this.bImage[b] && t.charCodeAt(bp) === 94 && pos > bp + 1) {
        return this.footnoteRef(b, pos);
      }
      // Not a link: drop the opener; `]` is literal.
      this.popBracket();
      return ~(pos + 1);
    }

    this.flushText(textStart, pos);
    const bi = this.bItem[b]!;
    // Resolve emphasis inside the link text (its delimiters all follow the opener).
    this.processEmphasis(this.bPos[b]! - 1);
    const start = this.src(this.is[bi]!);
    const stop = this.src(matchEnd);
    const isImage = this.bImage[b]!;
    const u = replaceNul(url);
    const ti = replaceNul(title);
    this.replaceWithWrap(
      bi,
      isImage
        ? image(start, stop, kind, u, ti, label, [])
        : link(start, stop, kind, u, ti, label, []),
    );
    this.popBracket();
    if (!isImage) {
      // Links can't contain links: deactivate earlier link openers (stopping at one that is
      // already inactive keeps this linear overall).
      let o = this.lastBracket;
      while (o >= 0) {
        if (!this.bImage[o]) {
          if (!this.bActive[o]) break;
          this.bActive[o] = false;
        }
        o = this.bPrev[o]!;
      }
    }
    return matchEnd;
  }

  /**
   * Replaces `[^label]` (opener `b`, `]` at `pos`) with a footnote reference, or with its
   * literal source text when no definition matches (cmark-gfm's process_footnotes).
   */
  private footnoteRef(b: number, pos: number): number {
    const t = this.t;
    const bi = this.bItem[b]!;
    const bp = this.bPos[b]!;
    // Drop everything parsed inside the brackets, with its delimiters.
    while (this.lastDelim >= 0 && this.dPos[this.lastDelim]! > bp - 1)
      this.removeDelimiter(this.lastDelim);
    this.tail = this.pv[bi]!;
    if (this.tail >= 0) this.nx[this.tail] = -1;
    else this.head = -1;
    this.popBracket();
    const raw = t.slice(bp + 1, pos);
    const def = this.footnotes!.get(normalizeLabel(raw));
    const start = this.is[bi]!;
    if (def === undefined) {
      this.addItem(I_LIT, start, pos + 1, replaceNul(`[^${raw}]`));
    } else {
      if (def.index === 0) def.index = ++this.shared.footnoteCount;
      const occurrence = ++def.referenceCount;
      this.addItem(
        I_NODE,
        start,
        pos + 1,
        footnoteReference(this.src(start), this.src(pos + 1), def.label, def.index, occurrence),
      );
    }
    return pos + 1;
  }

  /** Turns bracket item `bi` into a container holding every item after it. */
  private replaceWithWrap(bi: number, node: unknown): void {
    const first = this.nx[bi]!;
    this.kind[bi] = I_WRAP;
    this.val[bi] = node;
    if (first >= 0) {
      this.fc[bi] = first;
      this.pv[first] = -1;
    } else {
      this.fc[bi] = -1;
    }
    this.nx[bi] = -1;
    this.tail = bi;
  }

  // -------------------------------------------------------------------------
  // Building nodes

  // Pending merged text while building.
  private pendStart = -1;
  private pendEnd = -1;
  private pendVal = "";
  /** Trailing run of contiguous plain text not yet appended to `pendVal` (`-1`: none). */
  private pendRaw = -1;

  // Build stacks, one entry per open container. Children of every open level are pushed onto
  // `scratch`; a closing level slices its own off, so each `children` array is exact-size
  // (growing a fresh `[]` by `push` over-allocates).
  // The array never shrinks (setting `length` lower makes V8 trim and later regrow it); used
  // slots are cleared once sliced so finished trees aren't retained.
  private readonly scratch: (Inline | undefined)[] = [];
  private scratchLen = 0;
  private readonly bCursor: number[] = [];
  private readonly bFrom: number[] = [];
  private readonly bNode: (Inline | null)[] = [];
  private readonly bInLink: boolean[] = [];
  /** Text directives awaiting their final array: record slot and build level. */
  private readonly recSlot: number[] = [];
  private readonly recLevel: number[] = [];

  /** First item of the pending text, and whether it sits inside a link. */
  private pendItem = -1;
  private pendInLink = false;
  private emails: number[] = [];

  private flushPending(): void {
    if (this.pendStart < 0) return;
    let v = this.pendVal;
    if (this.pendRaw >= 0) {
      const raw = this.t.slice(this.pendRaw, this.pendEnd);
      v = v === "" ? raw : v + raw;
      this.pendRaw = -1;
    }
    let split = false;
    if (this.autolinks && this.sawAt && !this.pendInLink && v.indexOf("@") >= 0) {
      const found = this.emails;
      found.length = 0;
      findEmails(v, found);
      if (found.length > 0) {
        // GFM email literals split the text (cmark-gfm's autolink postprocess).
        split = true;
        let cursor = 0;
        for (let k = 0; k < found.length; k += 3) {
          const vs = found[k]!;
          const ve = found[k + 1]!;
          if (vs > cursor) {
            this.emit(
              text(this.valueSrc(cursor), this.valueSrc(vs), replaceNul(v.slice(cursor, vs))),
            );
          }
          const email = replaceNul(v.slice(vs, ve));
          const a = this.valueSrc(vs);
          const b = this.valueSrc(ve);
          const url = found[k + 2] === 1 ? `mailto:${email}` : email;
          this.emit(link(a, b, "literal", url, "", null, [text(a, b, email)]));
          cursor = ve;
        }
        if (cursor < v.length) {
          this.emit(
            text(this.valueSrc(cursor), this.src(this.pendEnd), replaceNul(v.slice(cursor))),
          );
        }
      }
    }
    if (!split) this.emit(text(this.src(this.pendStart), this.src(this.pendEnd), replaceNul(v)));
    this.pendStart = -1;
    this.pendVal = "";
  }

  private emit(node: Inline): void {
    this.scratch[this.scratchLen++] = node;
  }

  /** Source offset of value offset `v` of the pending text (walks the items it came from). */
  private valueSrc(v: number): number {
    let acc = 0;
    for (let i = this.pendItem; i >= 0; i = this.nx[i]!) {
      const s = this.is[i]!;
      const e = this.ie[i]!;
      const lit = this.kind[i] === I_LIT;
      const len = lit ? (this.val[i] as string).length : e > s ? e - s : 0;
      if (v < acc + len) return this.src(lit ? s : s + (v - acc));
      acc += len;
      if (e >= this.pendEnd) break;
    }
    return this.src(this.pendEnd);
  }

  private build(): Inline[] {
    const t = this.t;
    const sc = this.scratch;
    const cursors = this.bCursor;
    const froms = this.bFrom;
    const nodes = this.bNode;
    const inLink = this.bInLink;
    cursors.push(this.head);
    froms.push(0);
    nodes.push(null);
    inLink.push(false);
    let result: Inline[] = [];
    while (cursors.length > 0) {
      const top = cursors.length - 1;
      const i = cursors[top]!;
      if (i < 0) {
        this.flushPending();
        const from = froms[top]!;
        const arr = sc.slice(from, this.scratchLen) as Inline[];
        for (let j = from; j < this.scratchLen; j++) sc[j] = undefined;
        this.scratchLen = from;
        const rec = this.recLevel;
        while (rec.length > 0 && rec[rec.length - 1] === top) {
          rec.pop();
          const slot = this.recSlot.pop()!;
          const record = this.record!;
          record.arrays[slot] = arr;
          record.indices[slot] = record.indices[slot]! - from;
        }
        const node = nodes[top] as Inline | null;
        if (node === null) result = arr;
        else (node as { children: Inline[] }).children = arr;
        cursors.pop();
        froms.pop();
        nodes.pop();
        inLink.pop();
        continue;
      }
      cursors[top] = this.nx[i]!;
      const k = this.kind[i]!;
      if (k === I_NODE || k === I_WRAP) {
        this.flushPending();
        const node = this.val[i] as Inline;
        if (this.record !== null && node.type === "textDirective") {
          this.recSlot.push(this.record.nodes.length);
          this.recLevel.push(top);
          this.record.add(node, sc, this.scratchLen);
        }
        this.emit(node);
        if (k === I_WRAP && this.fc[i]! >= 0) {
          cursors.push(this.fc[i]!);
          froms.push(this.scratchLen);
          nodes.push(node);
          inLink.push(inLink[top]! || node.type === "link");
        }
        continue;
      }
      const s = this.is[i]!;
      const e = this.ie[i]!;
      if (e <= s) continue;
      if (this.pendStart < 0) {
        this.pendStart = s;
        this.pendItem = i;
        this.pendInLink = inLink[top]!;
      }
      // Plain text is kept as a source range while it stays contiguous, so a run of text
      // items is sliced once.
      if (k === I_LIT) {
        if (this.pendRaw >= 0) {
          this.pendVal += t.slice(this.pendRaw, this.pendEnd);
          this.pendRaw = -1;
        }
        this.pendVal += this.val[i] as string;
      } else if (this.pendRaw < 0 || s !== this.pendEnd) {
        if (this.pendRaw >= 0) this.pendVal += t.slice(this.pendRaw, this.pendEnd);
        this.pendRaw = s;
      }
      this.pendEnd = e;
    }
    return result;
  }
}

/**
 * `t.indexOf(needle, from)` for a match ending by `end`, scanning no further: `t` can be the
 * whole document, and an unbounded miss per leaf would be quadratic.
 */
function indexIn(t: string, needle: string, from: number, end: number): number {
  const first = needle.charCodeAt(0);
  const last = end - needle.length;
  for (let i = from; i <= last; i++) {
    if (t.charCodeAt(i) === first && t.startsWith(needle, i)) return i;
  }
  return -1;
}

/**
 * The `InlineContext` extensions see: a view of the parser's current state. A class, not an
 * object literal with getters: V8 gives each such literal its own hidden class, which lives
 * in old space and (through the getters' closures) kept every parse's objects alive across
 * scavenges until the next full GC (60-80% young-generation survival).
 */
class Context implements InlineContext {
  private readonly p: InlineParser;
  constructor(p: InlineParser) {
    this.p = p;
  }
  get text(): string {
    return this.p.t;
  }
  get start(): number {
    return this.p.lo;
  }
  get end(): number {
    return this.p.end;
  }
  get textStart(): number {
    return this.p.extTextStart;
  }
  get inBracket(): boolean {
    return this.p.lastBracket >= 0;
  }
  sourceOffset(offset: number): number {
    return this.p.src(offset);
  }
  find(needle: string, from: number): number {
    return indexIn(this.p.t, needle, from, this.p.end);
  }
  parseInline(start: number, end: number): Inline[] {
    return this.p.parseIn(start, end);
  }
  add(node: Inline, start: number, end: number): void {
    const p = this.p;
    if (start < p.extTextStart) start = p.extTextStart;
    p.flushText(p.extTextStart, start);
    p.addItem(I_NODE, start, end, node);
    p.extTextStart = end;
    p.extAdded = true;
  }
}

/** cmark_isspace: space, tab, LF, VT, FF, CR. */
function isSpaceChar(c: number): boolean {
  return c === 32 || (c >= 9 && c <= 13);
}

function skipSpaceChars(t: string, i: number, end: number): number {
  while (i < end && isSpaceChar(t.charCodeAt(i))) i++;
  return i;
}

function trimSpaceChars(s: string): string {
  let a = 0;
  let b = s.length;
  while (a < b && isSpaceChar(s.charCodeAt(a))) a++;
  while (b > a && isSpaceChar(s.charCodeAt(b - 1))) b--;
  return a === 0 && b === s.length ? s : s.slice(a, b);
}

function isSpaceOrNewline(c: number): boolean {
  return c === 32 || c === 10;
}

function allSpacesOrNewlines(t: string, a: number, b: number): boolean {
  for (let i = a; i < b; i++) if (!isSpaceOrNewline(t.charCodeAt(i))) return false;
  return true;
}

/** Character references only: autolink destinations don't process backslash escapes. */
function unescapeEntities(s: string): string {
  let i = s.indexOf("&");
  if (i < 0) return s;
  let out = "";
  let last = 0;
  while (i >= 0) {
    const e = scanEntity(s, i, s.length);
    if (e >= 0) {
      out += s.slice(last, i) + entityValue;
      last = e;
      i = s.indexOf("&", e);
    } else {
      i = s.indexOf("&", i + 1);
    }
  }
  return out + s.slice(last);
}
