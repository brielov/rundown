// Port of cmark-gfm's test/normalize.py (which builds on Python's html.parser.HTMLParser
// with convert_charrefs=False). Normalizes insignificant HTML differences:
// whitespace around block tags and inside text, attribute order/case, self-closing tags,
// and character references (decoded, except for < > & ").
import { decodeNamedEntity } from "../../src/util/entities.ts";

const BLOCK_TAGS = new Set([
  "article",
  "header",
  "aside",
  "hgroup",
  "blockquote",
  "hr",
  "iframe",
  "body",
  "li",
  "map",
  "button",
  "object",
  "canvas",
  "ol",
  "caption",
  "output",
  "col",
  "p",
  "colgroup",
  "pre",
  "dd",
  "progress",
  "div",
  "section",
  "dl",
  "table",
  "td",
  "dt",
  "tbody",
  "embed",
  "textarea",
  "fieldset",
  "tfoot",
  "figcaption",
  "th",
  "figure",
  "thead",
  "footer",
  "tr",
  "form",
  "ul",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "video",
  "script",
  "style",
]);

// Python's html.entities.name2codepoint covers the HTML 4 entity set only.
const HTML4 = new Set(
  (
    "AElig Aacute Acirc Agrave Alpha Aring Atilde Auml Beta Ccedil Chi Dagger Delta ETH Eacute " +
    "Ecirc Egrave Epsilon Eta Euml Gamma Iacute Icirc Igrave Iota Iuml Kappa Lambda Mu Ntilde Nu " +
    "OElig Oacute Ocirc Ograve Omega Omicron Oslash Otilde Ouml Phi Pi Prime Psi Rho Scaron Sigma " +
    "THORN Tau Theta Uacute Ucirc Ugrave Upsilon Uuml Xi Yacute Yuml Zeta aacute acirc acute aelig " +
    "agrave alefsym alpha amp and ang aring asymp atilde auml bdquo beta brvbar bull cap ccedil " +
    "cedil cent chi circ clubs cong copy crarr cup curren dArr dagger darr deg delta diams divide " +
    "eacute ecirc egrave empty emsp ensp epsilon equiv eta eth euml euro exist fnof forall frac12 " +
    "frac14 frac34 frasl gamma ge gt hArr harr hearts hellip iacute icirc iexcl igrave image infin " +
    "int iota iquest isin iuml kappa lArr lambda lang laquo larr lceil ldquo le lfloor lowast loz " +
    "lrm lsaquo lsquo lt macr mdash micro middot minus mu nabla nbsp ndash ne ni not notin nsub " +
    "ntilde nu oacute ocirc oelig ograve oline omega omicron oplus or ordf ordm oslash otilde " +
    "otimes ouml para part permil perp phi pi piv plusmn pound prime prod prop psi quot rArr radic " +
    "rang raquo rarr rceil rdquo real reg rfloor rho rlm rsaquo rsquo sbquo scaron sdot sect shy " +
    "sigma sigmaf sim spades sub sube sum sup sup1 sup2 sup3 supe szlig tau there4 theta thetasym " +
    "thinsp thorn tilde times trade uacute ucirc ugrave uml upsih upsilon uuml weierp xi yacute " +
    "yen yuml zeta zwj zwnj"
  ).split(" "),
);

type Last = "starttag" | "endtag" | "data" | "comment" | "decl" | "pi" | "ref";

class Normalizer {
  output = "";
  last: Last = "starttag";
  inPre = false;
  lastTag = "";
  cdataElem: string | null = null;

  data(data: string): void {
    const afterTag = this.last === "endtag" || this.last === "starttag";
    const afterBlockTag = afterTag && BLOCK_TAGS.has(this.lastTag);
    if (afterTag && this.lastTag === "br") data = data.replace(/^\n+/, "");
    if (!this.inPre) data = data.replace(/\s+/g, " ");
    if (afterBlockTag && !this.inPre) {
      if (this.last === "starttag") data = data.replace(/^\s+/, "");
      else if (this.last === "endtag") data = data.trim();
    }
    this.output += data;
    this.last = "data";
  }

  endTag(tag: string): void {
    if (tag === "pre") this.inPre = false;
    else if (BLOCK_TAGS.has(tag)) this.output = this.output.trimEnd();
    this.output += `</${tag}>`;
    this.lastTag = tag;
    this.last = "endtag";
  }

