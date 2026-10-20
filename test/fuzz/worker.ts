// Fuzz worker: checks inputs posted by scripts/fuzz.ts and replies with the result. Runs in
// a Worker so the main thread can kill it on a hang.
import { checkInput } from "./check.ts";

declare const self: Worker;
self.onmessage = (e: MessageEvent<{ id: number; input: string }>) => {
  const failure = checkInput(e.data.input);
  self.postMessage({ id: e.data.id, failure });
};
