# Performance log: rundown v2

Full mode, whole system: `src/v2/` (core, stream, directives, autolink) on branch `v2`.
Started 2026-12-19.

The goal is the user's: the fastest Markdown-to-HTML in JavaScript on every workload below,
on both engines, while the core stays the smallest (see `bench/v2/budgets.json`; the size
check also fails if the core is not below every other library in minified, gzip and brotli).

## Environment

- AMD Ryzen 9 5900X (12 cores, 24 threads), 62 GB RAM (about 40 GB available), Linux 7.3.8.
  A workstation with other programs open: load average at idle 0.3 to 1.0. Governor
  `powersave`, boost on.
- Bun 1.5.0 (JavaScriptCore) and Node 22.23.5 (V8). Chromium 159 for `scripts/v2-dom.ts`.
- `/tmp` is in memory (tmpfs), so bundles and profiles go to `bench/.profiles/` on disk.

## Machine limits

- Every command runs through `scripts/cap.sh <seconds> <memory> <command…>`: a cgroup with a
  hard memory limit and no swap, and a time limit. 2 GB for yardsticks, 4 GB for benchmarks and
  anything that starts a browser. (The swap of this machine is full; a job that outgrows memory
  must die at once.)
- One heavy job at a time. Benchmarks and profiles run alone, never while a subagent works.
- Node gets `--max-old-space-size=2048` as well.

## How things are measured

- `bench/v2/perf.ts`. Each engine is **bundled on its own** (what ships is a bundle) and runs
  **in its own process**: engines that share a process share JIT state, and the load order
  changes their numbers. The old table (`bench/v2/speed.ts`: one process, five warm-up calls)
  had v2 behind v1 on the corpus by 7%; measured apart and warmed up, on Bun it is ahead.
- A workload is warmed up for 500 ms and sampled for 1 s in batches of at least 4 ms. The
  process reports its median batch; the table reports the median over 3 processes and the
  spread between them.
- Every workload reads the last character of the output, so the string is finished: engines
  concatenate, and the runtime defers that work until someone reads the result.
- `bench/v2/perf.ts --cold`: the first 1, 10, 100 and 300 calls in a fresh process.
- `bench/v2/perf.ts --ab <dirA> <dirB>`: two copies of `src/v2` in alternating processes. This
  is how every change is judged.
- `bench/v2/profile.ts <workload>`: `node --cpu-prof` (the DevTools profiler: self time by
  function and by line), `--heap` (`--heap-prof`), `--gc` (`--trace-gc`), `--deopt`
  (`--trace-opt --trace-deopt`), and `--runtime bun` for JavaScriptCore's sampler.
- **Noise threshold: 3%.** Between processes of one engine the spread of a workload is mostly
  0.5 to 2.5%, at times 4%; a change counts when it beats 3% in an alternating A/B of at least
  5 processes a side, or shows on both engines.
- Changes are not committed one by one: the user has asked for no commits unless they say so.
  Each kept change is a patch file outside the repo, so each can still be undone on its own.

### Workloads

| name | what | why |
| --- | --- | --- |
| `files` | 24 real documents (READMEs, API docs, a changelog, a book chapter; 1.5 KB to 318 KB), one call each | the typical batch job, and the documents are real |
| `corpus` | the same text as one 1.2 MB document | a large input |
| `prose-2k` | 2,000 characters of prose | a small document, the per-call overhead shows |
| `html-2k` | the first 2,000 characters of the corpus: mostly raw HTML | v2 has no raw HTML rule and escapes it; others copy it through |
| `chat-32k` | a synthetic answer of a chat assistant (headings, lists, code, tables) | what an LLM writes |
| `stream-chat-8k/4` | an 8 KB answer arriving 4 characters at a time, the changed output read after each piece | LLM streaming. An engine with no stream of its own renders everything so far again, which is what applications do with it |
| `stream-chat-32k/4`, `stream-readme/16` | the same for a 32 KB answer, and a 40 KB README in pieces of 16 | longer streams (v2 only) |
| `chat-32k-directives`, `stream-chat-directives/4` | the answer with a container and a text directive in every section | the directive extension |
| `corpus-x2`, `-x4`, `-x8` | the corpus repeated | scaling: must cost in proportion |
| cold | an 8 KB answer rendered 300 times in a fresh process | a page load: the JIT has seen nothing |

Worst-case inputs are not throughput workloads: the yardsticks' PATHOLOGICAL and SCALING
sections check that every known hard shape stays linear, and they run in the correctness gate.

### Correctness gate

After every change, on the changed tree: `scripts/v2-score.ts --autolink`, `v2-combos.ts` (both
modes), `v2-oracle.ts` (both modes, fresh seeds), `v2-stream.ts`, `v2-directives.ts`,
`v2-dom.ts` (the bundles in Chromium), a byte-for-byte comparison of the tree before and after
on random documents, `bun check`, lint, and `bench/v2/size.ts --check`.

## Baseline

2026-12-19, tree before any change of this pass (core 6,842 gzip / 6,379 brotli). Milliseconds
per call, median of 3 processes; "best other" is the fastest engine that is not rundown (out of
commonmark.js 0.31.2, markdown-it 15.0.3 with and without raw HTML, marked 18.1.1, micromark
4.0.3 with GFM, @tanstack/markdown 1.2.3). Bun's built-in `Bun.markdown` is native code (Zig) and
is listed apart: it is not a JavaScript engine and does not exist in a browser. Load average
during the run 1.0 to 2.4. Full tables: `bench/.profiles/keep/baseline-{bun,node}.txt`.

| workload | Bun: v2 | v1 | best other | Node: v2 | v1 | best other |
| --- | --- | --- | --- | --- | --- | --- |
| files | 15.68 | **14.86** | 25.80 commonmark | 22.01 | **20.32** | 38.63 commonmark |
| corpus | 16.74 | **15.67** | 32.04 commonmark | 24.84 | **23.71** | 52.00 tanstack |
| prose-2k | **0.045** | 0.051 | 0.098 commonmark | **0.068** | 0.075 | 0.139 commonmark |
| html-2k | 0.018 | **0.014** | 0.015 commonmark | 0.033 | **0.017** | 0.020 marked |
| chat-32k | **0.945** | 0.988 | 1.611 commonmark | **1.284** | 1.317 | 2.289 commonmark |
| stream-chat-8k/4 | **4.29** | 290 | 443 commonmark | **5.59** | 369 | 605 commonmark |
| stream-chat-32k/4 | 17.62 | | | 22.47 | | |
| stream-readme/16 | 27.94 | | | 44.37 | | |
| corpus-x2 | 32.43 | 34.76 | | 54.33 | 59.60 | |
| corpus-x4 | 69.73 | 73.04 | | 105.92 | 131.12 | |
| corpus-x8 | 139.40 | 155.55 | | 208.95 | 255.26 | |
| chat-32k-directives (extension loaded) | 1.243 | | | 1.896 | | |

`Bun.markdown` (native): files 5.80, corpus 5.69, prose-2k 0.016, html-2k 0.010, chat-32k 0.246.

With an extension loaded (files, ms): Bun v2+directives 15.37, v2+autolink 16.34; Node
v2+directives 24.42 (+11%), v2+autolink 23.89 (+8.5%).

Cold start (an 8 KB answer in a fresh process, ms; first call / first 10 / first 100):

| engine | Bun | Node |
| --- | --- | --- |
| v2 | 4.51 / 11.7 / 41.8 | 4.78 / 14.6 / 57.2 |
| v1 | 9.12 / 21.7 / 72.3 | 9.09 / 31.8 / 81.1 |
| commonmark | 5.92 / 16.4 / 73.2 | 8.46 / 27.8 / 85.6 |
| tanstack | 5.97 / 17.1 / 78.1 | 7.09 / 27.6 / 119.9 |
| markdown-it | 8.95 / 23.9 / 110.3 | 10.88 / 41.2 / 186.3 |
| marked | 8.31 / 24.8 / 124.6 | 14.03 / 41.3 / 157.3 |

