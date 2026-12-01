import { afterEach, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { lookupChartCoordinates } from './birth-place';

const cityIndex = readFileSync(resolve('src/assets/birth-cities.tsv'), 'utf8');
afterEach(() => vi.unstubAllGlobals());

it('calculates Phoenix with the bundled city index when the provider is offline', async () => {
  const fetchMock = vi.fn(async (url: string) => {
    if (String(url).includes('nominatim')) throw new Error('offline');
    return new Response(cityIndex);
  });
  vi.stubGlobal('fetch', fetchMock);
  for (const query of ['Phoenix', 'Phoenix, AZ', 'Phoenix, Arizona, US']) {
    expect(await lookupChartCoordinates(query)).toMatchObject({latitude: 33.44838, longitude: -112.07404});
  }
  expect(fetchMock.mock.calls.some(([url]) => String(url).includes('nominatim'))).toBe(false);
});

it('respects a specified region when multiple cities have the same name', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(cityIndex)));
  expect(await lookupChartCoordinates('Paris, Texas')).toMatchObject({latitude: 33.66094, longitude: -95.55551});
});

it('retains provider lookup for ambiguous and unlisted cities and reports empty or invalid responses', async () => {
  const fetchMock = vi.fn(async (url: string) => {
    if (!String(url).includes('nominatim')) return new Response(cityIndex);
    const query = new URL(url).searchParams.get('q');
    if (query === 'London') return Response.json([{lat: '51.5', lon: '-0.12'}]);
    if (query === 'Missing') return Response.json([]);
    return Response.json([{lat: 'NaN', lon: '0'}]);
  });
  vi.stubGlobal('fetch', fetchMock);
  expect(await lookupChartCoordinates('London')).toEqual({latitude: 51.5, longitude: -0.12});
  expect(await lookupChartCoordinates('Missing')).toBeNull();
  await expect(lookupChartCoordinates('Invalid')).rejects.toThrow('Invalid location coordinates');
});
