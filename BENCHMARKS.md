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

## Phase 3 (CommonMark inlines) — Bun 1.4.3 (JavaScriptCore) — 2026-10-20

| Benchmark | avg | ops/s | MB/s | heap/op |
|---|---:|---:|---:|---:|
| parse · corpus (24 files) :: ours | 13.058 ms | 76.6 | 91.4 | 5.0 MB |
| parse · corpus (24 files) :: markdown-it | 60.423 ms | 16.6 | 19.7 | 21.4 MB |
| parse · corpus (24 files) :: marked (lexer) | 111.724 ms | 9.0 | 10.7 | 24.0 MB |
| parse · large (1.19 MB) :: ours | 14.856 ms | 67.3 | 80.3 | 4.5 MB |
| parse · large (1.19 MB) :: markdown-it | 63.965 ms | 15.6 | 18.7 | 21.5 MB |
| parse · large (1.19 MB) :: marked (lexer) | 112.685 ms | 8.9 | 10.6 | 20.4 MB |
| render · corpus (24 files) :: ours (toHtml) | 4.954 ms | 201.9 | 240.8 | 1.6 MB |
| render · corpus (24 files) :: ours (direct walker baseline) | 5.644 ms | 177.2 | 211.4 | 2.3 MB |
| render · corpus (24 files) :: markdown-it | 5.265 ms | 189.9 | 226.6 | 1.6 MB |
| render · corpus (24 files) :: marked (parser) | 4.724 ms | 211.7 | 252.6 | 1.6 MB |
| render · large (1.19 MB) :: ours (toHtml) | 4.741 ms | 210.9 | 251.6 | 1.5 MB |
| render · large (1.19 MB) :: ours (direct walker baseline) | 5.455 ms | 183.3 | 218.7 | 2.2 MB |
| render · large (1.19 MB) :: markdown-it | 6.385 ms | 156.6 | 186.9 | 2.2 MB |
| render · large (1.19 MB) :: marked (parser) | 4.843 ms | 206.5 | 246.3 | 1.7 MB |
| e2e · corpus (24 files) :: ours | 18.991 ms | 52.7 | 62.8 | 5.9 MB |
| e2e · corpus (24 files) :: Bun.markdown (native) | 10.509 ms | 95.2 | 113.5 | 3.0 MB |
| e2e · corpus (24 files) :: markdown-it | 65.902 ms | 15.2 | 18.1 | 15.8 MB |
| e2e · corpus (24 files) :: marked | 114.899 ms | 8.7 | 10.4 | 22.4 MB |
| e2e · corpus (24 files) :: micromark | 808.801 ms | 1.2 | 1.5 | 58.1 MB |
| e2e · large (1.19 MB) :: ours | 21.271 ms | 47.0 | 56.1 | 7.8 MB |
| e2e · large (1.19 MB) :: Bun.markdown (native) | 10.379 ms | 96.3 | 115.0 | 3.0 MB |
| e2e · large (1.19 MB) :: markdown-it | 73.310 ms | 13.6 | 16.3 | 23.5 MB |
| e2e · large (1.19 MB) :: marked | 121.422 ms | 8.2 | 9.8 | 27.3 MB |
| e2e · large (1.19 MB) :: micromark | 1123.991 ms | 0.9 | 1.1 | 127.2 MB |
| pathological :: nested strong emph · ours | 13.123 ms | 76.2 | 10.7 | 10.6 MB |
| pathological :: nested strong emph · markdown-it | 21.177 ms | 47.2 | 6.6 | 11.5 MB |
| pathological :: many emph closers, no openers · ours | 2.213 ms | 452.0 | 13.6 | 2.0 MB |
| pathological :: many emph closers, no openers · markdown-it | 3.763 ms | 265.8 | 8.0 | 1.6 MB |
| pathological :: many emph openers, no closers · ours | 2.054 ms | 486.8 | 14.6 | 1.7 MB |
| pathological :: many emph openers, no closers · markdown-it | 3.569 ms | 280.2 | 8.4 | 1.5 MB |
| pathological :: many * runs · ours | 0.022 ms | 46309.6 | 463.1 | 7 KB |
| pathological :: many * runs · markdown-it | 0.030 ms | 33721.0 | 337.2 | 9 KB |
| pathological :: many _ runs · ours | 0.022 ms | 46267.3 | 462.7 | 7 KB |
| pathological :: many _ runs · markdown-it | 0.032 ms | 31212.6 | 312.1 | 8 KB |
| pathological :: mismatched openers and closers · ours | 4.403 ms | 227.1 | 9.1 | 4.2 MB |
| pathological :: mismatched openers and closers · markdown-it | 7.129 ms | 140.3 | 5.6 | 3.4 MB |
| pathological :: openers and closers multiple of 3 · ours | 2.205 ms | 453.5 | 13.6 | 2.0 MB |
| pathological :: openers and closers multiple of 3 · markdown-it | 3.787 ms | 264.1 | 7.9 | 1.5 MB |
| pathological :: link openers and emph closers · ours | 3.627 ms | 275.7 | 11.0 | 3.2 MB |
| pathological :: link openers and emph closers · markdown-it | 31.714 ms | 31.5 | 1.3 | 5.9 MB |
| pathological :: many link closers, no openers · ours | 0.078 ms | 12782.3 | 255.6 | 7 KB |
| pathological :: many link closers, no openers · markdown-it | 0.964 ms | 1037.8 | 20.8 | 425 KB |
| pathological :: many link openers, no closers · ours | 1.954 ms | 511.8 | 10.2 | 1.6 MB |
| pathological :: many link openers, no closers · markdown-it | 18.754 ms | 53.3 | 1.1 | 585 KB |
| pathological :: nested brackets · ours | 1.295 ms | 772.2 | 15.4 | 1.1 MB |
| pathological :: nested brackets · markdown-it | 11.137 ms | 89.8 | 1.8 | 577 KB |
| pathological :: unclosed links A · ours | 2.669 ms | 374.7 | 22.5 | 1.9 MB |
| pathological :: unclosed links A · markdown-it | 5.076 ms | 197.0 | 11.8 | 3.1 MB |
| pathological :: unclosed links B · ours | 4.085 ms | 244.8 | 12.2 | 2.4 MB |
| pathological :: unclosed links B · markdown-it | 5.141 ms | 194.5 | 9.7 | 2.5 MB |
| pathological :: many < · ours | 0.289 ms | 3465.9 | 34.7 | 98 KB |
| pathological :: many < · markdown-it | 1.188 ms | 841.8 | 8.4 | 506 KB |
| pathological :: many <a · ours | 0.596 ms | 1677.6 | 50.3 | 194 KB |
| pathological :: many <a · markdown-it | 2.065 ms | 484.2 | 14.5 | 1.0 MB |
| pathological :: unclosed html comments · ours | 0.387 ms | 2584.7 | 103.4 | 47 KB |
| pathological :: unclosed html comments · markdown-it | 0.040 ms | 25080.4 | 1003.2 | 2 KB |
| pathological :: nested block quotes · ours | 1.578 ms | 633.8 | 12.7 | 639 KB |
| pathological :: nested block quotes · markdown-it | 0.053 ms | 18964.3 | 379.3 | 19 KB |
| pathological :: deeply nested lists · ours | 0.173 ms | 5789.5 | 59.6 | 60 KB |
| pathological :: deeply nested lists · markdown-it | 0.110 ms | 9104.2 | 93.8 | 40 KB |
| pathological :: backticks · ours | 0.027 ms | 37616.1 | 381.9 | 9 KB |
| pathological :: backticks · markdown-it | 0.051 ms | 19468.8 | 197.6 | 8 KB |
| pathological :: many backtick runs · ours | 0.189 ms | 5279.9 | 211.2 | 7 KB |
| pathological :: many backtick runs · markdown-it | 1.968 ms | 508.2 | 20.3 | 813 KB |
| pathological :: many references · ours | 7.942 ms | 125.9 | 17.5 | 5.8 MB |
| pathological :: many references · markdown-it | 16.920 ms | 59.1 | 8.2 | 7.8 MB |
| pathological :: many colons · ours | 0.025 ms | 39710.1 | 397.1 | 8 KB |
| pathological :: many colons · markdown-it | 0.807 ms | 1239.2 | 12.4 | 302 KB |
| pathological :: text directives with unclosed labels · ours | 1.973 ms | 506.9 | 20.3 | 1.6 MB |
| pathological :: text directives with unclosed labels · markdown-it | 37.254 ms | 26.8 | 1.1 | 1.0 MB |
| pathological :: text directives with unclosed attributes · ours | 0.143 ms | 6980.2 | 418.8 | 6 KB |
| pathological :: text directives with unclosed attributes · markdown-it | 2.916 ms | 343.0 | 20.6 | 1.3 MB |
| pathological :: nested container directives · ours | 0.074 ms | 13482.8 | 146.5 | 28 KB |
| pathological :: nested container directives · markdown-it | 0.944 ms | 1059.5 | 11.5 | 407 KB |
| pathological :: table with many columns · ours | 0.171 ms | 5850.8 | 351.1 | 7 KB |
| pathological :: table with many columns · markdown-it | 14.593 ms | 68.5 | 4.1 | 7.6 MB |
| pathological :: NUL characters · ours | 0.231 ms | 4328.2 | 86.6 | 47 KB |
| pathological :: NUL characters · markdown-it | 0.616 ms | 1623.0 | 32.5 | 81 KB |

## Phase 3 (CommonMark inlines) — Node 24.21.0 (V8) — 2026-10-20

| Benchmark | avg | ops/s | MB/s | heap/op |
|---|---:|---:|---:|---:|
| parse · corpus (24 files) :: ours | 24.540 ms | 40.7 | 48.6 | 18.7 MB |
| parse · corpus (24 files) :: markdown-it | 71.330 ms | 14.0 | 16.7 | 11.8 MB |
| parse · corpus (24 files) :: marked (lexer) | 69.809 ms | 14.3 | 17.1 | 42.5 MB |
| parse · large (1.19 MB) :: ours | 23.534 ms | 42.5 | 50.7 | 22.0 MB |
| parse · large (1.19 MB) :: markdown-it | 77.261 ms | 12.9 | 15.4 | 17.2 MB |
| parse · large (1.19 MB) :: marked (lexer) | 70.438 ms | 14.2 | 16.9 | 45.1 MB |
| render · corpus (24 files) :: ours (toHtml) | 6.381 ms | 156.7 | 187.0 | 7.2 MB |
| render · corpus (24 files) :: ours (direct walker baseline) | 7.879 ms | 126.9 | 151.4 | 5.1 MB |
| render · corpus (24 files) :: markdown-it | 4.369 ms | 228.9 | 273.1 | 5.9 MB |
| render · corpus (24 files) :: marked (parser) | 4.120 ms | 242.7 | 289.6 | 4.9 MB |
| render · large (1.19 MB) :: ours (toHtml) | 6.694 ms | 149.4 | 178.2 | 7.1 MB |
| render · large (1.19 MB) :: ours (direct walker baseline) | 7.616 ms | 131.3 | 156.7 | 5.2 MB |
| render · large (1.19 MB) :: markdown-it | 4.591 ms | 217.8 | 259.9 | 5.9 MB |
| render · large (1.19 MB) :: marked (parser) | 4.160 ms | 240.4 | 286.8 | 4.9 MB |
| e2e · corpus (24 files) :: ours | 27.388 ms | 36.5 | 43.6 | 29.4 MB |
| e2e · corpus (24 files) :: markdown-it | 75.212 ms | 13.3 | 15.9 | 10.7 MB |
| e2e · corpus (24 files) :: marked | 75.397 ms | 13.3 | 15.8 | 47.4 MB |
| e2e · corpus (24 files) :: micromark | 1191.813 ms | 0.8 | 1.0 | 183.5 MB |
| e2e · large (1.19 MB) :: ours | 31.136 ms | 32.1 | 38.3 | 28.9 MB |
| e2e · large (1.19 MB) :: markdown-it | 85.902 ms | 11.6 | 13.9 | 19.5 MB |
| e2e · large (1.19 MB) :: marked | 77.917 ms | 12.8 | 15.3 | 19.3 MB |
| e2e · large (1.19 MB) :: micromark | 1908.047 ms | 0.5 | 0.6 | 201.6 MB |
| pathological :: nested strong emph · ours | 25.410 ms | 39.4 | 5.5 | 50.4 MB |
| pathological :: nested strong emph · markdown-it | 46.303 ms | 21.6 | 3.0 | 33.4 MB |
| pathological :: many emph closers, no openers · ours | 2.634 ms | 379.7 | 11.4 | 7.6 MB |
| pathological :: many emph closers, no openers · markdown-it | 7.946 ms | 125.8 | 3.8 | 6.0 MB |
| pathological :: many emph openers, no closers · ours | 2.540 ms | 393.7 | 11.8 | 7.6 MB |
| pathological :: many emph openers, no closers · markdown-it | 7.745 ms | 129.1 | 3.9 | 6.0 MB |
| pathological :: many * runs · ours | 0.051 ms | 19466.2 | 194.7 | 5 KB |
| pathological :: many * runs · markdown-it | 0.090 ms | 11125.5 | 111.3 | 175 KB |
| pathological :: many _ runs · ours | 0.048 ms | 20637.5 | 206.4 | 5 KB |
| pathological :: many _ runs · markdown-it | 0.088 ms | 11405.1 | 114.1 | 176 KB |
| pathological :: mismatched openers and closers · ours | 7.266 ms | 137.6 | 5.5 | 16.0 MB |
| pathological :: mismatched openers and closers · markdown-it | 15.773 ms | 63.4 | 2.5 | 11.9 MB |
| pathological :: openers and closers multiple of 3 · ours | 2.603 ms | 384.2 | 11.5 | 7.6 MB |
| pathological :: openers and closers multiple of 3 · markdown-it | 7.714 ms | 129.6 | 3.9 | 6.0 MB |
| pathological :: link openers and emph closers · ours | 4.275 ms | 233.9 | 9.4 | 11.7 MB |
| pathological :: link openers and emph closers · markdown-it | 63.690 ms | 15.7 | 0.6 | 7.7 MB |
| pathological :: many link closers, no openers · ours | 0.236 ms | 4242.1 | 84.8 | 8 KB |
| pathological :: many link closers, no openers · markdown-it | 1.863 ms | 536.7 | 10.7 | 664 KB |
| pathological :: many link openers, no closers · ours | 1.908 ms | 524.2 | 10.5 | 6.8 MB |
| pathological :: many link openers, no closers · markdown-it | 35.252 ms | 28.4 | 0.6 | 1.2 MB |
| pathological :: nested brackets · ours | 1.045 ms | 956.6 | 19.1 | 4.0 MB |
| pathological :: nested brackets · markdown-it | 20.756 ms | 48.2 | 1.0 | 1.0 MB |
| pathological :: unclosed links A · ours | 4.992 ms | 200.3 | 12.0 | 8.4 MB |
| pathological :: unclosed links A · markdown-it | 9.556 ms | 104.6 | 6.3 | 5.7 MB |
| pathological :: unclosed links B · ours | 7.779 ms | 128.6 | 6.4 | 7.6 MB |
| pathological :: unclosed links B · markdown-it | 9.225 ms | 108.4 | 5.4 | 3.5 MB |
| pathological :: many < · ours | 0.358 ms | 2795.6 | 28.0 | 328 KB |
| pathological :: many < · markdown-it | 1.960 ms | 510.3 | 5.1 | 742 KB |
| pathological :: many <a · ours | 1.062 ms | 941.4 | 28.2 | 887 KB |
| pathological :: many <a · markdown-it | 3.550 ms | 281.7 | 8.5 | 2.0 MB |
| pathological :: unclosed html comments · ours | 0.556 ms | 1799.6 | 72.0 | 52 KB |
| pathological :: unclosed html comments · markdown-it | 0.195 ms | 5115.8 | 204.6 | 3 KB |
| pathological :: nested block quotes · ours | 1.638 ms | 610.3 | 12.2 | 11.2 MB |
| pathological :: nested block quotes · markdown-it | 0.120 ms | 8349.4 | 167.0 | 133 KB |
| pathological :: deeply nested lists · ours | 0.244 ms | 4097.4 | 42.2 | 345 KB |
| pathological :: deeply nested lists · markdown-it | 0.215 ms | 4654.9 | 47.9 | 147 KB |
| pathological :: backticks · ours | 0.106 ms | 9455.5 | 96.0 | 11 KB |
| pathological :: backticks · markdown-it | 0.163 ms | 6117.9 | 62.1 | 30 KB |
| pathological :: many backtick runs · ours | 0.721 ms | 1386.1 | 55.4 | 8 KB |
| pathological :: many backtick runs · markdown-it | 4.774 ms | 209.5 | 8.4 | 2.9 MB |
| pathological :: many references · ours | 12.845 ms | 77.9 | 10.8 | 21.7 MB |
| pathological :: many references · markdown-it | 30.052 ms | 33.3 | 4.6 | 26.4 MB |
| pathological :: many colons · ours | 0.096 ms | 10445.0 | 104.5 | 8 KB |
| pathological :: many colons · markdown-it | 1.573 ms | 635.7 | 6.4 | 337 KB |
| pathological :: text directives with unclosed labels · ours | 2.190 ms | 456.7 | 18.3 | 7.1 MB |
| pathological :: text directives with unclosed labels · markdown-it | 74.772 ms | 13.4 | 0.5 | 2.7 MB |
| pathological :: text directives with unclosed attributes · ours | 0.565 ms | 1769.3 | 106.2 | 7 KB |
| pathological :: text directives with unclosed attributes · markdown-it | 6.717 ms | 148.9 | 8.9 | 2.0 MB |
| pathological :: nested container directives · ours | 0.155 ms | 6468.1 | 70.3 | 119 KB |
| pathological :: nested container directives · markdown-it | 1.862 ms | 537.1 | 5.8 | 443 KB |
| pathological :: table with many columns · ours | 0.582 ms | 1719.1 | 103.2 | 8 KB |
| pathological :: table with many columns · markdown-it | 34.102 ms | 29.3 | 1.8 | 28.6 MB |
| pathological :: NUL characters · ours | 0.521 ms | 1921.2 | 38.4 | 699 KB |
| pathological :: NUL characters · markdown-it | 0.553 ms | 1807.1 | 36.1 | 685 KB |

## Phase 4 (GFM) — Bun 1.4.3 (JavaScriptCore) — 2026-10-20

| Benchmark | avg | ops/s | MB/s | heap/op |
|---|---:|---:|---:|---:|
| parse · corpus (24 files) :: ours | 15.629 ms | 64.0 | 76.3 | 6.3 MB |
| parse · corpus (24 files) :: markdown-it | 57.737 ms | 17.3 | 20.7 | 19.2 MB |
| parse · corpus (24 files) :: marked (lexer) | 111.754 ms | 8.9 | 10.7 | 22.4 MB |
| parse · large (1.19 MB) :: ours | 17.294 ms | 57.8 | 69.0 | 5.5 MB |
| parse · large (1.19 MB) :: markdown-it | 61.855 ms | 16.2 | 19.3 | 20.2 MB |
| parse · large (1.19 MB) :: marked (lexer) | 112.421 ms | 8.9 | 10.6 | 20.9 MB |
| render · corpus (24 files) :: ours (toHtml) | 5.208 ms | 192.0 | 229.1 | 1.6 MB |
| render · corpus (24 files) :: ours (direct walker baseline) | 5.732 ms | 174.5 | 208.2 | 2.3 MB |
| render · corpus (24 files) :: markdown-it | 5.311 ms | 188.3 | 224.7 | 1.7 MB |
| render · corpus (24 files) :: marked (parser) | 4.759 ms | 210.1 | 250.7 | 1.7 MB |
| render · large (1.19 MB) :: ours (toHtml) | 5.050 ms | 198.0 | 236.3 | 1.5 MB |
| render · large (1.19 MB) :: ours (direct walker baseline) | 5.653 ms | 176.9 | 211.0 | 2.4 MB |
| render · large (1.19 MB) :: markdown-it | 5.385 ms | 185.7 | 221.6 | 1.8 MB |
| render · large (1.19 MB) :: marked (parser) | 4.841 ms | 206.6 | 246.4 | 1.7 MB |
| e2e · corpus (24 files) :: ours | 21.302 ms | 46.9 | 56.0 | 6.3 MB |
| e2e · corpus (24 files) :: Bun.markdown (native) | 10.598 ms | 94.4 | 112.6 | 3.0 MB |
| e2e · corpus (24 files) :: markdown-it | 63.692 ms | 15.7 | 18.7 | 17.6 MB |
| e2e · corpus (24 files) :: marked | 114.562 ms | 8.7 | 10.4 | 25.1 MB |
| e2e · corpus (24 files) :: micromark | 785.887 ms | 1.3 | 1.5 | 53.6 MB |
| e2e · large (1.19 MB) :: ours | 24.404 ms | 41.0 | 48.9 | 10.0 MB |
| e2e · large (1.19 MB) :: Bun.markdown (native) | 10.469 ms | 95.5 | 114.0 | 3.0 MB |
| e2e · large (1.19 MB) :: markdown-it | 70.725 ms | 14.1 | 16.9 | 23.1 MB |
| e2e · large (1.19 MB) :: marked | 119.089 ms | 8.4 | 10.0 | 28.2 MB |
| e2e · large (1.19 MB) :: micromark | 1086.335 ms | 0.9 | 1.1 | 117.9 MB |
| pathological :: nested strong emph · ours | 13.633 ms | 73.4 | 10.3 | 11.8 MB |
| pathological :: nested strong emph · markdown-it | 22.168 ms | 45.1 | 6.3 | 10.5 MB |
| pathological :: many emph closers, no openers · ours | 2.135 ms | 468.3 | 14.0 | 1.8 MB |
| pathological :: many emph closers, no openers · markdown-it | 3.890 ms | 257.1 | 7.7 | 1.7 MB |
| pathological :: many emph openers, no closers · ours | 2.058 ms | 486.0 | 14.6 | 1.7 MB |
| pathological :: many emph openers, no closers · markdown-it | 3.612 ms | 276.8 | 8.3 | 1.6 MB |
| pathological :: many * runs · ours | 0.020 ms | 50672.1 | 506.7 | 7 KB |
| pathological :: many * runs · markdown-it | 0.032 ms | 30795.1 | 308.0 | 11 KB |
| pathological :: many _ runs · ours | 0.020 ms | 49618.1 | 496.2 | 8 KB |
| pathological :: many _ runs · markdown-it | 0.035 ms | 28710.7 | 287.1 | 13 KB |
| pathological :: mismatched openers and closers · ours | 4.355 ms | 229.6 | 9.2 | 4.2 MB |
| pathological :: mismatched openers and closers · markdown-it | 7.159 ms | 139.7 | 5.6 | 3.3 MB |
| pathological :: openers and closers multiple of 3 · ours | 2.239 ms | 446.6 | 13.4 | 2.0 MB |
| pathological :: openers and closers multiple of 3 · markdown-it | 3.896 ms | 256.7 | 7.7 | 1.6 MB |
| pathological :: link openers and emph closers · ours | 3.657 ms | 273.4 | 10.9 | 3.2 MB |
| pathological :: link openers and emph closers · markdown-it | 31.978 ms | 31.3 | 1.3 | 5.8 MB |
| pathological :: many link closers, no openers · ours | 0.075 ms | 13287.0 | 265.7 | 7 KB |
| pathological :: many link closers, no openers · markdown-it | 0.970 ms | 1030.5 | 20.6 | 438 KB |
| pathological :: many link openers, no closers · ours | 1.927 ms | 518.9 | 10.4 | 1.6 MB |
| pathological :: many link openers, no closers · markdown-it | 18.915 ms | 52.9 | 1.1 | 660 KB |
| pathological :: nested brackets · ours | 1.341 ms | 745.6 | 14.9 | 1.2 MB |
| pathological :: nested brackets · markdown-it | 11.140 ms | 89.8 | 1.8 | 630 KB |
| pathological :: unclosed links A · ours | 2.871 ms | 348.3 | 20.9 | 2.1 MB |
| pathological :: unclosed links A · markdown-it | 5.144 ms | 194.4 | 11.7 | 3.2 MB |
| pathological :: unclosed links B · ours | 4.066 ms | 245.9 | 12.3 | 2.5 MB |
| pathological :: unclosed links B · markdown-it | 5.170 ms | 193.4 | 9.7 | 2.6 MB |
| pathological :: many < · ours | 0.260 ms | 3850.0 | 38.5 | 81 KB |
| pathological :: many < · markdown-it | 1.203 ms | 831.1 | 8.3 | 507 KB |
| pathological :: many <a · ours | 0.585 ms | 1709.0 | 51.3 | 192 KB |
| pathological :: many <a · markdown-it | 1.999 ms | 500.1 | 15.0 | 964 KB |
| pathological :: unclosed html comments · ours | 0.349 ms | 2865.7 | 114.6 | 47 KB |
| pathological :: unclosed html comments · markdown-it | 0.047 ms | 21112.5 | 844.5 | 2 KB |
| pathological :: nested block quotes · ours | 1.713 ms | 583.9 | 11.7 | 668 KB |
| pathological :: nested block quotes · markdown-it | 0.055 ms | 18105.2 | 362.1 | 25 KB |
| pathological :: deeply nested lists · ours | 0.194 ms | 5166.3 | 53.2 | 62 KB |
| pathological :: deeply nested lists · markdown-it | 0.113 ms | 8843.7 | 91.1 | 42 KB |
| pathological :: backticks · ours | 0.027 ms | 36901.5 | 374.6 | 10 KB |
| pathological :: backticks · markdown-it | 0.054 ms | 18691.1 | 189.8 | 7 KB |
| pathological :: many backtick runs · ours | 0.193 ms | 5173.4 | 206.9 | 7 KB |
| pathological :: many backtick runs · markdown-it | 1.998 ms | 500.4 | 20.0 | 808 KB |
| pathological :: many references · ours | 8.073 ms | 123.9 | 17.2 | 5.7 MB |
| pathological :: many references · markdown-it | 17.042 ms | 58.7 | 8.1 | 7.4 MB |
| pathological :: many colons · ours | 0.068 ms | 14650.3 | 146.5 | 7 KB |
| pathological :: many colons · markdown-it | 0.797 ms | 1255.4 | 12.6 | 299 KB |
| pathological :: text directives with unclosed labels · ours | 2.011 ms | 497.3 | 19.9 | 1.7 MB |
| pathological :: text directives with unclosed labels · markdown-it | 37.204 ms | 26.9 | 1.1 | 1.1 MB |
| pathological :: text directives with unclosed attributes · ours | 0.185 ms | 5401.1 | 324.1 | 7 KB |
| pathological :: text directives with unclosed attributes · markdown-it | 2.901 ms | 344.7 | 20.7 | 1.3 MB |
| pathological :: nested container directives · ours | 0.119 ms | 8424.8 | 91.6 | 52 KB |
| pathological :: nested container directives · markdown-it | 0.931 ms | 1074.5 | 11.7 | 405 KB |
| pathological :: table with many columns · ours | 5.060 ms | 197.6 | 11.9 | 2.2 MB |
| pathological :: table with many columns · markdown-it | 14.586 ms | 68.6 | 4.1 | 6.1 MB |
| pathological :: NUL characters · ours | 0.256 ms | 3907.8 | 78.2 | 48 KB |
| pathological :: NUL characters · markdown-it | 0.581 ms | 1721.2 | 34.4 | 81 KB |

