// @vitest-environment node
import { expect, it } from 'vitest';
import { owlWelcome, owlWelcomeCount, perchIntro } from './owl-welcomes';

it('uses all 150 authored openings before the next rotation', () => {
  expect(owlWelcomeCount).toBe(150);
  const first=Array.from({length:150},(_,i)=>owlWelcome(i+1));
  expect(new Set(first.map(g=>g.opening)).size).toBe(150);
  expect(first.every(g=>g.body.length<=220)).toBe(true);
});
it('personalizes the opening sentence and offers different natural intros on a name collision', () => {
  expect(owlWelcome(1,'Brianna').opening).toBe('Welcome to the Coven, Brianna!');
  expect(owlWelcome(151,'June').opening).not.toBe(owlWelcome(1,'June').opening);
  expect(new Set([0,1,2,3].map(i=>owlWelcome(301,'June',i).opening)).size).toBe(4);
});
it('keeps openings distinct for later and unnamed members, without serial numbers in their greeting', () => {
  const seen=new Set<string>();
  for(let serial=1;serial<=30000;serial++) {
    const candidates=[0,1,2,3].map(i=>owlWelcome(serial,'',i).opening);
    const opening=candidates.find(text=>!seen.has(text))??perchIntro(serial);
    expect(seen.has(opening)||/\d|welcome book/.test(opening)).toBe(false);
    seen.add(opening);
  }
  expect(perchIntro(0xffffffff)).not.toBe(perchIntro(0xfffffffe));
  expect(()=>owlWelcome(0)).toThrow();
});