What the baseline says:

- Against every other library v2 is 1.6 to 2.2 times faster on everything except `html-2k`,
  where on Node it is fifth (behind v1, marked, commonmark and markdown-it, which copy raw
  HTML through) and on Bun third.
- Against v1 it is behind on `files` and `corpus` on both engines (5 to 8%) and far behind on
  `html-2k` (1.3 times on Bun, 2 times on Node). It is ahead when cold, on prose, on chat and at
  scale (v1 spends 22% of a large run in the collector on Node, v2 12%).
- Scaling is linear: on Node 24.8, 54.3, 105.9, 209.0 ms for 1, 2, 4 and 8 corpora (the step
  from 1 to 2 is where the collector's share goes from 6% to 12%).
- Regression gate: this is the first log, so there is nothing recorded to compare with.

## Where the time goes (before any change)

CPU profiles, `bench/v2/profile.ts`, shares of all samples. V8 = `node --cpu-prof` at 100 µs,
JSC = `bun --cpu-prof` at 200 µs.

`files` (the 24 real documents):

| what | V8 | JSC |
| --- | --- | --- |
| finishing the output string (`flat`: the engine resolves the tree of concatenated pieces) | 9.4% | 8.5% |
| inline scan: `inline` itself / its `[special]` regex | 16.1% / 4.6% | 17.3% / 4.0% |
| block machine: `step` / `closeTop` | 13.4% / 7.5% | 12.2% / 6.1% |
| HTML sink: `toHtml` / `addT` (the call into the sink) | 5.8% / 5.4% | 5.0% / 0.8% |
| tag strings looked up by name (`tag`, `TAG[a]`) | 1.0% line | 8.7% (line: 10.5%) |
| escaping: `esc`, its regex, its loop line | 1.9% + 2.0% + 2.2% | 5.3% + 2.0% + 4.5% |
| URL escaping: `href`, its `/…/gu` regex | 1.6% + 2.7% | 1.9% + 1.1% |
| link definitions tried on every paragraph that starts with `[` (`defs`, the `DEF` regex) | 2.6% | 2.8% |
| tape writes (`put`: three array stores an event) | 3.8% | under 1% |
| `S.includes("\0")` over the whole source | 1.7% | |
| list marker regex (`LI.exec`) | 1.5% | 2.9% |
| trailing whitespace of a paragraph, one regex test a character | 0.9% | 2.5% |
| collector | 2.4% (198 scavenges in 5 s, one full collection) | |

`chat-32k` on V8 adds: table cells (`cells`: a trimming regex and `replaceAll` per cell) 8.2%,
of which the trim line alone 5.5%; the three `replace` calls of an ATX heading 1.8%;
`bot.fill` in `emph` 1.8%.

`html-2k` on V8 is another picture: `step` 35% self, of which about 31 points are the leading
whitespace of each line read four to five times (`restBlank` 12.4%, the fast path's own loop
6.9%, `adv` 6.4%, `indent` 5.2%): the document is HTML indented 4 to 20 spaces, every line is
a paragraph continuation, and a continuation indented four or more misses the fast path.
Escaping is the other part: the `[&<>"]` loop 12%, the inline scan stopping at each `>` and `"`
11%.

Deoptimizations on V8 (`--trace-deopt`, `files`, 5 s): 15, all during warm-up (out-of-bounds
reads and missing feedback); no function is deoptimized in a loop, and `step`, `inline`,
`closeTop`, `toHtml`, `addT` and `blocks` all reach TurboFan. An input that is a view of a longer
string (`slice`) costs v2 7 to 10% on V8; the small workloads now use strings of their own.

## Kept

Each change was first measured alone in a scratch copy of `src/v2` against the same tree
(`bench/v2/perf.ts --ab`, 4 processes a side, alternating; B/A below, under 1 is faster), then
applied to the repo. One patch file per change in `bench/.profiles/keep/patches/`.

1. **Tag strings looked up in a `Map`** (`html.ts`, `tag`). Evidence: `tag` 8.7% self on JSC
   (line `if (TAG[a])` 10.5%): a property read on an object without a prototype. Bun: files
   0.975, prose-2k 0.977, html-2k 0.969, chat-32k 0.963. Node: 0.994, 0.990, 0.987, 0.982.
   At the threshold on Bun, inside the noise on Node, and 11 brotli bytes smaller.
2. **Trailing whitespace trimmed by a loop** (`block.ts`, `rt`; used by ATX headings, table
   cells and the close of a paragraph). Evidence: on V8 `cells` 8.2% of `chat-32k` (its trim
   line 5.5%), the heading's three `replace` calls 1.8%; on JSC the paragraph's
   one-regex-test-a-character loop 2.5% of `files`. Bun: files 0.944, prose-2k 0.975,
   chat-32k 0.934. Node: files 0.951, prose-2k 0.958, chat-32k 0.938. A cell's text never starts
   with whitespace (the cell regex consumes it), so only the end is trimmed.
3. **No definition regex without `]:`** (`block.ts`, `defs`). Evidence: `defs` 2.6% (V8) and
   2.8% (JSC) of `files`: the regex ran on every paragraph that starts with `[`. Bun: files
   0.968, prose-2k 0.915. Node: files 0.997, prose-2k 0.959.
4. **A continuation line indented four columns or more takes the fast path** (`block.ts`,
   `step`). Evidence: `html-2k` on V8, 31% of the time reading each line's leading whitespace
   four to five times. With one top-level paragraph open, such a line can start no block.
   Bun: html-2k 0.826. Node: html-2k 0.768. Others inside the noise.

All four together against the tree before them (5 processes a side):

| workload | Bun B/A | Node B/A |
| --- | --- | --- |
| files | 0.901 | 0.950 |
| corpus | 0.920 | 0.956 |
| prose-2k | 0.885 | 0.886 |
| html-2k | 0.815 | 0.776 |
| chat-32k | 0.879 | 0.906 |
| stream-chat-8k/4 | 0.909 | 0.910 |

Size of the core after them: +33 minified, +32 gzip, +27 brotli bytes.

The whole correctness gate passed on the repo with the four applied (`bench/.profiles/gate.sh`:
types, lint, format, spec score, both combination sweeps, both oracles, both stream runs, both
directive runs, the browser build in Chromium, the size check).

### Round 2

Profiles of the tree after round 1 showed nothing above 5% in one place except the output
string, so the next step was to count work that is done twice.

**Finding: 10% of the benchmark text was parsed twice.** Inline content was parsed as each
block closed, with the definitions known so far; a top-level block that used a link reference
defined further down was parsed again at the end. Counted with a scratch copy: 116,164 of
1,192,060 characters in `files` (9.7%), 134,149 in `corpus` (11.3%); `nodejs/doc/api/fs.md`
13%, `stream.md` 22%, the micromark readme 30%, the Rust and Kubernetes readmes 33%. An upper
bound (second parse switched off, output wrong): files 0.804 on Bun and 0.880 on Node,
corpus 0.842 and 0.874.

5. **Blocks of the whole text first, inline content after** (`block.ts`, `inline.ts`,
   `html.ts`, `build.ts`, `stream.ts`, `directives.ts`; the layout is in "The tape" of
   `docs/v2-design.md`, which changed with it). The block phase writes one `INL` event where
   a leaf has inline content; after the last line the sink is called once per top-level
   block and parses each text when it reaches it, every definition known. The second parse,
   its bookkeeping (`misses`, the `again` map) and `st.miss` as a count are gone. Against
   the tree with change 7 below (5 processes a side): Bun files 0.891, prose-2k 0.980,
   html-2k 0.993, chat-32k 0.965, stream-chat-8k/4 0.986, stream-readme/16 0.978; Node files
   0.897, prose-2k 1.029, html-2k 1.015, chat-32k 0.986, stream-chat-8k/4 1.016,
   stream-readme/16 0.977. Tried on the way, each measured:
   - events copied to the end of the tape with the texts expanded, sinks unchanged: files
     0.889 / 0.892, but stream-chat-8k/4 1.060 on Node (the copy loop was 3.1% of it);
   - the HTML sink recursing into a text's events, with the "ends with a newline" flag as a
     module variable: prose-2k 1.044 and stream-chat-8k/4 1.035 on Node; one loop that jumps
     to the text's events and back keeps the flag local;
   - `Array.prototype.fill` to drop the texts from the tape and `marks.length = 0`: 2.4% +
     1.7% + 1.4% of stream-chat-8k/4 on V8, three calls into the runtime on every write;
     a store loop per block and a fresh array cost nothing measurable.
   The stream needed one more rule, found by a test written for this change (reference-heavy
   documents streamed in random pieces): a block that becomes final while definitions stand
   after it may have used one that is still arriving, so it stays redrawable like a block
   with a failed lookup.
6. **The table of backtick runs only when a code-span search fails** (`inline.ts`). Evidence:
   on `files` on V8 `bl.length = 0` 1.1% and the two lines of the table-building loop 1.7% +
   1.2%, paid by every text with a backtick, though the table only matters once a search has
   found no closer. The first failed search now builds it; no search fails twice, so the
   worst case stays linear. Bun: files 0.966, corpus 0.981, chat-32k 0.987, prose-2k 1.037
   (spread 5.9%). Node: files 0.960, corpus 0.987, chat-32k 0.976, prose-2k 1.000.
7. **A test before the URL replace** (`html.ts`, `href`). Evidence: the `replace` line 7.0% of
   `prose-2k` and 2.2% of `files` on V8, for URLs with nothing to escape: a global `replace`
   with a callback goes through the runtime even when nothing matches; `test` runs the
   compiled regex directly. Node: files 0.976, prose-2k 0.943. Bun: prose-2k 0.980, others
   inside the noise.

Changes 5 to 7 together against the tree after round 1 (5 processes a side):

| workload | Bun B/A | Node B/A |
| --- | --- | --- |
| files | 0.864 | 0.828 |
| corpus | 0.824 | 0.782 |
| prose-2k | 0.930 | 0.932 |
| html-2k | 1.014 | 1.040 (spread 5.6% / 6.2%) |
| chat-32k | 0.982 | 0.957 |
| stream-chat-8k/4 | 1.010 | 0.994 |
| stream-chat-32k/4 | 1.002 | 0.998 |
| stream-readme/16 | 0.939 | 0.842 |

Size of the core after them: +11 minified, +7 gzip, -3 brotli bytes.

**A defect the gate found, and one it could not have.** With changes 5 to 7 applied, the gate
failed in one place: the directive yardstick's stream check, 1 wrong in 302,211 writes
(`- |a|:a|`, `[r]: /u`, a fence in the item, a blank line, `[r]: /u`). Cause: the stream keeps
the source of a final block it may have to parse again, and cut it at the block's `end`,
which drops the block's last line when that line is blank (a code block that the end of a
list item closes keeps its blank lines). The core's own second parse had cut the same way,
so until change 5 `render` itself printed one line less than v1 and commonmark.js for a block
of that shape with a reference defined further down; the stream agreed with it, and no
yardstick had the shape. Change 5 removed the second parse, which fixed `render`; the stream
now keeps the line ending (`slice(start, end + 1)`, patch 08). Yardsticks extended so both
defects fail them: the late-reference sweep of `scripts/v2-combos.ts` has fence lines inside
an item and a quote (on the tree before change 5: 984 mismatches against v1 in 393,650
documents), and `scripts/v2-stream.ts` has a `REFS` section and exits with 1 on any failure
(on the tree with changes 5 to 7 but without patch 08: 5 wrong; on the repo: 0).

