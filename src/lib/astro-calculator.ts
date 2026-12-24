// Pure JS Swiss Ephemeris-style planetary position calculator
// Sun, Moon and angles are calculated here. Planets come from planet-position.ts.

import { isRetrograde, planetLongitude, type PlanetKey } from './planet-position';

export interface PlanetPosition {
  longitude: number; // 0-360 ecliptic longitude
  sign: string;
  signIndex: number; // 0=Aries...11=Pisces
  degree: number;    // degree within sign 0-29
  minute: number;
  retrograde: boolean;
  house?: number;
}

export interface ChartData {
  sun: PlanetPosition;
  moon: PlanetPosition;
  mercury: PlanetPosition;
  venus: PlanetPosition;
  mars: PlanetPosition;
  jupiter: PlanetPosition;
  saturn: PlanetPosition;
  uranus: PlanetPosition;
  neptune: PlanetPosition;
  pluto: PlanetPosition;
  ascendant: PlanetPosition;
  midheaven: PlanetPosition;
  houses: number[]; // 12 house cusps in degrees
  aspects: Aspect[];
}

export interface Aspect {
  planet1: string;
  planet2: string;
  type: string;
  orb: number;
  angle: number;
  applying: boolean;
}

const SIGNS = [
  'Aries','Taurus','Gemini','Cancer','Leo','Virgo',
  'Libra','Scorpio','Sagittarius','Capricorn','Aquarius','Pisces'
];

function toRad(d: number) { return d * Math.PI / 180; }
function toDeg(r: number) { return r * 180 / Math.PI; }
function norm360(d: number) { return ((d % 360) + 360) % 360; }
function norm180(d: number) { const n = norm360(d); return n > 180 ? n - 360 : n; }

// Julian Day Number
export function julianDay(year: number, month: number, day: number, hour: number): number {
  if (month <= 2) { year -= 1; month += 12; }
  const A = Math.floor(year / 100);
  const B = 2 - A + Math.floor(A / 4);
  return Math.floor(365.25 * (year + 4716)) + Math.floor(30.6001 * (month + 1)) + day + hour / 24 + B - 1524.5;
}

// Julian centuries from J2000.0
function T(jd: number) { return (jd - 2451545.0) / 36525; }

// Sun position (accurate to ~0.01 deg)
function sunLongitude(jd: number): { lon: number; anomaly: number } {
  const t = T(jd);
  const L0 = norm360(280.46646 + 36000.76983 * t + 0.0003032 * t * t);
  const M = norm360(357.52911 + 35999.05029 * t - 0.0001537 * t * t);
  const Mr = toRad(M);
  const C = (1.914602 - 0.004817 * t - 0.000014 * t * t) * Math.sin(Mr)
          + (0.019993 - 0.000101 * t) * Math.sin(2 * Mr)
          + 0.000289 * Math.sin(3 * Mr);
  const sunLon = norm360(L0 + C);
  return { lon: sunLon, anomaly: M };
}

// Moon position (accurate to ~0.3 deg)
function moonLongitude(jd: number): number {
  const t = T(jd);
  const L1 = norm360(218.3165 + 481267.8813 * t);
  const M = norm360(357.5291 + 35999.0503 * t);
  const Mp = norm360(134.9634 + 477198.8676 * t);
  const D = norm360(297.8502 + 445267.1115 * t);
  const F = norm360(93.2721 + 483202.0175 * t);
  const Mr = toRad(M); const Mpr = toRad(Mp);
  const Dr = toRad(D); const Fr = toRad(F);
  const lon = L1
    + 6.2888 * Math.sin(Mpr)
    + 1.2740 * Math.sin(2 * Dr - Mpr)
    + 0.6583 * Math.sin(2 * Dr)
    + 0.2136 * Math.sin(2 * Mpr)
    - 0.1851 * Math.sin(Mr)
    - 0.1143 * Math.sin(2 * Fr)
    + 0.0588 * Math.sin(2 * Dr - 2 * Mpr)
    + 0.0572 * Math.sin(2 * Dr - Mr - Mpr)
    + 0.0533 * Math.sin(2 * Dr + Mpr)
    + 0.0458 * Math.sin(2 * Dr - Mr)
    + 0.0409 * Math.sin(2 * Mpr - Mr)
    + 0.0347 * Math.sin(Dr)
    + 0.0304 * Math.sin(2 * Fr - 2 * Dr)
    + 0.0154 * Math.sin(2 * Dr + 2 * Mpr);
  return norm360(lon);
}

