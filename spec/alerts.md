---
title: GitHub alerts
---

# Alerts

An alert is a block quote at the top level of the document whose first
block is a paragraph whose first line is exactly an alert marker:
`[!NOTE]`, `[!TIP]`, `[!IMPORTANT]`, `[!WARNING]` or `[!CAUTION]`. The
type is case-insensitive and trailing whitespace is allowed. The marker
line is removed; the rest of the block quote is the alert's content.

In the AST an alert is a `containerDirective` with `source: "alert"`
and the lowercased type as its `name`, so `> [!NOTE]` and `:::note`
are the same concept downstream. `toHtml` renders GitHub's markup
(without GitHub's `dir="auto"` attributes; icons are opt-in).

## Basic alerts

```````````````````````````````` example
> [!NOTE]
> Useful information that users should know.
.
<div class="markdown-alert markdown-alert-note">
<p class="markdown-alert-title">Note</p>
<p>Useful information that users should know.</p>
</div>
````````````````````````````````

All five types:

```````````````````````````````` example
> [!TIP]
> Helpful advice.

> [!IMPORTANT]
> Key information.

> [!WARNING]
> Urgent info.

> [!CAUTION]
> Negative outcomes.
.
<div class="markdown-alert markdown-alert-tip">
<p class="markdown-alert-title">Tip</p>
<p>Helpful advice.</p>
</div>
<div class="markdown-alert markdown-alert-important">
<p class="markdown-alert-title">Important</p>
<p>Key information.</p>
</div>
<div class="markdown-alert markdown-alert-warning">
<p class="markdown-alert-title">Warning</p>
<p>Urgent info.</p>
</div>
<div class="markdown-alert markdown-alert-caution">
<p class="markdown-alert-title">Caution</p>
<p>Negative outcomes.</p>
</div>
````````````````````````````````

The type is case-insensitive:

```````````````````````````````` example
> [!warning]
> lower

> [!Tip]
> mixed
.
<div class="markdown-alert markdown-alert-warning">
<p class="markdown-alert-title">Warning</p>
<p>lower</p>
</div>
<div class="markdown-alert markdown-alert-tip">
<p class="markdown-alert-title">Tip</p>
<p>mixed</p>
</div>
````````````````````````````````

Trailing whitespace after the marker is allowed, and so is the
indentation a paragraph line may have:

```````````````````````````````` example
> [!NOTE]   
>   [!TIP]
.
<div class="markdown-alert markdown-alert-note">
<p class="markdown-alert-title">Note</p>
<p>[!TIP]</p>
</div>
````````````````````````````````

```````````````````````````````` example
>   [!NOTE]
> text
.
<div class="markdown-alert markdown-alert-note">
<p class="markdown-alert-title">Note</p>
<p>text</p>
</div>
````````````````````````````````

## Content

An alert with nothing after the marker is still an alert:

```````````````````````````````` example
> [!NOTE]
.
<div class="markdown-alert markdown-alert-note">
<p class="markdown-alert-title">Note</p>
</div>
````````````````````````````````

The content can be any blocks:

```````````````````````````````` example
> [!IMPORTANT]
>
> First paragraph.
>
> - a list
> - of items
>
> ```js
> code();
> ```
>
> > nested quote
.
<div class="markdown-alert markdown-alert-important">
<p class="markdown-alert-title">Important</p>
<p>First paragraph.</p>
<ul>
<li>a list</li>
<li>of items</li>
</ul>
<pre><code class="language-js">code();
</code></pre>
<blockquote>
<p>nested quote</p>
</blockquote>
</div>
````````````````````````````````

```````````````````````````````` example
> [!NOTE]
> # Heading
> text with *emphasis*
.
<div class="markdown-alert markdown-alert-note">
<p class="markdown-alert-title">Note</p>
<h1>Heading</h1>
<p>text with <em>emphasis</em></p>
</div>
````````````````````````````````

Lazy continuation lines belong to the alert's first paragraph:

```````````````````````````````` example
> [!TIP]
lazy line
.
<div class="markdown-alert markdown-alert-tip">
<p class="markdown-alert-title">Tip</p>
<p>lazy line</p>
</div>
````````````````````````````````

Consecutive alerts need a line between them that ends the block quote:

```````````````````````````````` example
> [!NOTE]
> one

> [!TIP]
> two
.
<div class="markdown-alert markdown-alert-note">
<p class="markdown-alert-title">Note</p>
<p>one</p>
</div>
<div class="markdown-alert markdown-alert-tip">
<p class="markdown-alert-title">Tip</p>
<p>two</p>
</div>
````````````````````````````````

## Not alerts

Other text on the marker line leaves a normal block quote:

```````````````````````````````` example
> [!NOTE] inline text
> more
.
<blockquote>
<p>[!NOTE] inline text
more</p>
</blockquote>
````````````````````````````````

Unknown types leave a normal block quote:

```````````````````````````````` example
> [!INFO]
> text
.
<blockquote>
<p>[!INFO]
text</p>
</blockquote>
````````````````````````````````

The marker must be on the first line of the first paragraph:

```````````````````````````````` example
> text
> [!NOTE]
.
<blockquote>
<p>text
[!NOTE]</p>
</blockquote>
````````````````````````````````

```````````````````````````````` example
> text
>
> [!NOTE]
.
<blockquote>
<p>text</p>
<p>[!NOTE]</p>
</blockquote>
````````````````````````````````

The first block must be a paragraph; a setext underline makes it a
heading instead:

```````````````````````````````` example
> [!NOTE]
> ---
.
<blockquote>
<h2>[!NOTE]</h2>
</blockquote>
````````````````````````````````

Only top-level block quotes become alerts:

```````````````````````````````` example
> > [!NOTE]
> > nested

- > [!TIP]
  > in a list
.
<blockquote>
<blockquote>
<p>[!NOTE]
nested</p>
</blockquote>
</blockquote>
<ul>
<li>
<blockquote>
<p>[!TIP]
in a list</p>
</blockquote>
</li>
</ul>
````````````````````````````````

The marker must be literal text: escaped or spaced variants don't count.

```````````````````````````````` example
> \[!NOTE]
> a

> [! NOTE]
> b

> [NOTE]
> c
.
<blockquote>
<p>[!NOTE]
a</p>
</blockquote>
<blockquote>
<p>[! NOTE]
b</p>
</blockquote>
<blockquote>
<p>[NOTE]
c</p>
</blockquote>
````````````````````````````````

A marker outside a block quote is just text:

```````````````````````````````` example
[!NOTE]
text
.
<p>[!NOTE]
text</p>
````````````````````````````````

## Icons

With `alertIcons: true`, `toHtml` adds GitHub's Octicon to the title:

```````````````````````````````` example icons
> [!NOTE]
> text
.
<div class="markdown-alert markdown-alert-note">
<p class="markdown-alert-title"><svg class="octicon octicon-info mr-2" viewBox="0 0 16 16" version="1.1" width="16" height="16" aria-hidden="true"><path d="M0 8a8 8 0 1 1 16 0A8 8 0 0 1 0 8Zm8-6.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13ZM6.5 7.75A.75.75 0 0 1 7.25 7h1a.75.75 0 0 1 .75.75v2.75h.25a.75.75 0 0 1 0 1.5h-2a.75.75 0 0 1 0-1.5h.25v-2h-.25a.75.75 0 0 1-.75-.75ZM8 6a1 1 0 1 1 0-2 1 1 0 0 1 0 2Z"></path></svg>Note</p>
<p>text</p>
</div>
````````````````````````````````
