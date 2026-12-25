/**
 * Where the moon is in one person's sky, and which way up it looks from there.
 * The phase is the same worldwide at a given moment. The tilt, direction and rise time are not.
 */
import { dateToJD, moonLon } from './moon-phase-engine';

export interface Place { lat: number; lon: number }

const RAD = Math.PI / 180;
const norm360 = (degrees: number) => ((degrees % 360) + 360) % 360;
const SIGNS = ['Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo', 'Libra', 'Scorpio', 'Sagittarius', 'Capricorn', 'Aquarius', 'Pisces'];

/** Tropical zodiac sign the moon is in. */
export function moonSign(date: Date): string {
  return SIGNS[Math.floor(moonLon(dateToJD(date)) / 30)];
}

/** Degrees north of the ecliptic. Main terms of Meeus chapter 47, good to about 0.05 degrees. */
export function moonLatitude(date: Date): number {
  const t = (dateToJD(date) - 2451545) / 36525;
  const D = 297.8502 + 445267.1115 * t;
  const Mp = 134.9634 + 477198.8676 * t;
  const F = 93.2721 + 483202.0175 * t;
  const sin = (degrees: number) => Math.sin(degrees * RAD);
  return 5.1281 * sin(F) + 0.2806 * sin(Mp + F) + 0.2777 * sin(Mp - F) + 0.1732 * sin(2 * D - F)
    + 0.0554 * sin(2 * D - Mp + F) + 0.0463 * sin(2 * D - Mp - F) + 0.0326 * sin(2 * D + F) + 0.0172 * sin(2 * Mp + F);
}

/** Right ascension, declination, and the angle of the moon's own north, counterclockwise from celestial north. */
export function moonEquatorial(date: Date) {
  const lon = moonLon(dateToJD(date)) * RAD;
  const lat = moonLatitude(date) * RAD;
  const tilt = 23.4393 * RAD;
  const ra = Math.atan2(Math.sin(lon) * Math.cos(tilt) - Math.tan(lat) * Math.sin(tilt), Math.cos(lon));
  const dec = Math.asin(Math.sin(lat) * Math.cos(tilt) + Math.cos(lat) * Math.sin(tilt) * Math.sin(lon));
  // The moon's axis stays within 1.6 degrees of the ecliptic's, so the ecliptic's north stands in for it.
  const axis = -Math.asin(Math.sin(tilt) * Math.cos(ra) / Math.cos(lat));
  return { ra: norm360(ra / RAD), dec: dec / RAD, axis: axis / RAD };
}

function position(date: Date, place: Place) {
  const { ra, dec, axis } = moonEquatorial(date);
  const sidereal = 280.46062 + 360.98564737 * (dateToJD(date) - 2451545);
  const hour = (norm360(sidereal + place.lon - ra + 180) - 180) * RAD;
  const lat = place.lat * RAD;
  const d = dec * RAD;
  const geocentric = Math.asin(Math.sin(lat) * Math.sin(d) + Math.cos(lat) * Math.cos(d) * Math.cos(hour));
  // The moon is close enough that standing on the surface lowers it by up to a degree.
  const altitude = geocentric / RAD - 0.95 * Math.cos(geocentric);
  const azimuth = norm360(Math.atan2(-Math.sin(hour) * Math.cos(d), Math.sin(d) * Math.cos(lat) - Math.cos(d) * Math.cos(hour) * Math.sin(lat)) / RAD);
  const parallactic = Math.atan2(Math.sin(hour), Math.tan(lat) * Math.cos(d) - Math.sin(d) * Math.cos(hour)) / RAD;
  return { altitude, azimuth, axis, parallactic, dec };
}

/** The moon counts as risen when its upper edge clears the horizon: 0.26 for its radius, 0.57 for refraction. */
const HORIZON = -0.83;

export interface MoonView {
  up: boolean;
  altitude: number;
  /** Compass bearing in degrees, clockwise from north. */
  azimuth: number;
  /** How far the moon's north is turned from straight up, counterclockwise, in degrees. */
  tilt: number;
  /** Next moonrise when the moon is down. Null near the poles, where it may not rise that day. */
  rises: Date | null;
}

export function moonView(date: Date, place: Place): MoonView {
  const now = position(date, place);
  const up = now.altitude > HORIZON;
  // Below the horizon there is no view, so show it as it stands at its highest point.
  const tilt = up ? now.axis - now.parallactic : now.axis + (now.dec > place.lat ? 180 : 0);
  let rises: Date | null = null;
  if (!up) {
    const step = 600_000;
    for (let at = date.getTime(); at < date.getTime() + 26 * 3_600_000; at += step) {
      if (position(new Date(at + step), place).altitude <= HORIZON) continue;
      let low = at;
      let high = at + step;
      while (high - low > 10_000) {
        const middle = (low + high) / 2;
        if (position(new Date(middle), place).altitude > HORIZON) high = middle; else low = middle;
      }
      rises = new Date(high);
      break;
    }
  }
  return { up, altitude: now.altitude, azimuth: now.azimuth, tilt: norm360(tilt + 180) - 180, rises };
}

export function compass(azimuth: number): string {
  return ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'][Math.round(norm360(azimuth) / 45) % 8];
}
