// Delta debugging (ddmin-style) over characters: shrinks `input` while `fails` keeps
// returning true. Removes chunks of decreasing size, then single characters.
export async function minimize(
  input: string,
  fails: (s: string) => boolean | Promise<boolean>,
): Promise<string> {
  let s = input;
  let chunk = Math.max(1, Math.floor(s.length / 2));
  while (chunk >= 1) {
    let i = 0;
    let removed = false;
    while (i < s.length) {
      const candidate = s.slice(0, i) + s.slice(i + chunk);
      if (candidate.length < s.length && (await fails(candidate))) {
        s = candidate;
        removed = true;
      } else {
        i += chunk;
      }
    }
    if (!removed) chunk = Math.floor(chunk / 2);
  }
  return s;
}
