/** Conservative lifecycle timing defaults. These are testable hypotheses, not proven optimal send times. */
export type OnboardingStage = 'first_practice' | 'find_your_people';
export function chooseOnboardingStage(daysSinceJoin: number): OnboardingStage | null {
  if (daysSinceJoin >= 8 && daysSinceJoin <= 20) return 'first_practice';
  if (daysSinceJoin >= 22 && daysSinceJoin <= 35) return 'find_your_people';
  return null;
}

export function maySendOnboarding(opts: {
  stage: OnboardingStage | null;
  recentlyMailed: boolean;
  discoveryConsent: boolean;
  communityConsent: boolean;
}): boolean {
  return opts.stage !== null && !opts.recentlyMailed && opts.discoveryConsent &&
    (opts.stage !== 'find_your_people' || opts.communityConsent);
}
