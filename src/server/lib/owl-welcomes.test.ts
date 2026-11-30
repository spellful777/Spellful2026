// @vitest-environment node
import { expect, it } from 'vitest';
import { owlWelcome, owlWelcomeCount } from './owl-welcomes';

it('delivers all 150 authored greetings with different openings before reusing one', () => {
  expect(owlWelcomeCount).toBe(150);
  const first=Array.from({length:150},(_,i)=>owlWelcome(i+1));
  expect(new Set(first.map(message=>message.split(/[.!?]/)[0])).size).toBe(150);
  expect(first.every(message=>message.length<=220 && !message.includes('volume '))).toBe(true);
});

it('keeps complete welcomes distinct after the first catalog, across editions and at the counter limit', () => {
  const seen = new Set<string>();
  for(let serial=1;serial<=30000;serial++) seen.add(owlWelcome(serial));
  expect(seen.size).toBe(30000);
  expect(owlWelcome(4650)).not.toMatch(/welcome book\.$/);
  expect(owlWelcome(4651)).toMatch(/volume 2/);
  expect(owlWelcome(4294967295)).not.toBe(owlWelcome(4294967294));
  expect(()=>owlWelcome(0)).toThrow();
});