## Phase 4 (GFM) — Node 24.21.0 (V8) — 2026-10-20

| Benchmark | avg | ops/s | MB/s | heap/op |
|---|---:|---:|---:|---:|
| parse · corpus (24 files) :: ours | 25.817 ms | 38.7 | 46.2 | 20.7 MB |
| parse · corpus (24 files) :: markdown-it | 71.657 ms | 14.0 | 16.7 | 11.8 MB |
| parse · corpus (24 files) :: marked (lexer) | 70.018 ms | 14.3 | 17.0 | 42.5 MB |
| parse · large (1.19 MB) :: ours | 25.664 ms | 39.0 | 46.5 | 24.7 MB |
| parse · large (1.19 MB) :: markdown-it | 75.692 ms | 13.2 | 15.8 | 16.4 MB |
| parse · large (1.19 MB) :: marked (lexer) | 70.126 ms | 14.3 | 17.0 | 45.1 MB |
| render · corpus (24 files) :: ours (toHtml) | 6.545 ms | 152.8 | 182.3 | 7.3 MB |
| render · corpus (24 files) :: ours (direct walker baseline) | 8.228 ms | 121.5 | 145.0 | 5.2 MB |
| render · corpus (24 files) :: markdown-it | 4.520 ms | 221.2 | 264.0 | 5.9 MB |
| render · corpus (24 files) :: marked (parser) | 4.236 ms | 236.1 | 281.6 | 4.9 MB |
| render · large (1.19 MB) :: ours (toHtml) | 6.253 ms | 159.9 | 190.8 | 7.2 MB |
| render · large (1.19 MB) :: ours (direct walker baseline) | 8.018 ms | 124.7 | 148.8 | 5.1 MB |
| render · large (1.19 MB) :: markdown-it | 4.694 ms | 213.0 | 254.2 | 5.9 MB |
| render · large (1.19 MB) :: marked (parser) | 4.170 ms | 239.8 | 286.1 | 4.9 MB |
| e2e · corpus (24 files) :: ours | 29.643 ms | 33.7 | 40.2 | 32.2 MB |
| e2e · corpus (24 files) :: markdown-it | 74.433 ms | 13.4 | 16.0 | 10.6 MB |
| e2e · corpus (24 files) :: marked | 75.119 ms | 13.3 | 15.9 | 47.4 MB |
| e2e · corpus (24 files) :: micromark | 1190.778 ms | 0.8 | 1.0 | 182.3 MB |
| e2e · large (1.19 MB) :: ours | 33.427 ms | 29.9 | 35.7 | 32.0 MB |
| e2e · large (1.19 MB) :: markdown-it | 85.020 ms | 11.8 | 14.0 | 19.5 MB |
| e2e · large (1.19 MB) :: marked | 76.859 ms | 13.0 | 15.5 | 19.3 MB |
| e2e · large (1.19 MB) :: micromark | 1896.424 ms | 0.5 | 0.6 | 202.8 MB |
| pathological :: nested strong emph · ours | 26.187 ms | 38.2 | 5.3 | 51.2 MB |
| pathological :: nested strong emph · markdown-it | 45.749 ms | 21.9 | 3.1 | 33.4 MB |
| pathological :: many emph closers, no openers · ours | 2.618 ms | 382.0 | 11.5 | 7.6 MB |
| pathological :: many emph closers, no openers · markdown-it | 8.059 ms | 124.1 | 3.7 | 6.0 MB |
| pathological :: many emph openers, no closers · ours | 2.552 ms | 391.8 | 11.8 | 7.6 MB |
| pathological :: many emph openers, no closers · markdown-it | 7.960 ms | 125.6 | 3.8 | 6.0 MB |
| pathological :: many * runs · ours | 0.048 ms | 20640.8 | 206.4 | 6 KB |
| pathological :: many * runs · markdown-it | 0.088 ms | 11305.7 | 113.1 | 176 KB |
| pathological :: many _ runs · ours | 0.048 ms | 20766.1 | 207.7 | 5 KB |
| pathological :: many _ runs · markdown-it | 0.087 ms | 11430.7 | 114.3 | 175 KB |
| pathological :: mismatched openers and closers · ours | 7.348 ms | 136.1 | 5.4 | 16.0 MB |
| pathological :: mismatched openers and closers · markdown-it | 15.778 ms | 63.4 | 2.5 | 11.9 MB |
| pathological :: openers and closers multiple of 3 · ours | 2.568 ms | 389.4 | 11.7 | 7.6 MB |
| pathological :: openers and closers multiple of 3 · markdown-it | 7.757 ms | 128.9 | 3.9 | 6.0 MB |
| pathological :: link openers and emph closers · ours | 4.358 ms | 229.5 | 9.2 | 11.7 MB |
| pathological :: link openers and emph closers · markdown-it | 62.571 ms | 16.0 | 0.6 | 7.7 MB |
| pathological :: many link closers, no openers · ours | 0.237 ms | 4217.0 | 84.3 | 8 KB |
| pathological :: many link closers, no openers · markdown-it | 1.849 ms | 540.8 | 10.8 | 664 KB |
| pathological :: many link openers, no closers · ours | 1.909 ms | 523.9 | 10.5 | 6.8 MB |
| pathological :: many link openers, no closers · markdown-it | 35.271 ms | 28.4 | 0.6 | 1.2 MB |
| pathological :: nested brackets · ours | 1.107 ms | 903.4 | 18.1 | 4.0 MB |
| pathological :: nested brackets · markdown-it | 20.900 ms | 47.8 | 1.0 | 1.0 MB |
| pathological :: unclosed links A · ours | 5.080 ms | 196.8 | 11.8 | 8.5 MB |
| pathological :: unclosed links A · markdown-it | 9.255 ms | 108.1 | 6.5 | 5.7 MB |
| pathological :: unclosed links B · ours | 7.958 ms | 125.7 | 6.3 | 7.6 MB |
| pathological :: unclosed links B · markdown-it | 9.307 ms | 107.4 | 5.4 | 3.5 MB |
| pathological :: many < · ours | 0.357 ms | 2804.6 | 28.0 | 328 KB |
| pathological :: many < · markdown-it | 1.982 ms | 504.7 | 5.0 | 742 KB |
| pathological :: many <a · ours | 1.080 ms | 925.9 | 27.8 | 888 KB |
| pathological :: many <a · markdown-it | 3.602 ms | 277.6 | 8.3 | 2.0 MB |
| pathological :: unclosed html comments · ours | 0.558 ms | 1791.9 | 71.7 | 52 KB |
| pathological :: unclosed html comments · markdown-it | 0.197 ms | 5078.6 | 203.1 | 3 KB |
| pathological :: nested block quotes · ours | 1.766 ms | 566.3 | 11.3 | 11.8 MB |
| pathological :: nested block quotes · markdown-it | 0.120 ms | 8331.1 | 166.6 | 133 KB |
| pathological :: deeply nested lists · ours | 0.258 ms | 3881.8 | 40.0 | 371 KB |
| pathological :: deeply nested lists · markdown-it | 0.219 ms | 4557.8 | 46.9 | 146 KB |
| pathological :: backticks · ours | 0.150 ms | 6677.6 | 67.8 | 11 KB |
| pathological :: backticks · markdown-it | 0.163 ms | 6129.1 | 62.2 | 30 KB |
| pathological :: many backtick runs · ours | 0.910 ms | 1099.4 | 44.0 | 8 KB |
| pathological :: many backtick runs · markdown-it | 5.154 ms | 194.0 | 7.8 | 2.9 MB |
| pathological :: many references · ours | 13.216 ms | 75.7 | 10.5 | 21.4 MB |
| pathological :: many references · markdown-it | 30.202 ms | 33.1 | 4.6 | 26.5 MB |
| pathological :: many colons · ours | 0.173 ms | 5764.4 | 57.6 | 8 KB |
| pathological :: many colons · markdown-it | 1.548 ms | 646.0 | 6.5 | 338 KB |
| pathological :: text directives with unclosed labels · ours | 2.193 ms | 456.1 | 18.2 | 7.1 MB |
| pathological :: text directives with unclosed labels · markdown-it | 72.403 ms | 13.8 | 0.6 | 2.7 MB |
| pathological :: text directives with unclosed attributes · ours | 0.630 ms | 1586.9 | 95.2 | 8 KB |
| pathological :: text directives with unclosed attributes · markdown-it | 6.522 ms | 153.3 | 9.2 | 2.0 MB |
| pathological :: nested container directives · ours | 0.240 ms | 4170.7 | 45.3 | 119 KB |
| pathological :: nested container directives · markdown-it | 1.775 ms | 563.4 | 6.1 | 444 KB |
| pathological :: table with many columns · ours | 10.631 ms | 94.1 | 5.6 | 24.0 MB |
| pathological :: table with many columns · markdown-it | 32.707 ms | 30.6 | 1.8 | 31.1 MB |
| pathological :: NUL characters · ours | 0.514 ms | 1943.7 | 38.9 | 698 KB |
| pathological :: NUL characters · markdown-it | 0.541 ms | 1849.9 | 37.0 | 685 KB |

## Phase 5 (alerts, emoji) — Bun 1.4.3 (JavaScriptCore) — 2026-10-20

| Benchmark | avg | ops/s | MB/s | heap/op |
|---|---:|---:|---:|---:|
| parse · corpus (24 files) :: ours | 15.326 ms | 65.2 | 77.8 | 5.8 MB |
| parse · corpus (24 files) :: markdown-it | 56.977 ms | 17.6 | 20.9 | 21.5 MB |
| parse · corpus (24 files) :: marked (lexer) | 110.615 ms | 9.0 | 10.8 | 22.3 MB |
| parse · large (1.19 MB) :: ours | 17.284 ms | 57.9 | 69.0 | 5.6 MB |
| parse · large (1.19 MB) :: markdown-it | 61.737 ms | 16.2 | 19.3 | 20.4 MB |
| parse · large (1.19 MB) :: marked (lexer) | 112.172 ms | 8.9 | 10.6 | 22.2 MB |
| render · corpus (24 files) :: ours (toHtml) | 5.100 ms | 196.1 | 233.9 | 1.6 MB |
| render · corpus (24 files) :: ours (direct walker baseline) | 5.745 ms | 174.1 | 207.7 | 2.3 MB |
| render · corpus (24 files) :: markdown-it | 5.112 ms | 195.6 | 233.4 | 1.5 MB |
| render · corpus (24 files) :: marked (parser) | 4.620 ms | 216.4 | 258.2 | 1.6 MB |
| render · large (1.19 MB) :: ours (toHtml) | 4.979 ms | 200.8 | 239.6 | 1.7 MB |
| render · large (1.19 MB) :: ours (direct walker baseline) | 5.970 ms | 167.5 | 199.9 | 2.5 MB |
| render · large (1.19 MB) :: markdown-it | 5.233 ms | 191.1 | 228.0 | 1.7 MB |
| render · large (1.19 MB) :: marked (parser) | 4.969 ms | 201.2 | 240.1 | 1.8 MB |
| e2e · corpus (24 files) :: ours | 20.966 ms | 47.7 | 56.9 | 5.1 MB |
| e2e · corpus (24 files) :: Bun.markdown (native) | 10.505 ms | 95.2 | 113.6 | 3.0 MB |
| e2e · corpus (24 files) :: markdown-it | 63.518 ms | 15.7 | 18.8 | 17.5 MB |
| e2e · corpus (24 files) :: marked | 113.909 ms | 8.8 | 10.5 | 22.7 MB |
| e2e · corpus (24 files) :: micromark | 790.020 ms | 1.3 | 1.5 | 57.9 MB |
| e2e · large (1.19 MB) :: ours | 24.031 ms | 41.6 | 49.7 | 10.3 MB |
| e2e · large (1.19 MB) :: Bun.markdown (native) | 10.327 ms | 96.8 | 115.5 | 3.0 MB |
| e2e · large (1.19 MB) :: markdown-it | 70.383 ms | 14.2 | 17.0 | 23.8 MB |
| e2e · large (1.19 MB) :: marked | 119.288 ms | 8.4 | 10.0 | 27.9 MB |
| e2e · large (1.19 MB) :: micromark | 1097.849 ms | 0.9 | 1.1 | 114.8 MB |
| pathological :: nested strong emph · ours | 13.760 ms | 72.7 | 10.2 | 11.4 MB |
| pathological :: nested strong emph · markdown-it | 22.220 ms | 45.0 | 6.3 | 10.1 MB |
| pathological :: many emph closers, no openers · ours | 2.178 ms | 459.2 | 13.8 | 1.8 MB |
| pathological :: many emph closers, no openers · markdown-it | 3.949 ms | 253.2 | 7.6 | 1.6 MB |
| pathological :: many emph openers, no closers · ours | 2.131 ms | 469.4 | 14.1 | 1.7 MB |
| pathological :: many emph openers, no closers · markdown-it | 3.673 ms | 272.3 | 8.2 | 1.6 MB |
| pathological :: many * runs · ours | 0.020 ms | 50264.8 | 502.6 | 8 KB |
| pathological :: many * runs · markdown-it | 0.042 ms | 23699.7 | 237.0 | 15 KB |
| pathological :: many _ runs · ours | 0.020 ms | 51011.1 | 510.1 | 9 KB |
| pathological :: many _ runs · markdown-it | 0.040 ms | 25198.4 | 252.0 | 9 KB |
| pathological :: mismatched openers and closers · ours | 4.477 ms | 223.4 | 8.9 | 4.5 MB |
| pathological :: mismatched openers and closers · markdown-it | 7.322 ms | 136.6 | 5.5 | 3.5 MB |
| pathological :: openers and closers multiple of 3 · ours | 2.253 ms | 443.8 | 13.3 | 2.1 MB |
| pathological :: openers and closers multiple of 3 · markdown-it | 3.897 ms | 256.6 | 7.7 | 1.6 MB |
| pathological :: link openers and emph closers · ours | 3.615 ms | 276.6 | 11.1 | 3.1 MB |
| pathological :: link openers and emph closers · markdown-it | 32.085 ms | 31.2 | 1.2 | 5.8 MB |
| pathological :: many link closers, no openers · ours | 0.098 ms | 10211.5 | 204.2 | 7 KB |
| pathological :: many link closers, no openers · markdown-it | 0.969 ms | 1032.2 | 20.6 | 435 KB |
| pathological :: many link openers, no closers · ours | 1.970 ms | 507.7 | 10.2 | 1.6 MB |
| pathological :: many link openers, no closers · markdown-it | 18.914 ms | 52.9 | 1.1 | 646 KB |
| pathological :: nested brackets · ours | 1.367 ms | 731.7 | 14.6 | 1.2 MB |
| pathological :: nested brackets · markdown-it | 11.177 ms | 89.5 | 1.8 | 636 KB |
| pathological :: unclosed links A · ours | 2.926 ms | 341.7 | 20.5 | 2.1 MB |
| pathological :: unclosed links A · markdown-it | 5.098 ms | 196.2 | 11.8 | 3.3 MB |
| pathological :: unclosed links B · ours | 4.229 ms | 236.5 | 11.8 | 2.5 MB |
| pathological :: unclosed links B · markdown-it | 5.106 ms | 195.8 | 9.8 | 2.5 MB |
| pathological :: many < · ours | 0.265 ms | 3770.5 | 37.7 | 83 KB |
| pathological :: many < · markdown-it | 1.198 ms | 834.8 | 8.3 | 509 KB |
| pathological :: many <a · ours | 0.532 ms | 1881.5 | 56.4 | 167 KB |
| pathological :: many <a · markdown-it | 2.002 ms | 499.4 | 15.0 | 967 KB |
| pathological :: unclosed html comments · ours | 0.372 ms | 2689.3 | 107.6 | 47 KB |
| pathological :: unclosed html comments · markdown-it | 0.047 ms | 21140.5 | 845.6 | 2 KB |
| pathological :: nested block quotes · ours | 1.774 ms | 563.7 | 11.3 | 700 KB |
| pathological :: nested block quotes · markdown-it | 0.054 ms | 18459.7 | 369.2 | 4 KB |
| pathological :: deeply nested lists · ours | 0.191 ms | 5233.3 | 53.9 | 58 KB |
| pathological :: deeply nested lists · markdown-it | 0.112 ms | 8951.8 | 92.2 | 42 KB |
| pathological :: backticks · ours | 0.027 ms | 36950.1 | 375.1 | 10 KB |
| pathological :: backticks · markdown-it | 0.054 ms | 18419.2 | 187.0 | 6 KB |
| pathological :: many backtick runs · ours | 0.195 ms | 5139.5 | 205.6 | 7 KB |
| pathological :: many backtick runs · markdown-it | 2.015 ms | 496.3 | 19.9 | 806 KB |
| pathological :: many references · ours | 8.067 ms | 124.0 | 17.2 | 5.6 MB |
| pathological :: many references · markdown-it | 17.149 ms | 58.3 | 8.1 | 7.9 MB |
| pathological :: many colons · ours | 0.073 ms | 13618.1 | 136.2 | 8 KB |
| pathological :: many colons · markdown-it | 0.803 ms | 1245.4 | 12.5 | 298 KB |
| pathological :: text directives with unclosed labels · ours | 1.899 ms | 526.7 | 21.1 | 1.5 MB |
| pathological :: text directives with unclosed labels · markdown-it | 37.401 ms | 26.7 | 1.1 | 1.1 MB |
| pathological :: text directives with unclosed attributes · ours | 0.202 ms | 4953.4 | 297.2 | 8 KB |
| pathological :: text directives with unclosed attributes · markdown-it | 2.920 ms | 342.4 | 20.5 | 1.3 MB |
| pathological :: nested container directives · ours | 0.122 ms | 8195.9 | 89.1 | 51 KB |
| pathological :: nested container directives · markdown-it | 0.926 ms | 1079.5 | 11.7 | 406 KB |
| pathological :: table with many columns · ours | 4.738 ms | 211.1 | 12.7 | 1.7 MB |
| pathological :: table with many columns · markdown-it | 14.761 ms | 67.7 | 4.1 | 6.7 MB |
| pathological :: NUL characters · ours | 0.236 ms | 4246.0 | 84.9 | 48 KB |
| pathological :: NUL characters · markdown-it | 0.587 ms | 1702.4 | 34.0 | 80 KB |

## Phase 5 (alerts, emoji) — Node 24.21.0 (V8) — 2026-10-20

