import cityFile from '@/assets/birth-cities.tsv?url';

export interface BirthPlace {
  label: string;
  latitude: number;
  longitude: number;
  zone: string;
}

const normalize = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  .replace(/['’.]/g, '').replace(/\bsaint\b/g, 'st').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
/** Names people type that the list spells another way, including names in use when they were born. */
const OTHER_NAMES: Record<string, string> = {
  nyc: 'new york city', bombay: 'mumbai', calcutta: 'kolkata', madras: 'chennai', bangalore: 'bengaluru',
  saigon: 'ho chi minh city', leningrad: 'st petersburg russia', kiev: 'kyiv', rangoon: 'yangon', peking: 'beijing',
};
const COUNTRY_NAMES: Record<string, string> = { usa: 'united states', uk: 'united kingdom', uae: 'united arab emirates' };
const countries = new Intl.DisplayNames(['en'], { type: 'region' });
let cityIndex: Promise<{ place: BirthPlace; name: string; search: string }[]> | undefined;

function loadCities() {
  return cityIndex ??= fetch(cityFile).then(async response => {
    if (!response.ok) throw new Error('City list unavailable');
    return (await response.text()).trim().split('\n').map(row => {
      const [city, ascii, region, country, lat, lon, zone] = row.split('\t');
      const label = [city, region, countries.of(country) ?? country].filter(Boolean).join(', ');
      return { place: { label, latitude: Number(lat), longitude: Number(lon), zone },
        name: normalize(city), search: normalize([label, ascii, country].join(' ')) };
    });
  }).catch(error => { cityIndex = undefined; throw error; });
}

const words = (text: string) => normalize(text).split(' ').filter(Boolean);

/** Cities matching the start of every word typed, exact names first and then the largest. */
export async function findBirthPlaces(query: string) {
  const [typed, ...rest] = query.split(',');
  const city = OTHER_NAMES[normalize(typed)] ?? normalize(typed);
  const terms = [...words(city), ...words(rest.join(' '))].flatMap(term => words(COUNTRY_NAMES[term] ?? term));
  if (!terms.length) return [];
  const cities = await loadCities();
  const matches = cities.filter(({ search }) => terms.every(term => ` ${search}`.includes(` ${term}`)));
  const rank = (name: string) => name === city ? 0 : name.startsWith(city) ? 1 : 2;
  return matches.sort((a,b) => rank(a.name) - rank(b.name)).slice(0, 8).map(c => c.place);
}

/** The one place a typed name can only mean, or null when the person has to choose. */
export function onlyMatch(query: string, places: BirthPlace[]): BirthPlace | null {
  if (places.length < 2) return places[0] ?? null;
  const typed = normalize(query.split(',')[0]);
  const city = OTHER_NAMES[typed] ?? typed;
  const named = (name: string) => places.filter(({ label }) => normalize(label.split(',')[0]) === name);
  const exact = named(city);
  const found = exact.length ? exact : named(`${city} city`); // "New York" is listed as New York City.
  return found.length === 1 ? found[0] : null;
}

/** Towns too small for the list: OpenStreetMap finds them, and the closest listed city gives the time zone. */
export async function findSmallTown(query: string): Promise<BirthPlace | null> {
  const response = await fetch(`https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(query)}&format=json&limit=1&accept-language=en`,
    { referrerPolicy: 'origin' }); // OpenStreetMap asks callers to identify their site.
  if (!response.ok) throw new Error('Town search unavailable');
  const [found] = await response.json() as { lat: string; lon: string; display_name: string }[];
  if (!found) return null;
  const latitude = Number(found.lat), longitude = Number(found.lon);
  const shrink = Math.cos(latitude * Math.PI / 180) ** 2;
  const distance = ({ place }: { place: BirthPlace }) => {
    const across = Math.abs(place.longitude - longitude);
    return (place.latitude - latitude) ** 2 + Math.min(across, 360 - across) ** 2 * shrink;
  };
  const nearest = (await loadCities()).reduce((best, city) => distance(city) < distance(best) ? city : best);
  return { label: found.display_name, latitude, longitude, zone: nearest.place.zone };
}

/** Resolve wall time at the birthplace, including fractional offsets and DST folds/gaps. */
export function birthInstants(date: string, time: string, zone: string): Date[] {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return [];
  const stamp = Date.parse(date + 'T' + time + ':00Z');
  if (!Number.isFinite(stamp) || new Date(stamp).toISOString().slice(0,16) !== date + 'T' + time) return [];
  const fmt = new Intl.DateTimeFormat('en-GB', { timeZone: zone, year:'numeric', month:'2-digit', day:'2-digit',
    hour:'2-digit', minute:'2-digit', second:'2-digit', hourCycle:'h23' });
  function wall(utc: number) {
    const p = Object.fromEntries(fmt.formatToParts(utc).map(part => [part.type, part.value]));
    return Date.parse(p.year + '-' + p.month + '-' + p.day + 'T' + p.hour + ':' + p.minute + ':' + p.second + 'Z');
  }
  const offsets = new Set([-36,0,36].map(hours => {
    const sample = stamp + hours * 3600000;
    return wall(sample) - sample;
  }));
  return [...offsets].map(offset => stamp - offset).filter(utc => wall(utc) === stamp)
    .sort((a,b) => a-b).map(utc => new Date(utc));
}

/** Hours ahead of UTC at a birth, daylight saving included. */
export const offsetHours = (date: string, time: string, instant: Date) =>
  Number(((Date.parse(`${date}T${time}:00Z`) - instant.getTime()) / 3600000).toFixed(4));
