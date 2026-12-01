import { describe, expect, it } from 'vitest';
import { chooseOnboardingStage, maySendOnboarding } from './moments-campaign-policy';

describe('new-member campaign windows', () => {
  it('only offers each stage during its signup-age window', () => {
    expect([0, 7, 8, 20, 21, 22, 35, 36, 365].map(chooseOnboardingStage))
      .toEqual([null, null, 'first_practice', 'first_practice', null, 'find_your_people', 'find_your_people', null, null]);
  });
  it('requires opt-in and respects the quiet period', () => {
    const base = { stage: 'first_practice' as const, discoveryConsent: true, communityConsent: false, recentlyMailed: false };
    expect(maySendOnboarding(base)).toBe(true);
    expect(maySendOnboarding({ ...base, stage: null })).toBe(false);
    expect(maySendOnboarding({ ...base, discoveryConsent: false })).toBe(false);
    expect(maySendOnboarding({ ...base, recentlyMailed: true })).toBe(false);
    expect(maySendOnboarding({ ...base, stage: 'find_your_people' })).toBe(false);
    expect(maySendOnboarding({ ...base, stage: 'find_your_people', communityConsent: true })).toBe(true);
  });
});
