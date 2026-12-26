// Opt-in protection for rendering untrusted Markdown (such as model output): raw HTML and
// link or image URLs are the two ways input can inject markup or script into a page.

export interface SafetyOptions {
  /**
   * Shorthand for untrusted input: `rawHtml: "escape"` and `allowUrl: isSafeUrl`, unless
   * those are given too. Default `false`.
   */
  safe?: boolean;
  /** Raw HTML: `"keep"` it, `"escape"` it so it shows as text, or `"drop"` it. Default `"keep"`. */
  rawHtml?: "keep" | "escape" | "drop";
  /**
   * Whether a link or image may use a URL. A refused link renders as its content and a refused
   * image as its alt text. Default: every URL is allowed.
   */
  allowUrl?: (url: string, kind: "link" | "image") => boolean;
}

export interface Safety {
  rawHtml: "keep" | "escape" | "drop";
  allowUrl: ((url: string, kind: "link" | "image") => boolean) | null;
}

export function resolveSafety(options: SafetyOptions): Safety {
  const safe = options.safe === true;
  return {
    rawHtml: options.rawHtml ?? (safe ? "escape" : "keep"),
    allowUrl: options.allowUrl ?? (safe ? isSafeUrl : null),
  };
}

const SAFE_SCHEMES = new Set(["http", "https", "mailto"]);

/**
 * True for relative URLs and `http:`, `https:` and `mailto:` ones. The scheme is read as
 * browsers read it: leading spaces and control characters are skipped, and so are tabs and
 * newlines inside it, so `" java\tscript:"` counts as `javascript:`.
 */
export function isSafeUrl(url: string): boolean {
  let i = 0;
  while (i < url.length && url.charCodeAt(i) <= 32) i++;
  let scheme = "";
  for (; i < url.length; i++) {
    const c = url.charCodeAt(i);
    if (c === 9 || c === 10 || c === 13) continue;
    if (c === 58) return SAFE_SCHEMES.has(scheme.toLowerCase()); // `:` ends the scheme
    if (c === 47 || c === 63 || c === 35) return true; // `/`, `?` or `#` first: relative
    scheme += url[i];
  }
  return true; // no `:` at all: relative
}
