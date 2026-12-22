import { expect, it } from 'vitest';
import { blockedText } from './community-filter';

it.each(['KILL\u200b yourself', 'Go <b>die</b>', 'send me your verification code', 'Pay me in gift cards to remove the curse'])(
  'filters a harmful submission %s', text => expect(blockedText('Discussion', text)).toBe(true));

it('allows ordinary conversations about spiritual practices', () => {
  expect(blockedText('Protective rituals', 'What do you think about breaking a curse?', undefined)).toBe(false);
});