| Benchmark | avg | ops/s | MB/s | heap/op |
|---|---:|---:|---:|---:|
| parse · corpus (24 files) :: ours | 26.698 ms | 37.5 | 44.7 | 20.3 MB |
| parse · corpus (24 files) :: markdown-it | 74.390 ms | 13.4 | 16.0 | 12.0 MB |
| parse · corpus (24 files) :: marked (lexer) | 68.584 ms | 14.6 | 17.4 | 42.5 MB |
| parse · large (1.19 MB) :: ours | 25.394 ms | 39.4 | 47.0 | 24.7 MB |
| parse · large (1.19 MB) :: markdown-it | 76.471 ms | 13.1 | 15.6 | 17.2 MB |
| parse · large (1.19 MB) :: marked (lexer) | 69.745 ms | 14.3 | 17.1 | 45.0 MB |
| render · corpus (24 files) :: ours (toHtml) | 10.071 ms | 99.3 | 118.5 | 7.3 MB |
| render · corpus (24 files) :: ours (direct walker baseline) | 11.911 ms | 84.0 | 100.2 | 5.1 MB |
| render · corpus (24 files) :: markdown-it | 4.442 ms | 225.1 | 268.6 | 5.9 MB |
| render · corpus (24 files) :: marked (parser) | 4.101 ms | 243.9 | 290.9 | 4.9 MB |
| render · large (1.19 MB) :: ours (toHtml) | 9.847 ms | 101.6 | 121.2 | 7.3 MB |
| render · large (1.19 MB) :: ours (direct walker baseline) | 12.109 ms | 82.6 | 98.5 | 5.3 MB |
| render · large (1.19 MB) :: markdown-it | 4.567 ms | 219.0 | 261.2 | 5.9 MB |
| render · large (1.19 MB) :: marked (parser) | 4.054 ms | 246.7 | 294.3 | 4.9 MB |
| e2e · corpus (24 files) :: ours | 33.922 ms | 29.5 | 35.2 | 32.2 MB |
| e2e · corpus (24 files) :: markdown-it | 75.836 ms | 13.2 | 15.7 | 10.6 MB |
| e2e · corpus (24 files) :: marked | 73.432 ms | 13.6 | 16.2 | 47.4 MB |
| e2e · corpus (24 files) :: micromark | 1158.678 ms | 0.9 | 1.0 | 182.4 MB |
| e2e · large (1.19 MB) :: ours | 37.847 ms | 26.4 | 31.5 | 32.0 MB |
| e2e · large (1.19 MB) :: markdown-it | 86.336 ms | 11.6 | 13.8 | 19.5 MB |
| e2e · large (1.19 MB) :: marked | 76.417 ms | 13.1 | 15.6 | 19.3 MB |
| e2e · large (1.19 MB) :: micromark | 1862.624 ms | 0.5 | 0.6 | 202.6 MB |
| pathological :: nested strong emph · ours | 26.440 ms | 37.8 | 5.3 | 51.3 MB |
| pathological :: nested strong emph · markdown-it | 45.840 ms | 21.8 | 3.1 | 33.4 MB |
| pathological :: many emph closers, no openers · ours | 2.765 ms | 361.7 | 10.9 | 7.6 MB |
| pathological :: many emph closers, no openers · markdown-it | 7.768 ms | 128.7 | 3.9 | 6.0 MB |
| pathological :: many emph openers, no closers · ours | 2.714 ms | 368.5 | 11.1 | 7.6 MB |
| pathological :: many emph openers, no closers · markdown-it | 7.803 ms | 128.2 | 3.8 | 6.0 MB |
| pathological :: many * runs · ours | 0.049 ms | 20551.2 | 205.5 | 6 KB |
| pathological :: many * runs · markdown-it | 0.088 ms | 11331.5 | 113.3 | 176 KB |
| pathological :: many _ runs · ours | 0.048 ms | 20673.7 | 206.7 | 5 KB |
| pathological :: many _ runs · markdown-it | 0.087 ms | 11449.7 | 114.5 | 175 KB |
| pathological :: mismatched openers and closers · ours | 7.528 ms | 132.8 | 5.3 | 16.0 MB |
| pathological :: mismatched openers and closers · markdown-it | 15.606 ms | 64.1 | 2.6 | 11.9 MB |
| pathological :: openers and closers multiple of 3 · ours | 2.714 ms | 368.4 | 11.1 | 7.6 MB |
| pathological :: openers and closers multiple of 3 · markdown-it | 7.667 ms | 130.4 | 3.9 | 6.0 MB |
| pathological :: link openers and emph closers · ours | 4.524 ms | 221.0 | 8.8 | 11.7 MB |
| pathological :: link openers and emph closers · markdown-it | 62.918 ms | 15.9 | 0.6 | 7.7 MB |
| pathological :: many link closers, no openers · ours | 0.328 ms | 3052.9 | 61.1 | 9 KB |
| pathological :: many link closers, no openers · markdown-it | 1.885 ms | 530.4 | 10.6 | 664 KB |
| pathological :: many link openers, no closers · ours | 2.016 ms | 496.1 | 9.9 | 6.8 MB |
| pathological :: many link openers, no closers · markdown-it | 35.195 ms | 28.4 | 0.6 | 1.2 MB |
| pathological :: nested brackets · ours | 1.214 ms | 823.6 | 16.5 | 4.0 MB |
| pathological :: nested brackets · markdown-it | 21.130 ms | 47.3 | 0.9 | 1.0 MB |
| pathological :: unclosed links A · ours | 5.261 ms | 190.1 | 11.4 | 8.4 MB |
| pathological :: unclosed links A · markdown-it | 9.406 ms | 106.3 | 6.4 | 5.7 MB |
| pathological :: unclosed links B · ours | 7.996 ms | 125.1 | 6.3 | 7.6 MB |
| pathological :: unclosed links B · markdown-it | 9.403 ms | 106.4 | 5.3 | 3.5 MB |
| pathological :: many < · ours | 0.405 ms | 2471.4 | 24.7 | 328 KB |
| pathological :: many < · markdown-it | 2.056 ms | 486.5 | 4.9 | 742 KB |
| pathological :: many <a · ours | 1.191 ms | 839.9 | 25.2 | 888 KB |
| pathological :: many <a · markdown-it | 3.601 ms | 277.7 | 8.3 | 2.0 MB |
| pathological :: unclosed html comments · ours | 0.558 ms | 1790.8 | 71.6 | 52 KB |
| pathological :: unclosed html comments · markdown-it | 0.197 ms | 5070.4 | 202.8 | 3 KB |
| pathological :: nested block quotes · ours | 1.765 ms | 566.5 | 11.3 | 11.8 MB |
| pathological :: nested block quotes · markdown-it | 0.120 ms | 8364.1 | 167.3 | 133 KB |
| pathological :: deeply nested lists · ours | 0.258 ms | 3882.4 | 40.0 | 371 KB |
| pathological :: deeply nested lists · markdown-it | 0.215 ms | 4647.7 | 47.9 | 146 KB |
| pathological :: backticks · ours | 0.196 ms | 5102.3 | 51.8 | 12 KB |
| pathological :: backticks · markdown-it | 0.163 ms | 6128.2 | 62.2 | 30 KB |
| pathological :: many backtick runs · ours | 1.109 ms | 901.5 | 36.1 | 8 KB |
| pathological :: many backtick runs · markdown-it | 4.727 ms | 211.5 | 8.5 | 2.9 MB |
| pathological :: many references · ours | 13.329 ms | 75.0 | 10.4 | 21.4 MB |
| pathological :: many references · markdown-it | 30.724 ms | 32.5 | 4.5 | 26.4 MB |
| pathological :: many colons · ours | 0.229 ms | 4372.4 | 43.7 | 9 KB |
| pathological :: many colons · markdown-it | 1.632 ms | 612.9 | 6.1 | 336 KB |
| pathological :: text directives with unclosed labels · ours | 2.392 ms | 418.0 | 16.7 | 7.1 MB |
| pathological :: text directives with unclosed labels · markdown-it | 73.427 ms | 13.6 | 0.5 | 2.7 MB |
| pathological :: text directives with unclosed attributes · ours | 0.909 ms | 1099.5 | 66.0 | 8 KB |
| pathological :: text directives with unclosed attributes · markdown-it | 6.571 ms | 152.2 | 9.1 | 2.0 MB |
| pathological :: nested container directives · ours | 0.301 ms | 3326.4 | 36.2 | 122 KB |
| pathological :: nested container directives · markdown-it | 1.787 ms | 559.5 | 6.1 | 444 KB |
| pathological :: table with many columns · ours | 10.391 ms | 96.2 | 5.8 | 23.8 MB |
| pathological :: table with many columns · markdown-it | 32.489 ms | 30.8 | 1.8 | 31.1 MB |
| pathological :: NUL characters · ours | 0.609 ms | 1642.0 | 32.8 | 699 KB |
| pathological :: NUL characters · markdown-it | 0.554 ms | 1803.8 | 36.1 | 685 KB |

## Phase 5 (after escapeHtml V8 fix) — Bun 1.4.3 (JavaScriptCore) — 2026-10-20

| Benchmark | avg | ops/s | MB/s | heap/op |
|---|---:|---:|---:|---:|
| parse · corpus (24 files) :: ours | 15.175 ms | 65.9 | 78.6 | 5.8 MB |
| parse · corpus (24 files) :: markdown-it | 61.291 ms | 16.3 | 19.5 | 20.2 MB |
| parse · corpus (24 files) :: marked (lexer) | 86.783 ms | 11.5 | 13.7 | 21.6 MB |
| parse · large (1.19 MB) :: ours | 17.009 ms | 58.8 | 70.1 | 5.7 MB |
| parse · large (1.19 MB) :: markdown-it | 65.000 ms | 15.4 | 18.4 | 21.5 MB |
| parse · large (1.19 MB) :: marked (lexer) | 88.773 ms | 11.3 | 13.4 | 22.2 MB |
| render · corpus (24 files) :: ours (toHtml) | 4.220 ms | 237.0 | 282.8 | 1.3 MB |
| render · corpus (24 files) :: ours (direct walker baseline) | 5.129 ms | 195.0 | 232.6 | 2.3 MB |
| render · corpus (24 files) :: markdown-it | 5.042 ms | 198.3 | 236.6 | 1.7 MB |
| render · corpus (24 files) :: marked (parser) | 4.515 ms | 221.5 | 264.3 | 1.7 MB |
| render · large (1.19 MB) :: ours (toHtml) | 4.180 ms | 239.2 | 285.4 | 1.1 MB |
| render · large (1.19 MB) :: ours (direct walker baseline) | 5.088 ms | 196.5 | 234.5 | 2.2 MB |
| render · large (1.19 MB) :: markdown-it | 5.204 ms | 192.2 | 229.3 | 1.8 MB |
| render · large (1.19 MB) :: marked (parser) | 4.669 ms | 214.2 | 255.6 | 1.7 MB |
| e2e · corpus (24 files) :: ours | 19.865 ms | 50.3 | 60.1 | 4.8 MB |
| e2e · corpus (24 files) :: Bun.markdown (native) | 10.492 ms | 95.3 | 113.7 | 3.0 MB |
| e2e · corpus (24 files) :: markdown-it | 66.619 ms | 15.0 | 17.9 | 16.0 MB |
| e2e · corpus (24 files) :: marked | 90.662 ms | 11.0 | 13.2 | 22.8 MB |
| e2e · corpus (24 files) :: micromark | 794.093 ms | 1.3 | 1.5 | 66.1 MB |
| e2e · large (1.19 MB) :: ours | 22.750 ms | 44.0 | 52.4 | 9.2 MB |
| e2e · large (1.19 MB) :: Bun.markdown (native) | 10.304 ms | 97.1 | 115.8 | 2.9 MB |
| e2e · large (1.19 MB) :: markdown-it | 73.514 ms | 13.6 | 16.2 | 25.5 MB |
| e2e · large (1.19 MB) :: marked | 95.676 ms | 10.5 | 12.5 | 28.4 MB |
| e2e · large (1.19 MB) :: micromark | 1118.537 ms | 0.9 | 1.1 | 133.7 MB |
| pathological :: nested strong emph · ours | 14.918 ms | 67.0 | 9.4 | 13.1 MB |
| pathological :: nested strong emph · markdown-it | 25.853 ms | 38.7 | 5.4 | 14.8 MB |
| pathological :: many emph closers, no openers · ours | 2.128 ms | 470.0 | 14.1 | 1.8 MB |
| pathological :: many emph closers, no openers · markdown-it | 4.812 ms | 207.8 | 6.2 | 2.0 MB |
| pathological :: many emph openers, no closers · ours | 1.995 ms | 501.3 | 15.0 | 1.6 MB |
| pathological :: many emph openers, no closers · markdown-it | 4.613 ms | 216.8 | 6.5 | 1.9 MB |
| pathological :: many * runs · ours | 0.020 ms | 50575.8 | 505.8 | 8 KB |
| pathological :: many * runs · markdown-it | 0.040 ms | 24867.1 | 248.7 | 13 KB |
| pathological :: many _ runs · ours | 0.020 ms | 51040.1 | 510.4 | 9 KB |
| pathological :: many _ runs · markdown-it | 0.040 ms | 25106.2 | 251.1 | 11 KB |
| pathological :: mismatched openers and closers · ours | 4.450 ms | 224.7 | 9.0 | 4.3 MB |
| pathological :: mismatched openers and closers · markdown-it | 9.200 ms | 108.7 | 4.3 | 4.6 MB |
| pathological :: openers and closers multiple of 3 · ours | 2.150 ms | 465.1 | 14.0 | 1.9 MB |
| pathological :: openers and closers multiple of 3 · markdown-it | 4.836 ms | 206.8 | 6.2 | 1.9 MB |
| pathological :: link openers and emph closers · ours | 3.586 ms | 278.9 | 11.2 | 3.0 MB |
| pathological :: link openers and emph closers · markdown-it | 33.426 ms | 29.9 | 1.2 | 5.5 MB |
| pathological :: many link closers, no openers · ours | 0.057 ms | 17656.3 | 353.1 | 7 KB |
| pathological :: many link closers, no openers · markdown-it | 0.964 ms | 1037.7 | 20.8 | 437 KB |
| pathological :: many link openers, no closers · ours | 1.943 ms | 514.8 | 10.3 | 1.6 MB |
| pathological :: many link openers, no closers · markdown-it | 18.728 ms | 53.4 | 1.1 | 535 KB |
| pathological :: nested brackets · ours | 1.335 ms | 748.8 | 15.0 | 1.2 MB |
| pathological :: nested brackets · markdown-it | 11.068 ms | 90.4 | 1.8 | 687 KB |
| pathological :: unclosed links A · ours | 2.906 ms | 344.2 | 20.7 | 2.2 MB |
| pathological :: unclosed links A · markdown-it | 5.033 ms | 198.7 | 11.9 | 3.2 MB |
| pathological :: unclosed links B · ours | 4.086 ms | 244.7 | 12.2 | 2.3 MB |
| pathological :: unclosed links B · markdown-it | 5.017 ms | 199.3 | 10.0 | 2.4 MB |
| pathological :: many < · ours | 0.259 ms | 3860.5 | 38.6 | 88 KB |
| pathological :: many < · markdown-it | 1.187 ms | 842.7 | 8.4 | 493 KB |
| pathological :: many <a · ours | 0.523 ms | 1911.5 | 57.3 | 160 KB |
| pathological :: many <a · markdown-it | 1.882 ms | 531.4 | 15.9 | 896 KB |
| pathological :: unclosed html comments · ours | 0.391 ms | 2554.7 | 102.2 | 47 KB |
| pathological :: unclosed html comments · markdown-it | 0.047 ms | 21127.6 | 845.1 | 2 KB |
| pathological :: nested block quotes · ours | 1.715 ms | 583.2 | 11.7 | 690 KB |
| pathological :: nested block quotes · markdown-it | 0.063 ms | 15778.6 | 315.6 | 29 KB |
| pathological :: deeply nested lists · ours | 0.193 ms | 5170.8 | 53.3 | 62 KB |
| pathological :: deeply nested lists · markdown-it | 0.128 ms | 7816.5 | 80.5 | 49 KB |
| pathological :: backticks · ours | 0.016 ms | 61064.7 | 619.9 | 9 KB |
| pathological :: backticks · markdown-it | 0.053 ms | 18765.1 | 190.5 | 7 KB |
| pathological :: many backtick runs · ours | 0.154 ms | 6473.0 | 258.9 | 7 KB |
| pathological :: many backtick runs · markdown-it | 2.424 ms | 412.5 | 16.5 | 1.0 MB |
| pathological :: many references · ours | 8.296 ms | 120.5 | 16.7 | 6.0 MB |
| pathological :: many references · markdown-it | 19.038 ms | 52.5 | 7.3 | 8.9 MB |
| pathological :: many colons · ours | 0.058 ms | 17136.5 | 171.4 | 7 KB |
| pathological :: many colons · markdown-it | 0.786 ms | 1272.0 | 12.7 | 303 KB |
| pathological :: text directives with unclosed labels · ours | 1.841 ms | 543.1 | 21.7 | 1.3 MB |
| pathological :: text directives with unclosed labels · markdown-it | 37.044 ms | 27.0 | 1.1 | 1.2 MB |
| pathological :: text directives with unclosed attributes · ours | 0.131 ms | 7649.7 | 459.0 | 7 KB |
| pathological :: text directives with unclosed attributes · markdown-it | 2.897 ms | 345.2 | 20.7 | 1.3 MB |
| pathological :: nested container directives · ours | 0.102 ms | 9839.1 | 106.9 | 41 KB |
| pathological :: nested container directives · markdown-it | 0.953 ms | 1049.7 | 11.4 | 402 KB |
| pathological :: table with many columns · ours | 5.033 ms | 198.7 | 11.9 | 2.2 MB |
| pathological :: table with many columns · markdown-it | 18.260 ms | 54.8 | 3.3 | 9.8 MB |
| pathological :: NUL characters · ours | 0.224 ms | 4473.0 | 89.5 | 48 KB |
| pathological :: NUL characters · markdown-it | 0.564 ms | 1773.7 | 35.5 | 81 KB |

## Phase 5 (after escapeHtml V8 fix) — Node 24.21.0 (V8) — 2026-10-20

| Benchmark | avg | ops/s | MB/s | heap/op |
|---|---:|---:|---:|---:|
| parse · corpus (24 files) :: ours | 27.032 ms | 37.0 | 44.1 | 20.7 MB |
| parse · corpus (24 files) :: markdown-it | 71.765 ms | 13.9 | 16.6 | 12.0 MB |
| parse · corpus (24 files) :: marked (lexer) | 69.010 ms | 14.5 | 17.3 | 42.5 MB |
| parse · large (1.19 MB) :: ours | 25.280 ms | 39.6 | 47.2 | 24.7 MB |
| parse · large (1.19 MB) :: markdown-it | 76.137 ms | 13.1 | 15.7 | 17.3 MB |
| parse · large (1.19 MB) :: marked (lexer) | 70.178 ms | 14.2 | 17.0 | 45.1 MB |
| render · corpus (24 files) :: ours (toHtml) | 5.751 ms | 173.9 | 207.5 | 7.3 MB |
| render · corpus (24 files) :: ours (direct walker baseline) | 7.515 ms | 133.1 | 158.8 | 5.2 MB |
| render · corpus (24 files) :: markdown-it | 4.399 ms | 227.3 | 271.2 | 5.9 MB |
| render · corpus (24 files) :: marked (parser) | 4.204 ms | 237.9 | 283.8 | 4.9 MB |
| render · large (1.19 MB) :: ours (toHtml) | 5.651 ms | 177.0 | 211.1 | 7.2 MB |
| render · large (1.19 MB) :: ours (direct walker baseline) | 7.543 ms | 132.6 | 158.2 | 5.2 MB |
| render · large (1.19 MB) :: markdown-it | 4.520 ms | 221.3 | 264.0 | 5.9 MB |
| render · large (1.19 MB) :: marked (parser) | 4.104 ms | 243.6 | 290.7 | 4.9 MB |
| e2e · corpus (24 files) :: ours | 29.517 ms | 33.9 | 40.4 | 32.2 MB |
| e2e · corpus (24 files) :: markdown-it | 73.894 ms | 13.5 | 16.1 | 10.4 MB |
| e2e · corpus (24 files) :: marked | 72.397 ms | 13.8 | 16.5 | 47.4 MB |
| e2e · corpus (24 files) :: micromark | 1166.649 ms | 0.9 | 1.0 | 183.1 MB |
| e2e · large (1.19 MB) :: ours | 32.595 ms | 30.7 | 36.6 | 32.0 MB |
| e2e · large (1.19 MB) :: markdown-it | 86.053 ms | 11.6 | 13.9 | 20.4 MB |
| e2e · large (1.19 MB) :: marked | 76.258 ms | 13.1 | 15.6 | 19.3 MB |
| e2e · large (1.19 MB) :: micromark | 1865.455 ms | 0.5 | 0.6 | 202.3 MB |
| pathological :: nested strong emph · ours | 27.578 ms | 36.3 | 5.1 | 51.3 MB |
| pathological :: nested strong emph · markdown-it | 46.080 ms | 21.7 | 3.0 | 33.4 MB |
| pathological :: many emph closers, no openers · ours | 2.606 ms | 383.8 | 11.5 | 7.6 MB |
| pathological :: many emph closers, no openers · markdown-it | 7.954 ms | 125.7 | 3.8 | 6.0 MB |
| pathological :: many emph openers, no closers · ours | 2.528 ms | 395.6 | 11.9 | 7.6 MB |
| pathological :: many emph openers, no closers · markdown-it | 7.770 ms | 128.7 | 3.9 | 6.0 MB |
| pathological :: many * runs · ours | 0.049 ms | 20576.3 | 205.8 | 6 KB |
| pathological :: many * runs · markdown-it | 0.089 ms | 11292.8 | 112.9 | 176 KB |
| pathological :: many _ runs · ours | 0.048 ms | 20665.7 | 206.7 | 6 KB |
| pathological :: many _ runs · markdown-it | 0.088 ms | 11350.1 | 113.5 | 175 KB |
| pathological :: mismatched openers and closers · ours | 7.341 ms | 136.2 | 5.4 | 16.0 MB |
| pathological :: mismatched openers and closers · markdown-it | 15.762 ms | 63.4 | 2.5 | 11.9 MB |
| pathological :: openers and closers multiple of 3 · ours | 2.564 ms | 390.1 | 11.7 | 7.6 MB |
| pathological :: openers and closers multiple of 3 · markdown-it | 7.795 ms | 128.3 | 3.8 | 6.0 MB |
| pathological :: link openers and emph closers · ours | 4.444 ms | 225.0 | 9.0 | 11.7 MB |
| pathological :: link openers and emph closers · markdown-it | 63.611 ms | 15.7 | 0.6 | 7.7 MB |
| pathological :: many link closers, no openers · ours | 0.201 ms | 4966.1 | 99.3 | 8 KB |
| pathological :: many link closers, no openers · markdown-it | 1.840 ms | 543.5 | 10.9 | 664 KB |
| pathological :: many link openers, no closers · ours | 1.910 ms | 523.6 | 10.5 | 6.8 MB |
| pathological :: many link openers, no closers · markdown-it | 35.141 ms | 28.5 | 0.6 | 1.2 MB |
| pathological :: nested brackets · ours | 1.090 ms | 917.1 | 18.3 | 4.0 MB |
| pathological :: nested brackets · markdown-it | 20.830 ms | 48.0 | 1.0 | 1.0 MB |
| pathological :: unclosed links A · ours | 5.095 ms | 196.3 | 11.8 | 8.4 MB |
| pathological :: unclosed links A · markdown-it | 9.616 ms | 104.0 | 6.2 | 5.7 MB |
| pathological :: unclosed links B · ours | 7.714 ms | 129.6 | 6.5 | 7.6 MB |
| pathological :: unclosed links B · markdown-it | 9.695 ms | 103.1 | 5.2 | 3.5 MB |
| pathological :: many < · ours | 0.405 ms | 2467.4 | 24.7 | 328 KB |
| pathological :: many < · markdown-it | 2.087 ms | 479.1 | 4.8 | 743 KB |
| pathological :: many <a · ours | 0.996 ms | 1003.8 | 30.1 | 885 KB |
| pathological :: many <a · markdown-it | 3.806 ms | 262.7 | 7.9 | 2.0 MB |
| pathological :: unclosed html comments · ours | 0.558 ms | 1790.7 | 71.6 | 52 KB |
| pathological :: unclosed html comments · markdown-it | 0.196 ms | 5107.4 | 204.3 | 3 KB |
| pathological :: nested block quotes · ours | 1.748 ms | 572.0 | 11.4 | 11.8 MB |
| pathological :: nested block quotes · markdown-it | 0.120 ms | 8360.4 | 167.2 | 133 KB |
| pathological :: deeply nested lists · ours | 0.255 ms | 3915.9 | 40.3 | 372 KB |
| pathological :: deeply nested lists · markdown-it | 0.215 ms | 4654.8 | 47.9 | 147 KB |
| pathological :: backticks · ours | 0.131 ms | 7624.5 | 77.4 | 11 KB |
| pathological :: backticks · markdown-it | 0.164 ms | 6092.4 | 61.8 | 30 KB |
| pathological :: many backtick runs · ours | 0.835 ms | 1198.0 | 47.9 | 8 KB |
| pathological :: many backtick runs · markdown-it | 4.827 ms | 207.2 | 8.3 | 2.9 MB |
| pathological :: many references · ours | 13.527 ms | 73.9 | 10.3 | 21.4 MB |
| pathological :: many references · markdown-it | 30.566 ms | 32.7 | 4.5 | 26.4 MB |
| pathological :: many colons · ours | 0.166 ms | 6024.4 | 60.2 | 9 KB |
| pathological :: many colons · markdown-it | 1.541 ms | 648.9 | 6.5 | 337 KB |
| pathological :: text directives with unclosed labels · ours | 2.184 ms | 457.9 | 18.3 | 7.1 MB |
| pathological :: text directives with unclosed labels · markdown-it | 72.881 ms | 13.7 | 0.5 | 2.7 MB |
| pathological :: text directives with unclosed attributes · ours | 0.539 ms | 1856.8 | 111.4 | 8 KB |
| pathological :: text directives with unclosed attributes · markdown-it | 6.200 ms | 161.3 | 9.7 | 2.0 MB |
| pathological :: nested container directives · ours | 0.232 ms | 4303.0 | 46.8 | 119 KB |
| pathological :: nested container directives · markdown-it | 1.735 ms | 576.3 | 6.3 | 445 KB |
| pathological :: table with many columns · ours | 10.817 ms | 92.4 | 5.5 | 23.7 MB |
| pathological :: table with many columns · markdown-it | 32.327 ms | 30.9 | 1.9 | 31.1 MB |
| pathological :: NUL characters · ours | 0.483 ms | 2070.9 | 41.4 | 699 KB |
| pathological :: NUL characters · markdown-it | 0.540 ms | 1853.0 | 37.1 | 685 KB |

