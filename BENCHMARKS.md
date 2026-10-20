# Benchmarks

Run `bun run bench` (Bun/JavaScriptCore) and `bun run bench:node` (Node/V8). Pass `--record "<label>"` to append a section here.
- Modes: `parse`, `render`, `e2e`, `pathological`.
- Corpus: 24 READMEs and docs in `bench/corpus/` (see `SOURCES.md`), plus their 1.19 MB concatenation ("large").
- Pathological inputs come from `bench/pathological.ts`, at n = 10k.
- MB/s counts UTF-8 bytes. `heap/op` is mitata's average heap delta per iteration.
- Competitors run with GFM enabled:
  - markdown-it: `html` and `linkify` on;
  - marked: defaults, which include GFM;
  - micromark: the gfm extension;
  - `Bun.markdown.html`: tables, strikethrough, tasklists, autolinks and tagFilter on.
- `Bun.markdown` is Bun only; it's the native ceiling to approach.

Phase 1 numbers measure a **stub parser**: `parse` returns an empty tree. They are recorded only to pin competitor baselines on this machine.


## Phase 1 (stub parser; competitor baselines) — Bun 1.4.3 (JavaScriptCore) — 2026-10-20

| Benchmark | avg | ops/s | MB/s | heap/op |
|---|---:|---:|---:|---:|
| parse · corpus (24 files) :: ours | 0.000 ms | 2270681.7 | 2709134.4 | 0 KB |
| parse · corpus (24 files) :: markdown-it | 59.556 ms | 16.8 | 20.0 | 21.2 MB |
| parse · corpus (24 files) :: marked (lexer) | 109.452 ms | 9.1 | 10.9 | 22.7 MB |
| parse · large (1.19 MB) :: ours | 0.000 ms | 45068462.3 | 53772940.0 | 0 KB |
| parse · large (1.19 MB) :: markdown-it | 63.483 ms | 15.8 | 18.8 | 15.3 MB |
| parse · large (1.19 MB) :: marked (lexer) | 111.513 ms | 9.0 | 10.7 | 19.1 MB |
| render · corpus (24 files) :: ours (toHtml) | 0.001 ms | 687412.6 | 820147.1 | 2 KB |
| render · corpus (24 files) :: markdown-it | 5.080 ms | 196.8 | 234.8 | 914 KB |
| render · corpus (24 files) :: marked (parser) | 4.585 ms | 218.1 | 260.2 | 1.4 MB |
| render · large (1.19 MB) :: ours (toHtml) | 0.000 ms | 16746266.9 | 19980624.1 | 0 KB |
| render · large (1.19 MB) :: markdown-it | 5.336 ms | 187.4 | 223.6 | 1.2 MB |
| render · large (1.19 MB) :: marked (parser) | 4.809 ms | 207.9 | 248.1 | 1.5 MB |
| e2e · corpus (24 files) :: ours | 0.002 ms | 534261.2 | 637423.4 | 0 KB |
| e2e · corpus (24 files) :: Bun.markdown (native) | 10.528 ms | 95.0 | 113.3 | 2.9 MB |
| e2e · corpus (24 files) :: markdown-it | 65.187 ms | 15.3 | 18.3 | 18.8 MB |
| e2e · corpus (24 files) :: marked | 113.180 ms | 8.8 | 10.5 | 20.3 MB |
| e2e · corpus (24 files) :: micromark | 806.116 ms | 1.2 | 1.5 | 41.0 MB |
| e2e · large (1.19 MB) :: ours | 0.000 ms | 12082905.6 | 14416585.9 | 0 KB |
| e2e · large (1.19 MB) :: Bun.markdown (native) | 10.353 ms | 96.6 | 115.3 | 3.0 MB |
| e2e · large (1.19 MB) :: markdown-it | 72.032 ms | 13.9 | 16.6 | 23.0 MB |
| e2e · large (1.19 MB) :: marked | 120.163 ms | 8.3 | 9.9 | 18.7 MB |
| e2e · large (1.19 MB) :: micromark | 1095.717 ms | 0.9 | 1.1 | 140.6 MB |
| pathological :: nested strong emph · ours | 0.000 ms | 12450919.9 | 1743141.2 | 0 KB |
| pathological :: nested strong emph · markdown-it | 21.968 ms | 45.5 | 6.4 | 8.6 MB |
| pathological :: many emph closers, no openers · ours | 0.000 ms | 12019317.7 | 360579.5 | 0 KB |
| pathological :: many emph closers, no openers · markdown-it | 3.923 ms | 254.9 | 7.6 | 965 KB |
| pathological :: many emph openers, no closers · ours | 0.000 ms | 12430630.3 | 372918.9 | 0 KB |
| pathological :: many emph openers, no closers · markdown-it | 3.722 ms | 268.7 | 8.1 | 933 KB |
| pathological :: many * runs · ours | 0.000 ms | 12443831.0 | 124438.3 | 0 KB |
| pathological :: many * runs · markdown-it | 0.029 ms | 34994.1 | 349.9 | 5 KB |
| pathological :: many _ runs · ours | 0.000 ms | 12019566.8 | 120195.7 | 0 KB |
| pathological :: many _ runs · markdown-it | 0.029 ms | 35008.6 | 350.1 | 4 KB |
| pathological :: mismatched openers and closers · ours | 0.000 ms | 11754355.0 | 470174.2 | 0 KB |
| pathological :: mismatched openers and closers · markdown-it | 7.136 ms | 140.1 | 5.6 | 2.0 MB |
| pathological :: openers and closers multiple of 3 · ours | 0.000 ms | 12524699.0 | 375791.1 | 0 KB |
| pathological :: openers and closers multiple of 3 · markdown-it | 3.936 ms | 254.1 | 7.6 | 1.1 MB |
| pathological :: link openers and emph closers · ours | 0.000 ms | 12539570.6 | 501582.8 | 0 KB |
| pathological :: link openers and emph closers · markdown-it | 32.034 ms | 31.2 | 1.2 | 5.9 MB |
| pathological :: many link closers, no openers · ours | 0.000 ms | 12574867.9 | 251497.4 | 0 KB |
| pathological :: many link closers, no openers · markdown-it | 0.997 ms | 1003.2 | 20.1 | 269 KB |
| pathological :: many link openers, no closers · ours | 0.000 ms | 12524185.0 | 250483.7 | 0 KB |
| pathological :: many link openers, no closers · markdown-it | 18.994 ms | 52.6 | 1.1 | 759 KB |
| pathological :: nested brackets · ours | 0.000 ms | 12518004.6 | 250372.6 | 0 KB |
| pathological :: nested brackets · markdown-it | 11.133 ms | 89.8 | 1.8 | 637 KB |
| pathological :: unclosed links A · ours | 0.000 ms | 12498505.5 | 749910.3 | 0 KB |
| pathological :: unclosed links A · markdown-it | 5.206 ms | 192.1 | 11.5 | 2.4 MB |
| pathological :: unclosed links B · ours | 0.000 ms | 12295866.4 | 614793.3 | 0 KB |
| pathological :: unclosed links B · markdown-it | 5.083 ms | 196.7 | 9.8 | 2.0 MB |
| pathological :: many < · ours | 0.000 ms | 12137164.3 | 121371.6 | 0 KB |
| pathological :: many < · markdown-it | 1.209 ms | 827.1 | 8.3 | 397 KB |
| pathological :: many <a · ours | 0.000 ms | 12420133.5 | 372604.0 | 0 KB |
| pathological :: many <a · markdown-it | 2.051 ms | 487.6 | 14.6 | 670 KB |
| pathological :: unclosed html comments · ours | 0.000 ms | 12567408.3 | 502696.3 | 0 KB |
| pathological :: unclosed html comments · markdown-it | 0.040 ms | 25111.7 | 1004.5 | 2 KB |
| pathological :: nested block quotes · ours | 0.000 ms | 12417453.3 | 248373.9 | 0 KB |
| pathological :: nested block quotes · markdown-it | 0.052 ms | 19103.3 | 382.1 | 11 KB |
| pathological :: deeply nested lists · ours | 0.000 ms | 12634468.5 | 130135.0 | 0 KB |
| pathological :: deeply nested lists · markdown-it | 0.114 ms | 8796.7 | 90.6 | 23 KB |
| pathological :: backticks · ours | 0.000 ms | 12523008.3 | 127133.6 | 0 KB |
| pathological :: backticks · markdown-it | 0.051 ms | 19612.6 | 199.1 | 6 KB |
| pathological :: many backtick runs · ours | 0.000 ms | 12541860.4 | 501674.4 | 0 KB |
| pathological :: many backtick runs · markdown-it | 2.147 ms | 465.8 | 18.6 | 444 KB |
| pathological :: many references · ours | 0.000 ms | 12584433.8 | 1747864.6 | 0 KB |
| pathological :: many references · markdown-it | 17.415 ms | 57.4 | 8.0 | 5.1 MB |
| pathological :: many colons · ours | 0.000 ms | 12411582.3 | 124115.8 | 0 KB |
| pathological :: many colons · markdown-it | 0.804 ms | 1244.0 | 12.4 | 232 KB |
| pathological :: text directives with unclosed labels · ours | 0.000 ms | 12642616.7 | 505704.7 | 0 KB |
| pathological :: text directives with unclosed labels · markdown-it | 37.181 ms | 26.9 | 1.1 | 1.6 MB |
| pathological :: text directives with unclosed attributes · ours | 0.000 ms | 12542082.7 | 752525.0 | 0 KB |
| pathological :: text directives with unclosed attributes · markdown-it | 3.036 ms | 329.3 | 19.8 | 800 KB |
| pathological :: nested container directives · ours | 0.000 ms | 12574253.5 | 136657.0 | 0 KB |
| pathological :: nested container directives · markdown-it | 0.967 ms | 1033.9 | 11.2 | 268 KB |
| pathological :: table with many columns · ours | 0.000 ms | 12407261.7 | 744510.1 | 0 KB |
| pathological :: table with many columns · markdown-it | 15.355 ms | 65.1 | 3.9 | 6.8 MB |
| pathological :: NUL characters · ours | 0.000 ms | 12516839.3 | 250336.8 | 0 KB |
| pathological :: NUL characters · markdown-it | 0.591 ms | 1692.3 | 33.8 | 80 KB |

