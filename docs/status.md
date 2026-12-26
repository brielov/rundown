# Status: rundown v2

Phase: reviewed (2026-12-26), after the performance pass in docs/perf-log.md. Every yardstick in
docs/v2-design.md passes, and `test/v2.test.ts` runs v2 under `bun test`.
Core 15,066 min / 6,898 gzip / 6,399 brotli (TanStack 17,772 / 7,055 / 6,497).
Speed (ms, v2, Node / Bun): files 16.7 / 14.7, prose-2k 0.047 / 0.037, chat-32k 0.94 / 0.78,
stream-chat-8k/4 4.5 / 4.2. Not the fastest JS engine on html-2k on Node (v2 escapes raw HTML).

Open:
- Packaging: `package.json` does not export v2, and Node cannot run its TypeScript source.
  First decide whether v2 replaces v1 or ships beside it.
- One long open block is parsed again with every piece of a stream: a 25 KB list in
  4-character pieces takes about 4 s in all on Node. A resumable `write` was built and measured
  (21 ms), but costs 1,661 gzip bytes in render + stream, so it was not merged.
- The v1 faults found on `master`.