## Phase 6 (directives) — Bun 1.4.3 (JavaScriptCore) — 2026-10-20

| Benchmark | avg | ops/s | MB/s | heap/op |
|---|---:|---:|---:|---:|
| parse · corpus (24 files) :: ours | 14.908 ms | 67.1 | 80.0 | 5.6 MB |
| parse · corpus (24 files) :: markdown-it | 56.315 ms | 17.8 | 21.2 | 22.1 MB |
| parse · corpus (24 files) :: marked (lexer) | 87.656 ms | 11.4 | 13.6 | 25.5 MB |
| parse · large (1.19 MB) :: ours | 16.819 ms | 59.5 | 70.9 | 5.6 MB |
| parse · large (1.19 MB) :: markdown-it | 61.703 ms | 16.2 | 19.3 | 18.9 MB |
| parse · large (1.19 MB) :: marked (lexer) | 89.599 ms | 11.2 | 13.3 | 24.0 MB |
| render · corpus (24 files) :: ours (toHtml) | 4.144 ms | 241.3 | 287.9 | 1.3 MB |
| render · corpus (24 files) :: ours (direct walker baseline) | 5.054 ms | 197.9 | 236.1 | 2.0 MB |
| render · corpus (24 files) :: markdown-it | 5.018 ms | 199.3 | 237.7 | 1.5 MB |
| render · corpus (24 files) :: marked (parser) | 5.219 ms | 191.6 | 228.6 | 1.8 MB |
| render · large (1.19 MB) :: ours (toHtml) | 4.192 ms | 238.5 | 284.6 | 1.1 MB |
| render · large (1.19 MB) :: ours (direct walker baseline) | 5.194 ms | 192.5 | 229.7 | 2.2 MB |
| render · large (1.19 MB) :: markdown-it | 5.512 ms | 181.4 | 216.5 | 1.9 MB |
| render · large (1.19 MB) :: marked (parser) | 5.087 ms | 196.6 | 234.5 | 1.8 MB |
| e2e · corpus (24 files) :: ours | 20.190 ms | 49.5 | 59.1 | 4.9 MB |
| e2e · corpus (24 files) :: Bun.markdown (native) | 10.665 ms | 93.8 | 111.9 | 3.0 MB |
| e2e · corpus (24 files) :: markdown-it | 63.896 ms | 15.7 | 18.7 | 17.2 MB |
| e2e · corpus (24 files) :: marked | 91.583 ms | 10.9 | 13.0 | 31.1 MB |
| e2e · corpus (24 files) :: micromark | 811.191 ms | 1.2 | 1.5 | 56.7 MB |
| e2e · large (1.19 MB) :: ours | 23.289 ms | 42.9 | 51.2 | 9.5 MB |
| e2e · large (1.19 MB) :: Bun.markdown (native) | 10.519 ms | 95.1 | 113.4 | 3.0 MB |
| e2e · large (1.19 MB) :: markdown-it | 69.767 ms | 14.3 | 17.1 | 25.5 MB |
| e2e · large (1.19 MB) :: marked | 97.557 ms | 10.3 | 12.2 | 27.4 MB |
| e2e · large (1.19 MB) :: micromark | 1106.916 ms | 0.9 | 1.1 | 102.8 MB |
| pathological :: nested strong emph · ours | 14.922 ms | 67.0 | 9.4 | 12.3 MB |
| pathological :: nested strong emph · markdown-it | 23.196 ms | 43.1 | 6.0 | 12.1 MB |
| pathological :: many emph closers, no openers · ours | 2.235 ms | 447.4 | 13.4 | 1.8 MB |
| pathological :: many emph closers, no openers · markdown-it | 3.950 ms | 253.2 | 7.6 | 1.7 MB |
| pathological :: many emph openers, no closers · ours | 2.065 ms | 484.3 | 14.5 | 1.6 MB |
| pathological :: many emph openers, no closers · markdown-it | 3.652 ms | 273.9 | 8.2 | 1.5 MB |
| pathological :: many * runs · ours | 0.022 ms | 45302.7 | 453.0 | 7 KB |
| pathological :: many * runs · markdown-it | 0.040 ms | 24718.6 | 247.2 | 14 KB |
| pathological :: many _ runs · ours | 0.022 ms | 45379.7 | 453.8 | 7 KB |
| pathological :: many _ runs · markdown-it | 0.041 ms | 24242.6 | 242.4 | 15 KB |
| pathological :: mismatched openers and closers · ours | 4.295 ms | 232.8 | 9.3 | 3.9 MB |
| pathological :: mismatched openers and closers · markdown-it | 7.204 ms | 138.8 | 5.6 | 3.2 MB |
| pathological :: openers and closers multiple of 3 · ours | 2.115 ms | 472.8 | 14.2 | 1.8 MB |
| pathological :: openers and closers multiple of 3 · markdown-it | 3.848 ms | 259.9 | 7.8 | 1.5 MB |
| pathological :: link openers and emph closers · ours | 3.583 ms | 279.1 | 11.2 | 2.9 MB |
| pathological :: link openers and emph closers · markdown-it | 31.938 ms | 31.3 | 1.3 | 5.7 MB |
| pathological :: many link closers, no openers · ours | 0.064 ms | 15743.2 | 314.9 | 7 KB |
| pathological :: many link closers, no openers · markdown-it | 0.964 ms | 1037.2 | 20.7 | 427 KB |
| pathological :: many link openers, no closers · ours | 1.926 ms | 519.1 | 10.4 | 1.5 MB |
| pathological :: many link openers, no closers · markdown-it | 18.952 ms | 52.8 | 1.1 | 547 KB |
| pathological :: nested brackets · ours | 1.303 ms | 767.3 | 15.3 | 1.1 MB |
| pathological :: nested brackets · markdown-it | 11.151 ms | 89.7 | 1.8 | 664 KB |
| pathological :: unclosed links A · ours | 3.034 ms | 329.6 | 19.8 | 2.2 MB |
| pathological :: unclosed links A · markdown-it | 5.589 ms | 178.9 | 10.7 | 3.3 MB |
| pathological :: unclosed links B · ours | 4.037 ms | 247.7 | 12.4 | 2.3 MB |
| pathological :: unclosed links B · markdown-it | 5.297 ms | 188.8 | 9.4 | 2.6 MB |
| pathological :: many < · ours | 0.343 ms | 2919.4 | 29.2 | 109 KB |
| pathological :: many < · markdown-it | 1.194 ms | 837.3 | 8.4 | 512 KB |
| pathological :: many <a · ours | 0.619 ms | 1614.3 | 48.4 | 192 KB |
| pathological :: many <a · markdown-it | 2.077 ms | 481.5 | 14.4 | 976 KB |
| pathological :: unclosed html comments · ours | 0.373 ms | 2681.7 | 107.3 | 47 KB |
| pathological :: unclosed html comments · markdown-it | 0.047 ms | 21054.2 | 842.2 | 2 KB |
| pathological :: nested block quotes · ours | 1.564 ms | 639.5 | 12.8 | 626 KB |
| pathological :: nested block quotes · markdown-it | 0.055 ms | 18296.6 | 366.0 | 24 KB |
| pathological :: deeply nested lists · ours | 0.182 ms | 5496.5 | 56.6 | 60 KB |
| pathological :: deeply nested lists · markdown-it | 0.115 ms | 8672.6 | 89.3 | 40 KB |
| pathological :: backticks · ours | 0.018 ms | 56020.7 | 568.7 | 9 KB |
| pathological :: backticks · markdown-it | 0.054 ms | 18508.9 | 187.9 | 7 KB |
| pathological :: many backtick runs · ours | 0.162 ms | 6168.1 | 246.7 | 7 KB |
| pathological :: many backtick runs · markdown-it | 2.063 ms | 484.8 | 19.4 | 806 KB |
| pathological :: many references · ours | 8.436 ms | 118.5 | 16.5 | 6.0 MB |
| pathological :: many references · markdown-it | 17.384 ms | 57.5 | 8.0 | 8.2 MB |
| pathological :: many colons · ours | 0.095 ms | 10568.2 | 105.7 | 7 KB |
| pathological :: many colons · markdown-it | 0.811 ms | 1233.6 | 12.3 | 301 KB |
| pathological :: text directives with unclosed labels · ours | 5.924 ms | 168.8 | 6.8 | 4.0 MB |
| pathological :: text directives with unclosed labels · markdown-it | 38.558 ms | 25.9 | 1.0 | 1.4 MB |
| pathological :: text directives with unclosed attributes · ours | 3.755 ms | 266.3 | 16.0 | 2.4 MB |
| pathological :: text directives with unclosed attributes · markdown-it | 3.331 ms | 300.2 | 18.0 | 1.5 MB |
| pathological :: nested container directives · ours | 0.515 ms | 1942.3 | 21.1 | 124 KB |
| pathological :: nested container directives · markdown-it | 0.982 ms | 1018.7 | 11.1 | 387 KB |
| pathological :: table with many columns · ours | 5.463 ms | 183.0 | 11.0 | 2.5 MB |
| pathological :: table with many columns · markdown-it | 15.211 ms | 65.7 | 3.9 | 6.6 MB |
| pathological :: NUL characters · ours | 0.229 ms | 4369.0 | 87.4 | 49 KB |
| pathological :: NUL characters · markdown-it | 0.594 ms | 1683.7 | 33.7 | 80 KB |

## Phase 6 (directives) — Node 24.21.0 (V8) — 2026-10-20

| Benchmark | avg | ops/s | MB/s | heap/op |
|---|---:|---:|---:|---:|
| parse · corpus (24 files) :: ours | 27.381 ms | 36.5 | 43.6 | 20.7 MB |
| parse · corpus (24 files) :: markdown-it | 73.209 ms | 13.7 | 16.3 | 12.0 MB |
| parse · corpus (24 files) :: marked (lexer) | 69.997 ms | 14.3 | 17.0 | 42.5 MB |
| parse · large (1.19 MB) :: ours | 26.526 ms | 37.7 | 45.0 | 25.0 MB |
| parse · large (1.19 MB) :: markdown-it | 79.168 ms | 12.6 | 15.1 | 16.9 MB |
| parse · large (1.19 MB) :: marked (lexer) | 72.076 ms | 13.9 | 16.6 | 45.0 MB |
| render · corpus (24 files) :: ours (toHtml) | 5.870 ms | 170.4 | 203.3 | 7.3 MB |
| render · corpus (24 files) :: ours (direct walker baseline) | 7.695 ms | 129.9 | 155.0 | 5.2 MB |
| render · corpus (24 files) :: markdown-it | 4.384 ms | 228.1 | 272.2 | 5.9 MB |
| render · corpus (24 files) :: marked (parser) | 4.257 ms | 234.9 | 280.3 | 4.9 MB |
| render · large (1.19 MB) :: ours (toHtml) | 5.786 ms | 172.8 | 206.2 | 7.2 MB |
| render · large (1.19 MB) :: ours (direct walker baseline) | 7.901 ms | 126.6 | 151.0 | 5.2 MB |
| render · large (1.19 MB) :: markdown-it | 4.613 ms | 216.8 | 258.7 | 5.9 MB |
| render · large (1.19 MB) :: marked (parser) | 4.242 ms | 235.8 | 281.3 | 4.9 MB |
| e2e · corpus (24 files) :: ours | 30.491 ms | 32.8 | 39.1 | 32.7 MB |
| e2e · corpus (24 files) :: markdown-it | 78.309 ms | 12.8 | 15.2 | 10.5 MB |
| e2e · corpus (24 files) :: marked | 74.229 ms | 13.5 | 16.1 | 47.4 MB |
| e2e · corpus (24 files) :: micromark | 1220.052 ms | 0.8 | 1.0 | 182.2 MB |
| e2e · large (1.19 MB) :: ours | 35.153 ms | 28.4 | 33.9 | 32.5 MB |
| e2e · large (1.19 MB) :: markdown-it | 87.072 ms | 11.5 | 13.7 | 19.5 MB |
| e2e · large (1.19 MB) :: marked | 77.440 ms | 12.9 | 15.4 | 19.3 MB |
| e2e · large (1.19 MB) :: micromark | 1914.347 ms | 0.5 | 0.6 | 201.5 MB |
| pathological :: nested strong emph · ours | 28.511 ms | 35.1 | 4.9 | 51.3 MB |
| pathological :: nested strong emph · markdown-it | 46.132 ms | 21.7 | 3.0 | 22.8 MB |
| pathological :: many emph closers, no openers · ours | 2.608 ms | 383.4 | 11.5 | 7.6 MB |
| pathological :: many emph closers, no openers · markdown-it | 7.285 ms | 137.3 | 4.1 | 6.0 MB |
| pathological :: many emph openers, no closers · ours | 2.573 ms | 388.6 | 11.7 | 7.6 MB |
| pathological :: many emph openers, no closers · markdown-it | 7.181 ms | 139.3 | 4.2 | 6.0 MB |
| pathological :: many * runs · ours | 0.049 ms | 20575.1 | 205.8 | 6 KB |
| pathological :: many * runs · markdown-it | 0.097 ms | 10271.4 | 102.7 | 176 KB |
| pathological :: many _ runs · ours | 0.049 ms | 20472.5 | 204.7 | 6 KB |
| pathological :: many _ runs · markdown-it | 0.102 ms | 9803.9 | 98.0 | 175 KB |
| pathological :: mismatched openers and closers · ours | 7.572 ms | 132.1 | 5.3 | 16.1 MB |
| pathological :: mismatched openers and closers · markdown-it | 14.574 ms | 68.6 | 2.7 | 11.9 MB |
| pathological :: openers and closers multiple of 3 · ours | 2.545 ms | 392.9 | 11.8 | 7.6 MB |
| pathological :: openers and closers multiple of 3 · markdown-it | 7.191 ms | 139.1 | 4.2 | 6.0 MB |
| pathological :: link openers and emph closers · ours | 4.670 ms | 214.1 | 8.6 | 11.7 MB |
| pathological :: link openers and emph closers · markdown-it | 69.370 ms | 14.4 | 0.6 | 7.7 MB |
| pathological :: many link closers, no openers · ours | 0.400 ms | 2501.1 | 50.0 | 8 KB |
| pathological :: many link closers, no openers · markdown-it | 3.022 ms | 330.9 | 6.6 | 664 KB |
| pathological :: many link openers, no closers · ours | 3.989 ms | 250.7 | 5.0 | 6.8 MB |
| pathological :: many link openers, no closers · markdown-it | 74.330 ms | 13.5 | 0.3 | 1.2 MB |
| pathological :: nested brackets · ours | 2.369 ms | 422.2 | 8.4 | 4.0 MB |
| pathological :: nested brackets · markdown-it | 38.890 ms | 25.7 | 0.5 | 1.0 MB |
| pathological :: unclosed links A · ours | 9.356 ms | 106.9 | 6.4 | 8.4 MB |
| pathological :: unclosed links A · markdown-it | 15.351 ms | 65.1 | 3.9 | 5.7 MB |
| pathological :: unclosed links B · ours | 15.566 ms | 64.2 | 3.2 | 7.6 MB |
| pathological :: unclosed links B · markdown-it | 17.895 ms | 55.9 | 2.8 | 3.1 MB |
| pathological :: many < · ours | 0.873 ms | 1146.0 | 11.5 | 328 KB |
| pathological :: many < · markdown-it | 2.121 ms | 471.4 | 4.7 | 742 KB |
| pathological :: many <a · ours | 1.805 ms | 554.1 | 16.6 | 883 KB |
| pathological :: many <a · markdown-it | 5.842 ms | 171.2 | 5.1 | 2.0 MB |
| pathological :: unclosed html comments · ours | 1.168 ms | 856.4 | 34.3 | 52 KB |
| pathological :: unclosed html comments · markdown-it | 0.344 ms | 2904.9 | 116.2 | 2 KB |
| pathological :: nested block quotes · ours | 4.834 ms | 206.8 | 4.1 | 12.1 MB |
| pathological :: nested block quotes · markdown-it | 0.242 ms | 4140.2 | 82.8 | 133 KB |
| pathological :: deeply nested lists · ours | 0.554 ms | 1804.3 | 18.6 | 381 KB |
| pathological :: deeply nested lists · markdown-it | 0.376 ms | 2662.4 | 27.4 | 141 KB |
| pathological :: backticks · ours | 0.156 ms | 6424.3 | 65.2 | 12 KB |
| pathological :: backticks · markdown-it | 0.139 ms | 7201.8 | 73.1 | 30 KB |
| pathological :: many backtick runs · ours | 0.877 ms | 1140.4 | 45.6 | 8 KB |
| pathological :: many backtick runs · markdown-it | 4.626 ms | 216.2 | 8.6 | 2.9 MB |
| pathological :: many references · ours | 13.584 ms | 73.6 | 10.2 | 21.4 MB |
| pathological :: many references · markdown-it | 30.393 ms | 32.9 | 4.6 | 26.4 MB |
| pathological :: many colons · ours | 0.292 ms | 3424.3 | 34.2 | 10 KB |
| pathological :: many colons · markdown-it | 1.068 ms | 936.5 | 9.4 | 334 KB |
| pathological :: text directives with unclosed labels · ours | 10.581 ms | 94.5 | 3.8 | 15.8 MB |
| pathological :: text directives with unclosed labels · markdown-it | 132.228 ms | 7.6 | 0.3 | 2.7 MB |
| pathological :: text directives with unclosed attributes · ours | 14.076 ms | 71.0 | 4.3 | 12.0 MB |
| pathological :: text directives with unclosed attributes · markdown-it | 8.404 ms | 119.0 | 7.1 | 2.0 MB |
| pathological :: nested container directives · ours | 2.114 ms | 473.0 | 5.1 | 252 KB |
| pathological :: nested container directives · markdown-it | 2.300 ms | 434.9 | 4.7 | 441 KB |
| pathological :: table with many columns · ours | 21.291 ms | 47.0 | 2.8 | 23.9 MB |
| pathological :: table with many columns · markdown-it | 52.614 ms | 19.0 | 1.1 | 31.1 MB |
| pathological :: NUL characters · ours | 0.512 ms | 1954.8 | 39.1 | 698 KB |
| pathological :: NUL characters · markdown-it | 0.471 ms | 2125.1 | 42.5 | 685 KB |

> **Phase 7 note:** these were recorded with background load on the machine (load average about 3), and competitors measured about 15% below earlier phases. A side-by-side run under the same conditions showed phase 6 and phase 7 identical end to end on Bun: 52.4 vs 52.6 MB/s. Compare ratios, not absolute numbers.

## Phase 7 (extensions, registry, renderers) — Bun 1.4.3 (JavaScriptCore) — 2026-10-20