## Phase 1 (stub parser; competitor baselines) — Node 24.21.0 (V8) — 2026-10-20

| Benchmark | avg | ops/s | MB/s | heap/op |
|---|---:|---:|---:|---:|
| parse · corpus (24 files) :: ours | 0.001 ms | 1429100.8 | 1705050.2 | 2 KB |
| parse · corpus (24 files) :: markdown-it | 76.627 ms | 13.1 | 15.6 | 13.9 MB |
| parse · corpus (24 files) :: marked (lexer) | 69.477 ms | 14.4 | 17.2 | 42.5 MB |
| parse · large (1.19 MB) :: ours | 0.000 ms | 29827616.4 | 35588492.4 | 1 KB |
| parse · large (1.19 MB) :: markdown-it | 76.603 ms | 13.1 | 15.6 | 18.4 MB |
| parse · large (1.19 MB) :: marked (lexer) | 70.000 ms | 14.3 | 17.0 | 45.0 MB |
| render · corpus (24 files) :: ours (toHtml) | 0.001 ms | 1089393.6 | 1299747.9 | 12 KB |
| render · corpus (24 files) :: markdown-it | 4.363 ms | 229.2 | 273.5 | 5.9 MB |
| render · corpus (24 files) :: marked (parser) | 4.247 ms | 235.5 | 280.9 | 4.9 MB |
| render · large (1.19 MB) :: ours (toHtml) | 0.000 ms | 24884911.1 | 29691158.0 | 1 KB |
| render · large (1.19 MB) :: markdown-it | 4.536 ms | 220.4 | 263.0 | 5.9 MB |
| render · large (1.19 MB) :: marked (parser) | 4.335 ms | 230.7 | 275.2 | 4.9 MB |
| e2e · corpus (24 files) :: ours | 0.002 ms | 584968.5 | 697921.8 | 7 KB |
| e2e · corpus (24 files) :: markdown-it | 74.814 ms | 13.4 | 15.9 | 12.6 MB |
| e2e · corpus (24 files) :: marked | 75.943 ms | 13.2 | 15.7 | 47.4 MB |
| e2e · corpus (24 files) :: micromark | 1158.712 ms | 0.9 | 1.0 | 181.8 MB |
| e2e · large (1.19 MB) :: ours | 0.000 ms | 14381974.0 | 17159694.1 | 1 KB |
| e2e · large (1.19 MB) :: markdown-it | 85.105 ms | 11.8 | 14.0 | 20.9 MB |
| e2e · large (1.19 MB) :: marked | 76.321 ms | 13.1 | 15.6 | 19.3 MB |
| e2e · large (1.19 MB) :: micromark | 1857.410 ms | 0.5 | 0.6 | 191.3 MB |
| pathological :: nested strong emph · ours | 0.000 ms | 14415369.1 | 2018166.1 | 1 KB |
| pathological :: nested strong emph · markdown-it | 44.391 ms | 22.5 | 3.2 | 26.9 MB |
| pathological :: many emph closers, no openers · ours | 0.000 ms | 14263589.7 | 427907.7 | 1 KB |
| pathological :: many emph closers, no openers · markdown-it | 7.160 ms | 139.7 | 4.2 | 6.0 MB |
| pathological :: many emph openers, no closers · ours | 0.000 ms | 14512893.4 | 435386.8 | 1 KB |
| pathological :: many emph openers, no closers · markdown-it | 7.006 ms | 142.7 | 4.3 | 6.0 MB |
| pathological :: many * runs · ours | 0.000 ms | 14516329.7 | 145163.3 | 1 KB |
| pathological :: many * runs · markdown-it | 0.087 ms | 11464.3 | 114.6 | 176 KB |
| pathological :: many _ runs · ours | 0.000 ms | 14529001.9 | 145290.0 | 1 KB |
| pathological :: many _ runs · markdown-it | 0.087 ms | 11501.7 | 115.0 | 175 KB |
| pathological :: mismatched openers and closers · ours | 0.000 ms | 14514065.7 | 580562.6 | 1 KB |
| pathological :: mismatched openers and closers · markdown-it | 14.165 ms | 70.6 | 2.8 | 11.9 MB |
| pathological :: openers and closers multiple of 3 · ours | 0.000 ms | 14463143.6 | 433952.2 | 1 KB |
| pathological :: openers and closers multiple of 3 · markdown-it | 7.016 ms | 142.5 | 4.3 | 6.0 MB |
| pathological :: link openers and emph closers · ours | 0.000 ms | 14516386.7 | 580655.5 | 1 KB |
| pathological :: link openers and emph closers · markdown-it | 60.484 ms | 16.5 | 0.7 | 7.7 MB |
| pathological :: many link closers, no openers · ours | 0.000 ms | 14422419.2 | 288448.4 | 1 KB |
| pathological :: many link closers, no openers · markdown-it | 1.359 ms | 735.6 | 14.7 | 665 KB |
| pathological :: many link openers, no closers · ours | 0.000 ms | 14615744.1 | 292314.9 | 1 KB |
| pathological :: many link openers, no closers · markdown-it | 35.196 ms | 28.4 | 0.6 | 1.2 MB |
| pathological :: nested brackets · ours | 0.000 ms | 13994354.1 | 279901.1 | 1 KB |
| pathological :: nested brackets · markdown-it | 19.657 ms | 50.9 | 1.0 | 1.0 MB |
| pathological :: unclosed links A · ours | 0.000 ms | 14406137.7 | 864368.3 | 1 KB |
| pathological :: unclosed links A · markdown-it | 7.447 ms | 134.3 | 8.1 | 5.7 MB |
| pathological :: unclosed links B · ours | 0.000 ms | 14456327.0 | 722816.3 | 1 KB |
| pathological :: unclosed links B · markdown-it | 8.211 ms | 121.8 | 6.1 | 3.5 MB |
| pathological :: many < · ours | 0.000 ms | 14593125.0 | 145931.2 | 1 KB |
| pathological :: many < · markdown-it | 1.380 ms | 724.6 | 7.2 | 743 KB |
| pathological :: many <a · ours | 0.000 ms | 14436748.9 | 433102.5 | 1 KB |
| pathological :: many <a · markdown-it | 2.870 ms | 348.4 | 10.5 | 2.0 MB |
| pathological :: unclosed html comments · ours | 0.000 ms | 14457792.0 | 578311.7 | 1 KB |
| pathological :: unclosed html comments · markdown-it | 0.196 ms | 5110.1 | 204.4 | 2 KB |
| pathological :: nested block quotes · ours | 0.000 ms | 14492167.5 | 289872.3 | 1 KB |
| pathological :: nested block quotes · markdown-it | 0.118 ms | 8479.0 | 169.6 | 131 KB |
| pathological :: deeply nested lists · ours | 0.000 ms | 14530434.3 | 149663.5 | 1 KB |
| pathological :: deeply nested lists · markdown-it | 0.206 ms | 4852.7 | 50.0 | 141 KB |
| pathological :: backticks · ours | 0.000 ms | 14648164.6 | 148708.2 | 1 KB |
| pathological :: backticks · markdown-it | 0.132 ms | 7589.6 | 77.0 | 30 KB |
| pathological :: many backtick runs · ours | 0.000 ms | 14646412.0 | 585856.5 | 1 KB |
| pathological :: many backtick runs · markdown-it | 4.494 ms | 222.5 | 8.9 | 2.9 MB |
| pathological :: many references · ours | 0.000 ms | 14223648.0 | 1975536.7 | 1 KB |
| pathological :: many references · markdown-it | 29.783 ms | 33.6 | 4.7 | 26.2 MB |
| pathological :: many colons · ours | 0.000 ms | 14553034.5 | 145530.3 | 1 KB |
| pathological :: many colons · markdown-it | 0.970 ms | 1031.0 | 10.3 | 334 KB |
| pathological :: text directives with unclosed labels · ours | 0.000 ms | 14494562.9 | 579782.5 | 1 KB |
| pathological :: text directives with unclosed labels · markdown-it | 69.942 ms | 14.3 | 0.6 | 2.7 MB |
| pathological :: text directives with unclosed attributes · ours | 0.000 ms | 14503584.7 | 870215.1 | 1 KB |
| pathological :: text directives with unclosed attributes · markdown-it | 4.180 ms | 239.2 | 14.4 | 2.0 MB |
| pathological :: nested container directives · ours | 0.000 ms | 14654098.6 | 159260.7 | 1 KB |
| pathological :: nested container directives · markdown-it | 1.133 ms | 882.3 | 9.6 | 441 KB |
| pathological :: table with many columns · ours | 0.000 ms | 14478819.9 | 868816.1 | 1 KB |
| pathological :: table with many columns · markdown-it | 32.038 ms | 31.2 | 1.9 | 28.8 MB |
| pathological :: NUL characters · ours | 0.000 ms | 14555066.1 | 291101.3 | 1 KB |
| pathological :: NUL characters · markdown-it | 0.460 ms | 2171.7 | 43.4 | 685 KB |

