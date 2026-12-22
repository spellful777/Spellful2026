import { describe, expect, it } from 'vitest';
import { initialSignupConsent, signupEmailChoices } from './signup-email-consent';

describe('signup email choices', () => {
  it('starts with all four choices off and keeps each choice independent', () => {
    const defaults = initialSignupConsent();
    expect(defaults).toEqual({ birthday: false, moon_seasonal: false, community: false, discovery: false });
    for (let mask = 0; mask < 16; mask++) {
      const input = Object.fromEntries(Object.keys(defaults).map((id, i) => [id, Boolean(mask & (1 << i))]));
      const saved = Object.fromEntries(signupEmailChoices(input).map(({ id, consented }) => [id, consented]));
      expect(saved).toEqual(input);
    }
  });

  it('ignores absent, nonboolean, inherited and settings-only choices', () => {
    expect(signupEmailChoices(undefined)).toEqual([]);
    expect(signupEmailChoices({ community: true })).toEqual([{ id: 'community', consented: true }]);
    expect(signupEmailChoices({ discovery: 'false', birthday: 1, plus_offers: true, weekly_digest: true })).toEqual([]);
    expect(signupEmailChoices(Object.create({ discovery: true }))).toEqual([]);
  });
});
