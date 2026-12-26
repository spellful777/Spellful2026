import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { findBirthPlaces } from './birth-place';
import { emptyBirthForm, settleBirth, type BirthForm } from './birth-form';

const list = readFileSync('src/assets/birth-cities.tsv', 'utf8');
let town: { lat: string; lon: string; display_name: string }[] | 'down' = [];
beforeEach(() => {
  town = [];
  vi.stubGlobal('fetch', async (url: string) => {
    if (!String(url).includes('nominatim')) return new Response(list);
    if (town === 'down') throw new TypeError('Failed to fetch');
    return Response.json(town);
  });
});
afterEach(() => vi.unstubAllGlobals());

const born = (city: string, extra: Partial<BirthForm> = {}): BirthForm =>
  ({ ...emptyBirthForm, year: '1990', month: '7', day: '14', hour: '9', minute: '5', city, ...extra });
const first = async (query: string) => (await findBirthPlaces(query))[0]?.label;

describe('Birth city search', () => {
  it.each([
    ['Phoenix, USA', 'Phoenix, Arizona (AZ), United States'], ['new york', 'New York City, New York (NY), United States'],
    ['NYC', 'New York City, New York (NY), United States'], ['London, UK', 'London, England, United Kingdom'],
    ['London, ON', 'London, Ontario, Canada'], ['Portland, ME', 'Portland, Maine (ME), United States'],
    ['Paris, TX', 'Paris, Texas (TX), United States'], ['Bombay', 'Mumbai, Maharashtra, India'],
    ['Saint Louis', 'St. Louis, Missouri (MO), United States'], ['Cork, Ireland', 'Cork, Munster, Ireland'],
    ['São Paulo', 'São Paulo, São Paulo, Brazil'], ['sao paulo', 'São Paulo, São Paulo, Brazil'],
  ])('finds %s', async (query, label) => { expect(await first(query)).toBe(label); });
});

describe('Settling a birth', () => {
  it('works without OpenStreetMap for a listed city, daylight saving included', async () => {
    town = 'down';
    expect((await settleBirth(born('New York City'))).form.utcOffset).toBe(-4);
    expect((await settleBirth(born('New York City', { month: '1' }))).form.utcOffset).toBe(-5);
    expect((await settleBirth(born('Phoenix, AZ'))).form).toMatchObject({ zone: 'America/Phoenix', utcOffset: -7, lat: '33.4484' });
    expect((await settleBirth(born('Adelaide'))).form.utcOffset).toBe(9.5);
  });
  it('accepts New York without a tap', async () => {
    expect((await settleBirth(born('New York, NY'))).form.zone).toBe('America/New_York');
    expect((await settleBirth(born('Washington, DC'))).form.zone).toBe('America/New_York');
  });
  it('asks which city when several share the name', async () => {
    expect((await settleBirth(born('Springfield'))).problem).toMatch(/Choose your city/);
  });
  it('takes the time zone of the closest city for a small town, and says so when it cannot look one up', async () => {
    town = [{ lat: '36.2539', lon: '-112.0602', display_name: 'Tinyplacex, Arizona, United States' }];
    expect((await settleBirth(born('Tinyplacex'))).form).toMatchObject({ utcOffset: -7, lat: '36.2539' });
    town = 'down';
    expect((await settleBirth(born('Tinyplacex'))).problem).toMatch(/nearest larger city/);
  });
  it('asks about a repeated hour and refuses a skipped one', async () => {
    const night = born('New York City', { month: '10', day: '28', hour: '1', minute: '30' });
    const asked = await settleBirth(night);
    expect(asked.problem).toMatch(/twice/);
    expect((await settleBirth({ ...asked.form, fold: 'earlier' })).form.utcOffset).toBe(-4);
    expect((await settleBirth({ ...asked.form, fold: 'later' })).form.utcOffset).toBe(-5);
    expect((await settleBirth(born('New York City', { month: '4', day: '1', hour: '2', minute: '30' }))).problem).toMatch(/never showed/);
    expect((await settleBirth(born('New York City', { month: '2', day: '30' }))).problem).toBeTruthy();
  });
});
