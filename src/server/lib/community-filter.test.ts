import { expect, it } from 'vitest';
import { blockedName, blockedText } from './community-filter';

it.each(['KILL\u200b yourself', 'Go <b>die</b>', 'send me your verification code', 'Pay me in gift cards to remove the curse'])(
  'filters a harmful submission %s', text => expect(blockedText('Discussion', text)).toBe(true));

it('allows ordinary conversations about spiritual practices', () => {
  expect(blockedText('Protective rituals', 'What do you think about breaking a curse?', undefined)).toBe(false);
});

it.each(['send me nudes', 'Watch free porn here', 'selling my nudes', 'gas the jews', 'KYS', 'hope you die', 'trading child porn', 'you tr4nny', 'what a f\u200baggot'])(
  'filters hate and sexual solicitation %s', text => expect(blockedText('Discussion', text)).toBe(true));

it.each([
  'How do you approach sex magic with a partner?', 'A faggot of ash twigs binds the besom', 'I was hurt when someone called me a witch',
  'Queer witches and trans elders welcome', 'Skyclad rituals and nudity in Wicca', 'A spicy herb blend', 'The burning times killed thousands',
  'Kill the lights and light a candle', 'Death card: something must die to be reborn', 'Chinks of light through the trees at dawn',
  'The Nazis tried to exterminate the Jews', 'We should not kill gays or witches, ever',
])('allows %s', text => expect(blockedText('Discussion', text)).toBe(false));

it('checks usernames without blocking ordinary ones', () => {
  expect(blockedName('xF4ggot9')).toBe(true);
  for (const name of ['MoonWitch', 'Nigella', 'KikiHerbs', 'NightRaven']) expect(blockedName(name)).toBe(false);
});