**A second defect, older than this pass.** The gate's second run (seed 34) printed one oracle
mismatch and still exited 0: `scripts/v2-oracle.ts` set no exit code for a mismatch, so the
gate script did not see it. It does now. The document was `[li<nk]( "::btitl title")`: an
inline link whose parentheses hold a title and no destination. v2 made a link with an empty
`href`; v1, commonmark.js and markdown-it leave the text alone (a title needs a destination
before it). The first prototype already did this, so no change of this pass caused it. Also
found by the sweep added for it: an empty title (`[l](u "")`) printed `title=""`. Fix, patch
09: the destination may not start at a space (`(?![ \t\n])` after the leading whitespace in
`INL`), and an empty title sets no attribute. +4 minified, +5 gzip, -4 brotli bytes; not on a
measured path (the common `(url)` form is matched by `FAST` before `INL`). Yardstick:
`scripts/v2-combos.ts` has a fourth sweep, "link tails", every sequence of up to four of 15
pieces between the parentheses of an inline link and after the colon of a definition (87,189
documents compared): 106 mismatches on the repo before the patch, 0 after. 22 are counted as
"v1 suspect": a destination in angle brackets with a space at either end, which cmark and v1
trim and the spec's text, commonmark.js and v2 keep (recorded in the design document).

**Gate after round 2 (seed 35, patches 05 to 09 applied).** No failure in 14 steps: types,
lint and format clean; score CORE 577/577, GFM 12/12, AUTO 11/11; the four combination sweeps
in both modes `mismatched 0, bytes differ 0, thrown 0`; both oracles `mismatched 0`,
PATHOLOGICAL 57/57; both stream runs `wrong 0, unstable 0, thrown 0`, `REFS … wrong 0`,
SCALING 6/6; both directive runs `mismatched 0`, stream `wrong 0`, CASES 76/76; DOM three
lines `wrong 0`; size 15,445 / 6,870 / 6,401 (min / gzip / brotli), budget passed.

### Round 3: the document that is mostly raw HTML

`html-2k` was the one workload where v2 was not the fastest engine (Node: marked 0.020 ms,
v1 0.017, v2 0.024 to 0.025; Bun: commonmark 0.015, v1 0.014, v2 0.016). The others copy raw
HTML through; v2 has no raw HTML, so it parses those 2,000 characters as text and escapes
them. Profiles of the repo after round 2 (`bench/v2/profile.ts html-2k`, 4 s):

| share of samples | Node (V8) | Bun (JSC) |
| --- | ---: | ---: |
| `inline`, self (the scan loop, its regex test calls) | 17.0% | 17.9% |
| the scan regex itself | 7.0% | 4.8% |
| `esc` with its regex (the second scan of every text with `& < > "`) | 13.1% | 27.5% |
| block phase (`step`, `run`, `line`, `addText`, `ptext`) | 19% | 17% |
| reading the output (`flat`) | 6.6% | 8.9% |
| `S.includes("\0")` on a two-byte string | 3.0% | below 0.5% |

**8. The scanner makes the HTML of the text it scans** (`src/v2/inline.ts` `flush`, `he`,
`acc`/`al`, the tail of the scan loop; `src/v2/html.ts` text branch; patch 10). Evidence: the
`esc` row above. The scan already stops at each of the four characters; it now appends the
escaped piece to a string as it goes, and the `TEXT` event carries that string, so the sink
does not scan the text again. Measured against the tree before it, 6 processes a side:

| workload | Bun | Node |
| --- | ---: | ---: |
| html-2k | 0.903 | 0.869 |
| files | 0.981 | 0.998 |
| corpus | 1.008 | 0.988 |
| chat-32k | 1.009 | 1.004 |

(4 processes a side, an earlier form with the same code path: html-2k 0.880 and 0.840,
prose-2k 1.001 and 1.008.) Size: +66 minified, +31 gzip, +32 brotli bytes. More complex than
what it replaces (the scanner now owns part of the output format), so it had to clear twice
the noise threshold on its target, and does. Forms that were tried for it:

- Each escaped character as a text event of its own, with its HTML (no string kept by the
  scanner; +21 gzip): Node html-2k 0.921, Bun html-2k 1.030, the other workloads 1.01 to
  1.03 on Bun. The extra events cost JSC what the second scan did. Not kept.
- The four escapes from a table by character code, shared with `esc` (+36 gzip): html-2k
  0.903 Bun, 0.917 Node. The helper function is smaller and at least as fast. Not kept.