function planet(key: PlanetKey, jd: number): { lon: number; retro: boolean } {
  return { lon: planetLongitude(key, jd), retro: isRetrograde(key, jd) };
}

// Sidereal time at Greenwich
function greenwichSiderealTime(jd: number): number {
  const t = T(jd);
  const theta = 280.46061837 + 360.98564736629 * (jd - 2451545.0) + 0.000387933 * t * t;
  return norm360(theta);
}

// Local Sidereal Time
function localSiderealTime(jd: number, longitude: number): number {
  return norm360(greenwichSiderealTime(jd) + longitude);
}

// Obliquity of ecliptic
function obliquity(jd: number): number {
  const t = T(jd);
  return 23.439291111 - 0.013004167 * t - 0.000000164 * t * t + 0.000000504 * t * t * t;
}

// Ascendant calculation
export function calcAscendant(jd: number, lat: number, lon: number): number {
  const lst = toRad(localSiderealTime(jd, lon));
  const eps = toRad(obliquity(jd));
  const latR = toRad(lat);
  const asc = Math.atan2(Math.cos(lst), -(Math.sin(lst) * Math.cos(eps) + Math.tan(latR) * Math.sin(eps)));
  // Beyond a polar circle this intersection can be on the western horizon.
  // Project its equatorial direction onto local east to select the rising point.
  const east = -Math.sin(lst) * Math.cos(asc) + Math.cos(lst) * Math.sin(asc) * Math.cos(eps);
  return norm360(toDeg(asc) + (east < 0 ? 180 : 0));
}

// Midheaven (MC)
function calcMidheaven(jd: number, lon: number): number {
  const lst = localSiderealTime(jd, lon);
  const eps = obliquity(jd);
  const lstR = toRad(lst);
  const epsR = toRad(eps);
  const mc = Math.atan2(Math.sin(lstR), Math.cos(lstR) * Math.cos(epsR));
  return norm360(toDeg(mc));
}

// Equal House cusps: twelve 30° houses counted from the Ascendant.
// The Midheaven is reported as its own point. It rarely falls on the tenth cusp.
function calcHouses(asc: number): number[] {
  return Array.from({ length: 12 }, (_, i) => norm360(asc + i * 30));
}

function getHouseForPlanet(lon: number, houses: number[]): number {
  for (let i = 0; i < 12; i++) {
    // eslint-disable-next-line security/detect-object-injection
    const next = houses[(i + 1) % 12];
    // eslint-disable-next-line security/detect-object-injection
    const curr = houses[i];
    const end = next > curr ? next : next + 360;
    const pos = lon >= curr ? lon : lon + 360;
    if (pos >= curr && pos < end) return i + 1;
  }
  return 1;
}

export function toLonPosition(lon: number, retro: boolean): PlanetPosition {
  const signIndex = Math.floor(lon / 30);
  const degInSign = lon - signIndex * 30;
  return {
    longitude: lon,
    // eslint-disable-next-line security/detect-object-injection
    sign: SIGNS[signIndex],
    signIndex,
    degree: Math.floor(degInSign),
    minute: Math.floor((degInSign - Math.floor(degInSign)) * 60),
    retrograde: retro,
  };
}