| Benchmark | avg | ops/s | MB/s | heap/op |
|---|---:|---:|---:|---:|
| parse · corpus (24 files) :: ours | 17.630 ms | 56.7 | 67.7 | 7.0 MB |
| parse · corpus (24 files) :: ours (with a directive registry) | 17.441 ms | 57.3 | 68.4 | 5.2 MB |
| parse · corpus (24 files) :: markdown-it | 70.202 ms | 14.2 | 17.0 | 23.1 MB |
| parse · corpus (24 files) :: marked (lexer) | 127.982 ms | 7.8 | 9.3 | 21.7 MB |
| parse · large (1.19 MB) :: ours | 20.404 ms | 49.0 | 58.5 | 6.7 MB |
| parse · large (1.19 MB) :: ours (with a directive registry) | 20.382 ms | 49.1 | 58.5 | 6.6 MB |
| parse · large (1.19 MB) :: markdown-it | 74.692 ms | 13.4 | 16.0 | 20.8 MB |
| parse · large (1.19 MB) :: marked (lexer) | 129.177 ms | 7.7 | 9.2 | 23.9 MB |
| render · corpus (24 files) :: ours (toHtml) | 4.842 ms | 206.5 | 246.4 | 1.6 MB |
| render · corpus (24 files) :: ours (toText) | 4.489 ms | 222.8 | 265.8 | 1.2 MB |
| render · corpus (24 files) :: ours (toElements) | 4.684 ms | 213.5 | 254.7 | 1.2 MB |
| render · corpus (24 files) :: ours (direct walker baseline) | 6.331 ms | 157.9 | 188.4 | 2.7 MB |
| render · corpus (24 files) :: markdown-it | 6.931 ms | 144.3 | 172.1 | 2.1 MB |
| render · corpus (24 files) :: marked (parser) | 6.884 ms | 145.3 | 173.3 | 2.3 MB |
| render · large (1.19 MB) :: ours (toHtml) | 10.030 ms | 99.7 | 119.0 | 3.3 MB |
| render · large (1.19 MB) :: ours (toText) | 9.143 ms | 109.4 | 130.5 | 3.0 MB |
| render · large (1.19 MB) :: ours (toElements) | 4.647 ms | 215.2 | 256.7 | 1.2 MB |
| render · large (1.19 MB) :: ours (direct walker baseline) | 6.777 ms | 147.6 | 176.1 | 2.8 MB |
| render · large (1.19 MB) :: markdown-it | 6.871 ms | 145.5 | 173.7 | 2.2 MB |
| render · large (1.19 MB) :: marked (parser) | 7.607 ms | 131.5 | 156.9 | 2.6 MB |
| e2e · corpus (24 files) :: ours | 24.233 ms | 41.3 | 49.2 | 6.4 MB |
| e2e · corpus (24 files) :: Bun.markdown (native) | 12.005 ms | 83.3 | 99.4 | 3.0 MB |
| e2e · corpus (24 files) :: markdown-it | 77.216 ms | 13.0 | 15.5 | 19.8 MB |
| e2e · corpus (24 files) :: marked | 135.062 ms | 7.4 | 8.8 | 27.4 MB |
| e2e · corpus (24 files) :: micromark | 970.338 ms | 1.0 | 1.2 | 62.6 MB |
| e2e · large (1.19 MB) :: ours | 28.727 ms | 34.8 | 41.5 | 10.7 MB |
| e2e · large (1.19 MB) :: Bun.markdown (native) | 11.291 ms | 88.6 | 105.7 | 3.0 MB |
| e2e · large (1.19 MB) :: markdown-it | 80.005 ms | 12.5 | 14.9 | 23.5 MB |
| e2e · large (1.19 MB) :: marked | 138.724 ms | 7.2 | 8.6 | 27.4 MB |
| e2e · large (1.19 MB) :: micromark | 1301.987 ms | 0.8 | 0.9 | 113.1 MB |
| pathological :: nested strong emph · ours | 16.989 ms | 58.9 | 8.2 | 14.0 MB |
| pathological :: nested strong emph · markdown-it | 24.772 ms | 40.4 | 5.7 | 13.7 MB |
| pathological :: many emph closers, no openers · ours | 2.585 ms | 386.9 | 11.6 | 2.0 MB |
| pathological :: many emph closers, no openers · markdown-it | 4.379 ms | 228.4 | 6.9 | 1.9 MB |
| pathological :: many emph openers, no closers · ours | 2.437 ms | 410.4 | 12.3 | 2.0 MB |
| pathological :: many emph openers, no closers · markdown-it | 4.072 ms | 245.6 | 7.4 | 1.6 MB |
| pathological :: many * runs · ours | 0.023 ms | 43981.0 | 439.8 | 6 KB |
| pathological :: many * runs · markdown-it | 0.043 ms | 23521.7 | 235.2 | 15 KB |
| pathological :: many _ runs · ours | 0.023 ms | 42975.9 | 429.8 | 7 KB |
| pathological :: many _ runs · markdown-it | 0.042 ms | 23569.3 | 235.7 | 8 KB |
| pathological :: mismatched openers and closers · ours | 4.958 ms | 201.7 | 8.1 | 4.3 MB |
| pathological :: mismatched openers and closers · markdown-it | 8.216 ms | 121.7 | 4.9 | 3.8 MB |
| pathological :: openers and closers multiple of 3 · ours | 2.463 ms | 406.1 | 12.2 | 2.0 MB |
| pathological :: openers and closers multiple of 3 · markdown-it | 4.324 ms | 231.3 | 6.9 | 1.7 MB |
| pathological :: link openers and emph closers · ours | 4.123 ms | 242.6 | 9.7 | 3.2 MB |
| pathological :: link openers and emph closers · markdown-it | 35.615 ms | 28.1 | 1.1 | 5.8 MB |
| pathological :: many link closers, no openers · ours | 0.076 ms | 13211.3 | 264.2 | 9 KB |
| pathological :: many link closers, no openers · markdown-it | 1.073 ms | 932.4 | 18.6 | 487 KB |
| pathological :: many link openers, no closers · ours | 2.202 ms | 454.1 | 9.1 | 1.9 MB |
| pathological :: many link openers, no closers · markdown-it | 19.630 ms | 50.9 | 1.0 | 606 KB |
| pathological :: nested brackets · ours | 1.435 ms | 696.6 | 13.9 | 1.1 MB |
| pathological :: nested brackets · markdown-it | 11.442 ms | 87.4 | 1.7 | 600 KB |
| pathological :: unclosed links A · ours | 3.101 ms | 322.4 | 19.3 | 2.2 MB |
| pathological :: unclosed links A · markdown-it | 5.690 ms | 175.7 | 10.5 | 3.2 MB |
| pathological :: unclosed links B · ours | 4.636 ms | 215.7 | 10.8 | 2.3 MB |
| pathological :: unclosed links B · markdown-it | 5.619 ms | 178.0 | 8.9 | 2.7 MB |
| pathological :: many < · ours | 0.326 ms | 3065.8 | 30.7 | 131 KB |
| pathological :: many < · markdown-it | 1.304 ms | 766.9 | 7.7 | 506 KB |
| pathological :: many <a · ours | 0.618 ms | 1618.6 | 48.6 | 207 KB |
| pathological :: many <a · markdown-it | 2.240 ms | 446.4 | 13.4 | 1.1 MB |
| pathological :: unclosed html comments · ours | 0.379 ms | 2638.1 | 105.5 | 49 KB |
| pathological :: unclosed html comments · markdown-it | 0.051 ms | 19477.2 | 779.1 | 2 KB |
| pathological :: nested block quotes · ours | 1.966 ms | 508.8 | 10.2 | 749 KB |
| pathological :: nested block quotes · markdown-it | 0.060 ms | 16606.5 | 332.2 | 26 KB |
| pathological :: deeply nested lists · ours | 0.210 ms | 4771.2 | 49.1 | 64 KB |
| pathological :: deeply nested lists · markdown-it | 0.127 ms | 7864.1 | 81.0 | 47 KB |
| pathological :: backticks · ours | 0.020 ms | 49026.0 | 497.7 | 11 KB |
| pathological :: backticks · markdown-it | 0.060 ms | 16601.1 | 168.5 | 6 KB |
| pathological :: many backtick runs · ours | 0.172 ms | 5814.0 | 232.6 | 9 KB |
| pathological :: many backtick runs · markdown-it | 2.182 ms | 458.3 | 18.3 | 837 KB |
| pathological :: many references · ours | 9.934 ms | 100.7 | 14.0 | 6.4 MB |
| pathological :: many references · markdown-it | 19.040 ms | 52.5 | 7.3 | 9.1 MB |
| pathological :: many colons · ours | 0.106 ms | 9395.0 | 94.0 | 10 KB |
| pathological :: many colons · markdown-it | 0.871 ms | 1148.4 | 11.5 | 312 KB |
| pathological :: text directives with unclosed labels · ours | 7.741 ms | 129.2 | 5.2 | 4.4 MB |
| pathological :: text directives with unclosed labels · markdown-it | 39.605 ms | 25.2 | 1.0 | 1.1 MB |
| pathological :: text directives with unclosed attributes · ours | 5.138 ms | 194.6 | 11.7 | 2.9 MB |
| pathological :: text directives with unclosed attributes · markdown-it | 3.204 ms | 312.1 | 18.7 | 1.4 MB |
| pathological :: nested container directives · ours | 0.781 ms | 1281.2 | 13.9 | 180 KB |
| pathological :: nested container directives · markdown-it | 1.019 ms | 981.4 | 10.7 | 380 KB |
| pathological :: table with many columns · ours | 5.789 ms | 172.7 | 10.4 | 2.3 MB |
| pathological :: table with many columns · markdown-it | 16.921 ms | 59.1 | 3.5 | 6.7 MB |
| pathological :: NUL characters · ours | 0.242 ms | 4129.5 | 82.6 | 50 KB |
| pathological :: NUL characters · markdown-it | 0.713 ms | 1402.9 | 28.1 | 80 KB |

## Phase 7 (extensions, registry, renderers) — Node 24.21.0 (V8) — 2026-10-20

| Benchmark | avg | ops/s | MB/s | heap/op |
|---|---:|---:|---:|---:|
| parse · corpus (24 files) :: ours | 33.131 ms | 30.2 | 36.0 | 17.3 MB |
| parse · corpus (24 files) :: ours (with a directive registry) | 27.779 ms | 36.0 | 42.9 | 17.3 MB |
| parse · corpus (24 files) :: markdown-it | 80.506 ms | 12.4 | 14.8 | 12.0 MB |
| parse · corpus (24 files) :: marked (lexer) | 78.851 ms | 12.7 | 15.1 | 42.5 MB |
| parse · large (1.19 MB) :: ours | 31.682 ms | 31.6 | 37.7 | 16.7 MB |
| parse · large (1.19 MB) :: ours (with a directive registry) | 32.891 ms | 30.4 | 36.3 | 17.4 MB |
| parse · large (1.19 MB) :: markdown-it | 85.920 ms | 11.6 | 13.9 | 17.2 MB |
| parse · large (1.19 MB) :: marked (lexer) | 79.097 ms | 12.6 | 15.1 | 45.0 MB |
| render · corpus (24 files) :: ours (toHtml) | 7.316 ms | 136.7 | 163.1 | 7.3 MB |
| render · corpus (24 files) :: ours (toText) | 4.975 ms | 201.0 | 239.8 | 7.7 MB |
| render · corpus (24 files) :: ours (toElements) | 3.483 ms | 287.1 | 342.6 | 12.3 MB |
| render · corpus (24 files) :: ours (direct walker baseline) | 9.642 ms | 103.7 | 123.7 | 5.2 MB |
| render · corpus (24 files) :: markdown-it | 5.207 ms | 192.0 | 229.1 | 5.9 MB |
| render · corpus (24 files) :: marked (parser) | 5.048 ms | 198.1 | 236.3 | 4.9 MB |
| render · large (1.19 MB) :: ours (toHtml) | 7.032 ms | 142.2 | 169.7 | 7.3 MB |
| render · large (1.19 MB) :: ours (toText) | 4.965 ms | 201.4 | 240.3 | 7.7 MB |
| render · large (1.19 MB) :: ours (toElements) | 3.662 ms | 273.1 | 325.9 | 12.3 MB |
| render · large (1.19 MB) :: ours (direct walker baseline) | 9.736 ms | 102.7 | 122.6 | 5.2 MB |
| render · large (1.19 MB) :: markdown-it | 5.697 ms | 175.5 | 209.4 | 5.9 MB |
| render · large (1.19 MB) :: marked (parser) | 4.868 ms | 205.4 | 245.1 | 4.9 MB |
| e2e · corpus (24 files) :: ours | 38.657 ms | 25.9 | 30.9 | 19.5 MB |
| e2e · corpus (24 files) :: markdown-it | 85.678 ms | 11.7 | 13.9 | 10.8 MB |
| e2e · corpus (24 files) :: marked | 85.037 ms | 11.8 | 14.0 | 47.4 MB |
| e2e · corpus (24 files) :: micromark | 1328.286 ms | 0.8 | 0.9 | 182.4 MB |
| e2e · large (1.19 MB) :: ours | 42.880 ms | 23.3 | 27.8 | 16.5 MB |
| e2e · large (1.19 MB) :: markdown-it | 87.979 ms | 11.4 | 13.6 | 19.5 MB |
| e2e · large (1.19 MB) :: marked | 81.968 ms | 12.2 | 14.6 | 19.2 MB |
| e2e · large (1.19 MB) :: micromark | 2143.257 ms | 0.5 | 0.6 | 210.4 MB |
| pathological :: nested strong emph · ours | 31.155 ms | 32.1 | 4.5 | 51.3 MB |
| pathological :: nested strong emph · markdown-it | 50.026 ms | 20.0 | 2.8 | 21.6 MB |
| pathological :: many emph closers, no openers · ours | 3.094 ms | 323.2 | 9.7 | 7.5 MB |
| pathological :: many emph closers, no openers · markdown-it | 8.011 ms | 124.8 | 3.7 | 6.0 MB |
| pathological :: many emph openers, no closers · ours | 3.077 ms | 325.0 | 9.7 | 7.5 MB |
| pathological :: many emph openers, no closers · markdown-it | 7.859 ms | 127.2 | 3.8 | 6.0 MB |
| pathological :: many * runs · ours | 0.057 ms | 17682.6 | 176.8 | 7 KB |
| pathological :: many * runs · markdown-it | 0.100 ms | 10005.5 | 100.1 | 176 KB |
| pathological :: many _ runs · ours | 0.055 ms | 18031.7 | 180.3 | 7 KB |
| pathological :: many _ runs · markdown-it | 0.096 ms | 10373.4 | 103.7 | 175 KB |
| pathological :: mismatched openers and closers · ours | 8.633 ms | 115.8 | 4.6 | 16.0 MB |
| pathological :: mismatched openers and closers · markdown-it | 15.749 ms | 63.5 | 2.5 | 11.9 MB |
| pathological :: openers and closers multiple of 3 · ours | 3.058 ms | 327.0 | 9.8 | 7.5 MB |
| pathological :: openers and closers multiple of 3 · markdown-it | 7.756 ms | 128.9 | 3.9 | 6.0 MB |
| pathological :: link openers and emph closers · ours | 5.345 ms | 187.1 | 7.5 | 11.7 MB |
| pathological :: link openers and emph closers · markdown-it | 65.367 ms | 15.3 | 0.6 | 7.7 MB |
| pathological :: many link closers, no openers · ours | 0.228 ms | 4388.9 | 87.8 | 14 KB |
| pathological :: many link closers, no openers · markdown-it | 1.487 ms | 672.7 | 13.5 | 664 KB |
| pathological :: many link openers, no closers · ours | 2.261 ms | 442.4 | 8.8 | 6.8 MB |
| pathological :: many link openers, no closers · markdown-it | 36.189 ms | 27.6 | 0.6 | 1.2 MB |
| pathological :: nested brackets · ours | 1.530 ms | 653.4 | 13.1 | 4.0 MB |
| pathological :: nested brackets · markdown-it | 20.561 ms | 48.6 | 1.0 | 1.0 MB |
| pathological :: unclosed links A · ours | 5.599 ms | 178.6 | 10.7 | 8.4 MB |
| pathological :: unclosed links A · markdown-it | 8.007 ms | 124.9 | 7.5 | 5.7 MB |
| pathological :: unclosed links B · ours | 8.795 ms | 113.7 | 5.7 | 7.6 MB |
| pathological :: unclosed links B · markdown-it | 9.151 ms | 109.3 | 5.5 | 3.5 MB |
| pathological :: many < · ours | 0.479 ms | 2087.0 | 20.9 | 332 KB |
| pathological :: many < · markdown-it | 1.679 ms | 595.4 | 6.0 | 743 KB |
| pathological :: many <a · ours | 1.062 ms | 942.0 | 28.3 | 892 KB |
| pathological :: many <a · markdown-it | 3.284 ms | 304.5 | 9.1 | 2.0 MB |
| pathological :: unclosed html comments · ours | 0.605 ms | 1653.0 | 66.1 | 54 KB |
| pathological :: unclosed html comments · markdown-it | 0.205 ms | 4884.9 | 195.4 | 3 KB |
| pathological :: nested block quotes · ours | 3.872 ms | 258.3 | 5.2 | 12.5 MB |
| pathological :: nested block quotes · markdown-it | 0.130 ms | 7698.6 | 154.0 | 132 KB |
| pathological :: deeply nested lists · ours | 0.339 ms | 2949.0 | 30.4 | 392 KB |
| pathological :: deeply nested lists · markdown-it | 0.229 ms | 4369.2 | 45.0 | 141 KB |
| pathological :: backticks · ours | 0.144 ms | 6959.2 | 70.6 | 16 KB |
| pathological :: backticks · markdown-it | 0.123 ms | 8137.5 | 82.6 | 30 KB |
| pathological :: many backtick runs · ours | 0.892 ms | 1120.7 | 44.8 | 12 KB |
| pathological :: many backtick runs · markdown-it | 4.807 ms | 208.0 | 8.3 | 2.9 MB |
| pathological :: many references · ours | 15.992 ms | 62.5 | 8.7 | 21.5 MB |
| pathological :: many references · markdown-it | 32.861 ms | 30.4 | 4.2 | 26.4 MB |
| pathological :: many colons · ours | 0.334 ms | 2996.9 | 30.0 | 14 KB |
| pathological :: many colons · markdown-it | 1.144 ms | 873.9 | 8.7 | 333 KB |
| pathological :: text directives with unclosed labels · ours | 12.689 ms | 78.8 | 3.2 | 16.0 MB |
| pathological :: text directives with unclosed labels · markdown-it | 74.128 ms | 13.5 | 0.5 | 2.7 MB |
| pathological :: text directives with unclosed attributes · ours | 7.717 ms | 129.6 | 7.8 | 12.1 MB |
| pathological :: text directives with unclosed attributes · markdown-it | 4.548 ms | 219.9 | 13.2 | 2.0 MB |
| pathological :: nested container directives · ours | 5.375 ms | 186.0 | 2.0 | 314 KB |
| pathological :: nested container directives · markdown-it | 1.370 ms | 729.9 | 7.9 | 442 KB |
| pathological :: table with many columns · ours | 12.293 ms | 81.3 | 4.9 | 24.0 MB |
| pathological :: table with many columns · markdown-it | 35.081 ms | 28.5 | 1.7 | 31.1 MB |
| pathological :: NUL characters · ours | 0.536 ms | 1865.3 | 37.3 | 701 KB |
| pathological :: NUL characters · markdown-it | 0.515 ms | 1941.0 | 38.8 | 686 KB |

> **Phase 8 note:** in the full suite below, Bun end to end measured 53 MB/s. Two side-by-side `--mode e2e` runs on a quiet machine (load about 1.3) gave phase 6 at 60.7 and 61.0 MB/s and phase 8 at 61.5 and 59.9 MB/s, so there's no regression since phase 6; the difference is run-to-run variance in the full suite. On Node, "with a directive registry" coming out faster than plain parsing is a benchmark-order effect, to look into in phase 9.

## Phase 8 (fuzzing, hardening) — Bun 1.4.3 (JavaScriptCore) — 2026-10-20

| Benchmark | avg | ops/s | MB/s | heap/op |
|---|---:|---:|---:|---:|
| parse · corpus (24 files) :: ours | 16.111 ms | 62.1 | 74.1 | 6.1 MB |
| parse · corpus (24 files) :: ours (with a directive registry) | 16.097 ms | 62.1 | 74.1 | 5.0 MB |
| parse · corpus (24 files) :: markdown-it | 58.882 ms | 17.0 | 20.3 | 24.1 MB |
| parse · corpus (24 files) :: marked (lexer) | 92.204 ms | 10.8 | 12.9 | 24.2 MB |
| parse · large (1.19 MB) :: ours | 18.286 ms | 54.7 | 65.2 | 6.1 MB |
| parse · large (1.19 MB) :: ours (with a directive registry) | 18.248 ms | 54.8 | 65.4 | 5.8 MB |
| parse · large (1.19 MB) :: markdown-it | 63.624 ms | 15.7 | 18.8 | 19.9 MB |
| parse · large (1.19 MB) :: marked (lexer) | 93.250 ms | 10.7 | 12.8 | 22.2 MB |
| render · corpus (24 files) :: ours (toHtml) | 4.314 ms | 231.8 | 276.6 | 1.4 MB |
| render · corpus (24 files) :: ours (toText) | 3.706 ms | 269.9 | 322.0 | 1.0 MB |
| render · corpus (24 files) :: ours (toElements) | 3.509 ms | 285.0 | 340.0 | 864 KB |
| render · corpus (24 files) :: ours (direct walker baseline) | 5.562 ms | 179.8 | 214.5 | 2.2 MB |
| render · corpus (24 files) :: markdown-it | 5.790 ms | 172.7 | 206.1 | 1.8 MB |
| render · corpus (24 files) :: marked (parser) | 5.244 ms | 190.7 | 227.5 | 1.8 MB |
| render · large (1.19 MB) :: ours (toHtml) | 8.467 ms | 118.1 | 140.9 | 2.8 MB |
| render · large (1.19 MB) :: ours (toText) | 7.350 ms | 136.0 | 162.3 | 2.8 MB |
| render · large (1.19 MB) :: ours (toElements) | 3.824 ms | 261.5 | 312.1 | 1.2 MB |
| render · large (1.19 MB) :: ours (direct walker baseline) | 5.552 ms | 180.1 | 214.9 | 2.4 MB |
| render · large (1.19 MB) :: markdown-it | 6.926 ms | 144.4 | 172.3 | 2.3 MB |
| render · large (1.19 MB) :: marked (parser) | 5.276 ms | 189.5 | 226.2 | 1.9 MB |
| e2e · corpus (24 files) :: ours | 22.423 ms | 44.6 | 53.2 | 5.3 MB |
| e2e · corpus (24 files) :: Bun.markdown (native) | 10.715 ms | 93.3 | 111.3 | 3.0 MB |
| e2e · corpus (24 files) :: markdown-it | 62.890 ms | 15.9 | 19.0 | 16.5 MB |
| e2e · corpus (24 files) :: marked | 93.486 ms | 10.7 | 12.8 | 22.9 MB |
| e2e · corpus (24 files) :: micromark | 796.180 ms | 1.3 | 1.5 | 44.0 MB |
| e2e · large (1.19 MB) :: ours | 23.357 ms | 42.8 | 51.1 | 9.1 MB |
| e2e · large (1.19 MB) :: Bun.markdown (native) | 10.340 ms | 96.7 | 115.4 | 3.0 MB |
| e2e · large (1.19 MB) :: markdown-it | 69.040 ms | 14.5 | 17.3 | 27.0 MB |
| e2e · large (1.19 MB) :: marked | 97.689 ms | 10.2 | 12.2 | 28.4 MB |
| e2e · large (1.19 MB) :: micromark | 1120.065 ms | 0.9 | 1.1 | 117.9 MB |
| pathological :: nested strong emph · ours | 14.441 ms | 69.2 | 9.7 | 11.3 MB |
| pathological :: nested strong emph · markdown-it | 22.010 ms | 45.4 | 6.4 | 12.4 MB |
| pathological :: many emph closers, no openers · ours | 2.151 ms | 465.0 | 13.9 | 2.0 MB |
| pathological :: many emph closers, no openers · markdown-it | 3.875 ms | 258.1 | 7.7 | 1.7 MB |
| pathological :: many emph openers, no closers · ours | 2.033 ms | 492.0 | 14.8 | 1.8 MB |
| pathological :: many emph openers, no closers · markdown-it | 3.653 ms | 273.7 | 8.2 | 1.5 MB |
| pathological :: many * runs · ours | 0.020 ms | 48902.3 | 489.0 | 7 KB |
| pathological :: many * runs · markdown-it | 0.037 ms | 27395.7 | 274.0 | 8 KB |
| pathological :: many _ runs · ours | 0.020 ms | 48840.3 | 488.4 | 7 KB |
| pathological :: many _ runs · markdown-it | 0.034 ms | 29667.0 | 296.7 | 7 KB |
| pathological :: mismatched openers and closers · ours | 4.586 ms | 218.1 | 8.7 | 4.2 MB |
| pathological :: mismatched openers and closers · markdown-it | 7.205 ms | 138.8 | 5.6 | 3.5 MB |
| pathological :: openers and closers multiple of 3 · ours | 2.223 ms | 449.8 | 13.5 | 1.9 MB |
| pathological :: openers and closers multiple of 3 · markdown-it | 3.881 ms | 257.7 | 7.7 | 1.6 MB |
| pathological :: link openers and emph closers · ours | 3.704 ms | 270.0 | 10.8 | 3.3 MB |
| pathological :: link openers and emph closers · markdown-it | 32.033 ms | 31.2 | 1.2 | 5.9 MB |
| pathological :: many link closers, no openers · ours | 0.071 ms | 14141.4 | 282.8 | 10 KB |
| pathological :: many link closers, no openers · markdown-it | 0.975 ms | 1025.5 | 20.5 | 441 KB |
| pathological :: many link openers, no closers · ours | 1.918 ms | 521.3 | 10.4 | 1.6 MB |
| pathological :: many link openers, no closers · markdown-it | 18.823 ms | 53.1 | 1.1 | 655 KB |
| pathological :: nested brackets · ours | 1.379 ms | 725.3 | 14.5 | 1.2 MB |
| pathological :: nested brackets · markdown-it | 11.064 ms | 90.4 | 1.8 | 612 KB |
| pathological :: unclosed links A · ours | 3.016 ms | 331.6 | 19.9 | 2.2 MB |
| pathological :: unclosed links A · markdown-it | 5.118 ms | 195.4 | 11.7 | 3.2 MB |
| pathological :: unclosed links B · ours | 4.191 ms | 238.6 | 11.9 | 2.5 MB |
| pathological :: unclosed links B · markdown-it | 5.155 ms | 194.0 | 9.7 | 2.6 MB |
| pathological :: many < · ours | 0.280 ms | 3565.5 | 35.7 | 89 KB |
| pathological :: many < · markdown-it | 1.216 ms | 822.5 | 8.2 | 502 KB |
| pathological :: many <a · ours | 0.545 ms | 1833.3 | 55.0 | 170 KB |
| pathological :: many <a · markdown-it | 1.932 ms | 517.6 | 15.5 | 923 KB |
| pathological :: unclosed html comments · ours | 0.374 ms | 2672.1 | 106.9 | 50 KB |
| pathological :: unclosed html comments · markdown-it | 0.047 ms | 21273.0 | 850.9 | 2 KB |
| pathological :: nested block quotes · ours | 1.932 ms | 517.6 | 10.4 | 812 KB |
| pathological :: nested block quotes · markdown-it | 0.053 ms | 18709.5 | 374.2 | 4 KB |
| pathological :: deeply nested lists · ours | 0.203 ms | 4922.4 | 50.7 | 58 KB |
| pathological :: deeply nested lists · markdown-it | 0.113 ms | 8828.9 | 90.9 | 48 KB |
| pathological :: backticks · ours | 0.020 ms | 51100.9 | 518.8 | 11 KB |
| pathological :: backticks · markdown-it | 0.053 ms | 18737.0 | 190.2 | 7 KB |
| pathological :: many backtick runs · ours | 0.180 ms | 5561.1 | 222.4 | 10 KB |
| pathological :: many backtick runs · markdown-it | 1.988 ms | 503.1 | 20.1 | 800 KB |
| pathological :: many references · ours | 8.349 ms | 119.8 | 16.6 | 5.8 MB |
| pathological :: many references · markdown-it | 17.039 ms | 58.7 | 8.2 | 8.6 MB |
| pathological :: many colons · ours | 0.104 ms | 9615.2 | 96.2 | 10 KB |
| pathological :: many colons · markdown-it | 0.823 ms | 1215.7 | 12.2 | 302 KB |
| pathological :: text directives with unclosed labels · ours | 6.906 ms | 144.8 | 5.8 | 4.5 MB |
| pathological :: text directives with unclosed labels · markdown-it | 37.152 ms | 26.9 | 1.1 | 1.3 MB |
| pathological :: text directives with unclosed attributes · ours | 4.305 ms | 232.3 | 13.9 | 2.6 MB |
| pathological :: text directives with unclosed attributes · markdown-it | 2.948 ms | 339.2 | 20.4 | 1.5 MB |
| pathological :: nested container directives · ours | 0.707 ms | 1415.2 | 15.4 | 137 KB |
| pathological :: nested container directives · markdown-it | 0.961 ms | 1040.1 | 11.3 | 386 KB |
| pathological :: nested container directives (equal fences) · ours | 28.331 ms | 35.3 | 1.8 | 3.4 MB |
| pathological :: nested container directives (equal fences) · markdown-it | 7.328 ms | 136.5 | 6.8 | 3.2 MB |
| pathological :: www autolink candidates · ours | 0.276 ms | 3617.6 | 217.1 | 72 KB |
| pathological :: www autolink candidates · markdown-it | 3.727 ms | 268.3 | 16.1 | 1.7 MB |
| pathological :: url autolink candidates · ours | 1.477 ms | 677.3 | 61.0 | 1.1 MB |
| pathological :: url autolink candidates · markdown-it | 18.923 ms | 52.8 | 4.8 | 8.7 MB |
| pathological :: email candidates · ours | 0.067 ms | 14925.1 | 298.5 | 10 KB |
| pathological :: email candidates · markdown-it | 2.131 ms | 469.2 | 9.4 | 578 KB |
| pathological :: long unclosed directive labels · ours | 0.416 ms | 2403.7 | 25.0 | 95 KB |
| pathological :: long unclosed directive labels · markdown-it | 0.410 ms | 2439.9 | 25.4 | 24 KB |
| pathological :: unclosed quoted attributes · ours | 0.128 ms | 7837.1 | 313.7 | 12 KB |
| pathological :: unclosed quoted attributes · markdown-it | 0.115 ms | 8670.2 | 347.1 | 65 KB |
| pathological :: reference link label scans · ours | 2.492 ms | 401.2 | 16.0 | 1.9 MB |
| pathological :: reference link label scans · markdown-it | 2.679 ms | 373.3 | 14.9 | 1.7 MB |
| pathological :: blank lines after a deep list · ours | 15.816 ms | 63.2 | 0.6 | 114 KB |
| pathological :: blank lines after a deep list · markdown-it | 0.234 ms | 4266.0 | 43.5 | 181 KB |
| pathological :: table with many columns · ours | 5.650 ms | 177.0 | 10.6 | 2.4 MB |
| pathological :: table with many columns · markdown-it | 14.690 ms | 68.1 | 4.1 | 8.9 MB |
| pathological :: NUL characters · ours | 0.221 ms | 4530.6 | 90.6 | 51 KB |
| pathological :: NUL characters · markdown-it | 0.589 ms | 1696.8 | 33.9 | 82 KB |