- With `esc` as a test and four `replaceAll` calls for what is left to escape (code,
  attributes; +14 gzip in all): html-2k 0.928 Bun, 0.878 Node, but corpus on Node 1.034 and
  1.041 in two runs (code blocks with something to escape). Not kept.

**9. `esc` as a test and one `replace` with a callback** (`src/v2/html.ts`; patch 11). A
size change that change 8 made possible, kept with it: change 8 alone put the core at 6,908
gzip bytes, over its budget of 6,900. With inline text gone from `esc`, what it still
escapes (code, attribute values, decoded entities) is little enough that the short form
costs almost nothing: against the tree with change 8, 8 processes a side, chat-32k 1.009
(Bun) and 1.004 (Node), stream-chat-8k/4 0.988 and 1.005, stream-chat-32k/4 0.985 and
1.004, html-2k 1.030 and 1.026 (its entities); 5 a side, files 1.007 and 0.993, corpus
0.970 and 1.005, prose-2k 0.999 and 0.986. Size: -68 minified, -25 gzip, -35 brotli. Changes
8 and 9 together, against the tree before them: html-2k about 0.93 (Bun) and 0.89 (Node),
+6 gzip and -3 brotli bytes in the scratch copy.

The state this adds (`acc`) would survive a rule that throws, and a directive handler is the
user's code: `inline` empties it when it starts. `scripts/v2-directives.ts` has a check for
it now (`THROWN handlers: 192/192 leave nothing behind`: a handler throws with every kind of
text pending, in `render` and in a stream, and what is rendered next must not change); on the
form without the reset it reports "the next render differs". The same run met a documented
difference in a shape the yardstick did not know (a lazy line's indentation at the end of a
code span); it counts as known now.

One more yardstick gap showed while these were applied: an oracle mismatch (seed 5305104)
on a text of 37 pairs of three-backtick runs with a bare e-mail address in it. Every v2
tree back to the first prototype, commonmark.js and markdown-it make 37 code spans; v1
makes 2 (its known code-span scan). The oracle's referee (commonmark.js) was not asked
because the text uses GFM (the address). It is asked now when bare URLs and addresses are
the only GFM in the text, and both sides are compared without the links whose text is
their own URL.

**Gate after round 3 (seed 36, patches 10 and 11 applied).** 13 of 14 steps without a
failure, the new checks included (`THROWN handlers: 192/192`, `REFS … wrong 0`, the link-tail
sweep). The oracle with autolinks reported one mismatch: long runs of `*` around a U+2028.
Every v2 tree back to the first prototype and markdown-it agree on it; v1 differs (its known
emphasis bounds), and the referee, commonmark.js, differs from all of them because it takes
U+2028 for whitespace (it uses JavaScript's `\s`; the spec's Unicode whitespace is Zs, tab,
line feed, form feed, carriage return). The oracle now asks markdown-it's CommonMark preset
when a text has a vertical tab, U+2028, U+2029 or U+FEFF. The same seed then passes
(`mismatched 0`), as do four other oracle runs (36,000 documents). Size: 15,443 / 6,881 /
6,407 (min / gzip / brotli), budget passed; @tanstack/markdown 17,772 / 7,055 / 6,497.

### Round 4: every engine again, the directives extension, the stream

After round 3 every engine was measured again (`bench/.profiles/table-round3-*.txt`; 3
processes an engine). v2 against the best other JavaScript library, ms a call:

| workload | Bun: v2 | Bun: next | Node: v2 | Node: next |
| --- | ---: | ---: | ---: | ---: |
| files | 12.27 | commonmark 29.62 | 17.28 | commonmark 38.83 |
| corpus | 13.53 | commonmark 34.92 | 18.86 | commonmark 52.05 |
| prose-2k | 0.037 | commonmark 0.101 | 0.053 | commonmark 0.132 |
| html-2k | 0.014 | commonmark 0.015 | 0.021 | marked 0.020 |
| chat-32k | 0.799 | commonmark 2.073 | 1.109 | commonmark 2.351 |
| stream-chat-8k/4 | 3.92 | commonmark 508 | 5.15 | commonmark 578 |

v1: files 16.17 / 19.99, corpus 17.73 / 22.65, html-2k 0.014 / 0.015, chat-32k 1.119 / 1.285.
`Bun.markdown` (native code in the runtime, Bun only): files 5.77, chat-32k 0.245, html-2k
0.010; stream-chat-8k/4 69.9 (it renders the whole text again for each piece). With an
extension loaded on Node: v2+directives files 19.32 (+12%), stream-readme/16 42.1 (+14%);
v2+autolink files 18.24 (+5.5%). On Bun: +0% and +8%.

Profile of stream-chat-8k/4 on V8 (the repo after round 3, 4 s): `blocks` 76% in total (each
write parses the pending text again: `step` 19.1% self, `closeTop` 7.8%, `cells` 7.1%),
`write` itself 14.6% self, `toHtml` 7.1%, `inline` 5.9%, `flat` 4.3%, `tag` 3.1%. By line:
`LI.exec` 4.3%, `TAG.get` 3.6%, the cell push 3.3%, `CELL.exec` 2.9%, the `\r` replace of
`write` 2.2%, `blocks.length = …` 2.0%, `text.lastIndexOf("\n")` 1.9%.

**10. The directive extension's colon joins the scanner's class** (`src/v2/inline.ts`
`build`/`use`, `src/v2/directives.ts`; patch 12). Evidence: the +12% above. The extension
added an alternative with a lookahead (`[class]|(?=:[A-Za-z]):`), and V8 scans a class
alone much faster than a class with an alternative. Its pattern is now the one character
`:`; the rule already turns down a colon that starts no directive. Alternatives are tried
before the class now, so autolink's `://` still wins over a colon of the class when both
extensions are loaded. With directives loaded, 5 processes a side:

| workload | Bun | Node |
| --- | ---: | ---: |
| files | 1.008 | 0.901 |
| corpus | 1.003 | 0.927 |
| prose-2k | 1.006 | 0.963 |
| chat-32k | 1.013 | 0.948 |
| stream-chat-8k/4 | 1.017 | 0.977 |
| chat-32k-directives | 0.990 | 0.964 |
| stream-chat-directives/4 | 1.005 | 0.984 |

With only autolink loaded (its alternatives now come first): 0.988 to 1.008 on both. Size:
the core unchanged, core + directives -13 minified, -9 gzip. (The A/B mode of
`bench/v2/perf.ts` got `--with directives|autolink` for this; a first autolink comparison
measured nothing, because the bundler dropped the import of a copy that package.json's
`sideEffects` list does not name. It imports dynamically now.)

**11. A list marker without a match object** (`src/v2/block.ts`, `LI`; patch 13). Evidence:
`LI.exec` 4.3% of stream-chat-8k/4 on V8, 1.9 to 3.9% of the document workloads in round 1.
`test` and offsets in place of `exec` and its groups. 5 processes a side: Bun files 0.967,
corpus 0.974, chat-32k 0.984, stream-chat-8k/4 0.954, stream-chat-32k/4 0.985; Node 0.990,
0.996, 0.992, 0.972, 0.975. Size: -17 minified, -2 gzip.

**12. `write` sets the length of `blocks` only when the text has fewer blocks**
(`src/v2/stream.ts`; patch 14). Evidence: that assignment was 2.0% of stream-chat-8k/4 on
V8 (an array length store is a call into the engine). Node stream-chat-8k/4 0.971,
stream-chat-32k/4 0.966; Bun 1.019 and 1.001 (a run under load; chat-32k, which this file
cannot touch, read 1.035 in it).