## Phase 2 (block parser; inline stub) — Bun 1.4.3 (JavaScriptCore) — 2026-10-20

| Benchmark | avg | ops/s | MB/s | heap/op |
|---|---:|---:|---:|---:|
| parse · corpus (24 files) :: ours | 8.474 ms | 118.0 | 140.8 | 3.3 MB |
| parse · corpus (24 files) :: markdown-it | 57.603 ms | 17.4 | 20.7 | 21.0 MB |
| parse · corpus (24 files) :: marked (lexer) | 110.435 ms | 9.1 | 10.8 | 23.8 MB |
| parse · large (1.19 MB) :: ours | 10.382 ms | 96.3 | 114.9 | 3.5 MB |
| parse · large (1.19 MB) :: markdown-it | 62.363 ms | 16.0 | 19.1 | 20.8 MB |
| parse · large (1.19 MB) :: marked (lexer) | 111.688 ms | 9.0 | 10.7 | 23.7 MB |
| render · corpus (24 files) :: ours (toHtml) | 3.730 ms | 268.1 | 319.9 | 1.1 MB |
| render · corpus (24 files) :: markdown-it | 5.370 ms | 186.2 | 222.2 | 1.8 MB |
| render · corpus (24 files) :: marked (parser) | 5.181 ms | 193.0 | 230.3 | 1.9 MB |
| render · large (1.19 MB) :: ours (toHtml) | 3.774 ms | 264.9 | 316.1 | 1.1 MB |
| render · large (1.19 MB) :: markdown-it | 5.582 ms | 179.2 | 213.8 | 1.3 MB |
| render · large (1.19 MB) :: marked (parser) | 4.883 ms | 204.8 | 244.3 | 1.7 MB |
| e2e · corpus (24 files) :: ours | 12.687 ms | 78.8 | 94.0 | 4.1 MB |
| e2e · corpus (24 files) :: Bun.markdown (native) | 10.402 ms | 96.1 | 114.7 | 2.9 MB |
| e2e · corpus (24 files) :: markdown-it | 63.431 ms | 15.8 | 18.8 | 18.7 MB |
| e2e · corpus (24 files) :: marked | 113.364 ms | 8.8 | 10.5 | 23.8 MB |
| e2e · corpus (24 files) :: micromark | 792.397 ms | 1.3 | 1.5 | 47.1 MB |
| e2e · large (1.19 MB) :: ours | 14.671 ms | 68.2 | 81.3 | 5.6 MB |
| e2e · large (1.19 MB) :: Bun.markdown (native) | 10.313 ms | 97.0 | 115.7 | 3.0 MB |
| e2e · large (1.19 MB) :: markdown-it | 70.928 ms | 14.1 | 16.8 | 22.0 MB |
| e2e · large (1.19 MB) :: marked | 119.412 ms | 8.4 | 10.0 | 28.0 MB |
| e2e · large (1.19 MB) :: micromark | 1114.508 ms | 0.9 | 1.1 | 129.2 MB |
| pathological :: nested strong emph · ours | 0.173 ms | 5782.6 | 809.6 | 95 KB |
| pathological :: nested strong emph · markdown-it | 21.803 ms | 45.9 | 6.4 | 11.9 MB |
| pathological :: many emph closers, no openers · ours | 0.029 ms | 33920.3 | 1017.6 | 5 KB |
| pathological :: many emph closers, no openers · markdown-it | 3.908 ms | 255.9 | 7.7 | 1.9 MB |
| pathological :: many emph openers, no closers · ours | 0.030 ms | 33893.6 | 1016.8 | 5 KB |
| pathological :: many emph openers, no closers · markdown-it | 3.727 ms | 268.3 | 8.1 | 1.7 MB |
| pathological :: many * runs · ours | 0.021 ms | 47609.6 | 476.1 | 2 KB |
| pathological :: many * runs · markdown-it | 0.035 ms | 28701.2 | 287.0 | 10 KB |
| pathological :: many _ runs · ours | 0.021 ms | 48221.7 | 482.2 | 3 KB |
| pathological :: many _ runs · markdown-it | 0.032 ms | 30827.8 | 308.3 | 10 KB |
| pathological :: mismatched openers and closers · ours | 0.042 ms | 23911.2 | 956.4 | 7 KB |
| pathological :: mismatched openers and closers · markdown-it | 7.292 ms | 137.1 | 5.5 | 3.7 MB |
| pathological :: openers and closers multiple of 3 · ours | 0.034 ms | 29718.3 | 891.7 | 7 KB |
| pathological :: openers and closers multiple of 3 · markdown-it | 3.930 ms | 254.5 | 7.6 | 1.8 MB |
| pathological :: link openers and emph closers · ours | 0.040 ms | 25120.5 | 1004.8 | 5 KB |
| pathological :: link openers and emph closers · markdown-it | 31.910 ms | 31.3 | 1.3 | 6.2 MB |
| pathological :: many link closers, no openers · ours | 0.018 ms | 56704.3 | 1134.1 | 6 KB |
| pathological :: many link closers, no openers · markdown-it | 0.961 ms | 1040.8 | 20.8 | 430 KB |
| pathological :: many link openers, no closers · ours | 0.019 ms | 51823.7 | 1036.5 | 5 KB |
| pathological :: many link openers, no closers · markdown-it | 18.876 ms | 53.0 | 1.1 | 675 KB |
| pathological :: nested brackets · ours | 0.019 ms | 51403.2 | 1028.1 | 8 KB |
| pathological :: nested brackets · markdown-it | 11.235 ms | 89.0 | 1.8 | 651 KB |
| pathological :: unclosed links A · ours | 0.187 ms | 5356.5 | 321.4 | 92 KB |
| pathological :: unclosed links A · markdown-it | 5.173 ms | 193.3 | 11.6 | 3.3 MB |
| pathological :: unclosed links B · ours | 0.048 ms | 20809.9 | 1040.5 | 6 KB |
| pathological :: unclosed links B · markdown-it | 5.174 ms | 193.3 | 9.7 | 2.6 MB |
| pathological :: many < · ours | 0.039 ms | 25779.4 | 257.8 | 5 KB |
| pathological :: many < · markdown-it | 1.166 ms | 857.3 | 8.6 | 508 KB |
| pathological :: many <a · ours | 0.191 ms | 5235.9 | 157.1 | 62 KB |
| pathological :: many <a · markdown-it | 1.908 ms | 524.1 | 15.7 | 946 KB |
| pathological :: unclosed html comments · ours | 0.359 ms | 2784.5 | 111.4 | 42 KB |
| pathological :: unclosed html comments · markdown-it | 0.047 ms | 21118.5 | 844.7 | 2 KB |
| pathological :: nested block quotes · ours | 1.427 ms | 700.9 | 14.0 | 557 KB |
| pathological :: nested block quotes · markdown-it | 0.055 ms | 18113.8 | 362.3 | 21 KB |
| pathological :: deeply nested lists · ours | 0.167 ms | 5997.7 | 61.8 | 56 KB |
| pathological :: deeply nested lists · markdown-it | 0.112 ms | 8942.8 | 92.1 | 40 KB |
| pathological :: backticks · ours | 0.009 ms | 106252.7 | 1078.7 | 4 KB |
| pathological :: backticks · markdown-it | 0.053 ms | 18869.2 | 191.6 | 7 KB |
| pathological :: many backtick runs · ours | 0.033 ms | 30493.3 | 1219.7 | 6 KB |
| pathological :: many backtick runs · markdown-it | 2.003 ms | 499.2 | 20.0 | 865 KB |
| pathological :: many references · ours | 4.312 ms | 231.9 | 32.2 | 2.7 MB |
| pathological :: many references · markdown-it | 16.979 ms | 58.9 | 8.2 | 8.4 MB |
| pathological :: many colons · ours | 0.014 ms | 70758.5 | 707.6 | 5 KB |
| pathological :: many colons · markdown-it | 0.803 ms | 1244.9 | 12.4 | 309 KB |
| pathological :: text directives with unclosed labels · ours | 0.048 ms | 20778.1 | 831.1 | 5 KB |
| pathological :: text directives with unclosed labels · markdown-it | 37.409 ms | 26.7 | 1.1 | 1.4 MB |
| pathological :: text directives with unclosed attributes · ours | 0.066 ms | 15248.1 | 914.9 | 40 KB |
| pathological :: text directives with unclosed attributes · markdown-it | 2.905 ms | 344.3 | 20.7 | 1.4 MB |
| pathological :: nested container directives · ours | 0.051 ms | 19602.9 | 213.0 | 24 KB |
| pathological :: nested container directives · markdown-it | 0.936 ms | 1067.8 | 11.6 | 411 KB |
| pathological :: table with many columns · ours | 0.062 ms | 16123.6 | 967.5 | 38 KB |
| pathological :: table with many columns · markdown-it | 14.833 ms | 67.4 | 4.0 | 9.0 MB |
| pathological :: NUL characters · ours | 0.211 ms | 4748.3 | 95.0 | 62 KB |
| pathological :: NUL characters · markdown-it | 0.604 ms | 1654.4 | 33.1 | 81 KB |