## Phase 8 (fuzzing, hardening) — Node 24.21.0 (V8) — 2026-10-20

| Benchmark | avg | ops/s | MB/s | heap/op |
|---|---:|---:|---:|---:|
| parse · corpus (24 files) :: ours | 30.121 ms | 33.2 | 39.6 | 17.8 MB |
| parse · corpus (24 files) :: ours (with a directive registry) | 25.341 ms | 39.5 | 47.1 | 17.5 MB |
| parse · corpus (24 files) :: markdown-it | 72.005 ms | 13.9 | 16.6 | 11.7 MB |
| parse · corpus (24 files) :: marked (lexer) | 69.154 ms | 14.5 | 17.3 | 42.5 MB |
| parse · large (1.19 MB) :: ours | 28.550 ms | 35.0 | 41.8 | 17.6 MB |
| parse · large (1.19 MB) :: ours (with a directive registry) | 28.624 ms | 34.9 | 41.7 | 17.8 MB |
| parse · large (1.19 MB) :: markdown-it | 77.795 ms | 12.9 | 15.3 | 16.4 MB |
| parse · large (1.19 MB) :: marked (lexer) | 69.377 ms | 14.4 | 17.2 | 45.0 MB |
| render · corpus (24 files) :: ours (toHtml) | 5.906 ms | 169.3 | 202.0 | 7.3 MB |
| render · corpus (24 files) :: ours (toText) | 3.985 ms | 250.9 | 299.4 | 7.7 MB |
| render · corpus (24 files) :: ours (toElements) | 2.856 ms | 350.1 | 417.8 | 13.0 MB |
| render · corpus (24 files) :: ours (direct walker baseline) | 7.876 ms | 127.0 | 151.5 | 5.2 MB |
| render · corpus (24 files) :: markdown-it | 4.414 ms | 226.6 | 270.3 | 5.9 MB |
| render · corpus (24 files) :: marked (parser) | 4.130 ms | 242.1 | 288.9 | 4.9 MB |
| render · large (1.19 MB) :: ours (toHtml) | 5.863 ms | 170.6 | 203.5 | 7.3 MB |
| render · large (1.19 MB) :: ours (toText) | 4.220 ms | 237.0 | 282.7 | 7.7 MB |
| render · large (1.19 MB) :: ours (toElements) | 2.936 ms | 340.6 | 406.3 | 13.0 MB |
| render · large (1.19 MB) :: ours (direct walker baseline) | 7.534 ms | 132.7 | 158.4 | 5.2 MB |
| render · large (1.19 MB) :: markdown-it | 4.568 ms | 218.9 | 261.2 | 5.9 MB |
| render · large (1.19 MB) :: marked (parser) | 4.151 ms | 240.9 | 287.5 | 4.9 MB |
| e2e · corpus (24 files) :: ours | 33.670 ms | 29.7 | 35.4 | 19.3 MB |
| e2e · corpus (24 files) :: markdown-it | 76.218 ms | 13.1 | 15.7 | 10.9 MB |
| e2e · corpus (24 files) :: marked | 72.976 ms | 13.7 | 16.3 | 47.4 MB |
| e2e · corpus (24 files) :: micromark | 1146.792 ms | 0.9 | 1.0 | 181.8 MB |
| e2e · large (1.19 MB) :: ours | 36.400 ms | 27.5 | 32.8 | 17.1 MB |
| e2e · large (1.19 MB) :: markdown-it | 83.705 ms | 11.9 | 14.3 | 19.4 MB |
| e2e · large (1.19 MB) :: marked | 76.185 ms | 13.1 | 15.7 | 19.2 MB |
| e2e · large (1.19 MB) :: micromark | 1875.356 ms | 0.5 | 0.6 | 208.8 MB |
| pathological :: nested strong emph · ours | 27.667 ms | 36.1 | 5.1 | 51.4 MB |
| pathological :: nested strong emph · markdown-it | 45.360 ms | 22.0 | 3.1 | 33.4 MB |
| pathological :: many emph closers, no openers · ours | 2.706 ms | 369.6 | 11.1 | 7.5 MB |
| pathological :: many emph closers, no openers · markdown-it | 7.913 ms | 126.4 | 3.8 | 6.0 MB |
| pathological :: many emph openers, no closers · ours | 2.684 ms | 372.6 | 11.2 | 7.5 MB |
| pathological :: many emph openers, no closers · markdown-it | 7.651 ms | 130.7 | 3.9 | 6.0 MB |
| pathological :: many * runs · ours | 0.052 ms | 19172.2 | 191.7 | 7 KB |
| pathological :: many * runs · markdown-it | 0.089 ms | 11284.6 | 112.8 | 175 KB |
| pathological :: many _ runs · ours | 0.051 ms | 19574.3 | 195.7 | 7 KB |
| pathological :: many _ runs · markdown-it | 0.088 ms | 11425.1 | 114.3 | 176 KB |
| pathological :: mismatched openers and closers · ours | 7.342 ms | 136.2 | 5.4 | 16.0 MB |
| pathological :: mismatched openers and closers · markdown-it | 15.683 ms | 63.8 | 2.6 | 11.9 MB |
| pathological :: openers and closers multiple of 3 · ours | 2.654 ms | 376.8 | 11.3 | 7.5 MB |
| pathological :: openers and closers multiple of 3 · markdown-it | 7.650 ms | 130.7 | 3.9 | 6.0 MB |
| pathological :: link openers and emph closers · ours | 4.572 ms | 218.7 | 8.7 | 11.7 MB |
| pathological :: link openers and emph closers · markdown-it | 64.814 ms | 15.4 | 0.6 | 7.7 MB |
| pathological :: many link closers, no openers · ours | 0.207 ms | 4825.8 | 96.5 | 14 KB |
| pathological :: many link closers, no openers · markdown-it | 1.916 ms | 521.8 | 10.4 | 664 KB |
| pathological :: many link openers, no closers · ours | 1.968 ms | 508.0 | 10.2 | 6.8 MB |
| pathological :: many link openers, no closers · markdown-it | 35.206 ms | 28.4 | 0.6 | 1.2 MB |
| pathological :: nested brackets · ours | 1.362 ms | 734.2 | 14.7 | 4.0 MB |
| pathological :: nested brackets · markdown-it | 20.812 ms | 48.0 | 1.0 | 1.0 MB |
| pathological :: unclosed links A · ours | 5.213 ms | 191.8 | 11.5 | 8.4 MB |
| pathological :: unclosed links A · markdown-it | 9.584 ms | 104.3 | 6.3 | 5.7 MB |
| pathological :: unclosed links B · ours | 7.998 ms | 125.0 | 6.3 | 7.6 MB |
| pathological :: unclosed links B · markdown-it | 9.362 ms | 106.8 | 5.3 | 3.5 MB |
| pathological :: many < · ours | 0.469 ms | 2132.1 | 21.3 | 332 KB |
| pathological :: many < · markdown-it | 2.041 ms | 489.9 | 4.9 | 742 KB |
| pathological :: many <a · ours | 1.050 ms | 952.0 | 28.6 | 892 KB |
| pathological :: many <a · markdown-it | 3.677 ms | 271.9 | 8.2 | 2.0 MB |
| pathological :: unclosed html comments · ours | 0.563 ms | 1777.0 | 71.1 | 55 KB |
| pathological :: unclosed html comments · markdown-it | 0.197 ms | 5077.6 | 203.1 | 2 KB |
| pathological :: nested block quotes · ours | 3.375 ms | 296.3 | 5.9 | 12.5 MB |
| pathological :: nested block quotes · markdown-it | 0.119 ms | 8430.4 | 168.6 | 133 KB |
| pathological :: deeply nested lists · ours | 0.299 ms | 3345.7 | 34.5 | 395 KB |
| pathological :: deeply nested lists · markdown-it | 0.216 ms | 4625.4 | 47.6 | 147 KB |
| pathological :: backticks · ours | 0.134 ms | 7441.3 | 75.5 | 16 KB |
| pathological :: backticks · markdown-it | 0.164 ms | 6094.5 | 61.9 | 30 KB |
| pathological :: many backtick runs · ours | 0.836 ms | 1196.4 | 47.9 | 15 KB |
| pathological :: many backtick runs · markdown-it | 4.760 ms | 210.1 | 8.4 | 2.9 MB |
| pathological :: many references · ours | 14.178 ms | 70.5 | 9.8 | 21.5 MB |
| pathological :: many references · markdown-it | 30.094 ms | 33.2 | 4.6 | 26.5 MB |
| pathological :: many colons · ours | 0.334 ms | 2992.4 | 29.9 | 21 KB |
| pathological :: many colons · markdown-it | 1.705 ms | 586.5 | 5.9 | 334 KB |
| pathological :: text directives with unclosed labels · ours | 11.272 ms | 88.7 | 3.5 | 15.8 MB |
| pathological :: text directives with unclosed labels · markdown-it | 73.378 ms | 13.6 | 0.5 | 2.7 MB |
| pathological :: text directives with unclosed attributes · ours | 7.457 ms | 134.1 | 8.0 | 12.1 MB |
| pathological :: text directives with unclosed attributes · markdown-it | 6.526 ms | 153.2 | 9.2 | 2.0 MB |
| pathological :: nested container directives · ours | 5.010 ms | 199.6 | 2.2 | 293 KB |
| pathological :: nested container directives · markdown-it | 1.959 ms | 510.5 | 5.5 | 444 KB |
| pathological :: nested container directives (equal fences) · ours | 97.640 ms | 10.2 | 0.5 | 8.9 MB |
| pathological :: nested container directives (equal fences) · markdown-it | 14.293 ms | 70.0 | 3.5 | 6.5 MB |
| pathological :: www autolink candidates · ours | 0.828 ms | 1207.2 | 72.4 | 91 KB |
| pathological :: www autolink candidates · markdown-it | 7.965 ms | 125.5 | 7.5 | 6.0 MB |
| pathological :: url autolink candidates · ours | 2.657 ms | 376.4 | 33.9 | 503 KB |
| pathological :: url autolink candidates · markdown-it | 19.423 ms | 51.5 | 4.6 | 11.5 MB |
| pathological :: email candidates · ours | 0.243 ms | 4111.4 | 82.2 | 14 KB |
| pathological :: email candidates · markdown-it | 2.415 ms | 414.1 | 8.3 | 664 KB |
| pathological :: long unclosed directive labels · ours | 1.064 ms | 939.9 | 9.8 | 165 KB |
| pathological :: long unclosed directive labels · markdown-it | 0.888 ms | 1126.5 | 11.7 | 35 KB |
| pathological :: unclosed quoted attributes · ours | 0.460 ms | 2175.8 | 87.1 | 20 KB |
| pathological :: unclosed quoted attributes · markdown-it | 0.420 ms | 2383.1 | 95.4 | 88 KB |
| pathological :: reference link label scans · ours | 3.968 ms | 252.0 | 10.1 | 7.6 MB |
| pathological :: reference link label scans · markdown-it | 5.715 ms | 175.0 | 7.0 | 2.3 MB |
| pathological :: blank lines after a deep list · ours | 22.573 ms | 44.3 | 0.5 | 256 KB |
| pathological :: blank lines after a deep list · markdown-it | 0.238 ms | 4194.6 | 42.8 | 1.3 MB |
| pathological :: table with many columns · ours | 10.573 ms | 94.6 | 5.7 | 24.0 MB |
| pathological :: table with many columns · markdown-it | 32.694 ms | 30.6 | 1.8 | 31.1 MB |
| pathological :: NUL characters · ours | 0.479 ms | 2086.9 | 41.7 | 701 KB |
| pathological :: NUL characters · markdown-it | 0.544 ms | 1836.8 | 36.7 | 685 KB |

## Phase 9 (performance) — Bun 1.4.3 (JavaScriptCore) — 2026-10-20

| Benchmark | avg | ops/s | MB/s | heap/op |
|---|---:|---:|---:|---:|
| parse · corpus (24 files) :: ours | 12.876 ms | 77.7 | 92.7 | 4.7 MB |
| parse · corpus (24 files) :: ours (with a directive registry) | 12.949 ms | 77.2 | 92.1 | 3.8 MB |
| parse · corpus (24 files) :: markdown-it | 56.833 ms | 17.6 | 21.0 | 17.0 MB |
| parse · corpus (24 files) :: marked (lexer) | 111.277 ms | 9.0 | 10.7 | 21.9 MB |
| parse · large (1.19 MB) :: ours | 14.635 ms | 68.3 | 81.5 | 4.7 MB |
| parse · large (1.19 MB) :: ours (with a directive registry) | 15.017 ms | 66.6 | 79.5 | 5.1 MB |
| parse · large (1.19 MB) :: markdown-it | 61.615 ms | 16.2 | 19.4 | 19.7 MB |
| parse · large (1.19 MB) :: marked (lexer) | 112.833 ms | 8.9 | 10.6 | 21.9 MB |
| render · corpus (24 files) :: ours (toHtml) | 4.226 ms | 236.6 | 282.3 | 1.3 MB |
| render · corpus (24 files) :: ours (toText) | 3.566 ms | 280.4 | 334.5 | 999 KB |
| render · corpus (24 files) :: ours (toElements) | 3.067 ms | 326.1 | 389.0 | 593 KB |
| render · corpus (24 files) :: ours (direct walker baseline) | 5.129 ms | 195.0 | 232.6 | 2.1 MB |
| render · corpus (24 files) :: markdown-it | 5.258 ms | 190.2 | 226.9 | 1.7 MB |
| render · corpus (24 files) :: marked (parser) | 4.999 ms | 200.0 | 238.7 | 1.7 MB |
| render · large (1.19 MB) :: ours (toHtml) | 7.868 ms | 127.1 | 151.6 | 2.6 MB |
| render · large (1.19 MB) :: ours (toText) | 6.853 ms | 145.9 | 174.1 | 2.8 MB |
| render · large (1.19 MB) :: ours (toElements) | 3.246 ms | 308.0 | 367.5 | 794 KB |
| render · large (1.19 MB) :: ours (direct walker baseline) | 5.089 ms | 196.5 | 234.5 | 2.3 MB |
| render · large (1.19 MB) :: markdown-it | 5.302 ms | 188.6 | 225.0 | 1.6 MB |
| render · large (1.19 MB) :: marked (parser) | 4.962 ms | 201.5 | 240.5 | 1.7 MB |
| e2e · corpus (24 files) :: ours | 18.313 ms | 54.6 | 65.2 | 4.8 MB |
| e2e · corpus (24 files) :: Bun.markdown (native) | 10.425 ms | 95.9 | 114.4 | 3.0 MB |
| e2e · corpus (24 files) :: markdown-it | 63.584 ms | 15.7 | 18.8 | 18.1 MB |
| e2e · corpus (24 files) :: marked | 115.547 ms | 8.7 | 10.3 | 25.2 MB |
| e2e · corpus (24 files) :: micromark | 809.102 ms | 1.2 | 1.5 | 43.9 MB |
| e2e · large (1.19 MB) :: ours | 20.624 ms | 48.5 | 57.9 | 8.2 MB |
| e2e · large (1.19 MB) :: Bun.markdown (native) | 10.284 ms | 97.2 | 116.0 | 3.0 MB |
| e2e · large (1.19 MB) :: markdown-it | 69.422 ms | 14.4 | 17.2 | 21.8 MB |
| e2e · large (1.19 MB) :: marked | 120.223 ms | 8.3 | 9.9 | 28.0 MB |
| e2e · large (1.19 MB) :: micromark | 1110.870 ms | 0.9 | 1.1 | 102.1 MB |
| pathological :: nested strong emph · ours | 15.285 ms | 65.4 | 9.2 | 11.5 MB |
| pathological :: nested strong emph · markdown-it | 22.747 ms | 44.0 | 6.2 | 10.5 MB |
| pathological :: many emph closers, no openers · ours | 1.905 ms | 525.0 | 15.8 | 1.9 MB |
| pathological :: many emph closers, no openers · markdown-it | 3.877 ms | 257.9 | 7.7 | 1.8 MB |
| pathological :: many emph openers, no closers · ours | 1.823 ms | 548.6 | 16.5 | 1.8 MB |
| pathological :: many emph openers, no closers · markdown-it | 3.598 ms | 278.0 | 8.3 | 1.6 MB |
| pathological :: many * runs · ours | 0.021 ms | 48150.0 | 481.5 | 6 KB |
| pathological :: many * runs · markdown-it | 0.039 ms | 25612.7 | 256.1 | 8 KB |
| pathological :: many _ runs · ours | 0.021 ms | 48422.3 | 484.2 | 7 KB |
| pathological :: many _ runs · markdown-it | 0.038 ms | 26294.6 | 262.9 | 7 KB |
| pathological :: mismatched openers and closers · ours | 3.997 ms | 250.2 | 10.0 | 4.3 MB |
| pathological :: mismatched openers and closers · markdown-it | 7.262 ms | 137.7 | 5.5 | 3.6 MB |
| pathological :: openers and closers multiple of 3 · ours | 1.893 ms | 528.3 | 15.9 | 2.0 MB |
| pathological :: openers and closers multiple of 3 · markdown-it | 3.844 ms | 260.2 | 7.8 | 1.7 MB |
| pathological :: link openers and emph closers · ours | 3.157 ms | 316.7 | 12.7 | 2.8 MB |
| pathological :: link openers and emph closers · markdown-it | 32.370 ms | 30.9 | 1.2 | 5.7 MB |
| pathological :: many link closers, no openers · ours | 0.074 ms | 13458.6 | 269.2 | 10 KB |
| pathological :: many link closers, no openers · markdown-it | 1.063 ms | 941.0 | 18.8 | 493 KB |
| pathological :: many link openers, no closers · ours | 1.792 ms | 558.0 | 11.2 | 1.7 MB |
| pathological :: many link openers, no closers · markdown-it | 19.184 ms | 52.1 | 1.0 | 502 KB |
| pathological :: nested brackets · ours | 1.217 ms | 821.8 | 16.4 | 1.0 MB |
| pathological :: nested brackets · markdown-it | 11.413 ms | 87.6 | 1.8 | 593 KB |
| pathological :: unclosed links A · ours | 2.319 ms | 431.1 | 25.9 | 1.9 MB |
| pathological :: unclosed links A · markdown-it | 5.543 ms | 180.4 | 10.8 | 3.3 MB |
| pathological :: unclosed links B · ours | 3.491 ms | 286.5 | 14.3 | 2.1 MB |
| pathological :: unclosed links B · markdown-it | 5.375 ms | 186.0 | 9.3 | 2.6 MB |
| pathological :: many < · ours | 0.288 ms | 3467.3 | 34.7 | 98 KB |
| pathological :: many < · markdown-it | 1.273 ms | 785.6 | 7.9 | 500 KB |
| pathological :: many <a · ours | 0.575 ms | 1739.8 | 52.2 | 192 KB |
| pathological :: many <a · markdown-it | 2.190 ms | 456.7 | 13.7 | 1.1 MB |
| pathological :: unclosed html comments · ours | 0.384 ms | 2605.3 | 104.2 | 50 KB |
| pathological :: unclosed html comments · markdown-it | 0.047 ms | 21212.3 | 848.5 | 2 KB |
| pathological :: nested block quotes · ours | 1.814 ms | 551.4 | 11.0 | 757 KB |
| pathological :: nested block quotes · markdown-it | 0.054 ms | 18589.8 | 371.8 | 21 KB |
| pathological :: deeply nested lists · ours | 0.187 ms | 5357.4 | 55.2 | 61 KB |
| pathological :: deeply nested lists · markdown-it | 0.114 ms | 8757.9 | 90.2 | 43 KB |
| pathological :: backticks · ours | 0.017 ms | 57351.4 | 582.2 | 10 KB |
| pathological :: backticks · markdown-it | 0.053 ms | 18698.3 | 189.8 | 8 KB |
| pathological :: many backtick runs · ours | 0.164 ms | 6099.4 | 244.0 | 10 KB |
| pathological :: many backtick runs · markdown-it | 2.031 ms | 492.4 | 19.7 | 817 KB |
| pathological :: many references · ours | 7.897 ms | 126.6 | 17.6 | 5.7 MB |
| pathological :: many references · markdown-it | 17.097 ms | 58.5 | 8.1 | 8.1 MB |
| pathological :: many colons · ours | 0.105 ms | 9493.4 | 94.9 | 10 KB |
| pathological :: many colons · markdown-it | 0.870 ms | 1149.8 | 11.5 | 299 KB |
| pathological :: text directives with unclosed labels · ours | 6.208 ms | 161.1 | 6.4 | 4.3 MB |
| pathological :: text directives with unclosed labels · markdown-it | 37.621 ms | 26.6 | 1.1 | 1.2 MB |
| pathological :: text directives with unclosed attributes · ours | 4.404 ms | 227.1 | 13.6 | 2.9 MB |
| pathological :: text directives with unclosed attributes · markdown-it | 3.168 ms | 315.7 | 18.9 | 1.6 MB |
| pathological :: nested container directives · ours | 0.661 ms | 1512.1 | 16.4 | 127 KB |
| pathological :: nested container directives · markdown-it | 1.039 ms | 962.3 | 10.5 | 386 KB |
| pathological :: nested container directives (equal fences) · ours | 28.753 ms | 34.8 | 1.7 | 3.5 MB |
| pathological :: nested container directives (equal fences) · markdown-it | 7.646 ms | 130.8 | 6.5 | 3.4 MB |
| pathological :: www autolink candidates · ours | 0.248 ms | 4034.4 | 242.1 | 72 KB |
| pathological :: www autolink candidates · markdown-it | 3.697 ms | 270.5 | 16.2 | 1.6 MB |
| pathological :: url autolink candidates · ours | 1.517 ms | 659.3 | 59.3 | 1.1 MB |
| pathological :: url autolink candidates · markdown-it | 19.444 ms | 51.4 | 4.6 | 9.0 MB |
| pathological :: email candidates · ours | 0.069 ms | 14526.8 | 290.5 | 10 KB |
| pathological :: email candidates · markdown-it | 2.187 ms | 457.2 | 9.1 | 603 KB |
| pathological :: long unclosed directive labels · ours | 0.487 ms | 2051.9 | 21.3 | 89 KB |
| pathological :: long unclosed directive labels · markdown-it | 0.423 ms | 2364.1 | 24.6 | 23 KB |
| pathological :: unclosed quoted attributes · ours | 0.121 ms | 8288.5 | 331.8 | 12 KB |
| pathological :: unclosed quoted attributes · markdown-it | 0.131 ms | 7648.2 | 306.1 | 73 KB |
| pathological :: reference link label scans · ours | 1.631 ms | 613.0 | 24.5 | 1.7 MB |
| pathological :: reference link label scans · markdown-it | 2.961 ms | 337.7 | 13.5 | 1.7 MB |
| pathological :: blank lines after a deep list · ours | 14.471 ms | 69.1 | 0.7 | 106 KB |
| pathological :: blank lines after a deep list · markdown-it | 0.242 ms | 4138.0 | 42.2 | 188 KB |
| pathological :: table with many columns · ours | 5.414 ms | 184.7 | 11.1 | 2.4 MB |
| pathological :: table with many columns · markdown-it | 14.595 ms | 68.5 | 4.1 | 6.6 MB |
| pathological :: NUL characters · ours | 0.221 ms | 4517.0 | 90.3 | 51 KB |
| pathological :: NUL characters · markdown-it | 0.559 ms | 1789.1 | 35.8 | 80 KB |