**Gate after round 4 (seed 37, patches 12 to 14 applied).** 12 of 14 steps without a
failure; both oracle steps reported mismatches (2 and 1), none of them a change in v2: on
all three texts every tree back to the first prototype prints what the repo prints, and so
does commonmark.js (`bench/.profiles/explain.ts <file>` shows this for any text). Two were
my own doing in round 3: for a text with a vertical tab or U+2028 the oracle asked
markdown-it in place of commonmark.js, and markdown-it differs elsewhere in those texts; it
now accepts either referee there. The third is a known v1 difference (an indented definition
as the last thing in a list item) inside a block quote, which the pattern for it did not
allow. A fresh seed then met the thematic-break difference with `\r\n` line endings; the
pattern takes those now. After that: the two gate seeds `mismatched 0`, and 60,000 more
oracle documents on five other seeds `mismatched 0`. Size: 15,426 / 6,885 / 6,424 (min /
gzip / brotli), budget passed; core + stream 16,260 / 7,299 / 6,820, core + directives
17,162 / 7,608 / 7,079. The margins under @tanstack/markdown (17,772 / 7,055 / 6,497) are
170 gzip and 73 brotli bytes, and a change of a few characters moves either by 15.

### Round 5: the first audit

**Audit 1** (`perf-auditor`, full mode; its files are in `bench/.profiles/audit1/`). Verdict:
opportunities remain. What it measured itself:

- The gate on a seed of its own (4242): no failure. The table of round 4 again, 3 processes
  an engine: every v2 number within 3% of the log's. An A/A run of the harness (one tree
  against a copy of itself, 5 a side): 0.995 to 1.015, so the 3% threshold is about twice
  the real noise.
- The whole pass, the tree before it against the tree after round 4, 5 processes a side:

  | workload | Bun | Node |
  | --- | ---: | ---: |
  | files | 0.775 | 0.770 |
  | corpus | 0.741 | 0.739 |
  | prose-2k | 0.795 | 0.813 |
  | html-2k | 0.744 | 0.700 |
  | chat-32k | 0.816 | 0.856 |
  | stream-chat-8k/4 | 0.824 | 0.878 |
  | stream-readme/16 | 0.872 | 0.795 |

- Hardware counters (`perf stat`, 5 s): 2.6 to 3.5 instructions a cycle, L1 misses 1.6 to
  2.8%, branch misses 0.3 to 1.1%. At these sizes the work is bound by computing, not by
  memory. Deoptimizations happen only while warming up; the collector is 2.1% of files on
  Node.

**Its blocker: scaling and cold start were only measured before the pass.** After round 4,
ms for the corpus 1, 2, 4 and 8 times over:

| | x1 | x2 | x4 | x8 | x8 / x1 | at the baseline |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Node | 18.34 | 38.73 | 84.01 | 165.1 | 9.0 | 8.4 |
| Bun | 12.71 | 26.29 | 56.01 | 114.4 | 9.0 | 8.3 |

This is a cost of change 5 (two phases on one tape), and it is stated here so that nobody
takes the corpus number for a number at every size: the tree before change 5 against the
tree after round 4 reads 0.769 on the corpus and 0.886 on the corpus 8 times over (Node, 3 a
side). The pass is faster at every size, by 23% at 1.2 MB and by 11% at 10 MB. The block
events of the whole text stay on the tape until the second phase reads them, by then out of
the processor's cache; the collector's share at x8 went from 14.6% to 16.6%. Cold start
(first call / first 100 calls, ms), before the pass and after round 4: Bun 4.59 / 47.1 and
4.31 / 41.6; Node 4.87 / 60.0 and 3.77 / 53.4.

**13. Smaller forms, to pay for 14 and 15** (`src/v2/block.ts`, `src/v2/inline.ts`; patch
15). No speed claim; bytes only. The lookaheads of `ATX`, `SETEXT` and `LI` no longer name a
carriage return (`blocks` replaces them all before the machine runs); `closeTop` has one
output path for a fence and an indented code block; `atom` writes the backtick of its
punctuation class as itself, as the two regex literals with the same class do. -100
minified, -19 gzip, -14 brotli. Against the tree before (under load, 5 a side): 0.981 to
1.023, nothing outside the noise of that run.

**14. The opener table is reset only after a pass wrote to it** (`src/v2/inline.ts`, `emph`,
`botUsed`; patch 16). Evidence: `bot.fill(-2)` is 1.4% of files and 1.9% of chat-32k on V8,
1.7% plus 0.9% in the native fill on JSC; the auditor's scratch tree against round 4, 5 a
side: Node prose-2k 0.937, chat-32k 0.976, files 0.984; Bun 0.969, 0.982, 0.986. Round 2
rejected this ("one workload on one engine"); that was against this log's own rule, which
asks for one workload beyond the threshold and none regressed. Mine, on top of 13, under
load: prose-2k 0.942 on Bun and 0.936 on Node, chat-32k 0.992 and 0.978. +9 gzip.

**15. A bullet is recognized by character code** (`src/v2/block.ts`, `step`; patch 17).
Evidence: the `LI.test` line is 4.0% of chat-32k on JSC and 1.1% on V8 (a sticky regex call
for every line that starts with `-`, `+`, `*` or a digit). A bullet is that character before
a space, a tab or the end of the line; `LI` is left with the ordered markers. The auditor's
tree, 5 a side: Bun files 0.987, prose-2k 0.973, chat-32k 0.975; Node 0.983, 0.963, 0.976.
+17 gzip.

13 to 15 together against round 4, 5 processes a side on a quiet machine:

| workload | Bun | Node |
| --- | ---: | ---: |
| files | 0.979 | 0.982 |
| corpus | 0.991 | 1.008 |
| prose-2k | 0.919 | 0.914 |
| html-2k | 1.000 | 1.024 |
| chat-32k | 0.985 | 0.963 |
| stream-chat-8k/4 | 1.003 | 0.962 |

html-2k and corpus on Node had spreads of 6 to 10% in that run; again with 8 a side: html-2k
0.980, corpus 0.972 (Bun, by then under load, spread 15%: 0.984 and 1.027). The output of
the trees is the same on 50,000 generated documents each.

**16. A code fence is recognized by character code** (`src/v2/block.ts`, `step`; patch 18).
Bytes, not speed: after 13 to 15 the core + stream bundle was 7,302 gzip bytes against its
budget of 7,300. Counting the run of backticks or tildes takes the place of `FENCE_RE` and
its match object. -21 minified, -10 gzip in the core, -13 in core + stream; same output on
50,000 documents.

Size after round 5: core **15,391 / 6,881 / 6,399** (before the round 15,426 / 6,885 /
6,424), core + stream 16,225 / 7,290 / 6,806, core + directives 17,127 / 7,606 / 7,068, all
three 17,961 / 8,032 / 7,480, core + autolink 18,293 / 8,062 / 7,505; budget passed. Under
@tanstack/markdown by 174 gzip and 98 brotli bytes.

**Gate after round 5 (seed 38, patches 15 to 18 applied).** 13 of 14 steps without a
failure; the oracle without autolinks reported one mismatch, on runs of underscores around
`~~…~~` (`__~~_~~_` is the shortest: v2 `_<em><del>_</del></em>`, v1 `__<del>_</del>_`). Not
a change of the pass: every tree back to the first prototype prints what the repo prints. It
is v1's known fault in the bounds of its opener search, in a text where commonmark.js cannot
referee because the tildes are delimiters on the same stack. markdown-it with its
strikethrough rule enabled can (it agrees with v2 on 15 of 16 short texts of that kind; the
16th is a run of four tildes, which it pairs and GFM leaves alone), and the oracle now asks
it when strikethrough is the only GFM in a text and every run of tildes is two long. After
that: the gate's seed `mismatched 0`, and 30,000 more oracle documents on three other seeds
`mismatched 0`.

The auditor's other findings, and what was done with each:

- **Tag strings by name (`tag`, a Map lookup; 2.5 to 3.8% self on V8).** Its upper bound, a
  tree whose `tag` returns a constant (wrong output): Node files 0.984, chat-32k 0.980,
  stream-chat-8k/4 0.975. The whole lookup is worth less than the threshold; a change that
  keeps the output right is worth less than that. Not built. (Round 2 measured the same thing
  as "close tags from a stack".)
