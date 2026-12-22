import { SearchMoonQuarter, NextMoonQuarter, EclipticGeoMoon, Seasons } from 'astronomy-engine';

// ─── Types ────────────────────────────────────────────────────────────────────

export type MoonPhaseEvent = {
  type: 'new_moon' | 'full_moon';
  date: string; // YYYY-MM-DD in the requested timezone
  name: string; // e.g. "New Moon in Scorpio"
};

export type SabbatEvent = {
  type: 'sabbat';
  name: string;   // e.g. "Yule"
  date: string;   // YYYY-MM-DD
  description: string;
};

export type SeasonalEvent = MoonPhaseEvent | SabbatEvent;

const SIGNS = ['Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo', 'Libra', 'Scorpio',
  'Sagittarius', 'Capricorn', 'Aquarius', 'Pisces'];

// Cache astronomical instants, then resolve the calendar day in the member's time zone.
const lunarYears = new Map<number, { instant: Date; type: MoonPhaseEvent['type']; name: string }[]>();
function lunarEvents(year: number) {
  const cached = lunarYears.get(year);
  if (cached) return cached;
  const events = [];
  for (let phase = SearchMoonQuarter(new Date(Date.UTC(year - 1, 11, 30)));
       phase.time.date.getTime() < Date.UTC(year + 1, 0, 2); phase = NextMoonQuarter(phase)) {
    if (phase.quarter !== 0 && phase.quarter !== 2) continue;
    const instant = phase.time.date;
    const type = phase.quarter === 0 ? 'new_moon' as const : 'full_moon' as const;
    const sign = SIGNS[Math.floor(EclipticGeoMoon(instant).lon / 30)];
    events.push({ instant, type, name: (type === 'new_moon' ? 'New Moon' : 'Full Moon') + ' in ' + sign });
  }
  lunarYears.set(year, events);
  return events;
}

function dateFormatter(timezone?: string | null) {
  try { return new Intl.DateTimeFormat('en-CA', { timeZone: timezone || 'UTC' }); }
  catch { return new Intl.DateTimeFormat('en-CA', { timeZone: 'UTC' }); }
}

export function getMoonEventsForYear(year: number, timezone?: string | null): MoonPhaseEvent[] {
  const fmt = dateFormatter(timezone);
  return lunarEvents(year).map(({ instant, type, name }) => ({ date: fmt.format(instant), type, name }))
    .filter(event => Number(event.date.slice(0, 4)) === year);
}

const SABBAT_DEFINITIONS: { name: string; month: number; day: number; description: string }[] = [
  { name: 'Imbolc',      month: 2,  day: 1,  description: 'The first stirrings of spring. A time of purification, new beginnings, and the return of light.' },
  { name: 'Ostara',      month: 3,  day: 20, description: 'Spring equinox. Balance of light and dark, renewal, fertility, and fresh starts.' },
  { name: 'Beltane',     month: 5,  day: 1,  description: 'The height of spring. Fire festivals, abundance, and the union of earth and sky.' },
  { name: 'Litha',       month: 6,  day: 21, description: 'Summer solstice. The longest day, peak of solar power, and celebration of light.' },
  { name: 'Lughnasadh',  month: 8,  day: 1,  description: 'First harvest. Gratitude for abundance, the turning of the wheel toward autumn.' },
  { name: 'Mabon',       month: 9,  day: 22, description: 'Autumn equinox. Second harvest, balance, and preparation for the dark half of the year.' },
  { name: 'Samhain',     month: 10, day: 31, description: "The witch's new year. The veil thins; honor ancestors and release what no longer serves." },
  { name: 'Yule',        month: 12, day: 21, description: 'Winter solstice. The longest night, rebirth of the sun, and the return of light.' },
];

const seasonYears = new Map<number, ReturnType<typeof Seasons>>();
export function getSabbatsForYear(year: number, timezone?: string | null): SabbatEvent[] {
  const seasons = seasonYears.get(year) ?? Seasons(year);
  seasonYears.set(year, seasons);
  const instants: Record<string, Date> = { Ostara: seasons.mar_equinox.date, Litha: seasons.jun_solstice.date,
    Mabon: seasons.sep_equinox.date, Yule: seasons.dec_solstice.date };
  const fmt = dateFormatter(timezone);
  return SABBAT_DEFINITIONS.map(s => ({
    type: 'sabbat', name: s.name, description: s.description,
    date: instants[s.name] ? fmt.format(instants[s.name]) : [year, String(s.month).padStart(2, '0'), String(s.day).padStart(2, '0')].join('-'),
  }));
}

// ─── Birthday Matcher ─────────────────────────────────────────────────────────

/**
 * Returns true if the user's birthday (stored as YYYY-MM-DD or MM-DD) falls
 * on the given date string (YYYY-MM-DD), ignoring year.
 */
export function isBirthdayToday(birthDate: string, todayIso: string): boolean {
  if (!birthDate || !todayIso) return false;
  // Normalize: extract MM-DD from either format
  const bdParts = birthDate.split('-');
  const todayParts = todayIso.split('-');
  if (bdParts.length < 2 || todayParts.length < 3) return false;
  // birthDate may be YYYY-MM-DD (length 3) or MM-DD (length 2)
  const bdMonth = bdParts.length === 3 ? bdParts[1] : bdParts[0];
  const bdDay   = bdParts.length === 3 ? bdParts[2] : bdParts[1];
  if (bdMonth === '02' && bdDay === '29' && todayIso.endsWith('-02-28')) {
    return new Date(Date.UTC(Number(todayParts[0]), 1, 29)).getUTCMonth() === 2;
  }
  return bdMonth === todayParts[1] && bdDay === todayParts[2];
}

/**
 * Returns the dedup key for a birthday send: "birthday:{year}"
 * so each user gets at most one birthday email per calendar year.
 */
export function birthdayDedupKey(year: number): string {
  return `birthday:${year}`;
}

/**
 * Returns the dedup key for a moon event: "new_moon:{date}" or "full_moon:{date}"
 */
export function moonDedupKey(type: 'new_moon' | 'full_moon', date: string): string {
  return `${type}:${date}`;
}

/**
 * Returns the dedup key for a sabbat: "sabbat:{name}:{year}"
 */
export function sabbatDedupKey(name: string, year: number): string {
  return `sabbat:${name.toLowerCase().replace(/\s+/g, '_')}:${year}`;
}

/**
 * Returns the dedup key for membership anniversary: "anniversary:{year}"
 */
export function anniversaryDedupKey(year: number): string {
  return `anniversary:${year}`;
}

/**
 * Returns the dedup key for feature discovery: "discovery:{year}:q{quarter}" (quarterly)
 */
export function discoveryDedupKey(year: number, quarter: number): string {
  return `discovery:${year}:q${quarter}`;
}

/**
 * Returns the dedup key for re-engagement: "re_engagement:{quarter}" (quarterly)
 */
export function reEngagementDedupKey(year: number, quarter: number): string {
  return `re_engagement:${year}:Q${quarter}`;
}

/**
 * Returns all occasions that should be dispatched on a given date.
 * todayIso: YYYY-MM-DD
 */
export function getOccasionsForDate(todayIso: string, timezone?: string | null): {
  moonEvents: MoonPhaseEvent[];
  sabbats: SabbatEvent[];
} {
  const year = parseInt(todayIso.slice(0, 4), 10);
  const moonEvents = getMoonEventsForYear(year, timezone).filter(e => e.date === todayIso);
  const sabbats = getSabbatsForYear(year, timezone).filter(s => s.date === todayIso);
  return { moonEvents, sabbats };
}