## Phase 9 (performance) — Node 24.21.0 (V8) — 2026-10-20

| Benchmark | avg | ops/s | MB/s | heap/op |
|---|---:|---:|---:|---:|
| parse · corpus (24 files) :: ours | 29.064 ms | 34.4 | 41.1 | 12.7 MB |
| parse · corpus (24 files) :: ours (with a directive registry) | 24.218 ms | 41.3 | 49.3 | 13.3 MB |
| parse · corpus (24 files) :: markdown-it | 72.600 ms | 13.8 | 16.4 | 11.9 MB |
| parse · corpus (24 files) :: marked (lexer) | 69.003 ms | 14.5 | 17.3 | 42.6 MB |
| parse · large (1.19 MB) :: ours | 25.305 ms | 39.5 | 47.2 | 13.0 MB |
| parse · large (1.19 MB) :: ours (with a directive registry) | 25.474 ms | 39.3 | 46.8 | 12.7 MB |
| parse · large (1.19 MB) :: markdown-it | 77.008 ms | 13.0 | 15.5 | 17.2 MB |
| parse · large (1.19 MB) :: marked (lexer) | 70.376 ms | 14.2 | 17.0 | 45.1 MB |
| render · corpus (24 files) :: ours (toHtml) | 5.804 ms | 172.3 | 205.6 | 7.3 MB |
| render · corpus (24 files) :: ours (toText) | 3.934 ms | 254.2 | 303.3 | 7.7 MB |
| render · corpus (24 files) :: ours (toElements) | 2.842 ms | 351.8 | 419.8 | 13.0 MB |
| render · corpus (24 files) :: ours (direct walker baseline) | 7.679 ms | 130.2 | 155.4 | 5.2 MB |
| render · corpus (24 files) :: markdown-it | 4.374 ms | 228.6 | 272.7 | 5.9 MB |
| render · corpus (24 files) :: marked (parser) | 4.156 ms | 240.6 | 287.1 | 4.9 MB |
| render · large (1.19 MB) :: ours (toHtml) | 5.901 ms | 169.4 | 202.2 | 7.2 MB |
| render · large (1.19 MB) :: ours (toText) | 4.065 ms | 246.0 | 293.5 | 7.7 MB |
| render · large (1.19 MB) :: ours (toElements) | 2.834 ms | 352.9 | 421.0 | 13.0 MB |
| render · large (1.19 MB) :: ours (direct walker baseline) | 7.556 ms | 132.3 | 157.9 | 5.2 MB |
| render · large (1.19 MB) :: markdown-it | 4.577 ms | 218.5 | 260.7 | 5.9 MB |
| render · large (1.19 MB) :: marked (parser) | 4.458 ms | 224.3 | 267.7 | 4.9 MB |
| e2e · corpus (24 files) :: ours | 31.182 ms | 32.1 | 38.3 | 19.5 MB |
| e2e · corpus (24 files) :: markdown-it | 75.439 ms | 13.3 | 15.8 | 10.5 MB |
| e2e · corpus (24 files) :: marked | 73.628 ms | 13.6 | 16.2 | 47.4 MB |
| e2e · corpus (24 files) :: micromark | 1170.383 ms | 0.9 | 1.0 | 183.1 MB |
| e2e · large (1.19 MB) :: ours | 32.148 ms | 31.1 | 37.1 | 16.6 MB |
| e2e · large (1.19 MB) :: markdown-it | 85.833 ms | 11.7 | 13.9 | 19.5 MB |
| e2e · large (1.19 MB) :: marked | 76.508 ms | 13.1 | 15.6 | 19.3 MB |
| e2e · large (1.19 MB) :: micromark | 1882.644 ms | 0.5 | 0.6 | 209.1 MB |
| pathological :: nested strong emph · ours | 28.170 ms | 35.5 | 5.0 | 51.5 MB |
| pathological :: nested strong emph · markdown-it | 45.480 ms | 22.0 | 3.1 | 33.4 MB |
| pathological :: many emph closers, no openers · ours | 2.398 ms | 417.0 | 12.5 | 6.7 MB |
| pathological :: many emph closers, no openers · markdown-it | 7.733 ms | 129.3 | 3.9 | 6.0 MB |
| pathological :: many emph openers, no closers · ours | 2.334 ms | 428.5 | 12.9 | 6.7 MB |
| pathological :: many emph openers, no closers · markdown-it | 7.591 ms | 131.7 | 4.0 | 5.9 MB |
| pathological :: many * runs · ours | 0.050 ms | 19957.3 | 199.6 | 13 KB |
| pathological :: many * runs · markdown-it | 0.089 ms | 11243.0 | 112.4 | 176 KB |
| pathological :: many _ runs · ours | 0.045 ms | 22017.4 | 220.2 | 6 KB |
| pathological :: many _ runs · markdown-it | 0.088 ms | 11367.1 | 113.7 | 175 KB |
| pathological :: mismatched openers and closers · ours | 6.865 ms | 145.7 | 5.8 | 14.7 MB |
| pathological :: mismatched openers and closers · markdown-it | 15.427 ms | 64.8 | 2.6 | 11.9 MB |
| pathological :: openers and closers multiple of 3 · ours | 2.432 ms | 411.1 | 12.3 | 6.7 MB |
| pathological :: openers and closers multiple of 3 · markdown-it | 7.670 ms | 130.4 | 3.9 | 6.0 MB |
| pathological :: link openers and emph closers · ours | 4.148 ms | 241.1 | 9.6 | 10.4 MB |
| pathological :: link openers and emph closers · markdown-it | 65.149 ms | 15.3 | 0.6 | 7.7 MB |
| pathological :: many link closers, no openers · ours | 0.215 ms | 4647.6 | 93.0 | 15 KB |
| pathological :: many link closers, no openers · markdown-it | 1.807 ms | 553.4 | 11.1 | 664 KB |
| pathological :: many link openers, no closers · ours | 1.710 ms | 584.6 | 11.7 | 6.2 MB |
| pathological :: many link openers, no closers · markdown-it | 34.953 ms | 28.6 | 0.6 | 1.2 MB |
| pathological :: nested brackets · ours | 1.146 ms | 872.5 | 17.4 | 3.7 MB |
| pathological :: nested brackets · markdown-it | 20.652 ms | 48.4 | 1.0 | 1.0 MB |
| pathological :: unclosed links A · ours | 3.665 ms | 272.9 | 16.4 | 6.9 MB |
| pathological :: unclosed links A · markdown-it | 9.174 ms | 109.0 | 6.5 | 5.7 MB |
| pathological :: unclosed links B · ours | 6.516 ms | 153.5 | 7.7 | 6.2 MB |
| pathological :: unclosed links B · markdown-it | 9.193 ms | 108.8 | 5.4 | 3.5 MB |
| pathological :: many < · ours | 0.455 ms | 2198.1 | 22.0 | 333 KB |
| pathological :: many < · markdown-it | 1.970 ms | 507.5 | 5.1 | 742 KB |
| pathological :: many <a · ours | 0.993 ms | 1007.0 | 30.2 | 892 KB |
| pathological :: many <a · markdown-it | 3.529 ms | 283.3 | 8.5 | 2.0 MB |
| pathological :: unclosed html comments · ours | 0.578 ms | 1731.2 | 69.2 | 56 KB |
| pathological :: unclosed html comments · markdown-it | 0.196 ms | 5091.8 | 203.7 | 3 KB |
| pathological :: nested block quotes · ours | 2.751 ms | 363.5 | 7.3 | 11.1 MB |
| pathological :: nested block quotes · markdown-it | 0.120 ms | 8338.6 | 166.8 | 133 KB |
| pathological :: deeply nested lists · ours | 0.277 ms | 3606.0 | 37.1 | 313 KB |
| pathological :: deeply nested lists · markdown-it | 0.217 ms | 4602.6 | 47.4 | 147 KB |
| pathological :: backticks · ours | 0.141 ms | 7105.4 | 72.1 | 18 KB |
| pathological :: backticks · markdown-it | 0.163 ms | 6133.1 | 62.3 | 31 KB |
| pathological :: many backtick runs · ours | 0.868 ms | 1151.6 | 46.1 | 15 KB |
| pathological :: many backtick runs · markdown-it | 4.786 ms | 208.9 | 8.4 | 2.9 MB |
| pathological :: many references · ours | 13.709 ms | 72.9 | 10.1 | 20.1 MB |
| pathological :: many references · markdown-it | 30.730 ms | 32.5 | 4.5 | 26.4 MB |
| pathological :: many colons · ours | 0.364 ms | 2743.6 | 27.4 | 20 KB |
| pathological :: many colons · markdown-it | 1.516 ms | 659.8 | 6.6 | 336 KB |
| pathological :: text directives with unclosed labels · ours | 11.544 ms | 86.6 | 3.5 | 15.9 MB |
| pathological :: text directives with unclosed labels · markdown-it | 73.299 ms | 13.6 | 0.5 | 2.7 MB |
| pathological :: text directives with unclosed attributes · ours | 7.843 ms | 127.5 | 7.7 | 12.2 MB |
| pathological :: text directives with unclosed attributes · markdown-it | 6.185 ms | 161.7 | 9.7 | 2.0 MB |
| pathological :: nested container directives · ours | 5.037 ms | 198.5 | 2.2 | 292 KB |
| pathological :: nested container directives · markdown-it | 1.747 ms | 572.4 | 6.2 | 445 KB |
| pathological :: nested container directives (equal fences) · ours | 97.405 ms | 10.3 | 0.5 | 9.0 MB |
| pathological :: nested container directives (equal fences) · markdown-it | 13.787 ms | 72.5 | 3.6 | 6.5 MB |
| pathological :: www autolink candidates · ours | 0.479 ms | 2087.6 | 125.3 | 90 KB |
| pathological :: www autolink candidates · markdown-it | 8.249 ms | 121.2 | 7.3 | 6.0 MB |
| pathological :: url autolink candidates · ours | 2.758 ms | 362.5 | 32.6 | 506 KB |
| pathological :: url autolink candidates · markdown-it | 18.780 ms | 53.2 | 4.8 | 11.5 MB |
| pathological :: email candidates · ours | 0.250 ms | 4000.8 | 80.0 | 14 KB |
| pathological :: email candidates · markdown-it | 2.153 ms | 464.4 | 9.3 | 664 KB |
| pathological :: long unclosed directive labels · ours | 1.029 ms | 971.7 | 10.1 | 158 KB |
| pathological :: long unclosed directive labels · markdown-it | 0.898 ms | 1114.2 | 11.6 | 35 KB |
| pathological :: unclosed quoted attributes · ours | 0.460 ms | 2176.0 | 87.1 | 19 KB |
| pathological :: unclosed quoted attributes · markdown-it | 0.414 ms | 2415.6 | 96.7 | 88 KB |
| pathological :: reference link label scans · ours | 2.093 ms | 477.8 | 19.1 | 6.2 MB |
| pathological :: reference link label scans · markdown-it | 5.143 ms | 194.4 | 7.8 | 2.3 MB |
| pathological :: blank lines after a deep list · ours | 18.650 ms | 53.6 | 0.5 | 229 KB |
| pathological :: blank lines after a deep list · markdown-it | 0.245 ms | 4089.3 | 41.7 | 1.3 MB |
| pathological :: table with many columns · ours | 10.923 ms | 91.5 | 5.5 | 18.6 MB |
| pathological :: table with many columns · markdown-it | 32.740 ms | 30.5 | 1.8 | 31.1 MB |
| pathological :: NUL characters · ours | 0.489 ms | 2046.4 | 40.9 | 701 KB |
| pathological :: NUL characters · markdown-it | 0.543 ms | 1842.6 | 36.9 | 685 KB |

## Phase 9 summary (before → after)

MB/s on the 24-file corpus from the mitata rows above (Phase 8 → Phase 9):

| | Bun (JavaScriptCore) | Node (V8) |
|---|---|---|
| parse | 74.1 → 92.7 (+25%) | 39.6 → 41.1 (+4%)\* |
| parse, 1.19 MB file | 65.2 → 81.5 (+25%) | 41.8 → 47.2 (+13%) |
| toHtml | 276.6 → 282.3 (+2%) | 202.0 → 205.6 (+2%) |
| e2e | 53.2 → 65.2 (+23%) | 35.4 → 38.3 (+8%) |
| e2e, 1.19 MB file | 51.1 → 57.9 (+13%) | 32.8 → 37.1 (+13%) |

\* The corpus parse row is noisy under Node: it runs first in its group, and the "with a directive registry" row, which takes the same code path, runs 20% faster after it (49.3 MB/s). The steady-state loop in `bench/profile/run.ts` (quiet machine, 5 s) is more stable:

| | Bun | Node |
|---|---|---|
| parse | 75.6 → 88.5 (+17%) | 46.4 → 51.8 (+12%) |
| render (before → after R3) | 285 → 287 (±0%) | 176 → 209 (+19%) |

- **Pathological shapes:** they were compared head-to-head against the committed phase-8 tree in one process (DECISIONS R2). None is slower by more than 5% on either engine. Bracket- and emphasis-heavy shapes are 10–125% faster.
- **Cross-engine rule:** no change kept in phase 9 slows one engine by more than 5%. The two that did are recorded in DECISIONS R2.


## Phase 9, after the profiling loop — Bun 1.4.3 (JavaScriptCore) — 2026-10-21