- **Paragraph texts on the tape as source ranges, not strings** (to keep fewer live strings
  at scale). Built as an experiment (`bench/.profiles/trees/q1`: a paragraph that is one
  source range and cannot start a definition or a task box). 4 a side: files 0.976 / 0.940
  (spreads to 7.5%), corpus 1.017 / 1.002, chat-32k 0.988 / 0.986; the corpus 8 times over, 3
  a side: Node 1.023, Bun 1.070. +114 gzip bytes. Rejected: nothing where it was meant to
  help.
- **`write` that resumes the block machine at the last whole line** (in place of parsing the
  pending text again; the block phase is about 45% of stream-chat-8k/4). Not built, and left
  for the user: it is a different stream design (the machine's whole state would have to
  survive a write and be undone for the unfinished last line), the bundle it would grow is 10
  bytes under its budget, and a write costs 2 microseconds as it is. At most 20 to 25% of the
  stream workloads by the auditor's estimate.

### Round 6: the second audit

**Audit 2** (`perf-auditor`, full mode; its files are in `bench/.profiles/audit2/`). Verdict:
opportunities remain, one of them beyond the threshold. No blockers. What it measured itself
(the machine had a load of 1 to 3 throughout, noted beside its results):

- The repo's `src/v2` is the tree the log measured (`r6`). The gate on a seed of its own
  (5151): no failure. The sizes: exactly as logged.
- Every engine again, 3 processes each: Bun files 12.50, corpus 13.48, html-2k 0.015,
  chat-32k 0.812, stream-chat-8k/4 4.00; Node 17.17, 19.93, 0.022, 1.053, 4.85. Within 5% of
  the log except corpus on Node (18.4 logged). html-2k on Node is still behind marked (0.020).
- The whole pass, the tree before it against the tree after round 5, 5 processes a side:

  | workload | Bun | Node |
  | --- | ---: | ---: |
  | files | 0.729 | 0.717 |
  | corpus | 0.696 | 0.718 |
  | prose-2k | 0.748 | 0.751 |
  | html-2k | 0.764 | 0.686 |
  | chat-32k | 0.801 | 0.807 |
  | stream-chat-8k/4 | 0.872 | 0.827 |
  | stream-readme/16 | 0.823 | 0.765 |

  (Bun under load, spreads to 17%; every difference is far larger.)
- **Scaling after round 5** (the log's 9.0 was measured after round 4). Node: 19.16 / 39.65 /
  85.58 / 178.9 ms for the corpus 1, 2, 4 and 8 times over, so 9.34 times the time for 8
  times the text (v1 8.70). The collector's share goes from 4.3% to 16.5%; the rest is linear
  (18.33 ms a corpus at 1, 18.68 at 8). Bun: 13.69 / 28.14 / 58.00 / 133.4, 9.75 times (v1
  8.94). The tree before the pass against the tree after round 5, 4 a side: Node corpus 0.680,
  4 times over 0.844, 8 times over 0.844; Bun 0.705, 0.786, 0.822. Faster at every size; the
  gain shrinks from about 30% at 1.2 MB to 16 to 18% at 10 MB.
- Hardware counters: 2.4 to 3.3 instructions a cycle, 1.6 to 3.3% L1 data misses. Compute
  bound; no layout problem at these sizes.
- A note on `corpus`: one of its 24 files has CRLF line endings, so every render of the
  joined text copies all 1.2 MB to normalize them: 0.83 of 19.2 ms on Node, 0.28 of 13.5 on
  Bun. Real work for such a text, and the reason `corpus` reads higher than `files`.

Its profile of chat-32k: `cells` (a table row cut into cells) 8.9% in total on Node, 9.2% on
Bun: a regex match and its match object a cell, a `replaceAll` a cell, a regex replace that
copies the row.

**17. A table row is cut by one split** (`src/v2/block.ts`, `cells` and the delimiter-row
test; patch 19). An escaped pipe becomes a NUL first, only in a row that has a backslash (no
source has a NUL: `blocks` replaces them); the row's leading pipe goes in one replace; one
split at the pipes takes the spaces after each; `rt` trims the end of each cell. A
delimiter row is now recognized from its cells (each `:?-+:?`), which takes the place of an
86-character regex. The tree after round 5 against this one, 8 processes a side:

| workload | Bun | Node |
| --- | ---: | ---: |
| files | 1.003 | 1.001 |
| prose-2k | 0.999 | 0.998 |
| html-2k | 0.990 | 1.017 |
| chat-32k | 0.990 | 0.961 |
| stream-chat-8k/4 | 1.014 | 0.963 |

The same form with the delimiter test spelled another way, twice before that: Node chat-32k
0.952 and 0.954, stream-chat-8k/4 0.956 and 0.963; Bun 0.974 and 0.993 in the quiet run.
Beyond the threshold on Node, inside the noise on Bun, and 17 gzip bytes smaller (23 in core
+ stream). Same output as before on 300,025 table documents (the auditor's generator), on
800,000 documents of delimiter-like lines (`bench/.profiles/diff-delim.ts`, two seeds) and
on 50,000 generated documents.

The auditor's findings, and what was done with each:

- **`cells` as one pass with no regex** (its tree `a2-cells`: Node chat-32k 0.928 to 0.933,
  stream-chat-8k/4 0.917 to 0.928; Bun 0.944 to 0.966; +79 gzip bytes, over both budgets).
  Kept in the split form above. The index loop is in the rejected list: about 3% more on
  both engines for 40 to 50 more bytes, and no spelling of it fits core + stream.
- **The collector at scale** (design level). Its own experiment, a block's HTML flattened in
  `toHtml`: nothing (Node files 0.995, corpus 1.002, 8 times over 1.000). Its idea it did not
  build, a top-level block sunk as soon as it closes once no definition can follow: built
  and measured here, slower; see the rejected list. What stays live between the two phases
  is the tape, which is the design's trade (change 5), and it is ahead at every size.
- **The NUL check on two-byte strings** (V8 searches them with a plain loop: 253
  microseconds a `files` pass, 1.5%; a regex test is no faster, 258). Below the threshold,
  and removing the scan means handling NUL in the scanner, in flanking, in `href` and in
  label matching. Not built.

Size after round 6: core **15,325 / 6,861 / 6,404** (before the round 15,391 / 6,881 /
6,399), core + stream 16,159 / 7,265 / 6,771, core + directives 17,061 / 7,588 / 7,061, all
three 17,895 / 8,006 / 7,465, core + autolink 18,227 / 8,043 / 7,480; budget passed. Under
@tanstack/markdown by 194 gzip and 93 brotli bytes.

**Checks after round 6 (patch 19 applied).** The repo's `src/v2` is the measured tree.
Format, types and lint clean; score 577/577, 12/12, 11/11; both combination sweeps
`mismatched 0, bytes differ 0, thrown 0` on all four lines; the stream on seed 9191 `wrong
0, unstable 0`, REFS `wrong 0`, SCALING 6/6; directives `mismatched 0`, CASES 76/76, THROWN
192/192, PATHOLOGICAL 20/20; the oracle on seeds 39000001 (no autolinks) and 39500000, 6,000
documents each: `mismatched 0`, PATHOLOGICAL 57/57; the browser build: three lines `wrong
0`. The whole gate on a seed of its own is the third audit's.

### Round 7: the third audit

**Audit 3** (`perf-auditor`, full mode, the last of three; its files are in
`bench/.profiles/audit3/`). Verdict: opportunities remain, one that fits the budgets. No
blockers. What it measured itself (load 0.2 to 2.3, noted beside its results):

- Round 6, the tree after round 5 against the repo, 8 a side: Node chat-32k 0.960,
  stream-chat-8k/4 0.966, files 1.000, prose-2k 0.993; Bun chat-32k 0.988, files 0.996,
  prose-2k 0.995, the streams 1.007 and 1.010 with 10 a side. As logged.
- The whole pass, the tree before it against the repo after round 6, 5 a side:

  | workload | Bun | Node |
  | --- | ---: | ---: |
  | files | 0.759 | 0.746 |
  | corpus | 0.726 | 0.716 |
  | prose-2k | 0.760 | 0.742 |
  | html-2k | 0.752 | 0.678 |
  | chat-32k | 0.777 | 0.780 |
  | stream-chat-8k/4 | 0.834 | 0.818 |
  | stream-readme/16 | 0.854 | 0.765 |

- Every engine again, 3 processes each. v2 in ms: Bun files 11.78, corpus 12.82, prose-2k
  0.033, html-2k 0.014, chat-32k 0.745, stream-chat-8k/4 3.68; Node 16.48, 17.85, 0.046,
  0.021, 0.988, 4.54. The fastest JS engine on every workload but html-2k on Node (marked
  0.020). No logged workload above its last recorded number.
- Scaling: Node 17.82 / 37.37 / 82.11 / 164.8 ms for the corpus 1, 2, 4 and 8 times over,
  9.25 times (v1 9.20); the collector's share 4.0% to 15.7%, the rest linear (17.1 against
  17.4 ms a corpus). Bun 12.32 / 25.48 / 54.18 / 118.5, 9.62 times (v1 9.26). Cold start,
  the first call / the first 10 / the first 100: Bun 4.39 / 10.98 / 42.6 ms, Node 3.72 /
  13.58 / 56.1; no worse than the baseline.
- Sizes exactly as logged; `bench/v2/budgets.json` unchanged since before the baseline. No
  cache keyed by input, no workload special-cased, no check weakened; the NUL placeholder of
  change 17 is safe on every path (each goes through `blocks`, which replaces NUL first).
- Its gate, seed 61: 13 of 14 steps without a failure; the oracle without autolinks reported
  one mismatch (seed 61002299). Not a change of the pass (every tree back to the one before
  it prints the same). A `~` pair whose closer stands before a NUL: v2 replaces the NUL with
  U+FFFD and counts a symbol as punctuation, so the pair is a strikethrough; v1 does not
  count symbols, so its tree shows no GFM and the oracle's rule for that tie (symbols
  replaced with "x" when a text has GFM) did not apply. The rule now also applies to a text
  with a tilde. The seed then passes, as does the gate's whole oracle step for seed 61
  (`mismatched 0`).

