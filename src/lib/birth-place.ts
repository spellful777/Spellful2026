import cityFile from '@/assets/birth-cities.tsv?url';

export interface BirthPlace {
  label: string;
  latitude: number;
  longitude: number;
  zone: string;
}

const normalize = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const countries = new Intl.DisplayNames(['en'], { type: 'region' });
let cityIndex: Promise<{ place: BirthPlace; name: string; ascii: string; regions: string[]; search: string }[]> | undefined;

function loadCities() {
  return cityIndex ??= fetch(cityFile).then(async response => {
    if (!response.ok) throw new Error('City list unavailable');
    return (await response.text()).trim().split('\n').map(row => {
      const [city, ascii, region, country, lat, lon, zone] = row.split('\t');
      const countryName = countries.of(country) ?? country;
      const label = [city, region, countryName].filter(Boolean).join(', ');
      const regions = [region, ...region.split(/[()]/), country, countryName]
        .map(part => normalize(part.trim())).filter(Boolean);
      return { place: { label, latitude: Number(lat), longitude: Number(lon), zone },
        name: normalize(city), ascii: normalize(ascii), regions, search: normalize([label, ascii, country].join(' ')) };
    });
  }).catch(error => { cityIndex = undefined; throw error; });
}

export async function findBirthPlaces(query: string) {
  const terms = normalize(query.trim()).split(/[,\s]+/).filter(Boolean);
  if (!terms.length) return [];
  const cities = await loadCities();
  const matches = cities.filter(city => terms.every(term => city.search.includes(term)));
  const rank = (name: string) => name === terms.join(' ') || name === terms[0] ? 0 : name.startsWith(terms[0]) ? 1 : 2;
  return matches.sort((a,b) => rank(a.name) - rank(b.name)).slice(0, 8).map(c => c.place);
}

/** Prefer an unambiguous exact city in the bundled index. Keep the existing
 * provider for smaller places, ambiguous names, and free-form addresses. */
export async function lookupChartCoordinates(query: string): Promise<{ latitude: number; longitude: number } | null> {
  const [name, ...qualifiers] = normalize(query).split(',').map(part => part.trim()).filter(Boolean);
  if (!name) return null;

  const cities = await loadCities().catch(() => []);
  const matches = cities.filter(city =>
    (city.name === name || city.ascii === name) &&
    qualifiers.every(qualifier => city.regions.includes(qualifier))
  );
  if (matches.length === 1) return matches[0].place;

  const params = new URLSearchParams({ q: query, format: 'json', limit: '1' });
  const response = await fetch(`https://nominatim.openstreetmap.org/search?${params}`);
  if (!response.ok) throw new Error('Location lookup failed');
  const results = await response.json();
  if (!Array.isArray(results)) throw new Error('Unexpected location response');
  if (results.length === 0) return null;
  const { lat, lon } = results[0];
  const latitude = Number.parseFloat(lat);
  const longitude = Number.parseFloat(lon);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude) ||
      Math.abs(latitude) > 90 || Math.abs(longitude) > 180) {
    throw new Error('Invalid location coordinates');
  }
  return { latitude, longitude };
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
