import { activeCardLooks, withCardLook } from './card-look';

export const zodiacSigns = ['Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo', 'Libra', 'Scorpio',
  'Sagittarius', 'Capricorn', 'Aquarius', 'Pisces'] as const;
export type ZodiacSign = typeof zodiacSigns[number];
/** Rising is left out when the birth time is unknown, because it would be a guess. */
export type BigThree = { sun: ZodiacSign; moon: ZodiacSign; rising?: ZodiacSign };

/** Null unless every sign given is real. The values reach a public image, so take nothing else. */
export function parseBigThree(read: (key: string) => unknown): BigThree | null {
  const sign = (key: string) => {
    const value = read(key);
    return typeof value === 'string' ? zodiacSigns.find(name => name.toLowerCase() === value.trim().toLowerCase()) : undefined;
  };
  const sun = sign('sun'), moon = sign('moon'), rising = sign('rising');
  if (!sun || !moon || (!rising && read('rising') != null)) return null;
  return rising ? { sun, moon, rising } : { sun, moon };
}

const query = ({ sun, moon, rising }: BigThree) => new URLSearchParams({ sun, moon, ...(rising && { rising }) }).toString();
/** Holds only the signs. Never add a name, birth date or place to a public link. */
export const bigThreeLink = (signs: BigThree) => 'https://spellful.com/birth-chart?' + query(signs);
export const bigThreeImage = (signs: BigThree) => withCardLook('https://spellful.com/api/birth-chart/og-image?' + query(signs), activeCardLooks.bigThree);
export const bigThreeHeading = (signs: BigThree) => signs.rising ? 'Big Three' : 'Sun and Moon';
export const bigThreeList = ({ sun, moon, rising }: BigThree) => [`${sun} Sun`, `${moon} Moon`, rising && `${rising} Rising`].filter(Boolean).join(', ');