**18. A table row is cut by an index loop, paid for by the layout bits as a `const enum`**
(`src/v2/block.ts` `cells`, `src/v2/html.ts`; patch 20). The loop is the form rejected for
its bytes in round 6. The auditor found the bytes: the four layout constants of the HTML
sink were plain `const`s, which the minifier keeps as variables (`Nt=4,ct=2,Re=1,Qt=8` and a
name at every use); as members of a `const enum` they are the numbers themselves, 16 gzip
bytes less in the core and 19 in core + stream. The padding cap of a table is an enum
member for the same reason. (An enum declared between two `const`s cuts the minifier's one
`var` statement in two, 4 bytes; both enums stand where they cut nothing.) Evidence for the
loop: `cells` 4.2% self on Node chat-32k (the split line 3.8%), on Bun 4.3% and `rt`
another 4.6%. The repo after round 6 against this tree, 8 processes a side; the auditor's
own tree (the same loop, spelled 17 gzip bytes larger in the core and 11 in core + stream)
twice:

| workload | Bun | Node | Bun (auditor) | Node (auditor) |
| --- | ---: | ---: | ---: | ---: |
| files | 0.995 | 1.007 | | |
| prose-2k | 0.991 | 1.014 | | |
| html-2k | 0.999 | 1.005 | | |
| chat-32k | 0.964 | 0.988 | 0.955, 0.931 | 0.976, 0.976 |
| stream-chat-8k/4 | 0.980 | 0.979 | 0.932, 0.949 | 0.979, 0.969 |

Beyond the threshold on Bun's chat-32k in all three runs, and under 1 on both engines in
every run. Same output as before on 300,025 table documents, 400,000 documents of
delimiter-like lines and 50,000 generated documents.

Size after round 7: core **15,367 / 6,877 / 6,406** (before the round 15,325 / 6,861 /
6,404), core + stream 16,201 / 7,286 / 6,774, core + directives 17,103 / 7,600 / 7,088, all
three 17,937 / 8,025 / 7,464, core + autolink 18,269 / 8,048 / 7,476; budget passed (the
core 23 bytes under its budget, core + stream 14). Under @tanstack/markdown by 178 gzip and
91 brotli bytes.

**Gate after round 7 (seed 40, patch 20 applied; the code changed after the last audit, so
the whole gate ran once more).** The repo's `src/v2` is the measured tree but for where the
two enums stand. No failure in 14 steps: types, lint and format clean; score CORE 577/577,
GFM 12/12, AUTO 11/11; the four combination sweeps in both modes `mismatched 0, bytes differ
0, thrown 0`; both oracles `mismatched 0`, PATHOLOGICAL 57/57; both stream runs `wrong 0,
unstable 0, thrown 0`, REFS `wrong 0`, SCALING 6/6; both directive runs `mismatched 0`,
stream `wrong 0`, CASES 76/76, THROWN 192/192, PATHOLOGICAL 20/20; DOM three lines `wrong
0`; size as above, budget passed. Output in `bench/.profiles/gate-round7.txt`.

What the last audit leaves, with the reasoning:

- **`write` parses the whole pending text again** (the block phase is 37% of
  stream-chat-8k/4 on Node, `write` itself 14.6% self; one long open block is parsed again
  with every piece). The resumable `write` of audit 1: at most 20 to 25% of the stream
  workloads, a different stream design, and it cannot fit the core + stream budget. For the
  user.
