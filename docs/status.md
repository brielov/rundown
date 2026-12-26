# Status: rundown 2.0.0

Phase: reviewed (2026-12-26), after the performance pass in docs/perf-log.md. Every yardstick in
docs/design.md passes, and `test/render.test.ts` runs it under `bun test`.
Core 15,066 min / 6,898 gzip / 6,399 brotli (TanStack 17,772 / 7,055 / 6,497).
Speed (ms, v2, Node / Bun): files 16.7 / 14.7, prose-2k 0.047 / 0.037, chat-32k 0.94 / 0.78,
stream-chat-8k/4 4.5 / 4.2. Not the fastest JS engine on html-2k on Node (v2 escapes raw HTML).

v2 is the library: `src/`. v1 is in `test/v1`, only as the reference for `scripts/`. File names in
docs/perf-log.md are from before that move (`src/v2`, `bench/v2`, `scripts/v2-*`).

Open:
- One long open block is parsed again with every piece of a stream: a 25 KB list in
  4-character pieces takes about 4 s in all on Node. A resumable `write` was built and measured
  (21 ms), but costs 1,661 gzip bytes in render + stream, so it was not merged.
