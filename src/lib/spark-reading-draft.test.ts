import { afterEach, expect, it, vi } from 'vitest';
import { startSparkReadingDraft, loadSparkReadingDraft, clearSparkReadingDraft } from './spark-reading-draft';
import { secureUuid } from './secure-uuid';
import { horoscopeSnapshot, type SparkReading } from './spark-reading';
import { generateDailyHoroscope } from './horoscope-engine';

const forecast = horoscopeSnapshot(generateDailyHoroscope('Aries', '2026-12-01'));
const draftId = (path: string) => new URL(path, 'https://spellful.com').searchParams.get('reading')!;
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); sessionStorage.clear(); });

it('retains the result when session storage is blocked and does not throw on successful cleanup', () => {
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('Storage disabled'); });
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('Storage disabled'); });
  vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => { throw new Error('Storage disabled'); });
  const id = draftId(startSparkReadingDraft(forecast));
  expect(loadSparkReadingDraft(id)).toEqual(forecast);
  expect(() => clearSparkReadingDraft(id)).not.toThrow();
  expect(loadSparkReadingDraft(id)).toBeNull();
});

it('rejects malformed or private fields before creating a draft', () => {
  expect(() => startSparkReadingDraft({ ...forecast, moonContext: 'private' } as SparkReading)).toThrow(/cannot be shared/);
});

it('generates a valid secure v4 draft token in a WebView without randomUUID', () => {
  const getRandomValues = globalThis.crypto.getRandomValues.bind(globalThis.crypto);
  vi.stubGlobal('crypto', { getRandomValues });
  const token = secureUuid();
  expect(token).toMatch(/^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/);
  expect(secureUuid()).not.toBe(token);
});