  startTag(tag: string, attrs: [string, string | null][]): void {
    if (tag === "pre") this.inPre = true;
    if (BLOCK_TAGS.has(tag)) this.output = this.output.trimEnd();
    this.output += `<${tag}`;
    attrs.sort((a, b) => cmp(a[0], b[0]) || cmp(a[1] ?? "", b[1] ?? ""));
    for (const [k, v] of attrs) {
      this.output += ` ${k}`;
      if (v !== null) this.output += `="${pyEscape(v)}"`;
    }
    this.output += ">";
    this.lastTag = tag;
    this.last = "starttag";
  }

  outputChar(c: string | null, fallback: string): void {
    if (c === "<") this.output += "&lt;";
    else if (c === ">") this.output += "&gt;";
    else if (c === "&") this.output += "&amp;";
    else if (c === '"') this.output += "&quot;";
    else if (c === null) this.output += fallback;
    else this.output += c;
    this.last = "ref";
  }
}

function cmp(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function pyEscape(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#x27;");
}

/** Approximation of Python's html.unescape for attribute values. */
function unescapeAttr(s: string): string {
  return s.replace(/&(#[0-9]+;?|#[xX][0-9a-fA-F]+;?|[a-zA-Z][a-zA-Z0-9]*;)/g, (m, body: string) => {
    if (body[0] === "#") {
      const hex = body[1] === "x" || body[1] === "X";
      const cp = parseInt(body.slice(hex ? 2 : 1), hex ? 16 : 10);
      if (!Number.isFinite(cp) || cp > 0x10ffff) return "\uFFFD";
      if (cp === 0 || (cp >= 0xd800 && cp <= 0xdfff)) return "\uFFFD";
      return String.fromCodePoint(cp);
    }
    return decodeNamedEntity(body.slice(0, -1)) ?? m;
  });
}

const ATTR_RE =
  /((?<=['"\s/])[^\s/>][^\s/=>]*)(\s*=+\s*('[^']*'|"[^"]*"|(?!['"])[^>\s]*))?(?:\s|\/(?!>))*/y;
// oxlint-disable-next-line no-control-regex -- mirrors Python html.parser
const TAG_RE = /([a-zA-Z][^\t\n\r\f />\x00]*)(?:\s|\/(?!>))*/y;
const ENDTAG_RE = /<\/\s*([a-zA-Z][-.a-zA-Z0-9:_]*)\s*>/y;
const CHARREF_RE = /&#(?:[0-9]+|[xX][0-9a-fA-F]+)[^0-9a-fA-F]/y;
const ENTITYREF_RE = /&([a-zA-Z][-.a-zA-Z0-9]*)[^a-zA-Z0-9]/y;

function feed(n: Normalizer, raw: string): void {
  const len = raw.length;
  let i = 0;
  while (i < len) {
    if (n.cdataElem !== null) {
      // Raw text until the matching end tag.
      const re = new RegExp(`</${n.cdataElem}\\s*>`, "ig");
      re.lastIndex = i;
      const m = re.exec(raw);
      const j = m ? m.index : len;
      if (j > i) n.data(raw.slice(i, j));
      i = j;
      if (m) {
        n.endTag(n.cdataElem);
        n.cdataElem = null;
        i += m[0].length;
      }
      continue;
    }
    // Next interesting character.
    let j = i;
    while (j < len) {
      const c = raw.charCodeAt(j);
      if (c === 0x3c || c === 0x26) break;
      j++;
    }
    if (j > i) n.data(raw.slice(i, j));
    i = j;
    if (i >= len) break;
    if (raw.charCodeAt(i) === 0x3c) i = parseMarkup(n, raw, i);
    else i = parseRef(n, raw, i);
  }
}

function parseRef(n: Normalizer, raw: string, i: number): number {
  CHARREF_RE.lastIndex = i;
  let m = CHARREF_RE.exec(raw + "\0");
  if (m && m.index === i) {
    const name = m[0].slice(2, -1);
    let c: string | null = null;
    const hex = name.startsWith("x");
    const num = hex
      ? parseInt(name.slice(1), 16)
      : /^[0-9]+$/.test(name)
        ? parseInt(name, 10)
        : NaN;
    if (!Number.isNaN(num) && num <= 0x10ffff) c = String.fromCodePoint(num);
    n.outputChar(c, `&${name};`);
    let k = i + m[0].length;
    if (raw[k - 1] !== ";") k--;
    return Math.min(k, raw.length);
  }
  ENTITYREF_RE.lastIndex = i;
  m = ENTITYREF_RE.exec(raw + "\0");
  if (m && m.index === i) {
    const name = m[1]!;
    const c = HTML4.has(name) ? (decodeNamedEntity(name) ?? null) : null;
    n.outputChar(c, `&${name};`);
    let k = i + m[0].length;
    if (raw[k - 1] !== ";") k--;
    return Math.min(k, raw.length);
  }
  n.data("&");
  return i + 1;
}

