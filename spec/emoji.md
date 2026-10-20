---
title: Emoji shortcodes
---

# Emoji shortcodes

`:name:` is never a text directive (a directive name directly followed
by `:` is rejected), so by default it stays literal text. Passing an
emoji table (`emoji: gemoji` from `markdown-parser/emoji`) turns known
GitHub shortcodes into `emoji` nodes; `toHtml` renders their character.
Examples marked `emoji` run with the table.

## Disabled (default)

```````````````````````````````` example
:smile: and :+1:
.
<p>:smile: and :+1:</p>
````````````````````````````````

## Enabled

```````````````````````````````` example emoji
:smile: and :+1: :-1: :100:
.
<p>😄 and 👍 👎 💯</p>
````````````````````````````````

Shortcodes may touch surrounding text, and each other:

```````````````````````````````` example emoji
a:smile:b :smile::tada:
.
<p>a😄b 😄🎉</p>
````````````````````````````````

Names with underscores and hyphens:

```````````````````````````````` example emoji
:white_check_mark: :t-rex: :1st_place_medal:
.
<p>✅ 🦖 🥇</p>
````````````````````````````````

Unknown and uppercase names stay literal:

```````````````````````````````` example emoji
:notanemoji: :SMILE:
.
<p>:notanemoji: :SMILE:</p>
````````````````````````````````

Without its closing colon a shortcode isn't one. `:smile` is then an
ordinary text directive (see `directives.md`):

```````````````````````````````` example emoji
:smile face: :smile
.
<p><span data-directive="smile"></span> face: <span data-directive="smile"></span></p>
````````````````````````````````

```````````````````````````````` example emoji
10:30:45 ::  :::
.
<p>10:30:45 ::  :::</p>
````````````````````````````````

A known shortcode can follow an unknown one that shares its colon:

```````````````````````````````` example emoji
:nope:smile:
.
<p>:nope😄</p>
````````````````````````````````

Not in code, and not when the colon is escaped:

```````````````````````````````` example emoji
`:smile:` \:smile:

    :smile:
.
<p><code>:smile:</code> :smile:</p>
<pre><code>:smile:
</code></pre>
````````````````````````````````

Emoji work anywhere inline content does:

```````````````````````````````` example emoji
# :rocket: Launch

*:fire:* [:link:](/u) ![:cat:](c.png)

| :x: |
| --- |
| :o: |
.
<h1>🚀 Launch</h1>
<p><em>🔥</em> <a href="/u">🔗</a> <img src="c.png" alt="🐱" /></p>
<table>
<thead>
<tr>
<th>❌</th>
</tr>
</thead>
<tbody>
<tr>
<td>⭕</td>
</tr>
</tbody>
</table>
````````````````````````````````

Shortcodes and URLs share the colon without interfering:

```````````````````````````````` example emoji
https://example.com/:smile: :smile:https://example.com
.
<p><a href="https://example.com/:smile">https://example.com/:smile</a>: 😄<a href="https://example.com">https://example.com</a></p>
````````````````````````````````