// Aspect calculation
const ASPECT_TYPES = [
  { name: 'Conjunction', angle: 0, orb: 8 },
  { name: 'Sextile', angle: 60, orb: 6 },
  { name: 'Square', angle: 90, orb: 8 },
  { name: 'Trine', angle: 120, orb: 8 },
  { name: 'Opposition', angle: 180, orb: 8 },
  { name: 'Quincunx', angle: 150, orb: 3 },
];

function calcAspects(positions: Record<string, number>): Aspect[] {
  const aspects: Aspect[] = [];
  const keys = Object.keys(positions);
  for (let i = 0; i < keys.length; i++) {
    for (let j = i + 1; j < keys.length; j++) {
      // eslint-disable-next-line security/detect-object-injection
      const diff = Math.abs(norm180(positions[keys[i]] - positions[keys[j]]));
      for (const asp of ASPECT_TYPES) {
        const orb = Math.abs(diff - asp.angle);
        if (orb <= asp.orb) {
          aspects.push({
            // eslint-disable-next-line security/detect-object-injection
            planet1: keys[i],
            // eslint-disable-next-line security/detect-object-injection
            planet2: keys[j],
            type: asp.name,
            angle: asp.angle,
            orb: Math.round(orb * 10) / 10,
            // eslint-disable-next-line security/detect-object-injection
            applying: positions[keys[i]] < positions[keys[j]],
          });
        }
      }
    }
  }
  return aspects;
}

export function calculateChart(
  year: number, month: number, day: number,
  hour: number, minute: number,
  lat: number, lon: number,
  utcOffset: number
): ChartData {
  const utHour = hour - utcOffset + minute / 60;
  const jd = julianDay(year, month, day, utHour);

  const sunData = sunLongitude(jd);
  const moonLon = moonLongitude(jd);
  const mercData = planet('mercury', jd);
  const venData = planet('venus', jd);
  const marData = planet('mars', jd);
  const jupData = planet('jupiter', jd);
  const satData = planet('saturn', jd);
  const uraData = planet('uranus', jd);
  const nepData = planet('neptune', jd);
  const pluData = planet('pluto', jd);

  const ascLon = calcAscendant(jd, lat, lon);
  const mcLon = calcMidheaven(jd, lon);
  const houses = calcHouses(ascLon);

  const sunPos = toLonPosition(sunData.lon, false);
  const moonPos = toLonPosition(moonLon, false);
  const mercPos = toLonPosition(mercData.lon, mercData.retro);
  const venPos = toLonPosition(venData.lon, venData.retro);
  const marPos = toLonPosition(marData.lon, marData.retro);
  const jupPos = toLonPosition(jupData.lon, jupData.retro);
  const satPos = toLonPosition(satData.lon, satData.retro);
  const uraPos = toLonPosition(uraData.lon, uraData.retro);
  const nepPos = toLonPosition(nepData.lon, nepData.retro);
  const pluPos = toLonPosition(pluData.lon, pluData.retro);
  const ascPos = toLonPosition(ascLon, false);
  const mcPos = toLonPosition(mcLon, false);

  // Assign houses
  const allPositions = [sunPos, moonPos, mercPos, venPos, marPos, jupPos, satPos, uraPos, nepPos, pluPos, ascPos, mcPos];
  allPositions.forEach(p => { p.house = getHouseForPlanet(p.longitude, houses); });

  const lonMap: Record<string, number> = {
    Sun: sunData.lon, Moon: moonLon, Mercury: mercData.lon, Venus: venData.lon,
    Mars: marData.lon, Jupiter: jupData.lon, Saturn: satData.lon,
    Uranus: uraData.lon, Neptune: nepData.lon, Pluto: pluData.lon,
  };

  return {
    sun: sunPos, moon: moonPos, mercury: mercPos, venus: venPos,
    mars: marPos, jupiter: jupPos, saturn: satPos, uranus: uraPos,
    neptune: nepPos, pluto: pluPos, ascendant: ascPos, midheaven: mcPos,
    houses, aspects: calcAspects(lonMap),
  };
}
