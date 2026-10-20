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
