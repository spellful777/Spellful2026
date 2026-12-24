export const zodiacSigns = ['Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo', 'Libra', 'Scorpio',
  'Sagittarius', 'Capricorn', 'Aquarius', 'Pisces'] as const;
export type ZodiacSign = typeof zodiacSigns[number];
export type BigThree = Record<'sun' | 'moon' | 'rising', ZodiacSign>;

/** Null unless all three are real signs. The values reach a public image, so take nothing else. */
export function parseBigThree(read: (key: string) => unknown): BigThree | null {
  const sign = (key: string) => {
    const value = read(key);
    return typeof value === 'string' ? zodiacSigns.find(name => name.toLowerCase() === value.trim().toLowerCase()) : undefined;
  };
  const sun = sign('sun'), moon = sign('moon'), rising = sign('rising');
  return sun && moon && rising ? { sun, moon, rising } : null;
}

const query = ({ sun, moon, rising }: BigThree) => new URLSearchParams({ sun, moon, rising }).toString();
/** Holds only the three signs. Never add a name, birth date or place to a public link. */
export const bigThreeLink = (signs: BigThree) => 'https://spellful.com/birth-chart?' + query(signs);
export const bigThreeImage = (signs: BigThree) => 'https://spellful.com/api/birth-chart/og-image?' + query(signs);
