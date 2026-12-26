// @vitest-environment node
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

// The birth chart calculator once failed for everyone because the policy left out its city lookup.
it('allows every outside address the birth city search calls', () => {
  const allowed = readFileSync('src/server/entry.ts', 'utf8').match(/connectSrc: \[([^\]]+)\]/)![1];
  const called = [...readFileSync('src/lib/birth-place.ts', 'utf8').matchAll(/fetch\([`'"](https:\/\/[^/]+)/g)].map(match => match[1]);
  expect(called.length).toBeGreaterThan(0);
  for (const origin of called) expect(allowed).toContain(`"${origin}"`);
});
