---
title: Generic directives
---

# Generic directives

Syntax follows micromark-extension-directive 4.0.0:

- text directives `:name[label]{attributes}`,
- leaf directives `::name[label]{attributes}` on a line of their own,
- container directives `:::name[label]{attributes}` … `:::`, with longer
  fences on the outer container for nesting.

The parts after the name are optional. Every directive becomes a node, whatever its name.
`toHtml` renders unknown directives with a default markup:

- text directives: `<span data-directive="name" …>label</span>`;
- leaf directives: `<div data-directive="name" …>label</div>`;
- container directives: `<div data-directive="name" …>children</div>`.

`id` and `class` become real attributes and every other attribute becomes
`data-*`. Values are HTML-escaped.

The first part of this file holds our own cases. The second part is ported
from the reference's test suite by `scripts/gen-directive-spec.ts`, with the
expected HTML produced by the reference itself. Those examples are marked
`micromark` and run with exact reference behavior (`textDirectives:
"reference"`), with GFM and alerts off.

## Default rendering

```````````````````````````````` example
:abbr[HTML]{title="HyperText Markup Language"} and :br

::video[Intro]{#intro .wide src=intro.mp4}

:::note{.info}
Some *content*.
:::
.
<p><span data-directive="abbr" data-title="HyperText Markup Language">HTML</span> and <span data-directive="br"></span></p>
<div data-directive="video" id="intro" class="wide" data-src="intro.mp4">Intro</div>
<div data-directive="note" class="info">
<p>Some <em>content</em>.</p>
</div>
````````````````````````````````

Attribute values are HTML-escaped. Character references in them are decoded the way HTML
attribute values are, so the semicolon may be left off a legacy reference:

```````````````````````````````` example
:a{title="<b> & 'q'" x='"' y=&amp;&copy z=&#65}
.
<p><span data-directive="a" data-title="&lt;b&gt; &amp; 'q'" data-x="&quot;" data-y="&amp;©" data-z="A"></span></p>
````````````````````````````````

Classes merge; for other duplicate keys, including `id`, the last one wins:

```````````````````````````````` example
:a{class=x .y class="z" id=1 #2 k=1 k=2}
.
<p><span data-directive="a" class="x y z" id="2" data-k="2"></span></p>
````````````````````````````````

## Where text directives start

By default, a text directive can't start right after a letter or digit, so
ordinary text with colons stays literal. This rule is decision D1 in
DECISIONS.md.

```````````````````````````````` example
10:30, status:error, <m:abc>, a:b[x]
.
<p>10:30, status:error, &lt;m:abc&gt;, a:b[x]</p>
````````````````````````````````

Directives can follow whitespace, punctuation or the start of a line:

```````````````````````````````` example
:a (:b) "x":c *:d* -:e
.
<p><span data-directive="a"></span> (<span data-directive="b"></span>) &quot;x&quot;<span data-directive="c"></span> <em><span data-directive="d"></span></em> -<span data-directive="e"></span></p>
````````````````````````````````

With `textDirectives: "reference"`, only a preceding `:` blocks a
directive, as in micromark:

```````````````````````````````` example reference
10:30 status:error a:b[x]
.
<p>10<span data-directive="30"></span> status<span data-directive="error"></span> a<span data-directive="b">x</span></p>
````````````````````````````````

## Emoji shortcodes are never directives

A name directly followed by `:` isn't a directive, with or without the
emoji option:

```````````````````````````````` example
:smile: and :a:b
.
<p>:smile: and :a:b</p>
````````````````````````````````

```````````````````````````````` example emoji
:smile: :smile:[x] :rocket:{.a}
.
<p>😄 😄[x] 🚀{.a}</p>
````````````````````````````````

## Malformed directives

The reference's rules apply. A text directive keeps its name when a following label or
attribute list doesn't parse, and the rest stays text. A leaf or container line that
doesn't parse completely isn't a directive at all.

```````````````````````````````` example
:a[b :c{d= :e{.f"}

::g[h

:::i{j
.
<p><span data-directive="a"></span>[b <span data-directive="c"></span>{d= <span data-directive="e"></span>{.f&quot;}</p>
<p>::g[h</p>
<p>:::i{j</p>
````````````````````````````````

## Container directives

An unclosed container runs to the end of the document:

```````````````````````````````` example
:::a
one

two
.
<div data-directive="a">
<p>one</p>
<p>two</p>
</div>
````````````````````````````````

…or to the end of its parent container. A lazy line ends it:

```````````````````````````````` example
> :::note
> text
outside

- :::a
  b

  c
d
.
<blockquote>
<div data-directive="note">
<p>text</p>
</div>
</blockquote>
<p>outside</p>
<ul>
<li>
<div data-directive="a">
<p>b</p>
<p>c</p>
</div>
</li>
</ul>
<p>d</p>
````````````````````````````````

Nesting needs a longer fence on the outer container. A closing fence closes
the innermost open container whose opening fence is no longer than it, so
an equal-length fence closes the outer one:

```````````````````````````````` example
::::outer
:::inner
x
:::
y
::::

:::a
:::b
x
:::
y
.
<div data-directive="outer">
<div data-directive="inner">
<p>x</p>
</div>
<p>y</p>
</div>
<div data-directive="a">
<div data-directive="b">
<p>x</p>
</div>
</div>
<p>y</p>
````````````````````````````````

A closing fence ends the container even inside an open fenced code block:

```````````````````````````````` example
:::a
```
code
:::
```
.
<div data-directive="a">
<pre><code>code
</code></pre>
</div>
<pre><code></code></pre>
````````````````````````````````

Content is de-indented by the indentation of the opening fence:

```````````````````````````````` example
  :::a
  b
      c
  :::
.
<div data-directive="a">
<p>b
c</p>
</div>
````````````````````````````````

Leaf and container directives can interrupt a paragraph:

```````````````````````````````` example
para
::leaf
para
:::c
x
:::
.
<p>para</p>
<div data-directive="leaf"></div>
<p>para</p>
<div data-directive="c">
<p>x</p>
</div>
````````````````````````````````

## Alerts and container directives

`:::note` and `> [!NOTE]` produce the same node apart from `source`. By default
they render differently: alerts with GitHub's markup, directives with the
generic markup.

```````````````````````````````` example
:::note
x
:::

> [!NOTE]
> x
.
<div data-directive="note">
<p>x</p>
</div>
<div class="markdown-alert markdown-alert-note">
<p class="markdown-alert-title">Note</p>
<p>x</p>
</div>
````````````````````````````````

## Directives in GFM and inline contexts

```````````````````````````````` example
# :badge[new] Title

| a | :icon{name=x} |
| - | - |
| [:b[link]](/u) | ~~:c~~ |

Text[^1].

[^1]: :cite[ref]
.
<h1><span data-directive="badge">new</span> Title</h1>
<table>
<thead>
<tr>
<th>a</th>
<th><span data-directive="icon" data-name="x"></span></th>
</tr>
</thead>
<tbody>
<tr>
<td><a href="/u"><span data-directive="b">link</span></a></td>
<td><del><span data-directive="c"></span></del></td>
</tr>
</tbody>
</table>
<p>Text<sup class="footnote-ref"><a href="#fn-1" id="fnref-1" data-footnote-ref>1</a></sup>.</p>
<section class="footnotes" data-footnotes>
<ol>
<li id="fn-1">
<p><span data-directive="cite">ref</span> <a href="#fnref-1" class="footnote-backref" data-footnote-backref data-footnote-backref-idx="1" aria-label="Back to reference 1">↩</a></p>
</li>
</ol>
</section>
````````````````````````````````

Labels are inline content and may span lines; their brackets must balance:

```````````````````````````````` example
:a[x
*y* [z]] after
.
<p><span data-directive="a">x
<em>y</em> [z]</span> after</p>
````````````````````````````````

<!-- PORTED: generated by scripts/gen-directive-spec.ts; edit above this line only -->

# Ported fixtures (micromark-extension-directive 4.0.0)

## (syntax, text)

should support an escaped colon which would otherwise be a directive:

```````````````````````````````` example micromark
\:a
.
<p>:a</p>
````````````````````````````````

should support a directive after an escaped colon:

```````````````````````````````` example micromark
\::a
.
<p>:<span data-directive="a"></span></p>
````````````````````````````````

should not support a directive after a colon:

```````````````````````````````` example micromark
a ::b
.
<p>a ::b</p>
````````````````````````````````

should not support a colon not followed by a letter:

```````````````````````````````` example micromark
:
.
<p>:</p>
````````````````````````````````

should support a colon followed by a letter:

```````````````````````````````` example micromark
:a
.
<p><span data-directive="a"></span></p>
````````````````````````````````

should support a colon followed by a digit:

```````````````````````````````` example micromark
:9
.
<p><span data-directive="9"></span></p>
````````````````````````````````

should support a colon followed by non-ascii letters:

```````````````````````````````` example micromark
a :פּלוטאָ b
.
<p>a <span data-directive="פּלוטאָ"></span> b</p>
````````````````````````````````

should not support a colon followed by a dash:

```````````````````````````````` example micromark
:-
.
<p>:-</p>
````````````````````````````````

should not support a colon followed by an underscore:

```````````````````````````````` example micromark
:_
.
<p>:_</p>
````````````````````````````````

should not support a colon followed by non-ascii punctuation:

```````````````````````````````` example micromark
:꙳
.
<p>:꙳</p>
````````````````````````````````

should support a digit in a name:

```````````````````````````````` example micromark
:a9
.
<p><span data-directive="a9"></span></p>
````````````````````````````````

should support a dash in a name:

```````````````````````````````` example micromark
:a-b
.
<p><span data-directive="a-b"></span></p>
````````````````````````````````

should *not* support a dash at the end of a name:

```````````````````````````````` example micromark
:a-
.
<p>:a-</p>
````````````````````````````````

should support an underscore in a name:

```````````````````````````````` example micromark
:a_b
.
<p><span data-directive="a_b"></span></p>
````````````````````````````````

should *not* support an underscore at the end of a name:

```````````````````````````````` example micromark
:a_
.
<p>:a_</p>
````````````````````````````````

should *not* support a colon right after a name:

```````````````````````````````` example micromark
:a:
.
<p>:a:</p>
````````````````````````````````

should not interfere w/ gemoji (1):

```````````````````````````````` example micromark
:+1:
.
<p>:+1:</p>
````````````````````````````````

should not interfere w/ gemoji (2):

```````````````````````````````` example micromark
:heart:
.
<p>:heart:</p>
````````````````````````````````

should not interfere w/ gemoji (3):

```````````````````````````````` example micromark
:call_me_hand:
.
<p>:call_me_hand:</p>
````````````````````````````````

should not interfere w/ emphasis (`_`):

```````````````````````````````` example micromark
_:directive_
.
<p><em>:directive</em></p>
````````````````````````````````

should support a name followed by an unclosed `[`:

```````````````````````````````` example micromark
:a[
.
<p><span data-directive="a"></span>[</p>
````````````````````````````````

should support a name followed by an unclosed `{`:

```````````````````````````````` example micromark
:a{
.
<p><span data-directive="a"></span>{</p>
````````````````````````````````

should support a name followed by an unclosed `[` w/ content:

```````````````````````````````` example micromark
:a[b
.
<p><span data-directive="a"></span>[b</p>
````````````````````````````````

should support a name followed by an unclosed `{` w/ content:

```````````````````````````````` example micromark
:a{b
.
<p><span data-directive="a"></span>{b</p>
````````````````````````````````

should support an empty label:

```````````````````````````````` example micromark
:a[]
.
<p><span data-directive="a"></span></p>
````````````````````````````````

should support a whitespace only label:

```````````````````````````````` example micromark
:a[ →]
.
<p><span data-directive="a"> →</span></p>
````````````````````````````````

should support an eol in a label:

```````````````````````````````` example micromark
:a[
]
.
<p><span data-directive="a">
</span></p>
````````````````````````````````

should support content in a label:

```````````````````````````````` example micromark
:a[a b c]asd
.
<p><span data-directive="a">a b c</span>asd</p>
````````````````````````````````

should support markdown in a label:

```````````````````````````````` example micromark
:a[a *b* c]asd
.
<p><span data-directive="a">a <em>b</em> c</span>asd</p>
````````````````````````````````

should support initial and final whitespace in and around a label:

```````````````````````````````` example micromark
a :x[ b ] c
.
<p>a <span data-directive="x"> b </span> c</p>
````````````````````````````````

should support markdown in a label (hard break):

```````````````````````````````` example micromark
:x[a  
b]c
.
<p><span data-directive="x">a<br />
b</span>c</p>
````````````````````````````````

should support a directive in a label:

```````````````````````````````` example micromark
a :b[c :d[e] f] g
.
<p>a <span data-directive="b">c <span data-directive="d">e</span> f</span> g</p>
````````````````````````````````

should support content after a label:

```````````````````````````````` example micromark
:a[]asd
.
<p><span data-directive="a"></span>asd</p>
````````````````````````````````

should support empty attributes:

```````````````````````````````` example micromark
:a{}
.
<p><span data-directive="a"></span></p>
````````````````````````````````

should support whitespace only attributes:

```````````````````````````````` example micromark
:a{ →}
.
<p><span data-directive="a"></span></p>
````````````````````````````````

should support an eol in attributes:

```````````````````````````````` example micromark
:a{
}
.
<p><span data-directive="a"></span></p>
````````````````````````````````

should support attributes w/o values:

```````````````````````````````` example micromark
:a{a b c}
.
<p><span data-directive="a" data-a="" data-b="" data-c=""></span></p>
````````````````````````````````

should support attributes w/ non-ascii letters:

```````````````````````````````` example micromark
:planet{плутон}
.
<p><span data-directive="planet" data-плутон=""></span></p>
````````````````````````````````

should support attributes w/ unquoted values:

```````````````````````````````` example micromark
:a{a=b c=d}
.
<p><span data-directive="a" data-a="b" data-c="d"></span></p>
````````````````````````````````

should support attributes w/ class shortcut:

```````````````````````````````` example micromark
:a{.a .b}
.
<p><span data-directive="a" class="a b"></span></p>
````````````````````````````````

should support attributes w/ class shortcut w/o whitespace between:

```````````````````````````````` example micromark
:a{.a.b}
.
<p><span data-directive="a" class="a b"></span></p>
````````````````````````````````

should support attributes w/ id shortcut:

```````````````````````````````` example micromark
:a{#a #b}
.
<p><span data-directive="a" id="b"></span></p>
````````````````````````````````

should support attributes w/ id shortcut w/o whitespace between:

```````````````````````````````` example micromark
:a{#a#b}
.
<p><span data-directive="a" id="b"></span></p>
````````````````````````````````

should support attributes w/ shortcuts combined w/ other attributes:

```````````````````````````````` example micromark
:a{#a.b.c#d e f=g #h.i.j}
.
<p><span data-directive="a" id="h" class="b c i j" data-e="" data-f="g"></span></p>
````````````````````````````````

should not support an empty shortcut (`.`):

```````````````````````````````` example micromark
:a{..b}
.
<p><span data-directive="a"></span>{..b}</p>
````````````````````````````````

should not support an empty shortcut (`#`):

```````````````````````````````` example micromark
:a{.#b}
.
<p><span data-directive="a"></span>{.#b}</p>
````````````````````````````````

should not support an empty shortcut (`}`):

```````````````````````````````` example micromark
:a{.}
.
<p><span data-directive="a"></span>{.}</p>
````````````````````````````````

should not support certain characters in shortcuts (`=`):

```````````````````````````````` example micromark
:a{.a=b}
.
<p><span data-directive="a"></span>{.a=b}</p>
````````````````````````````````

should not support certain characters in shortcuts (`"`):

```````````````````````````````` example micromark
:a{.a"b}
.
<p><span data-directive="a"></span>{.a&quot;b}</p>
````````````````````````````````

should not support certain characters in shortcuts (`<`):

```````````````````````````````` example micromark
:a{.a<b}
.
<p><span data-directive="a"></span>{.a&lt;b}</p>
````````````````````````````````

should support non-ascii characters in shortcuts:

```````````````````````````````` example micromark
:a{#بلوتو}
.
<p><span data-directive="a" id="بلوتو"></span></p>
````````````````````````````````

should support most characters in shortcuts:

```````````````````````````````` example micromark
:a{.a💚b}
.
<p><span data-directive="a" class="a💚b"></span></p>
````````````````````````````````

should support an underscore in attribute names:

```````````````````````````````` example micromark
:a{_}
.
<p><span data-directive="a" data-_=""></span></p>
````````````````````````````````

should support a colon in attribute names:

```````````````````````````````` example micromark
:a{xml:lang}
.
<p><span data-directive="a" data-xml:lang=""></span></p>
````````````````````````````````

should support double quoted attributes:

```````````````````````````````` example micromark
:a{a="b" c="d e f"}
.
<p><span data-directive="a" data-a="b" data-c="d e f"></span></p>
````````````````````````````````

should support single quoted attributes:

```````````````````````````````` example micromark
:a{a='b' c='d e f'}
.
<p><span data-directive="a" data-a="b" data-c="d e f"></span></p>
````````````````````````````````

should support whitespace around initializers:

```````````````````````````````` example micromark
:a{a = b c→=→'d' f  ="g"}
.
<p><span data-directive="a" data-a="b" data-c→="d" data-f="g"></span></p>
````````````````````````````````

should not support `=` to start an unquoted attribute value:

```````````````````````````````` example micromark
:a{b==}
.
<p><span data-directive="a"></span>{b==}</p>
````````````````````````````````

should not support a missing attribute value after `=`:

```````````````````````````````` example micromark
:a{b=}
.
<p><span data-directive="a"></span>{b=}</p>
````````````````````````````````

should not support an apostrophe in an unquoted attribute value:

```````````````````````````````` example micromark
:a{b=c'}
.
<p><span data-directive="a"></span>{b=c'}</p>
````````````````````````````````

should not support a grave accent in an unquoted attribute value:

```````````````````````````````` example micromark
:a{b=c`}
.
<p><span data-directive="a"></span>{b=c`}</p>
````````````````````````````````

should support most other characters in unquoted attribute values:

```````````````````````````````` example micromark
:a{b=a💚b}
.
<p><span data-directive="a" data-b="a💚b"></span></p>
````````````````````````````````

should not support an EOF in a quoted attribute value:

```````````````````````````````` example micromark
:a{b="c
.
<p><span data-directive="a"></span>{b=&quot;c</p>
````````````````````````````````

should support most other characters in quoted attribute values:

```````````````````````````````` example micromark
:a{b="a💚b"}
.
<p><span data-directive="a" data-b="a💚b"></span></p>
````````````````````````````````

should support EOLs in quoted attribute values (diverges from the reference: leaf text normalizes line endings to LF and drops continuation-line indentation before inline parsing (cmark), also inside quoted attribute values (D6)):

```````````````````````````````` example micromark
:a{b="
c  d"}
.
<p><span data-directive="a" data-b="
c
d"></span></p>
````````````````````````````````

should not support an EOF after a quoted attribute value:

```````````````````````````````` example micromark
:a{b="c"
.
<p><span data-directive="a"></span>{b=&quot;c&quot;</p>
````````````````````````````````

## (syntax, leaf)

should support a directive:

```````````````````````````````` example micromark
::b
.
<div data-directive="b"></div>
````````````````````````````````

should not support two colons not followed by a letter:

```````````````````````````````` example micromark
::
.
<p>::</p>
````````````````````````````````

should support two colons followed by a letter:

```````````````````````````````` example micromark
::a
.
<div data-directive="a"></div>
````````````````````````````````

should support two colons followed by a digit:

```````````````````````````````` example micromark
::9
.
<div data-directive="9"></div>
````````````````````````````````

should support two colons followed by non-ascii letters:

```````````````````````````````` example micromark
::פּלוטאָ
.
<div data-directive="פּלוטאָ"></div>
````````````````````````````````

should not support two colons followed by a dash:

```````````````````````````````` example micromark
::-
.
<p>::-</p>
````````````````````````````````

should support a digit in a name:

```````````````````````````````` example micromark
::a9
.
<div data-directive="a9"></div>
````````````````````````````````

should support a dash in a name:

```````````````````````````````` example micromark
::a-b
.
<div data-directive="a-b"></div>
````````````````````````````````

should not support a name followed by an unclosed `[`:

```````````````````````````````` example micromark
::a[
.
<p>::a[</p>
````````````````````````````````

should not support a name followed by an unclosed `{`:

```````````````````````````````` example micromark
::a{
.
<p>::a{</p>
````````````````````````````````

should not support a name followed by an unclosed `[` w/ content:

```````````````````````````````` example micromark
::a[b
.
<p>::a[b</p>
````````````````````````````````

should not support a name followed by an unclosed `{` w/ content:

```````````````````````````````` example micromark
::a{b
.
<p>::a{b</p>
````````````````````````````````

should support an empty label:

```````````````````````````````` example micromark
::a[]
.
<div data-directive="a"></div>
````````````````````````````````

should support a whitespace only label:

```````````````````````````````` example micromark
::a[ →]
.
<div data-directive="a"> →</div>
````````````````````````````````

should not support an eol in a label:

```````````````````````````````` example micromark
::a[
]
.
<p>::a[
]</p>
````````````````````````````````

should support content in a label:

```````````````````````````````` example micromark
::a[a b c]
.
<div data-directive="a">a b c</div>
````````````````````````````````

should support markdown in a label:

```````````````````````````````` example micromark
::a[a *b* c]
.
<div data-directive="a">a <em>b</em> c</div>
````````````````````````````````

should not support content after a label:

```````````````````````````````` example micromark
::a[]asd
.
<p>::a[]asd</p>
````````````````````````````````

should support empty attributes:

```````````````````````````````` example micromark
::a{}
.
<div data-directive="a"></div>
````````````````````````````````

should support whitespace only attributes:

```````````````````````````````` example micromark
::a{ →}
.
<div data-directive="a"></div>
````````````````````````````````

should not support an eol in attributes:

```````````````````````````````` example micromark
::a{
}
.
<p>::a{
}</p>
````````````````````````````````

should support attributes w/o values:

```````````````````````````````` example micromark
::a{a b c}
.
<div data-directive="a" data-a="" data-b="" data-c=""></div>
````````````````````````````````

should support attributes w/ non-ascii letters:

```````````````````````````````` example micromark
::planet{плутон}
.
<div data-directive="planet" data-плутон=""></div>
````````````````````````````````

should support attributes w/ unquoted values:

```````````````````````````````` example micromark
::a{a=b c=d}
.
<div data-directive="a" data-a="b" data-c="d"></div>
````````````````````````````````

should support attributes w/ class shortcut:

```````````````````````````````` example micromark
::a{.a .b}
.
<div data-directive="a" class="a b"></div>
````````````````````````````````

should support attributes w/ id shortcut:

```````````````````````````````` example micromark
::a{#a #b}
.
<div data-directive="a" id="b"></div>
````````````````````````````````

should support non-ascii characters in shortcuts:

```````````````````````````````` example micromark
::a{#بلوتو}
.
<div data-directive="a" id="بلوتو"></div>
````````````````````````````````

should support most characters in shortcuts:

```````````````````````````````` example micromark
::a{.a💚b}
.
<div data-directive="a" class="a💚b"></div>
````````````````````````````````

should support double quoted attributes:

```````````````````````````````` example micromark
::a{a="b" c="d e f"}
.
<div data-directive="a" data-a="b" data-c="d e f"></div>
````````````````````````````````

should support single quoted attributes:

```````````````````````````````` example micromark
::a{a='b' c='d e f'}
.
<div data-directive="a" data-a="b" data-c="d e f"></div>
````````````````````````````````

should support whitespace around initializers:

```````````````````````````````` example micromark
::a{a = b c→=→'d'}
.
<div data-directive="a" data-a="b" data-c→="d"></div>
````````````````````````````````

should not support EOLs around initializers:

```````````````````````````````` example micromark
::a{f  =g}
.
<p>::a{f  =g}</p>
````````````````````````````````

should not support `=` to start an unquoted attribute value:

```````````````````````````````` example micromark
::a{b==}
.
<p>::a{b==}</p>
````````````````````````````````

should support most other characters in unquoted attribute values:

```````````````````````````````` example micromark
::a{b=a💚b}
.
<div data-directive="a" data-b="a💚b"></div>
````````````````````````````````

should not support an EOF in a quoted attribute value:

```````````````````````````````` example micromark
::a{b="c
.
<p>::a{b=&quot;c</p>
````````````````````````````````

should support most other characters in quoted attribute values:

```````````````````````````````` example micromark
::a{b="a💚b"}
.
<div data-directive="a" data-b="a💚b"></div>
````````````````````````````````

should not support EOLs in quoted attribute values:

```````````````````````````````` example micromark
::a{b="
c  d"}
.
<p>::a{b=&quot;
cd&quot;}</p>
````````````````````````````````

should not support an EOF after a quoted attribute value:

```````````````````````````````` example micromark
::a{b="c"
.
<p>::a{b=&quot;c&quot;</p>
````````````````````````````````

should support whitespace after directives:

```````````````````````````````` example micromark
::a{b=c} → 
.
<div data-directive="a" data-b="c"></div>
````````````````````````````````

should support a block quote after a leaf:

```````````````````````````````` example micromark
::a{b=c}
>a
.
<div data-directive="a" data-b="c"></div>
<blockquote>
<p>a</p>
</blockquote>
````````````````````````````````

should support code (fenced) after a leaf:

```````````````````````````````` example micromark
::a{b=c}
```js
a
.
<div data-directive="a" data-b="c"></div>
<pre><code class="language-js">a
</code></pre>
````````````````````````````````

should support code (indented) after a leaf:

```````````````````````````````` example micromark
::a{b=c}
    a
.
<div data-directive="a" data-b="c"></div>
<pre><code>a
</code></pre>
````````````````````````````````

should support a definition after a leaf:

```````````````````````````````` example micromark
::a{b=c}
[a]: b
.
<div data-directive="a" data-b="c"></div>
````````````````````````````````

should support a heading (atx) after a leaf:

```````````````````````````````` example micromark
::a{b=c}
# a
.
<div data-directive="a" data-b="c"></div>
<h1>a</h1>
````````````````````````````````

should support a heading (setext) after a leaf:

```````````````````````````````` example micromark
::a{b=c}
a
=
.
<div data-directive="a" data-b="c"></div>
<h1>a</h1>
````````````````````````````````

should support html after a leaf:

```````````````````````````````` example micromark
::a{b=c}
<!-->
.
<div data-directive="a" data-b="c"></div>
<!-->
````````````````````````````````

should support a list after a leaf:

```````````````````````````````` example micromark
::a{b=c}
* a
.
<div data-directive="a" data-b="c"></div>
<ul>
<li>a</li>
</ul>
````````````````````````````````

should support a paragraph after a leaf:

```````````````````````````````` example micromark
::a{b=c}
a
.
<div data-directive="a" data-b="c"></div>
<p>a</p>
````````````````````````````````

should support a thematic break after a leaf:

```````````````````````````````` example micromark
::a{b=c}
***
.
<div data-directive="a" data-b="c"></div>
<hr />
````````````````````````````````

should support a block quote before a leaf:

```````````````````````````````` example micromark
>a
::a{b=c}
.
<blockquote>
<p>a</p>
</blockquote>
<div data-directive="a" data-b="c"></div>
````````````````````````````````

should support code (fenced) before a leaf:

```````````````````````````````` example micromark
```js
a
```
::a{b=c}
.
<pre><code class="language-js">a
</code></pre>
<div data-directive="a" data-b="c"></div>
````````````````````````````````

should support code (indented) before a leaf:

```````````````````````````````` example micromark
    a
::a{b=c}
.
<pre><code>a
</code></pre>
<div data-directive="a" data-b="c"></div>
````````````````````````````````

should support a definition before a leaf:

```````````````````````````````` example micromark
[a]: b
::a{b=c}
.
<div data-directive="a" data-b="c"></div>
````````````````````````````````

should support a heading (atx) before a leaf:

```````````````````````````````` example micromark
# a
::a{b=c}
.
<h1>a</h1>
<div data-directive="a" data-b="c"></div>
````````````````````````````````

should support a heading (setext) before a leaf:

```````````````````````````````` example micromark
a
=
::a{b=c}
.
<h1>a</h1>
<div data-directive="a" data-b="c"></div>
````````````````````````````````

should support html before a leaf:

```````````````````````````````` example micromark
<!-->
::a{b=c}
.
<!-->
<div data-directive="a" data-b="c"></div>
````````````````````````````````

should support a list before a leaf:

```````````````````````````````` example micromark
* a
::a{b=c}
.
<ul>
<li>a</li>
</ul>
<div data-directive="a" data-b="c"></div>
````````````````````````````````

should support a paragraph before a leaf:

```````````````````````````````` example micromark
a
::a{b=c}
.
<p>a</p>
<div data-directive="a" data-b="c"></div>
````````````````````````````````

should support a thematic break before a leaf:

```````````````````````````````` example micromark
***
::a{b=c}
.
<hr />
<div data-directive="a" data-b="c"></div>
````````````````````````````````

should not support lazyness (1):

```````````````````````````````` example micromark
> ::a
b
.
<blockquote>
<div data-directive="a"></div>
</blockquote>
<p>b</p>
````````````````````````````````

should not support lazyness (2):

```````````````````````````````` example micromark
> a
::b
.
<blockquote>
<p>a</p>
</blockquote>
<div data-directive="b"></div>
````````````````````````````````

## (syntax, container)

should support a directive:

```````````````````````````````` example micromark
:::b
.
<div data-directive="b">
</div>
````````````````````````````````

should not support three colons not followed by a letter:

```````````````````````````````` example micromark
:::
.
<p>:::</p>
````````````````````````````````

should support three colons followed by a letter:

```````````````````````````````` example micromark
:::a
.
<div data-directive="a">
</div>
````````````````````````````````

should support three colons followed by a digit:

```````````````````````````````` example micromark
:::9
.
<div data-directive="9">
</div>
````````````````````````````````

should support three colons followed by non-ascii letters:

```````````````````````````````` example micromark
:::פּלוטאָ
.
<div data-directive="פּלוטאָ">
</div>
````````````````````````````````

should not support three colons followed by a dash:

```````````````````````````````` example micromark
:::-
.
<p>:::-</p>
````````````````````````````````

should support a digit in a name:

```````````````````````````````` example micromark
:::a9
.
<div data-directive="a9">
</div>
````````````````````````````````

should support a dash in a name:

```````````````````````````````` example micromark
:::a-b
.
<div data-directive="a-b">
</div>
````````````````````````````````

should not support a name followed by an unclosed `[`:

```````````````````````````````` example micromark
:::a[
.
<p>:::a[</p>
````````````````````````````````

should not support a name followed by an unclosed `{`:

```````````````````````````````` example micromark
:::a{
.
<p>:::a{</p>
````````````````````````````````

should not support a name followed by an unclosed `[` w/ content:

```````````````````````````````` example micromark
:::a[b
.
<p>:::a[b</p>
````````````````````````````````

should not support a name followed by an unclosed `{` w/ content:

```````````````````````````````` example micromark
:::a{b
.
<p>:::a{b</p>
````````````````````````````````

should support an empty label:

```````````````````````````````` example micromark
:::a[]
.
<div data-directive="a">
</div>
````````````````````````````````

should support a whitespace only label:

```````````````````````````````` example micromark
:::a[ →]
.
<div data-directive="a">
</div>
````````````````````````````````

should not support an eol in a label:

```````````````````````````````` example micromark
:::a[
]
.
<p>:::a[
]</p>
````````````````````````````````

should support content in a label:

```````````````````````````````` example micromark
:::a[a b c]
.
<div data-directive="a">
</div>
````````````````````````````````

should support markdown in a label:

```````````````````````````````` example micromark
:::a[a *b* c]
.
<div data-directive="a">
</div>
````````````````````````````````

should not support content after a label:

```````````````````````````````` example micromark
:::a[]asd
.
<p>:::a[]asd</p>
````````````````````````````````

should support empty attributes:

```````````````````````````````` example micromark
:::a{}
.
<div data-directive="a">
</div>
````````````````````````````````

should support whitespace only attributes:

```````````````````````````````` example micromark
:::a{ →}
.
<div data-directive="a">
</div>
````````````````````````````````

should not support an eol in attributes:

```````````````````````````````` example micromark
:::a{
}
.
<p>:::a{
}</p>
````````````````````````````````

should support attributes w/o values:

```````````````````````````````` example micromark
:::a{a b c}
.
<div data-directive="a" data-a="" data-b="" data-c="">
</div>
````````````````````````````````

should support attributes w/ non-ascii letters:

```````````````````````````````` example micromark
:::planet{плутон}
.
<div data-directive="planet" data-плутон="">
</div>
````````````````````````````````

should not support EOLs around initializers:

```````````````````````````````` example micromark
:::a{f  =g}
.
<p>:::a{f  =g}</p>
````````````````````````````````

should not support an EOF in a quoted attribute value:

```````````````````````````````` example micromark
:::a{b="c
.
<p>:::a{b=&quot;c</p>
````````````````````````````````

should not support EOLs in quoted attribute values:

```````````````````````````````` example micromark
:::a{b="
c  d"}
.
<p>:::a{b=&quot;
cd&quot;}</p>
````````````````````````````````

should not support an EOF after a quoted attribute value:

```````````````````````````````` example micromark
:::a{b="c"
.
<p>:::a{b=&quot;c&quot;</p>
````````````````````````````````

should support whitespace after directives:

```````````````````````````````` example micromark
:::a{b=c} → 
.
<div data-directive="a" data-b="c">
</div>
````````````````````````````````

should support no closing fence:

```````````````````````````````` example micromark
:::a
.
<div data-directive="a">
</div>
````````````````````````````````

should support no closing fence in a block quote (1):

```````````````````````````````` example micromark
> :::directive
.
<blockquote>
<div data-directive="directive">
</div>
</blockquote>
````````````````````````````````

should support no closing fence in a block quote (2):

```````````````````````````````` example micromark
> :::directive
>
.
<blockquote>
<div data-directive="directive">
</div>
</blockquote>
````````````````````````````````

should support no closing fence in a block quote (3):

```````````````````````````````` example micromark
> :::directive
> asd
.
<blockquote>
<div data-directive="directive">
<p>asd</p>
</div>
</blockquote>
````````````````````````````````

should support no closing fence in a block quote (4):

```````````````````````````````` example micromark
> :::directive
>

asd
.
<blockquote>
<div data-directive="directive">
</div>
</blockquote>
<p>asd</p>
````````````````````````````````

should support no closing fence in a list (1):

```````````````````````````````` example micromark
* :::directive
.
<ul>
<li>
<div data-directive="directive">
</div>
</li>
</ul>
````````````````````````````````

should support no closing fence in a list (2):

```````````````````````````````` example micromark
* :::directive
  
.
<ul>
<li>
<div data-directive="directive">
</div>
</li>
</ul>
````````````````````````````````

should support no closing fence in a list (3) (diverges from the reference: toHtml drops <p> only for direct children of tight list items (cmark), not inside nested directives (H6)):

```````````````````````````````` example micromark
* :::directive
  asd
.
<ul>
<li>
<div data-directive="directive">
<p>asd</p>
</div>
</li>
</ul>
````````````````````````````````

should support no closing fence in a list (4):

```````````````````````````````` example micromark
* :::directive
  

asd
.
<ul>
<li>
<div data-directive="directive">
</div>
</li>
</ul>
<p>asd</p>
````````````````````````````````

should support an immediate closing fence:

```````````````````````````````` example micromark
:::a
:::
.
<div data-directive="a">
</div>
````````````````````````````````

should support content after a closing fence:

```````````````````````````````` example micromark
:::a
:::
b
.
<div data-directive="a">
</div>
<p>b</p>
````````````````````````````````

should not close w/ a “closing” fence of two colons:

```````````````````````````````` example micromark
:::a
::
b
.
<div data-directive="a">
<p>::
b</p>
</div>
````````````````````````````````

should close w/ a closing fence of more colons:

```````````````````````````````` example micromark
:::a
::::
b
.
<div data-directive="a">
</div>
<p>b</p>
````````````````````````````````

should support more opening colons:

```````````````````````````````` example micromark
::::a
::::
b
.
<div data-directive="a">
</div>
<p>b</p>
````````````````````````````````

should not close w/ a “closing” fence of less colons than the opening:

```````````````````````````````` example micromark
:::::a
::::
b
.
<div data-directive="a">
<p>::::
b</p>
</div>
````````````````````````````````

should close w/ a closing fence followed by white space:

```````````````````````````````` example micromark
:::a
::: →
c
.
<div data-directive="a">
</div>
<p>c</p>
````````````````````````````````

should not close w/ a “closing” fence followed by other characters:

```````````````````````````````` example micromark
:::a
::: b
c
.
<div data-directive="a">
<p>::: b
c</p>
</div>
````````````````````````````````

should close w/ an indented closing fence:

```````````````````````````````` example micromark
:::a
  :::
c
.
<div data-directive="a">
</div>
<p>c</p>
````````````````````````````````

should not close w/ when the “closing” fence is indented at a tab size:

```````````````````````````````` example micromark
:::a
→:::
c
.
<div data-directive="a">
<pre><code>:::
</code></pre>
<p>c</p>
</div>
````````````````````````````````

should not close w/ when the “closing” fence is indented more than a tab size:

```````````````````````````````` example micromark
:::a
     :::
c
.
<div data-directive="a">
<pre><code> :::
</code></pre>
<p>c</p>
</div>
````````````````````````````````

should support blank lines in content:

```````````````````````````````` example micromark
:::a

  
→a
.
<div data-directive="a">
<pre><code>a
</code></pre>
</div>
````````````````````````````````

should support an EOL EOF:

```````````````````````````````` example micromark
:::a
→a
.
<div data-directive="a">
<pre><code>a
</code></pre>
</div>
````````````````````````````````

should support an indented directive:

```````````````````````````````` example micromark
  :::a
  b
  :::
c
.
<div data-directive="a">
<p>b</p>
</div>
<p>c</p>
````````````````````````````````

should still not close an indented directive when the “closing” fence is indented a tab size:

```````````````````````````````` example micromark
  :::a
→:::
c
.
<div data-directive="a">
<p>:::
c</p>
</div>
````````````````````````````````

should strip arbitrary length prefix from closing fence line (codeIndented disabled):

```````````````````````````````` example micromark
:::x
alpha.
    :::

bravo.
.
<div data-directive="x">
<p>alpha.
:::</p>
<p>bravo.</p>
</div>
````````````````````````````````

should support a block quote after a container:

```````````````````````````````` example micromark
:::a
:::
>a
.
<div data-directive="a">
</div>
<blockquote>
<p>a</p>
</blockquote>
````````````````````````````````

should support code (fenced) after a container:

```````````````````````````````` example micromark
:::a
:::
```js
a
.
<div data-directive="a">
</div>
<pre><code class="language-js">a
</code></pre>
````````````````````````````````

should support code (indented) after a container:

```````````````````````````````` example micromark
:::a
:::
    a
.
<div data-directive="a">
</div>
<pre><code>a
</code></pre>
````````````````````````````````

should support a definition after a container:

```````````````````````````````` example micromark
:::a
:::
[a]: b
.
<div data-directive="a">
</div>
````````````````````````````````

should support a heading (atx) after a container:

```````````````````````````````` example micromark
:::a
:::
# a
.
<div data-directive="a">
</div>
<h1>a</h1>
````````````````````````````````

should support a heading (setext) after a container:

```````````````````````````````` example micromark
:::a
:::
a
=
.
<div data-directive="a">
</div>
<h1>a</h1>
````````````````````````````````

should support html after a container:

```````````````````````````````` example micromark
:::a
:::
<!-->
.
<div data-directive="a">
</div>
<!-->
````````````````````````````````

should support a list after a container:

```````````````````````````````` example micromark
:::a
:::
* a
.
<div data-directive="a">
</div>
<ul>
<li>a</li>
</ul>
````````````````````````````````

should support a paragraph after a container:

```````````````````````````````` example micromark
:::a
:::
a
.
<div data-directive="a">
</div>
<p>a</p>
````````````````````````````````

should support a thematic break after a container:

```````````````````````````````` example micromark
:::a
:::
***
.
<div data-directive="a">
</div>
<hr />
````````````````````````````````

should support a block quote before a container:

```````````````````````````````` example micromark
>a
:::a
b
.
<blockquote>
<p>a</p>
</blockquote>
<div data-directive="a">
<p>b</p>
</div>
````````````````````````````````

should support code (fenced) before a container:

```````````````````````````````` example micromark
```js
a
```
:::a
b
.
<pre><code class="language-js">a
</code></pre>
<div data-directive="a">
<p>b</p>
</div>
````````````````````````````````

should support code (indented) before a container:

```````````````````````````````` example micromark
    a
:::a
b
.
<pre><code>a
</code></pre>
<div data-directive="a">
<p>b</p>
</div>
````````````````````````````````

should support a definition before a container:

```````````````````````````````` example micromark
[a]: b
:::a
b
.
<div data-directive="a">
<p>b</p>
</div>
````````````````````````````````

should support a heading (atx) before a container:

```````````````````````````````` example micromark
# a
:::a
b
.
<h1>a</h1>
<div data-directive="a">
<p>b</p>
</div>
````````````````````````````````

should support a heading (setext) before a container:

```````````````````````````````` example micromark
a
=
:::a
b
.
<h1>a</h1>
<div data-directive="a">
<p>b</p>
</div>
````````````````````````````````

should support html before a container:

```````````````````````````````` example micromark
<!-->
:::a
b
.
<!-->
<div data-directive="a">
<p>b</p>
</div>
````````````````````````````````

should support a list before a container:

```````````````````````````````` example micromark
* a
:::a
b
.
<ul>
<li>a</li>
</ul>
<div data-directive="a">
<p>b</p>
</div>
````````````````````````````````

should support a paragraph before a container:

```````````````````````````````` example micromark
a
:::a
b
.
<p>a</p>
<div data-directive="a">
<p>b</p>
</div>
````````````````````````````````

should support a thematic break before a container:

```````````````````````````````` example micromark
***
:::a
b
.
<hr />
<div data-directive="a">
<p>b</p>
</div>
````````````````````````````````

should support prefixed containers (1):

```````````````````````````````` example micromark
 :::x
 
.
<div data-directive="x">
</div>
````````````````````````````````

should support prefixed containers (2):

```````````````````````````````` example micromark
 :::x
 - a
.
<div data-directive="x">
<ul>
<li>a</li>
</ul>
</div>
````````````````````````````````

should support prefixed containers (3):

```````````````````````````````` example micromark
 :::x
 - a
 > b
.
<div data-directive="x">
<ul>
<li>a</li>
</ul>
<blockquote>
<p>b</p>
</blockquote>
</div>
````````````````````````````````

should support prefixed containers (4):

```````````````````````````````` example micromark
 :::x
 - a
 > b
 :::
.
<div data-directive="x">
<ul>
<li>a</li>
</ul>
<blockquote>
<p>b</p>
</blockquote>
</div>
````````````````````````````````

should not support lazyness (1):

```````````````````````````````` example micromark
> :::a
b
.
<blockquote>
<div data-directive="a">
</div>
</blockquote>
<p>b</p>
````````````````````````````````

should not support lazyness (2):

```````````````````````````````` example micromark
> :::a
> b
c
.
<blockquote>
<div data-directive="a">
<p>b</p>
</div>
</blockquote>
<p>c</p>
````````````````````````````````

should not support lazyness (3):

```````````````````````````````` example micromark
> a
:::b
.
<blockquote>
<p>a</p>
</blockquote>
<div data-directive="b">
</div>
````````````````````````````````

should not support lazyness (4):

```````````````````````````````` example micromark
> :::a
:::
.
<blockquote>
<div data-directive="a">
</div>
</blockquote>
<p>:::</p>
````````````````````````````````

## (compile)

should support a directives (abbr):

```````````````````````````````` example micromark
:abbr

:abbr[HTML]

:abbr{title="HyperText Markup Language"}

:abbr[HTML]{title="HyperText Markup Language"}
.
<p><span data-directive="abbr"></span></p>
<p><span data-directive="abbr">HTML</span></p>
<p><span data-directive="abbr" data-title="HyperText Markup Language"></span></p>
<p><span data-directive="abbr" data-title="HyperText Markup Language">HTML</span></p>
````````````````````````````````

should support directives (youtube):

```````````````````````````````` example micromark
Text:

:youtube

:youtube[Cat in a box a]

:youtube{v=1}

:youtube[Cat in a box b]{v=2}

Leaf:

::youtube

::youtube[Cat in a box c]

::youtube{v=3}

::youtube[Cat in a box d]{v=4}

Container:

:::youtube
w
:::

:::youtube[Cat in a box e]
x
:::

:::youtube{v=5}
y
:::

:::youtube[Cat in a box f]{v=6}
z
:::
.
<p>Text:</p>
<p><span data-directive="youtube"></span></p>
<p><span data-directive="youtube">Cat in a box a</span></p>
<p><span data-directive="youtube" data-v="1"></span></p>
<p><span data-directive="youtube" data-v="2">Cat in a box b</span></p>
<p>Leaf:</p>
<div data-directive="youtube"></div>
<div data-directive="youtube">Cat in a box c</div>
<div data-directive="youtube" data-v="3"></div>
<div data-directive="youtube" data-v="4">Cat in a box d</div>
<p>Container:</p>
<div data-directive="youtube">
<p>w</p>
</div>
<div data-directive="youtube">
<p>x</p>
</div>
<div data-directive="youtube" data-v="5">
<p>y</p>
</div>
<div data-directive="youtube" data-v="6">
<p>z</p>
</div>
````````````````````````````````

should support fall through directives (`*`):

```````````````````````````````` example micromark
:youtube[Cat in a box]
:br
.
<p><span data-directive="youtube">Cat in a box</span>
<span data-directive="br"></span></p>
````````````````````````````````

should support fall through directives (`*`):

```````````````````````````````` example micromark
:a[:img{src="x" alt=y}]{href="z"}
.
<p><span data-directive="a" data-href="z"><span data-directive="img" data-src="x" data-alt="y"></span></span></p>
````````````````````````````````

## content

should support character escapes and character references in label:

```````````````````````````````` example micromark
:abbr[x\&y&amp;z]
.
<p><span data-directive="abbr">x&amp;y&amp;z</span></p>
````````````````````````````````

should support escaped brackets in a label:

```````````````````````````````` example micromark
:abbr[x\[y\]z]
.
<p><span data-directive="abbr">x[y]z</span></p>
````````````````````````````````

should support balanced brackets in a label:

```````````````````````````````` example micromark
:abbr[x[y]z]
.
<p><span data-directive="abbr">x[y]z</span></p>
````````````````````````````````

should support balanced brackets in a label, 32 levels deep:

```````````````````````````````` example micromark
:abbr[1[2[3[4[5[6[7[8[9[10[11[12[13[14[15[16[17[18[19[20[21[22[23[24[25[26[27[28[29[30[31[32[x]]]]]]]]]]]]]]]]]]]]]]]]]]]]]]]]]
.
<p><span data-directive="abbr">1[2[3[4[5[6[7[8[9[10[11[12[13[14[15[16[17[18[19[20[21[22[23[24[25[26[27[28[29[30[31[32[x]]]]]]]]]]]]]]]]]]]]]]]]]]]]]]]]</span></p>
````````````````````````````````

should *not* support balanced brackets in a label, 33 levels deep:

```````````````````````````````` example micromark
:abbr[1[2[3[4[5[6[7[8[9[10[11[12[13[14[15[16[17[18[19[20[21[22[23[24[25[26[27[28[29[30[31[32[33[x]]]]]]]]]]]]]]]]]]]]]]]]]]]]]]]]]]
.
<p><span data-directive="abbr"></span>[1[2[3[4[5[6[7[8[9[10[11[12[13[14[15[16[17[18[19[20[21[22[23[24[25[26[27[28[29[30[31[32[33[x]]]]]]]]]]]]]]]]]]]]]]]]]]]]]]]]]]</p>
````````````````````````````````

should support EOLs in a label:

```````````````````````````````` example micromark
:abbr[a
bc]
.
<p><span data-directive="abbr">a
bc</span></p>
````````````````````````````````

should support EOLs at the edges of a label (1):

```````````````````````````````` example micromark
:abbr[
a]
.
<p><span data-directive="abbr">
a</span></p>
````````````````````````````````

should support EOLs at the edges of a label (2):

```````````````````````````````` example micromark
:abbr[
]
.
<p><span data-directive="abbr">
</span></p>
````````````````````````````````

should support EOLs around nested directives:

```````````````````````````````` example micromark
:abbr[a
:abbr[b]
c]
.
<p><span data-directive="abbr">a
<span data-directive="abbr">b</span>
c</span></p>
````````````````````````````````

should support EOLs inside nested directives (1):

```````````````````````````````` example micromark
:abbr[:abbr[
]]
.
<p><span data-directive="abbr"><span data-directive="abbr">
</span></span></p>
````````````````````````````````

should support EOLs inside nested directives (2):

```````````````````````````````` example micromark
:abbr[:abbr[a
b]]
.
<p><span data-directive="abbr"><span data-directive="abbr">a
b</span></span></p>
````````````````````````````````

should support EOLs inside nested directives (3):

```````````````````````````````` example micromark
:abbr[:abbr[
b
]]
.
<p><span data-directive="abbr"><span data-directive="abbr">
b
</span></span></p>
````````````````````````````````

should support EOLs inside nested directives (4):

```````````````````````````````` example micromark
:abbr[:abbr[\
]]
.
<p><span data-directive="abbr"><span data-directive="abbr"><br />
</span></span></p>
````````````````````````````````

should support markdown in a label:

```````````````````````````````` example micromark
:abbr[a *b* **c** d]
.
<p><span data-directive="abbr">a <em>b</em> <strong>c</strong> d</span></p>
````````````````````````````````

should support character references in unquoted attribute values:

```````````````````````````````` example micromark
:abbr{title=a&apos;b}
.
<p><span data-directive="abbr" data-title="a'b"></span></p>
````````````````````````````````

should support character references in double attribute values:

```````````````````````````````` example micromark
:abbr{title="a&apos;b"}
.
<p><span data-directive="abbr" data-title="a'b"></span></p>
````````````````````````````````

should support character references in single attribute values:

```````````````````````````````` example micromark
:abbr{title='a&apos;b'}
.
<p><span data-directive="abbr" data-title="a'b"></span></p>
````````````````````````````````

should support unknown character references in attribute values:

```````````````````````````````` example micromark
:abbr{title="a&somethingelse;b"}
.
<p><span data-directive="abbr" data-title="a&amp;somethingelse;b"></span></p>
````````````````````````````````

should not support non-terminated character references in unquoted attribute values:

```````````````````````````````` example micromark
:a{href=&param}
.
<p><span data-directive="a" data-href="&amp;param"></span></p>
````````````````````````````````

should not support non-terminated character references in double quoted attribute values:

```````````````````````````````` example micromark
:a{href="&param"}
.
<p><span data-directive="a" data-href="&amp;param"></span></p>
````````````````````````````````

should not support non-terminated character references in single quoted attribute values:

```````````````````````````````` example micromark
:a{href='&param'}
.
<p><span data-directive="a" data-href="&amp;param"></span></p>
````````````````````````````````

should support EOLs between attributes:

```````````````````````````````` example micromark
:span{a
b}
.
<p><span data-directive="span" data-a="" data-b=""></span></p>
````````````````````````````````

should support EOLs at the edges of attributes:

```````````````````````````````` example micromark
:span{
a
}
.
<p><span data-directive="span" data-a=""></span></p>
````````````````````````````````

should support EOLs before initializer:

```````````````````````````````` example micromark
:span{a= b}
.
<p><span data-directive="span" data-a="b"></span></p>
````````````````````````````````

should support EOLs after initializer:

```````````````````````````````` example micromark
:span{a=
b}
.
<p><span data-directive="span" data-a="b"></span></p>
````````````````````````````````

should support EOLs between an unquoted attribute value and a next attribute name:

```````````````````````````````` example micromark
:span{a=b
c}
.
<p><span data-directive="span" data-a="b" data-c=""></span></p>
````````````````````````````````

should support EOLs in a double quoted attribute value:

```````````````````````````````` example micromark
:span{a="b
c"}
.
<p><span data-directive="span" data-a="b
c"></span></p>
````````````````````````````````

should support EOLs in a single quoted attribute value:

```````````````````````````````` example micromark
:span{a='b
c'}
.
<p><span data-directive="span" data-a="b
c"></span></p>
````````````````````````````````

should support `id` shortcuts:

```````````````````````````````` example micromark
:span{#a#b}
.
<p><span data-directive="span" id="b"></span></p>
````````````````````````````````

should support `id` shortcuts after `id` attributes:

```````````````````````````````` example micromark
:span{id=a id="b" #c#d}
.
<p><span data-directive="span" id="d"></span></p>
````````````````````````````````

should support `class` shortcuts:

```````````````````````````````` example micromark
:span{.a.b}
.
<p><span data-directive="span" class="a b"></span></p>
````````````````````````````````

should support `class` shortcuts after `class` attributes:

```````````````````````````````` example micromark
:span{class=a class="b c" .d.e}
.
<p><span data-directive="span" class="a b c d e"></span></p>
````````````````````````````````

should support container directives in container directives:

```````````````````````````````` example micromark
::::div{.big}
:::div{.small}
Text
.
<div data-directive="div" class="big">
<div data-directive="div" class="small">
<p>Text</p>
</div>
</div>
````````````````````````````````

should support leaf directives in container directives:

```````````````````````````````` example micromark
:::div{.big}
::hr{.small}
.
<div data-directive="div" class="big">
<div data-directive="hr" class="small"></div>
</div>
````````````````````````````````

should support text directives in container directives:

```````````````````````````````` example micromark
:::div{.big}
:b[Text]
.
<div data-directive="div" class="big">
<p><span data-directive="b">Text</span></p>
</div>
````````````````````````````````

should support lists in container directives:

```````````````````````````````` example micromark
:::section
* a
:::
.
<div data-directive="section">
<ul>
<li>a</li>
</ul>
</div>
````````````````````````````````

should support lists w/ label brackets in container directives:

```````````````````````````````` example micromark
:::section[]
* a
:::
.
<div data-directive="section">
<ul>
<li>a</li>
</ul>
</div>
````````````````````````````````

should support lists w/ attribute braces in container directives:

```````````````````````````````` example micromark
:::section{}
* a
:::
.
<div data-directive="section">
<ul>
<li>a</li>
</ul>
</div>
````````````````````````````````

should support lazy containers in an unclosed container directive:

```````````````````````````````` example micromark
:::i
- +
a
.
<div data-directive="i">
<ul>
<li>
<ul>
<li></li>
</ul>
</li>
</ul>
<p>a</p>
</div>
````````````````````````````````

should support line endings + spread in containers (syntax-tree/mdast-util-directive#13):

```````````````````````````````` example micromark
 :::div
* b

 c
:::
.
<div data-directive="div">
<ul>
<li>b</li>
</ul>
<p>c</p>
</div>
````````````````````````````````
