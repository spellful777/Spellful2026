import { beforeEach, describe, expect, it, vi } from 'vitest';
import { detectVisitSource } from './visit-source';
import { dropIntent, holdIntent, peekIntent } from './guest-intent';
import { clearPendingSignup, pendingSignup, savePendingSignup } from './pending-signup';
import { joinPath } from './join-path';
import { suggestUsername } from './username-suggestion';
import { validateUsernameFormat } from './username-rules';
import { openMoonPoll } from './moon-poll';
import { funnelEvents } from './academy-metric-keys';
import { QOTD_BANK, questionStart } from '@/server/lib/daily-coven-question';
import { voiceText } from '@/server/lib/voice-text';
import { libraryRows, seedEmptyLibraries } from '@/server/db/library-seed';
import { questionChips } from './question-chips';
import * as schema from '@/server/db/schema';
import { getTableColumns } from 'drizzle-orm';
import { safeArea } from './artifact-card';

vi.mock('@/server/db/client.js', () => ({ db: {} }));
beforeEach(() => { localStorage.clear(); vi.useRealTimers(); });

describe('guest intent', () => {
  it('returns once held, expires after a day and is removed on use', () => {
    vi.useFakeTimers();
    holdIntent({ kind: 'reply', postId: 4, body: 'Still learning', token: 't' });
    expect(peekIntent('reply')?.body).toBe('Still learning');
    expect(peekIntent('vote')).toBeNull();
    vi.advanceTimersByTime(24 * 3600_000 + 1);
    expect(peekIntent('reply')).toBeNull();
    holdIntent({ kind: 'vote', postId: 4, choice: 1, label: 'Resting' });
    dropIntent('vote');
    expect(peekIntent('vote')).toBeNull();
  });
  it('keeps a code request for the ten minutes the code lasts', () => {
    vi.useFakeTimers();
    savePendingSignup({ email: 'a@example.com', redirect: '/tarot?resume=1', from: 'tarot' });
    expect(pendingSignup()?.redirect).toBe('/tarot?resume=1');
    vi.advanceTimersByTime(600_001);
    expect(pendingSignup()).toBeNull();
    clearPendingSignup();
  });
});

it('reads the visit source from the tag, then the app browser, then the referrer', () => {
  expect(detectVisitSource('?utm_source=TikTok', 'Instagram', '')).toBe('tiktok');
  expect(detectVisitSource('', 'Mozilla musical_ly_2023 BytedanceWebview', '')).toBe('tiktok');
  expect(detectVisitSource('', '', 'https://l.instagram.com/x')).toBe('instagram');
  expect(detectVisitSource('', '', 'https://nottiktok.com/')).toBe('other');
});

it('builds join links that return to the same place', () => {
  expect(joinPath('/tarot?resume=1#reading', 'tarot')).toBe('/signup?from=tarot&redirect=%2Ftarot%3Fresume%3D1%23reading');
});

it('always suggests a valid username', () => {
  const names = Array.from({ length: 500 }, () => suggestUsername());
  for (const name of names) expect(validateUsernameFormat(name)).toBeFalsy();
  expect(new Set(names).size).toBeGreaterThan(490);
});

it('keeps funnel names inside the stored column width', () => {
  expect(new Set(funnelEvents).size).toBe(funnelEvents.length);
  expect(funnelEvents.every(name => name.length <= 40)).toBe(true);
});

it('keeps one question for exactly three days, then moves to the next', () => {
  const days = Array.from({ length: 9 }, (_, i) => questionStart(new Date(Date.UTC(2026, 11, 30 + i)).toISOString().slice(0, 10)));
  const turns = new Map<number, number>();
  for (const day of days) turns.set(day.turn, (turns.get(day.turn) ?? 0) + 1);
  expect([...turns.values()].slice(1, -1)).toEqual([...turns.values()].slice(1, -1).map(() => 3));
  expect(days.every((day, i) => i === 0 || day.turn - days[i - 1]!.turn <= 1)).toBe(true);
});

it('offers quick answers for every daily question, and none under other posts', () => {
  expect(QOTD_BANK.filter(({ question }) => questionChips(question).length < 3)).toEqual([]);
  expect(questionChips('My cat passed away last night')).toEqual([]);
});

it('opens the moon poll only near a full moon, with one source per moon', () => {
  // Full moon: 24 December 2026, 01:28 UTC.
  expect(openMoonPoll(new Date('2026-12-23T00:00:00Z'))?.source).toBe('moon-poll:2026-12-24');
  expect(openMoonPoll(new Date('2026-12-25T00:00:00Z'))?.source).toBe('moon-poll:2026-12-24');
  expect(openMoonPoll(new Date('2026-12-10T00:00:00Z'))).toBeNull();
});

it('turns stored replies into short plain text', () => {
  expect(voiceText('<p>Tom &amp; <b>me</b> &lt;3</p>')).toBe('Tom & me <3');
  expect(Array.from(voiceText('a'.repeat(400)))).toHaveLength(140);
});

it('leaves room for app controls on stories', () => {
  expect(safeArea('story')).toEqual({ width: 1080, height: 1920, top: 250, bottom: 1570 });
});

describe('empty library fill', () => {
  const connection = (rows: number, fresh: boolean) => {
    const inserted: string[] = [];
    return { inserted, beginTransaction: vi.fn(), commit: vi.fn(), rollback: vi.fn(),
      execute: vi.fn(async (sql: string) => { if (sql.startsWith('INSERT IGNORE')) return [{ affectedRows: fresh ? 1 : 0 }]; inserted.push(sql); return [{}]; }),
      query: vi.fn(async () => [Array.from({ length: rows }, () => ({}))]) };
  };
  it('fills an empty library', async () => {
    const conn = connection(0, true);
    await seedEmptyLibraries(conn as never);
    expect(conn.inserted).toHaveLength(libraryRows('herbs').length + libraryRows('spells').length);
  });
  it.each([[1, true], [0, false]])('changes nothing with %i existing rows and a first run of %s', async (rows, fresh) => {
    const conn = connection(rows, fresh);
    await seedEmptyLibraries(conn as never);
    expect(conn.inserted).toHaveLength(0);
  });
  it('only writes columns that exist', () => {
    for (const library of ['herbs', 'spells'] as const) {
      const columns = new Set(Object.keys(getTableColumns(schema[library])));
      expect([...new Set(libraryRows(library).flatMap(Object.keys))].filter(key => !columns.has(key))).toEqual([]);
    }
  });
  it('has unique names and slugs', () => {
    const slugs = libraryRows('spells').map(row => row.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
  });
});
