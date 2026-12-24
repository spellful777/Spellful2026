import { Body, Ecliptic, GeoVector } from 'astronomy-engine';

/**
 * Where a planet appears from Earth, in degrees of the tropical zodiac.
 * Charts, compatibility, the sky pages and the event feed all use this one source.
 */
const bodies = { mercury: Body.Mercury, venus: Body.Venus, mars: Body.Mars, jupiter: Body.Jupiter,
  saturn: Body.Saturn, uranus: Body.Uranus, neptune: Body.Neptune, pluto: Body.Pluto };
export type PlanetKey = keyof typeof bodies;

export function planetLongitude(planet: PlanetKey, jd: number): number {
  const { elon } = Ecliptic(GeoVector(bodies[planet], new Date((jd - 2440587.5) * 86_400_000), true));
  return ((elon % 360) + 360) % 360;
}

/** Apparent backward motion, measured over the hour around the moment itself. */
export function isRetrograde(planet: PlanetKey, jd: number): boolean {
  const moved = planetLongitude(planet, jd + 1 / 48) - planetLongitude(planet, jd - 1 / 48);
  return ((moved + 540) % 360) - 180 < 0;
}
