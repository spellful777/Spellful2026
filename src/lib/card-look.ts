/**
 * The lettering and wording of the preview cards the server draws (Big Three, horoscope, tarot, posts and profiles).
 * To switch a kind of card, change its entry in `activeCardLooks`. Image addresses carry the choice, so social networks fetch the new card.
 */
export type CardStyleName = 'classic' | 'site' | 'romantic' | 'engraved' | 'gothic';
export type CardWordingName = 'current' | 'magic' | 'curious' | 'simple';
export type CardLook = { style: CardStyleName; wording: CardWordingName };

const siteMatch: CardLook = { style: 'site', wording: 'current' };
export const activeCardLooks: Record<'bigThree' | 'horoscope' | 'tarot' | 'post' | 'profile', CardLook> = {
  bigThree: { style: 'engraved', wording: 'current' }, horoscope: siteMatch, tarot: siteMatch, post: siteMatch, profile: siteMatch,
};

export type Wording = {
  /** `heading` is "Big Three", or "Sun and Moon" when the birth time is unknown. */
  bigThree: (heading: string) => string; bigThreeInvite: string;
  horoscopeLabel: string; horoscopeLine: string; horoscopeInvite: string;
  tarotInvite: string; postInvite: string;
};
export const cardWordings: Record<CardWordingName, Wording> = {
  current: {
    bigThree: heading => `My ${heading}`, bigThreeInvite: 'Cast your free birth chart on Spellful',
    horoscopeLabel: 'Daily horoscope', horoscopeLine: 'See what today holds', horoscopeInvite: 'Read your sign free on Spellful',
    tarotInvite: 'Pull your own cards on Spellful', postInvite: 'Join the conversation on Spellful',
  },
  magic: {
    bigThree: heading => `My ${heading}`, bigThreeInvite: 'Find your magic. Cast your free chart.',
    horoscopeLabel: 'Today’s horoscope', horoscopeLine: 'Your sky, your day', horoscopeInvite: 'Find your magic. Read your sign free.',
    tarotInvite: 'Find your magic. Pull a card.', postInvite: 'Find your people on Spellful',
  },
  curious: {
    bigThree: () => 'Written in My Stars', bigThreeInvite: 'What does your chart say?',
    horoscopeLabel: 'Today’s horoscope', horoscopeLine: 'What do the stars say?', horoscopeInvite: 'What does your sign say today?',
    tarotInvite: 'What will your cards say?', postInvite: 'What would you say?',
  },
  simple: {
    bigThree: heading => `My ${heading}`, bigThreeInvite: 'spellful.com/birth-chart',
    horoscopeLabel: 'Daily horoscope', horoscopeLine: 'Free every day', horoscopeInvite: 'spellful.com/horoscope',
    tarotInvite: 'spellful.com/tarot', postInvite: 'spellful.com',
  },
};

/** Empty for the original look, so addresses already shared stay the same. */
export const cardLookVersion = ({ style, wording }: CardLook) =>
  style === 'classic' && wording === 'current' ? '' : `${style}-${wording}`;
/** Adds the look to an image address. */
export const withCardLook = (url: string, look: CardLook) => {
  const version = cardLookVersion(look);
  return version ? url + (url.includes('?') ? '&' : '?') + 'v=' + version : url;
};