## Phase 2 (block parser; inline stub) — Node 24.21.0 (V8) — 2026-10-20

| Benchmark | avg | ops/s | MB/s | heap/op |
|---|---:|---:|---:|---:|
| parse · corpus (24 files) :: ours | 11.240 ms | 89.0 | 106.1 | 18.9 MB |
| parse · corpus (24 files) :: markdown-it | 73.126 ms | 13.7 | 16.3 | 12.0 MB |
| parse · corpus (24 files) :: marked (lexer) | 69.503 ms | 14.4 | 17.2 | 42.6 MB |
| parse · large (1.19 MB) :: ours | 12.065 ms | 82.9 | 98.9 | 18.6 MB |
| parse · large (1.19 MB) :: markdown-it | 78.488 ms | 12.7 | 15.2 | 16.9 MB |
| parse · large (1.19 MB) :: marked (lexer) | 69.635 ms | 14.4 | 17.1 | 45.1 MB |
| render · corpus (24 files) :: ours (toHtml) | 4.109 ms | 243.4 | 290.4 | 4.6 MB |
| render · corpus (24 files) :: markdown-it | 4.550 ms | 219.8 | 262.2 | 5.8 MB |
| render · corpus (24 files) :: marked (parser) | 4.211 ms | 237.5 | 283.3 | 4.9 MB |
| render · large (1.19 MB) :: ours (toHtml) | 4.303 ms | 232.4 | 277.3 | 4.6 MB |
| render · large (1.19 MB) :: markdown-it | 4.473 ms | 223.6 | 266.7 | 5.9 MB |
| render · large (1.19 MB) :: marked (parser) | 4.235 ms | 236.1 | 281.7 | 4.9 MB |
| e2e · corpus (24 files) :: ours | 13.947 ms | 71.7 | 85.5 | 23.8 MB |
| e2e · corpus (24 files) :: markdown-it | 77.645 ms | 12.9 | 15.4 | 10.1 MB |
| e2e · corpus (24 files) :: marked | 75.700 ms | 13.2 | 15.8 | 47.4 MB |
| e2e · corpus (24 files) :: micromark | 1166.188 ms | 0.9 | 1.0 | 182.6 MB |
| e2e · large (1.19 MB) :: ours | 16.842 ms | 59.4 | 70.8 | 22.0 MB |
| e2e · large (1.19 MB) :: markdown-it | 86.500 ms | 11.6 | 13.8 | 19.6 MB |
| e2e · large (1.19 MB) :: marked | 76.091 ms | 13.1 | 15.7 | 19.3 MB |
| e2e · large (1.19 MB) :: micromark | 1851.678 ms | 0.5 | 0.6 | 208.6 MB |
| pathological :: nested strong emph · ours | 0.276 ms | 3620.2 | 506.8 | 6 KB |
| pathological :: nested strong emph · markdown-it | 45.094 ms | 22.2 | 3.1 | 23.5 MB |
| pathological :: many emph closers, no openers · ours | 0.059 ms | 16958.5 | 508.8 | 5 KB |
| pathological :: many emph closers, no openers · markdown-it | 6.916 ms | 144.6 | 4.3 | 6.0 MB |
| pathological :: many emph openers, no closers · ours | 0.059 ms | 17029.0 | 510.9 | 5 KB |
| pathological :: many emph openers, no closers · markdown-it | 6.877 ms | 145.4 | 4.4 | 6.0 MB |
| pathological :: many * runs · ours | 0.048 ms | 20962.4 | 209.6 | 4 KB |
| pathological :: many * runs · markdown-it | 0.087 ms | 11490.2 | 114.9 | 176 KB |
| pathological :: many _ runs · ours | 0.048 ms | 21047.3 | 210.5 | 4 KB |
| pathological :: many _ runs · markdown-it | 0.087 ms | 11514.1 | 115.1 | 175 KB |
| pathological :: mismatched openers and closers · ours | 0.079 ms | 12715.8 | 508.6 | 5 KB |
| pathological :: mismatched openers and closers · markdown-it | 14.108 ms | 70.9 | 2.8 | 11.9 MB |
| pathological :: openers and closers multiple of 3 · ours | 0.059 ms | 16982.2 | 509.5 | 5 KB |
| pathological :: openers and closers multiple of 3 · markdown-it | 6.794 ms | 147.2 | 4.4 | 6.0 MB |
| pathological :: link openers and emph closers · ours | 0.079 ms | 12704.8 | 508.2 | 5 KB |
| pathological :: link openers and emph closers · markdown-it | 60.493 ms | 16.5 | 0.7 | 7.7 MB |
| pathological :: many link closers, no openers · ours | 0.039 ms | 25366.3 | 507.3 | 5 KB |
| pathological :: many link closers, no openers · markdown-it | 1.354 ms | 738.4 | 14.8 | 664 KB |
| pathological :: many link openers, no closers · ours | 0.040 ms | 25191.5 | 503.8 | 5 KB |
| pathological :: many link openers, no closers · markdown-it | 35.671 ms | 28.0 | 0.6 | 1.2 MB |
| pathological :: nested brackets · ours | 0.039 ms | 25342.6 | 506.9 | 5 KB |
| pathological :: nested brackets · markdown-it | 19.872 ms | 50.3 | 1.0 | 1.0 MB |
| pathological :: unclosed links A · ours | 0.239 ms | 4188.6 | 251.3 | 885 KB |
| pathological :: unclosed links A · markdown-it | 7.797 ms | 128.2 | 7.7 | 5.7 MB |
| pathological :: unclosed links B · ours | 0.100 ms | 10038.0 | 501.9 | 5 KB |
| pathological :: unclosed links B · markdown-it | 8.023 ms | 124.6 | 6.2 | 3.0 MB |
| pathological :: many < · ours | 0.050 ms | 20118.5 | 201.2 | 7 KB |
| pathological :: many < · markdown-it | 1.474 ms | 678.6 | 6.8 | 746 KB |
| pathological :: many <a · ours | 0.186 ms | 5377.5 | 161.3 | 885 KB |
| pathological :: many <a · markdown-it | 3.081 ms | 324.5 | 9.7 | 2.0 MB |
| pathological :: unclosed html comments · ours | 0.575 ms | 1738.1 | 69.5 | 47 KB |
| pathological :: unclosed html comments · markdown-it | 0.200 ms | 4990.8 | 199.6 | 2 KB |
| pathological :: nested block quotes · ours | 1.596 ms | 626.4 | 12.5 | 11.2 MB |
| pathological :: nested block quotes · markdown-it | 0.117 ms | 8530.1 | 170.6 | 134 KB |
| pathological :: deeply nested lists · ours | 0.231 ms | 4330.9 | 44.6 | 353 KB |
| pathological :: deeply nested lists · markdown-it | 0.203 ms | 4920.7 | 50.7 | 141 KB |
| pathological :: backticks · ours | 0.020 ms | 49008.0 | 497.5 | 5 KB |
| pathological :: backticks · markdown-it | 0.114 ms | 8744.6 | 88.8 | 30 KB |
| pathological :: many backtick runs · ours | 0.078 ms | 12828.1 | 513.1 | 5 KB |
| pathological :: many backtick runs · markdown-it | 4.456 ms | 224.4 | 9.0 | 2.9 MB |
| pathological :: many references · ours | 5.962 ms | 167.7 | 23.3 | 6.1 MB |
| pathological :: many references · markdown-it | 30.198 ms | 33.1 | 4.6 | 26.4 MB |
| pathological :: many colons · ours | 0.020 ms | 49620.2 | 496.2 | 5 KB |
| pathological :: many colons · markdown-it | 1.076 ms | 929.1 | 9.3 | 334 KB |
| pathological :: text directives with unclosed labels · ours | 0.078 ms | 12833.2 | 513.3 | 5 KB |
| pathological :: text directives with unclosed labels · markdown-it | 70.370 ms | 14.2 | 0.6 | 2.7 MB |
| pathological :: text directives with unclosed attributes · ours | 0.117 ms | 8573.3 | 514.4 | 5 KB |
| pathological :: text directives with unclosed attributes · markdown-it | 4.535 ms | 220.5 | 13.2 | 2.0 MB |
| pathological :: nested container directives · ours | 0.067 ms | 14989.2 | 162.9 | 88 KB |
| pathological :: nested container directives · markdown-it | 1.261 ms | 792.8 | 8.6 | 441 KB |
| pathological :: table with many columns · ours | 0.122 ms | 8215.3 | 493.0 | 66 KB |
| pathological :: table with many columns · markdown-it | 31.702 ms | 31.5 | 1.9 | 28.6 MB |
| pathological :: NUL characters · ours | 0.361 ms | 2769.0 | 55.4 | 688 KB |
| pathological :: NUL characters · markdown-it | 0.453 ms | 2209.9 | 44.2 | 685 KB |