| Benchmark | avg | ops/s | MB/s | heap/op |
|---|---:|---:|---:|---:|
| parse · corpus (24 files) :: ours | 11.417 ms | 87.6 | 104.5 | 4.0 MB |
| parse · corpus (24 files) :: ours (with a directive registry) | 11.378 ms | 87.9 | 104.9 | 3.4 MB |
| parse · corpus (24 files) :: markdown-it | 59.249 ms | 16.9 | 20.1 | 20.9 MB |
| parse · corpus (24 files) :: marked (lexer) | 87.598 ms | 11.4 | 13.6 | 23.2 MB |
| parse · large (1.19 MB) :: ours | 12.955 ms | 77.2 | 92.1 | 3.7 MB |
| parse · large (1.19 MB) :: ours (with a directive registry) | 13.090 ms | 76.4 | 91.1 | 3.7 MB |
| parse · large (1.19 MB) :: markdown-it | 62.847 ms | 15.9 | 19.0 | 15.5 MB |
| parse · large (1.19 MB) :: marked (lexer) | 89.755 ms | 11.1 | 13.3 | 22.1 MB |
| render · corpus (24 files) :: ours (toHtml) | 3.370 ms | 296.7 | 354.0 | 1.0 MB |
| render · corpus (24 files) :: ours (toText) | 2.881 ms | 347.2 | 414.2 | 661 KB |
| render · corpus (24 files) :: ours (toElements) | 2.629 ms | 380.4 | 453.8 | 587 KB |
| render · corpus (24 files) :: ours (direct walker baseline) | 4.772 ms | 209.6 | 250.0 | 1.9 MB |
| render · corpus (24 files) :: markdown-it | 5.130 ms | 194.9 | 232.6 | 1.5 MB |
| render · corpus (24 files) :: marked (parser) | 4.460 ms | 224.2 | 267.5 | 1.5 MB |
| render, flattened output · corpus (24 files) :: ours (toHtml) | 4.713 ms | 212.2 | 253.2 | 1.5 MB |
| render, flattened output · corpus (24 files) :: ours (direct walker baseline) | 5.751 ms | 173.9 | 207.5 | 2.3 MB |
| render, flattened output · corpus (24 files) :: markdown-it | 7.031 ms | 142.2 | 169.7 | 2.2 MB |
| render, flattened output · corpus (24 files) :: marked (parser) | 6.167 ms | 162.2 | 193.5 | 2.3 MB |
| render · large (1.19 MB) :: ours (toHtml) | 3.447 ms | 290.1 | 346.1 | 749 KB |
| render · large (1.19 MB) :: ours (toText) | 3.108 ms | 321.8 | 383.9 | 818 KB |
| render · large (1.19 MB) :: ours (toElements) | 2.724 ms | 367.2 | 438.1 | 823 KB |
| render · large (1.19 MB) :: ours (direct walker baseline) | 4.745 ms | 210.8 | 251.5 | 2.1 MB |
| render · large (1.19 MB) :: markdown-it | 5.482 ms | 182.4 | 217.6 | 1.7 MB |
| render · large (1.19 MB) :: marked (parser) | 4.637 ms | 215.7 | 257.3 | 1.5 MB |
| render, flattened output · large (1.19 MB) :: ours (toHtml) | 4.776 ms | 209.4 | 249.8 | 1.6 MB |
| render, flattened output · large (1.19 MB) :: ours (direct walker baseline) | 6.025 ms | 166.0 | 198.0 | 2.4 MB |
| render, flattened output · large (1.19 MB) :: markdown-it | 7.006 ms | 142.7 | 170.3 | 2.3 MB |
| render, flattened output · large (1.19 MB) :: marked (parser) | 6.983 ms | 143.2 | 170.9 | 2.3 MB |
| e2e · corpus (24 files) :: ours | 15.175 ms | 65.9 | 78.6 | 3.0 MB |
| e2e · corpus (24 files) :: Bun.markdown (native) | 10.451 ms | 95.7 | 114.2 | 3.0 MB |
| e2e · corpus (24 files) :: markdown-it | 64.219 ms | 15.6 | 18.6 | 15.5 MB |
| e2e · corpus (24 files) :: marked | 91.281 ms | 11.0 | 13.1 | 22.4 MB |
| e2e · corpus (24 files) :: micromark | 782.205 ms | 1.3 | 1.5 | 49.7 MB |
| e2e, flattened output · corpus (24 files) :: ours | 16.167 ms | 61.9 | 73.8 | 6.0 MB |
| e2e, flattened output · corpus (24 files) :: Bun.markdown (native) | 10.384 ms | 96.3 | 114.9 | 2.9 MB |
| e2e, flattened output · corpus (24 files) :: markdown-it | 65.700 ms | 15.2 | 18.2 | 25.9 MB |
| e2e, flattened output · corpus (24 files) :: marked | 93.084 ms | 10.7 | 12.8 | 26.8 MB |
| e2e · large (1.19 MB) :: ours | 17.138 ms | 58.3 | 69.6 | 7.3 MB |
| e2e · large (1.19 MB) :: Bun.markdown (native) | 10.292 ms | 97.2 | 115.9 | 3.0 MB |
| e2e · large (1.19 MB) :: markdown-it | 69.711 ms | 14.3 | 17.1 | 26.3 MB |
| e2e · large (1.19 MB) :: marked | 96.329 ms | 10.4 | 12.4 | 31.4 MB |
| e2e · large (1.19 MB) :: micromark | 1111.201 ms | 0.9 | 1.1 | 146.7 MB |
| e2e, flattened output · large (1.19 MB) :: ours | 18.626 ms | 53.7 | 64.1 | 9.4 MB |
| e2e, flattened output · large (1.19 MB) :: Bun.markdown (native) | 10.349 ms | 96.6 | 115.3 | 3.0 MB |
| e2e, flattened output · large (1.19 MB) :: markdown-it | 73.535 ms | 13.6 | 16.2 | 29.9 MB |
| e2e, flattened output · large (1.19 MB) :: marked | 98.447 ms | 10.2 | 12.1 | 35.4 MB |
| pathological :: nested strong emph · ours | 13.379 ms | 74.7 | 10.5 | 13.6 MB |
| pathological :: nested strong emph · markdown-it | 21.317 ms | 46.9 | 6.6 | 11.9 MB |
| pathological :: many emph closers, no openers · ours | 1.781 ms | 561.3 | 16.8 | 1.9 MB |
| pathological :: many emph closers, no openers · markdown-it | 3.811 ms | 262.4 | 7.9 | 2.0 MB |
| pathological :: many emph openers, no closers · ours | 1.701 ms | 587.8 | 17.6 | 1.8 MB |
| pathological :: many emph openers, no closers · markdown-it | 3.622 ms | 276.1 | 8.3 | 2.0 MB |
| pathological :: many * runs · ours | 0.020 ms | 49814.6 | 498.1 | 8 KB |
| pathological :: many * runs · markdown-it | 0.037 ms | 27128.9 | 271.3 | 15 KB |
| pathological :: many _ runs · ours | 0.020 ms | 49844.0 | 498.4 | 8 KB |
| pathological :: many _ runs · markdown-it | 0.036 ms | 27491.3 | 274.9 | 18 KB |
| pathological :: mismatched openers and closers · ours | 3.620 ms | 276.3 | 11.1 | 4.0 MB |
| pathological :: mismatched openers and closers · markdown-it | 7.080 ms | 141.2 | 5.6 | 4.2 MB |
| pathological :: openers and closers multiple of 3 · ours | 1.722 ms | 580.7 | 17.4 | 1.8 MB |
| pathological :: openers and closers multiple of 3 · markdown-it | 3.783 ms | 264.4 | 7.9 | 2.0 MB |
| pathological :: link openers and emph closers · ours | 2.859 ms | 349.7 | 14.0 | 2.7 MB |
| pathological :: link openers and emph closers · markdown-it | 31.659 ms | 31.6 | 1.3 | 6.1 MB |
| pathological :: many link closers, no openers · ours | 0.077 ms | 12908.7 | 258.2 | 9 KB |
| pathological :: many link closers, no openers · markdown-it | 0.966 ms | 1035.6 | 20.7 | 529 KB |
| pathological :: many link openers, no closers · ours | 1.557 ms | 642.1 | 12.8 | 1.6 MB |
| pathological :: many link openers, no closers · markdown-it | 18.697 ms | 53.5 | 1.1 | 739 KB |
| pathological :: nested brackets · ours | 1.183 ms | 845.5 | 16.9 | 1.2 MB |
| pathological :: nested brackets · markdown-it | 11.032 ms | 90.6 | 1.8 | 650 KB |
| pathological :: unclosed links A · ours | 2.300 ms | 434.8 | 26.1 | 1.9 MB |
| pathological :: unclosed links A · markdown-it | 5.284 ms | 189.2 | 11.4 | 3.6 MB |
| pathological :: unclosed links B · ours | 3.417 ms | 292.7 | 14.6 | 2.1 MB |
| pathological :: unclosed links B · markdown-it | 5.127 ms | 195.0 | 9.8 | 3.0 MB |
| pathological :: many < · ours | 0.288 ms | 3476.9 | 34.8 | 128 KB |
| pathological :: many < · markdown-it | 1.183 ms | 845.3 | 8.5 | 507 KB |
| pathological :: many <a · ours | 0.571 ms | 1750.3 | 52.5 | 240 KB |
| pathological :: many <a · markdown-it | 2.048 ms | 488.3 | 14.7 | 1.1 MB |
| pathological :: unclosed html comments · ours | 0.160 ms | 6259.6 | 250.4 | 49 KB |
| pathological :: unclosed html comments · markdown-it | 0.039 ms | 25600.2 | 1024.0 | 2 KB |
| pathological :: unclosed html constructs per paragraph · ours | 6.288 ms | 159.0 | 16.7 | 2.7 MB |
| pathological :: unclosed html constructs per paragraph · markdown-it | 18.298 ms | 54.7 | 5.7 | 10.5 MB |
| pathological :: nested block quotes · ours | 1.580 ms | 632.8 | 12.7 | 941 KB |
| pathological :: nested block quotes · markdown-it | 0.052 ms | 19224.8 | 384.5 | 25 KB |
| pathological :: deeply nested lists · ours | 0.178 ms | 5617.4 | 57.9 | 77 KB |
| pathological :: deeply nested lists · markdown-it | 0.112 ms | 8917.5 | 91.9 | 52 KB |
| pathological :: backticks · ours | 0.019 ms | 52743.0 | 535.4 | 11 KB |
| pathological :: backticks · markdown-it | 0.051 ms | 19654.8 | 199.5 | 10 KB |
| pathological :: many backtick runs · ours | 0.154 ms | 6494.6 | 259.8 | 8 KB |
| pathological :: many backtick runs · markdown-it | 1.955 ms | 511.5 | 20.5 | 953 KB |
| pathological :: many references · ours | 7.102 ms | 140.8 | 19.6 | 5.8 MB |
| pathological :: many references · markdown-it | 16.956 ms | 59.0 | 8.2 | 9.4 MB |
| pathological :: many colons · ours | 0.053 ms | 18783.2 | 187.8 | 8 KB |
| pathological :: many colons · markdown-it | 0.797 ms | 1254.0 | 12.5 | 311 KB |
| pathological :: text directives with unclosed labels · ours | 5.223 ms | 191.5 | 7.7 | 3.8 MB |
| pathological :: text directives with unclosed labels · markdown-it | 36.844 ms | 27.1 | 1.1 | 1.4 MB |
| pathological :: text directives with unclosed attributes · ours | 3.860 ms | 259.1 | 15.5 | 2.8 MB |
| pathological :: text directives with unclosed attributes · markdown-it | 2.885 ms | 346.7 | 20.8 | 1.7 MB |
| pathological :: nested container directives · ours | 0.569 ms | 1756.4 | 19.1 | 117 KB |
| pathological :: nested container directives · markdown-it | 0.926 ms | 1080.1 | 11.7 | 385 KB |
| pathological :: nested container directives (equal fences) · ours | 21.417 ms | 46.7 | 2.3 | 3.6 MB |
| pathological :: nested container directives (equal fences) · markdown-it | 7.134 ms | 140.2 | 7.0 | 3.6 MB |
| pathological :: www autolink candidates · ours | 0.255 ms | 3927.7 | 235.7 | 70 KB |
| pathological :: www autolink candidates · markdown-it | 3.523 ms | 283.8 | 17.0 | 1.8 MB |
| pathological :: url autolink candidates · ours | 1.509 ms | 662.7 | 59.6 | 1.1 MB |
| pathological :: url autolink candidates · markdown-it | 18.246 ms | 54.8 | 4.9 | 9.9 MB |
| pathological :: email candidates · ours | 0.075 ms | 13402.4 | 268.0 | 10 KB |
| pathological :: email candidates · markdown-it | 1.829 ms | 546.9 | 10.9 | 593 KB |
| pathological :: long unclosed directive labels · ours | 0.414 ms | 2416.5 | 25.1 | 88 KB |
| pathological :: long unclosed directive labels · markdown-it | 0.403 ms | 2481.8 | 25.8 | 24 KB |
| pathological :: unclosed quoted attributes · ours | 0.092 ms | 10894.0 | 436.1 | 11 KB |
| pathological :: unclosed quoted attributes · markdown-it | 0.116 ms | 8644.2 | 346.0 | 77 KB |
| pathological :: reference link label scans · ours | 1.418 ms | 705.3 | 28.2 | 1.5 MB |
| pathological :: reference link label scans · markdown-it | 2.640 ms | 378.8 | 15.2 | 1.7 MB |
| pathological :: blank lines after a deep list · ours | 14.655 ms | 68.2 | 0.7 | 96 KB |
| pathological :: blank lines after a deep list · markdown-it | 0.254 ms | 3940.5 | 40.2 | 257 KB |
| pathological :: table with many columns · ours | 4.311 ms | 232.0 | 13.9 | 2.1 MB |
| pathological :: table with many columns · markdown-it | 14.509 ms | 68.9 | 4.1 | 7.4 MB |
| pathological :: NUL characters · ours | 0.233 ms | 4295.9 | 85.9 | 50 KB |
| pathological :: NUL characters · markdown-it | 0.593 ms | 1686.4 | 33.7 | 81 KB |

## Phase 9, after the profiling loop — Node 24.21.0 (V8) — 2026-10-21

| Benchmark | avg | ops/s | MB/s | heap/op |
|---|---:|---:|---:|---:|
| parse · corpus (24 files) :: ours | 19.010 ms | 52.6 | 62.8 | 14.9 MB |
| parse · corpus (24 files) :: ours (with a directive registry) | 15.265 ms | 65.5 | 78.2 | 15.6 MB |
| parse · corpus (24 files) :: markdown-it | 71.646 ms | 14.0 | 16.7 | 12.0 MB |
| parse · corpus (24 files) :: marked (lexer) | 69.691 ms | 14.3 | 17.1 | 42.5 MB |
| parse · large (1.19 MB) :: ours | 16.592 ms | 60.3 | 71.9 | 15.2 MB |
| parse · large (1.19 MB) :: ours (with a directive registry) | 16.766 ms | 59.6 | 71.2 | 15.3 MB |
| parse · large (1.19 MB) :: markdown-it | 76.738 ms | 13.0 | 15.5 | 17.4 MB |
| parse · large (1.19 MB) :: marked (lexer) | 69.726 ms | 14.3 | 17.1 | 45.1 MB |
| render · corpus (24 files) :: ours (toHtml) | 4.031 ms | 248.1 | 296.0 | 7.5 MB |
| render · corpus (24 files) :: ours (toText) | 3.267 ms | 306.1 | 365.2 | 7.7 MB |
| render · corpus (24 files) :: ours (toElements) | 2.265 ms | 441.4 | 526.7 | 13.0 MB |
| render · corpus (24 files) :: ours (direct walker baseline) | 6.402 ms | 156.2 | 186.4 | 5.4 MB |
| render · corpus (24 files) :: markdown-it | 4.394 ms | 227.6 | 271.5 | 5.9 MB |
| render · corpus (24 files) :: marked (parser) | 4.218 ms | 237.1 | 282.9 | 4.9 MB |
| render, flattened output · corpus (24 files) :: ours (toHtml) | 6.336 ms | 157.8 | 188.3 | 10.3 MB |
| render, flattened output · corpus (24 files) :: ours (direct walker baseline) | 8.227 ms | 121.6 | 145.0 | 8.2 MB |
| render, flattened output · corpus (24 files) :: markdown-it | 6.660 ms | 150.2 | 179.2 | 8.7 MB |
| render, flattened output · corpus (24 files) :: marked (parser) | 6.284 ms | 159.1 | 189.9 | 7.7 MB |
| render · large (1.19 MB) :: ours (toHtml) | 3.866 ms | 258.7 | 308.6 | 7.4 MB |
| render · large (1.19 MB) :: ours (toText) | 3.453 ms | 289.6 | 345.6 | 7.7 MB |
| render · large (1.19 MB) :: ours (toElements) | 2.288 ms | 437.1 | 521.5 | 13.0 MB |
| render · large (1.19 MB) :: ours (direct walker baseline) | 6.350 ms | 157.5 | 187.9 | 5.4 MB |
| render · large (1.19 MB) :: markdown-it | 4.494 ms | 222.5 | 265.5 | 5.9 MB |
| render · large (1.19 MB) :: marked (parser) | 4.213 ms | 237.4 | 283.2 | 4.9 MB |
| render, flattened output · large (1.19 MB) :: ours (toHtml) | 6.388 ms | 156.5 | 186.8 | 10.3 MB |
| render, flattened output · large (1.19 MB) :: ours (direct walker baseline) | 8.430 ms | 118.6 | 141.5 | 8.2 MB |
| render, flattened output · large (1.19 MB) :: markdown-it | 6.871 ms | 145.5 | 173.6 | 8.7 MB |
| render, flattened output · large (1.19 MB) :: marked (parser) | 6.393 ms | 156.4 | 186.6 | 7.8 MB |
| e2e · corpus (24 files) :: ours | 20.243 ms | 49.4 | 58.9 | 23.9 MB |
| e2e · corpus (24 files) :: markdown-it | 75.594 ms | 13.2 | 15.8 | 10.6 MB |
| e2e · corpus (24 files) :: marked | 72.394 ms | 13.8 | 16.5 | 47.4 MB |
| e2e · corpus (24 files) :: micromark | 1173.356 ms | 0.9 | 1.0 | 182.3 MB |
| e2e, flattened output · corpus (24 files) :: ours | 21.980 ms | 45.5 | 54.3 | 26.6 MB |
| e2e, flattened output · corpus (24 files) :: markdown-it | 77.519 ms | 12.9 | 15.4 | 10.9 MB |
| e2e, flattened output · corpus (24 files) :: marked | 75.219 ms | 13.3 | 15.9 | 50.3 MB |
| e2e · large (1.19 MB) :: ours | 21.692 ms | 46.1 | 55.0 | 23.5 MB |
| e2e · large (1.19 MB) :: markdown-it | 82.034 ms | 12.2 | 14.5 | 18.5 MB |
| e2e · large (1.19 MB) :: marked | 76.240 ms | 13.1 | 15.6 | 19.2 MB |
| e2e · large (1.19 MB) :: micromark | 1880.607 ms | 0.5 | 0.6 | 202.6 MB |
| e2e, flattened output · large (1.19 MB) :: ours | 24.790 ms | 40.3 | 48.1 | 26.3 MB |
| e2e, flattened output · large (1.19 MB) :: markdown-it | 86.121 ms | 11.6 | 13.9 | 19.5 MB |
| e2e, flattened output · large (1.19 MB) :: marked | 77.835 ms | 12.8 | 15.3 | 20.3 MB |
| pathological :: nested strong emph · ours | 22.070 ms | 45.3 | 6.3 | 48.4 MB |
| pathological :: nested strong emph · markdown-it | 44.573 ms | 22.4 | 3.1 | 21.3 MB |
| pathological :: many emph closers, no openers · ours | 1.815 ms | 550.8 | 16.5 | 6.1 MB |
| pathological :: many emph closers, no openers · markdown-it | 7.109 ms | 140.7 | 4.2 | 6.0 MB |
| pathological :: many emph openers, no closers · ours | 1.746 ms | 572.6 | 17.2 | 6.1 MB |
| pathological :: many emph openers, no closers · markdown-it | 6.993 ms | 143.0 | 4.3 | 6.0 MB |
| pathological :: many * runs · ours | 0.049 ms | 20383.5 | 203.8 | 7 KB |
| pathological :: many * runs · markdown-it | 0.087 ms | 11474.6 | 114.7 | 175 KB |
| pathological :: many _ runs · ours | 0.048 ms | 20631.5 | 206.3 | 7 KB |
| pathological :: many _ runs · markdown-it | 0.087 ms | 11491.4 | 114.9 | 176 KB |
| pathological :: mismatched openers and closers · ours | 5.664 ms | 176.5 | 7.1 | 13.5 MB |
| pathological :: mismatched openers and closers · markdown-it | 14.255 ms | 70.1 | 2.8 | 11.9 MB |
| pathological :: openers and closers multiple of 3 · ours | 1.755 ms | 569.9 | 17.1 | 6.1 MB |
| pathological :: openers and closers multiple of 3 · markdown-it | 6.988 ms | 143.1 | 4.3 | 6.0 MB |
| pathological :: link openers and emph closers · ours | 3.100 ms | 322.6 | 12.9 | 9.7 MB |
| pathological :: link openers and emph closers · markdown-it | 60.420 ms | 16.6 | 0.7 | 7.7 MB |
| pathological :: many link closers, no openers · ours | 0.119 ms | 8369.3 | 167.4 | 10 KB |
| pathological :: many link closers, no openers · markdown-it | 1.210 ms | 826.3 | 16.5 | 664 KB |
| pathological :: many link openers, no closers · ours | 1.353 ms | 739.0 | 14.8 | 5.5 MB |
| pathological :: many link openers, no closers · markdown-it | 35.073 ms | 28.5 | 0.6 | 1.2 MB |
| pathological :: nested brackets · ours | 0.665 ms | 1503.0 | 30.1 | 3.4 MB |
| pathological :: nested brackets · markdown-it | 19.575 ms | 51.1 | 1.0 | 1.0 MB |
| pathological :: unclosed links A · ours | 3.381 ms | 295.8 | 17.7 | 6.8 MB |
| pathological :: unclosed links A · markdown-it | 7.021 ms | 142.4 | 8.5 | 5.7 MB |
| pathological :: unclosed links B · ours | 6.017 ms | 166.2 | 8.3 | 5.5 MB |
| pathological :: unclosed links B · markdown-it | 8.070 ms | 123.9 | 6.2 | 3.5 MB |
| pathological :: many < · ours | 0.374 ms | 2673.3 | 26.7 | 330 KB |
| pathological :: many < · markdown-it | 1.381 ms | 724.2 | 7.2 | 742 KB |
| pathological :: many <a · ours | 0.902 ms | 1108.1 | 33.2 | 890 KB |
| pathological :: many <a · markdown-it | 2.922 ms | 342.2 | 10.3 | 2.0 MB |
| pathological :: unclosed html comments · ours | 0.319 ms | 3130.3 | 125.2 | 53 KB |
| pathological :: unclosed html comments · markdown-it | 0.196 ms | 5103.4 | 204.1 | 2 KB |
| pathological :: unclosed html constructs per paragraph · ours | 7.813 ms | 128.0 | 13.4 | 11.6 MB |
| pathological :: unclosed html constructs per paragraph · markdown-it | 28.966 ms | 34.5 | 3.6 | 23.9 MB |
| pathological :: nested block quotes · ours | 1.663 ms | 601.3 | 12.0 | 11.2 MB |
| pathological :: nested block quotes · markdown-it | 0.118 ms | 8482.2 | 169.7 | 132 KB |
| pathological :: deeply nested lists · ours | 0.261 ms | 3834.1 | 39.5 | 289 KB |
| pathological :: deeply nested lists · markdown-it | 0.207 ms | 4822.4 | 49.7 | 140 KB |
| pathological :: backticks · ours | 0.041 ms | 24400.2 | 247.7 | 13 KB |
| pathological :: backticks · markdown-it | 0.113 ms | 8846.7 | 89.8 | 30 KB |
| pathological :: many backtick runs · ours | 0.297 ms | 3366.7 | 134.7 | 11 KB |
| pathological :: many backtick runs · markdown-it | 4.433 ms | 225.6 | 9.0 | 2.9 MB |
| pathological :: many references · ours | 11.154 ms | 89.7 | 12.5 | 19.3 MB |
| pathological :: many references · markdown-it | 29.642 ms | 33.7 | 4.7 | 26.4 MB |
| pathological :: many colons · ours | 0.115 ms | 8686.0 | 86.9 | 12 KB |
| pathological :: many colons · markdown-it | 0.946 ms | 1056.9 | 10.6 | 334 KB |
| pathological :: text directives with unclosed labels · ours | 9.593 ms | 104.2 | 4.2 | 15.2 MB |
| pathological :: text directives with unclosed labels · markdown-it | 70.714 ms | 14.1 | 0.6 | 2.7 MB |
| pathological :: text directives with unclosed attributes · ours | 5.975 ms | 167.4 | 10.0 | 11.7 MB |
| pathological :: text directives with unclosed attributes · markdown-it | 3.760 ms | 266.0 | 16.0 | 2.0 MB |
| pathological :: nested container directives · ours | 1.266 ms | 790.0 | 8.6 | 216 KB |
| pathological :: nested container directives · markdown-it | 1.101 ms | 908.1 | 9.9 | 441 KB |
| pathological :: nested container directives (equal fences) · ours | 40.295 ms | 24.8 | 1.2 | 8.5 MB |
| pathological :: nested container directives (equal fences) · markdown-it | 11.439 ms | 87.4 | 4.4 | 6.5 MB |
| pathological :: www autolink candidates · ours | 0.500 ms | 1998.0 | 119.9 | 88 KB |
| pathological :: www autolink candidates · markdown-it | 6.983 ms | 143.2 | 8.6 | 6.0 MB |
| pathological :: url autolink candidates · ours | 1.643 ms | 608.5 | 54.8 | 490 KB |
| pathological :: url autolink candidates · markdown-it | 16.316 ms | 61.3 | 5.5 | 11.5 MB |
| pathological :: email candidates · ours | 0.150 ms | 6670.1 | 133.4 | 11 KB |
| pathological :: email candidates · markdown-it | 1.330 ms | 752.0 | 15.0 | 664 KB |
| pathological :: long unclosed directive labels · ours | 0.929 ms | 1076.6 | 11.2 | 146 KB |
| pathological :: long unclosed directive labels · markdown-it | 0.771 ms | 1297.6 | 13.5 | 35 KB |
| pathological :: unclosed quoted attributes · ours | 0.197 ms | 5071.3 | 203.0 | 16 KB |
| pathological :: unclosed quoted attributes · markdown-it | 0.214 ms | 4663.8 | 186.7 | 88 KB |
| pathological :: reference link label scans · ours | 1.572 ms | 636.1 | 25.4 | 5.5 MB |
| pathological :: reference link label scans · markdown-it | 3.438 ms | 290.8 | 11.6 | 2.3 MB |
| pathological :: blank lines after a deep list · ours | 23.490 ms | 42.6 | 0.4 | 210 KB |
| pathological :: blank lines after a deep list · markdown-it | 0.227 ms | 4410.8 | 45.0 | 1.3 MB |
| pathological :: table with many columns · ours | 7.516 ms | 133.0 | 8.0 | 18.9 MB |
| pathological :: table with many columns · markdown-it | 31.975 ms | 31.3 | 1.9 | 31.1 MB |
| pathological :: NUL characters · ours | 0.400 ms | 2502.4 | 50.0 | 699 KB |
| pathological :: NUL characters · markdown-it | 0.461 ms | 2166.9 | 43.3 | 685 KB |

## Phase 9 summary after the profiling loop (Phase 8 → now)

MB/s on the 24-file corpus, from the mitata rows above:

| | Bun (JavaScriptCore) | Node (V8) |
|---|---|---|
| parse | 74.1 → 104.5 (+41%) | 39.6 → 62.8 (+59%)\* |
| toHtml | 276.6 → 354.0 (+28%) | 202.0 → 296.0 (+47%) |
| toText | 322.0 → 414.2 (+29%) | 299.4 → 365.2 (+22%) |
| toElements | 340.0 → 453.8 (+33%) | 417.8 → 526.7 (+26%) |
| e2e | 53.2 → 78.6 (+48%) | 35.4 → 58.9 (+66%) |

\* The Node parse row runs first in its group: the "with a directive registry" row, on the same code path, measures 78.2. The process-level A/B (`bench/profile/abp.ts`, medians of 10 runs) puts Node corpus parse at about 89 MB/s.

Flattened output (new in phase 9: whoever consumes the HTML pays to flatten the rope):

| | Bun | Node |
|---|---|---|
| render, ours / markdown-it | 253.2 / 169.7 | 188.3 / 179.2 |
| e2e, ours / markdown-it | 73.8 / 18.6 | 54.3 / 15.4 |
| e2e, Bun.markdown (native) | 114.9 | — |

- **Cross-engine rule:** no change kept in phase 9 slows either engine by more than 5% (process-level A/B). The rejected ones are listed in DECISIONS R2 and R7.
- **Pathological shapes:** all 36 were compared against the phase 8 commit at the process level, with 50 k-unit inputs and medians of 4–8 runs per engine. None is slower by more than 3.5%, and 52 of the 72 shape/engine pairs are more than 5% faster: `many colons` +55%, `long unclosed directive labels` +78% on Node, `nested block quotes` +23% on Node.
- **Method:** see DECISIONS R6–R9.

