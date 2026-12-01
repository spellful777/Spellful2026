import cityFile from '@/assets/birth-cities.tsv?url';

export interface BirthPlace {
  label: string;
  latitude: number;
  longitude: number;
  zone: string;
}

const normalize = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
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

export async function findBirthPlaces(query: string) {
  const terms = normalize(query.trim()).split(/[,\s]+/).filter(Boolean);
  if (!terms.length) return [];
  const cities = await loadCities();
  const matches = cities.filter(city => terms.every(term => city.search.includes(term)));
  const rank = (name: string) => name === terms.join(' ') || name === terms[0] ? 0 : name.startsWith(terms[0]) ? 1 : 2;
  return matches.sort((a,b) => rank(a.name) - rank(b.name)).slice(0, 8).map(c => c.place);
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