- **Small items, none above the noise by its own numbers:** the tag `Map` lookup (4.7% self
  on Node chat-32k; audit 1's upper bound was 0.98), the two regex replaces of an ATX
  heading (1.3% and 1.9% of chat-32k), `blocks` scanning the stream's pending text for CR
  and NUL again (1.8% of the stream on Node), the `u` flag of the URL regex (measured
  inside the noise in round 1), the output string (81,176 pieces for 1.45 MB of output,
  about 24 ns a piece; joining and flattening were both measured), the lines of an indented
  paragraph put back together (9% of html-2k on Node; the one-range form was slower).

## Final

2026-12-20, the repo after round 7 (18 changes kept; 18 entries in the rejected list, two of
them reversed later; three audits, the last one with a finding that fit and was applied, so
none returned "exhausted"). Milliseconds a call,
median of 3 processes, every engine in its own process; load 1.1 to 1.8. Full tables:
`bench/.profiles/final-{bun,node}.txt`.

| workload | Bun: baseline | final | spread | best other JS | Node: baseline | final | spread | best other JS |
| --- | ---: | ---: | ---: | --- | ---: | ---: | ---: | --- |
| files | 15.68 | **11.70** | 2.9% | 28.94 commonmark | 22.01 | **16.39** | 0.7% | 38.24 commonmark |
| corpus | 16.74 | **12.68** | 2.5% | 34.06 commonmark | 24.84 | **17.82** | 1.6% | 53.83 tanstack |
| prose-2k | 0.045 | **0.033** | 1.4% | 0.101 commonmark | 0.068 | **0.047** | 1.9% | 0.131 commonmark |
| html-2k | 0.018 | **0.014** | 7.0% | 0.015 commonmark | 0.033 | 0.021 | 4.6% | **0.020 marked** |
| chat-32k | 0.945 | **0.714** | 2.3% | 2.035 commonmark | 1.284 | **0.983** | 0.3% | 2.416 commonmark |
| stream-chat-8k/4 | 4.29 | **3.56** | 3.6% | 512.8 commonmark | 5.59 | **4.47** | 1.6% | 578.3 commonmark |
| stream-chat-32k/4 | 17.62 | 15.33 | 1.9% | | 22.47 | 17.89 | 3.5% | |
| stream-readme/16 | 27.94 | 22.82 | 3.3% | | 44.37 | 33.93 | 1.2% | |

v1 in the same runs: Bun files 15.85, corpus 17.57, html-2k 0.014, chat-32k 1.120; Node
19.97, 22.83, 0.015, 1.275. v2 is now ahead of it on everything but html-2k (level on Bun,
behind on Node: v1 copies raw HTML through). `Bun.markdown` (native, Bun only): files 5.76,
chat-32k 0.245, stream-chat-8k/4 69.6.

Regression gate: no workload is above its last recorded number. In alternating processes,
the tree before the pass against the repo after round 6 (audit 3, 5 a side): 0.68 to 0.78 on
whole documents, 0.77 to 0.87 on streams; round 7 adds 0.96 to 0.99 on the two table-bearing
workloads. Size: core 15,367 / 6,877 / 6,406 (baseline 6,842 gzip / 6,379 brotli; +35 and
+27 for the pass), every budget passed.

## Rejected

- **Output built in an array and joined** (hypothesis: `flat` is 9% on both engines, a join
  could be cheaper than resolving a tree of pieces). Three variants against the same tree:
  pieces pushed in `toHtml` and joined per block: `files` +6.3% on Bun, +6.2% on Node,
  `chat-32k` +10.0% on Node; the same plus the blocks joined in `render`: `files` +3.1% on Bun;
  only the blocks joined in `render`: within noise on both (+0.1%, +0.2%). Concatenation stays.
- **Escaping as a character loop** instead of the regex loop (`esc`; hypothesis: escaping is
  6% of `files`, 23% of `html-2k`). Bun: files 1.061, html-2k 0.913, chat-32k 0.962. Node:
  files 1.020, prose-2k 1.020, html-2k 0.961, chat-32k 1.027. Faster only where nearly every
  character is escaped; slower on real documents.
- **URL escaping without the `u` flag** (a surrogate-pair alternative in the regex; hypothesis:
  4.3% of `files` on V8). Bun: files 1.008, chat-32k 0.974. Node: files 0.982, chat-32k 1.016.
  Inside the noise.
- **Close tags taken from a stack** instead of a second lookup. Inside the noise on both
  (0.985 to 1.018).
- **`>` and `"` out of the inline scanner's class**, with one test a block to say whether its
  texts need the escaping pass (hypothesis: the scan stops at each of them, 11% of `html-2k`).
  Bun: files 1.072, prose-2k 1.032, html-2k 0.954. Node: files 1.040, prose-2k 1.030, html-2k
  0.978. The escaping pass over every text of such a block costs more than the stops.
- **`bot.fill(-2)` as a loop** (1.8% of `chat-32k` on V8). Bun 0.980 to 0.996, Node 0.978 to
  1.020. Inside the noise, and 9 brotli bytes larger.
- **The scan for the next special character as a table lookup a character** instead of the
  regex (hypothesis: `R.test` and its regex are 11% of `files` on both). Node: files 1.004,
  prose-2k 0.949, html-2k 0.962. Bun: files 1.129, prose-2k 1.048, html-2k 1.172, chat-32k
  1.081. JSC's compiled regex is much faster than the loop; the regex stays.
- **The first scan of an inline text not repeated** (`do … while` in place of a test, a reset
  and a `while`). Bun 0.991 to 1.028, Node 0.980 to 0.995. Inside the noise.
- **No reset of the opener table when there is no delimiter to match** (`emph`; `bot.fill`
  was 4.7% of `prose-2k` on V8). Bun 0.972 to 1.023, Node files 0.999, prose-2k 0.931,
  corpus 1.010. One workload on one engine; not kept. *Reversed in round 5 (kept 14): the
  rule asks for one workload beyond the threshold and none regressed, and this met it.*
- **No carriage-return replace in `write` when the piece has none** (2.2% of
  stream-chat-8k/4 on V8). Bun 0.981, Node 0.994. Inside the noise.
- **`esc` as four `replaceAll` calls** (hypothesis: native passes beat a loop of regex tests;
  49 gzip bytes smaller). Bun files 1.064, html-2k 1.076, chat-32k 1.033; Node files 1.121,
  html-2k 1.088, chat-32k 1.096. With a regex test first (37 bytes smaller): Bun files 1.030,
  html-2k 1.071; Node files 1.028, html-2k 1.023. Slower everywhere; the second time this
  was measured.
- **One regex replace for the line endings in `blocks`** (`src.replace(/\r\n?/g, "\n")` for
  the two `replaceAll` calls; 4 gzip bytes smaller, 10 in core + stream). On a text with
  carriage returns the regex form takes 1.5 times as long on V8 (100 KB: 89 against 59
  microseconds), 6.4 times when only some lines have one; level on JSC.
- **Other forms tried for their bytes in round 5 and not smaller once compressed**: one
  source string for the link title pattern of `INL` and `TITLE` (-29 minified, 0 gzip, +7
  brotli), the task box's properties by a spread, the column alignment by a table lookup,
  the block quote marker in a function of its own (+6 gzip, +13 brotli).
- **The auditor's own two** (audit 1): a paragraph with indented continuation lines kept as
  one range (Node html-2k 1.192, files 1.049); the carriage return and NUL checks of `blocks`
  as one regex test (12 gzip bytes smaller; Bun 1.02 to 1.03).
- **Table cells without a match object** (`cells`: `CELL.exec` 2.9% and the push 3.3% of
  stream-chat-8k/4 on V8; a whitespace loop, `test` and offsets). Node stream-chat-8k/4
  0.997, stream-chat-32k/4 1.005; Bun 1.007 and 1.033; +28 gzip bytes. Nothing for its
  bytes.
- **A table row cut by an index loop** (*reversed in round 7, kept 18: the third audit found
  the bytes for it*; audit 2's form; `indexOf` for each pipe, the spaces
  skipped by character code, `rt` for the end, no regex and no split). Faster than the split
  that was kept: against the tree after round 5, 6 a side, Node chat-32k 0.946,
  stream-chat-8k/4 0.934, Bun 0.948 and 0.924; against the split form directly, 8 a side,
  Node 0.971 and 0.976, Bun 0.964 and 0.972. Rejected for its bytes: the smallest spelling
  that keeps that speed is 18 gzip bytes over the tree after round 5 in the core and 23 in
  core + stream, which is 13 over that bundle's budget and 35 to 46 more than the split. About
  twenty spellings were sized. The ones that fit move the left trim into `rt` (a second
  parameter, +1 and +10 bytes), and those lose the gain: Node chat-32k 0.986, stream 0.971,
  prose-2k 1.025; Bun 0.972, 0.976, 1.017. The `rt` change alone, same `cells`: Node chat-32k
  1.024, stream 1.018, prose-2k 1.013. A split at the pipe as a string with a map that trims
  both ends (0 to +6 bytes): Node chat-32k 1.003, stream 0.995.
  *A trap in measuring this:* a loop over a few constant rows made the split forms look twice
  as fast as they are (Node 260 ns a row against 536 for the old code), because both engines
  treat a split of a constant string specially. With each row cut from a source text, as the
  parser sees it: the old code 540 ns a row on Node and 390 on Bun, the regex split 365 and
  314, the string split with a map 388 and 313, the index loop 247 and 207.
- **A top-level block sunk as soon as it closes, once no link definition can follow**
  (audit 2's idea for the collector's share at scale: 16.5% of the corpus 8 times over on
  V8). Its upper bound, a tree that sinks every block when it closes and rewinds the tape
  when no block is open (wrong output when a definition follows its use), 3 a side: Node
  corpus 1.065, 8 times over 1.049; Bun 1.058 and 0.985. The correct form (only after the
  last `]:` of the text), 5 a side: Bun files 1.006, html-2k 1.092, chat-32k 1.091; Node
  1.014, 1.044, 1.084. Slower: the two phases apart, each over the whole text, are what
  change 5 gained.
- **A block's HTML flattened in `toHtml`** (the auditor's own experiment for the same
  finding): Node files 0.995, corpus 1.002, 8 times over 1.000; Bun 0.97 to 1.03.