function parseMarkup(n: Normalizer, raw: string, i: number): number {
  const next = raw[i + 1];
  if (next !== undefined && /[a-zA-Z]/.test(next)) return parseStartTag(n, raw, i);
  if (raw.startsWith("</", i)) return parseEndTag(n, raw, i);
  if (raw.startsWith("<!--", i)) {
    const end = raw.indexOf("-->", i + 4);
    if (end < 0) {
      n.data(raw.slice(i));
      return raw.length;
    }
    n.output += `<!--${raw.slice(i + 4, end)}-->`;
    n.last = "comment";
    return end + 3;
  }
  if (raw.startsWith("<?", i)) {
    const end = raw.indexOf(">", i + 2);
    if (end < 0) {
      n.data(raw.slice(i));
      return raw.length;
    }
    n.output += `<?${raw.slice(i + 2, end)}>`;
    n.last = "pi";
    return end + 1;
  }
  if (raw.startsWith("<!", i)) {
    const end = raw.indexOf(">", i + 2);
    if (end < 0) {
      n.data(raw.slice(i));
      return raw.length;
    }
    n.output += `<!${raw.slice(i + 2, end)}>`;
    n.last = "decl";
    return end + 1;
  }
  n.data("<");
  return i + 1;
}

function parseStartTag(n: Normalizer, raw: string, i: number): number {
  const end = raw.indexOf(">", i);
  if (end < 0) {
    n.data(raw.slice(i));
    return raw.length;
  }
  TAG_RE.lastIndex = i + 1;
  const tm = TAG_RE.exec(raw)!;
  const tag = tm[1]!.toLowerCase();
  let k = TAG_RE.lastIndex;
  const attrs: [string, string | null][] = [];
  while (k < end) {
    ATTR_RE.lastIndex = k;
    const am = ATTR_RE.exec(raw);
    if (!am || am[0].length === 0 || am.index >= end) break;
    let value: string | null = am[3] ?? null;
    if (value !== null) {
      if ((value[0] === "'" && value.endsWith("'")) || (value[0] === '"' && value.endsWith('"'))) {
        value = value.slice(1, -1);
      }
      value = unescapeAttr(value);
    }
    attrs.push([am[1]!.toLowerCase(), value]);
    k = ATTR_RE.lastIndex;
  }
  const selfClosing = raw[end - 1] === "/";
  n.startTag(tag, attrs);
  if (selfClosing) {
    n.lastTag = tag;
    n.last = "endtag";
  } else if (tag === "script" || tag === "style") {
    n.cdataElem = tag;
  }
  return end + 1;
}

function parseEndTag(n: Normalizer, raw: string, i: number): number {
  const end = raw.indexOf(">", i);
  if (end < 0) {
    n.data(raw.slice(i));
    return raw.length;
  }
  ENDTAG_RE.lastIndex = i;
  const m = ENDTAG_RE.exec(raw);
  if (m) {
    n.endTag(m[1]!.toLowerCase());
    return ENDTAG_RE.lastIndex;
  }
  if (raw.startsWith("</>", i)) return i + 3;
  TAG_RE.lastIndex = i + 2;
  const tm = TAG_RE.exec(raw);
  if (!tm) {
    // Bogus comment.
    n.output += `<!--${raw.slice(i + 2, end)}-->`;
    n.last = "comment";
    return end + 1;
  }
  n.endTag(tm[1]!.toLowerCase());
  return end + 1;
}

const CHUNK_RE = /<!\[CDATA\[[\s\S]*?\]\]>|<[^>]*>|[^<]+/g;

/** Normalizes HTML the way cmark-gfm's spec test runner does. */
export function normalizeHtml(html: string): string {
  const n = new Normalizer();
  // Like normalize.py: feed chunks, passing CDATA through verbatim. A `<` that starts no
  // chunk (no later `>`) is dropped, exactly as `re.finditer` skips it there.
  let pending = "";
  for (const m of html.matchAll(CHUNK_RE)) {
    const chunk = m[0];
    if (chunk.startsWith("<![CDATA")) {
      feed(n, pending);
      pending = "";
      n.output += chunk;
    } else {
      pending += chunk;
    }
  }
  feed(n, pending);
  return n.output;
}
