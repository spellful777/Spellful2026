// The signup form and the account-creation hook share this allowlist.
// Plus offers can only be enabled separately in email preferences.
export const SIGNUP_EMAIL_OPTIONS = [
  { id: 'discovery', label: 'Feature Tips', desc: 'Up to two tips in your first month, then one per quarter. Choose Coven Conversations too for help meeting people.' },
  { id: 'community', label: 'Coven Conversations', desc: 'Up to four prompts a year and a Spellful anniversary greeting. Some prompts include a horoscope if you save your birthday.' },
  { id: 'moon_seasonal', label: 'Moon & Seasonal', desc: 'New moon, full moon and Wheel of the Year rituals.' },
  { id: 'birthday', label: 'Birthday Wishes', desc: 'A personal greeting on your birthday each year.' },
] as const;

export function initialSignupConsent(): Record<string, boolean> {
  return Object.fromEntries(SIGNUP_EMAIL_OPTIONS.map(({ id }) => [id, false]));
}

export function signupEmailChoices(input: unknown) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return [];
  const choices = input as Record<string, unknown>;
  return SIGNUP_EMAIL_OPTIONS.flatMap(({ id }) => {
    const value = choices[id];
    return Object.hasOwn(choices, id) && typeof value === 'boolean' ? [{ id, consented: value }] : [];
  });
}
