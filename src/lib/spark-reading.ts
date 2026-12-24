import { feedResourceSchema, resourceTopic, type FeedResource } from './feed-resource';
import { z } from 'zod';
import { ALL_RUNES } from './rune-data';
import { SPREADS } from './tarot-data';
import { sharedReadingSchema, projectTarot } from './shared-reading';

const angle = z.number().finite().min(0).lt(360);
const synastry = z.object({
  type: z.literal('synastry'),
  mode: z.enum(['romantic', 'friendship']),
  inner: z.array(angle).length(11),
  outer: z.array(angle).length(11),
}).strict();
const natal = z.object({
  type: z.literal('natal'),
  // Both are left out when the birth time is unknown, because they would be guesses.
  ascendant: angle.optional(),
  houses: z.array(angle).length(12).optional(),
  planets: z.array(angle).length(10),
}).strict();

const horoscope = z.object({
  type: z.literal('horoscope'),
  sign: z.enum(['Aries','Taurus','Gemini','Cancer','Leo','Virgo','Libra','Scorpio','Sagittarius','Capricorn','Aquarius','Pisces']),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(value => {
    const parsed = new Date(value + 'T00:00:00Z');
    return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value;
  }),
  headline: z.string().min(1).max(280),
  body: z.string().min(1).max(4000),
}).strict();
export type SharedHoroscope = z.infer<typeof horoscope>;

export function horoscopeSnapshot(forecast: Omit<SharedHoroscope, 'type'>): SharedHoroscope {
  return { type: 'horoscope', sign: forecast.sign, date: forecast.date, headline: forecast.headline, body: forecast.body };
}

const runes = z.object({
  type:z.literal('runes'), spread:z.enum(['daily','path','wisdom']),
  stones:z.array(z.object({symbol:z.string().regex(/^[ᚠ-ᛟ]$/u),reversed:z.boolean()}).strict()).min(1).max(5),
}).strict();
const planetReading = z.object({
  type:z.literal('planet'), planet:z.enum(['sun','moon','mercury','venus','mars','jupiter','saturn','uranus','neptune','pluto']),
  sign:horoscope.shape.sign,
}).strict();
const numerology = z.object({
  type: z.literal('numerology'), label: z.enum(['Life Path', 'Expression']),
  number: z.number().int().refine(n => (n >= 1 && n <= 9) || [11,22,33].includes(n)),
}).strict();
export type SparkReading = z.infer<typeof synastry> | z.infer<typeof runes> | z.infer<typeof planetReading> | z.infer<typeof numerology> | z.infer<typeof natal> | z.infer<typeof sharedReadingSchema> | SharedHoroscope | FeedResource;

export function parseSparkReading(value: unknown): SparkReading | null {
  const resource = feedResourceSchema.safeParse(value);
  if (resource.success) return resource.data;
  const rune = runes.safeParse(value);
  if (rune.success) {
    const {spread,stones}=rune.data;
    const expected = {daily:1,path:3,wisdom:5}[spread];
    if (stones.length !== expected || new Set(stones.map(s => s.symbol)).size !== expected ||
      stones.some(s => !ALL_RUNES.some(r => r.symbol === s.symbol && !(r.noReversed && s.reversed)))) return null;
    return rune.data;
  }
  const planet = planetReading.safeParse(value);
  if (planet.success) return planet.data;
  const number = numerology.safeParse(value);
  if (number.success) return number.data;
  const daily = horoscope.safeParse(value);
  if (daily.success) return daily.data;
  const comparison = synastry.safeParse(value);
  if (comparison.success) return comparison.data;
  const chart = natal.safeParse(value);
  if (chart.success) return chart.data;
  const tarot = sharedReadingSchema.safeParse(value);
  if (!tarot.success) return null;
  const spread = SPREADS.find(item => item.id === tarot.data.spreadType);
  if (!spread || !tarot.data.includePositions || tarot.data.cards.length !== spread.positions.length ||
    tarot.data.cards.some(card => card.displayOrder >= spread.positions.length)) return null;
  return projectTarot(tarot.data) ? tarot.data : null;
}

export function readingTopic(reading: SparkReading | null | undefined): string {
  if (!reading) return '';
  switch (reading.type) {
    case 'resource': return resourceTopic(reading.path) ?? '';
    case 'tarot': return 'Tarot';
    case 'runes': return 'Runes';
    case 'numerology': return 'Numerology';
    default: return 'Astrology';
  }
}
export function defaultReadingAudience(reading: SparkReading | null | undefined): 'public' | 'coven' {
  return reading?.type === 'resource' || reading?.type === 'horoscope' ? 'public' : 'coven';
}
