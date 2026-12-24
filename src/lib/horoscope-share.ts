import { zodiacSigns, type ZodiacSign } from './big-three-share';
import { activeCardLooks, withCardLook } from './card-look';

/** Null unless it is a real sign. The value reaches a public page and image, so take nothing else. */
export const parseSign = (value: unknown): ZodiacSign | null => typeof value === 'string'
  ? zodiacSigns.find(name => name.toLowerCase() === value.trim().toLowerCase()) ?? null : null;
/** Holds only the Sun sign. The page shows that sign's reading for the day it is opened. */
export const horoscopeLink = (sign: ZodiacSign) => 'https://spellful.com/horoscope?sign=' + sign;
export const horoscopeImage = (sign: ZodiacSign) => withCardLook('https://spellful.com/api/horoscope/og-image?sign=' + sign, activeCardLooks.horoscope);
