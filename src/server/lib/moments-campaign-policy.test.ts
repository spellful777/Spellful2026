import { describe, expect, it } from 'vitest';
import { digestDay, nextMoonVariant, onboardingStages, selectCampaign, type SendRecord } from './moments-campaign-policy';
import { initialSignupConsent, signupEmailChoices } from '@/lib/signup-email-consent';

const date = '2027-01-17';
const coven = { type: 'onboarding_coven', category: 'discovery', key: 'onboarding:find_your_people' };
const tarot = { type: 'onboarding_practice', category: 'discovery', key: 'onboarding:first_practice' };
const digest = { type: 'weekly_digest', category: 'weekly_digest', key: 'weekly_digest:' + date };
const moon = { type: 'new_moon', category: 'moon_seasonal', key: 'new_moon:' + date };
const birthday = { type: 'birthday', category: 'birthday', key: 'birthday:2027' };
const invitation = { type: 'community_check_in', category: 'community', key: 're_engagement:2027:Q1' };
const all = new Set(['birthday','community','discovery','moon_seasonal','weekly_digest']);
function receipt(item: typeof coven, day: string, status = 'sent', variant = 'a'): SendRecord {
  return { scheduled_for: day, occasion: item.type, dedup_key: item.key, status, template_variant: variant };
}

describe('community-first campaigns', () => {
  it('allows the first month only, after two full days, with no catch-up backlog', () => {
    for (const age of [0, 1, 30, 35, 90]) expect(onboardingStages(age)).toEqual([]);
    for (const age of [2, 10, 29]) expect(onboardingStages(age)).toEqual(['find_your_people','first_practice']);
  });

  it('honors all 16 combinations of signup choices with no automatic digest consent', () => {
    for (let mask = 0; mask < 16; mask++) {
      const input = Object.fromEntries(Object.keys(initialSignupConsent()).map((id, i) => [id, !!(mask & (1 << i))]));
      const enabled = new Set<string>(signupEmailChoices(input).filter(x => x.consented).map(x => x.id));
      const first = selectCampaign([coven, tarot, digest], date, [], enabled);
      expect(first).toEqual(!input.discovery ? undefined : input.community ? coven : tarot);
      expect(selectCampaign([digest], date, [], enabled)).toBeUndefined();
    }
  });

  it('preserves birthdays, prioritizes a first connection over moon mail and observes the quiet week', () => {
    expect(selectCampaign([birthday, coven, moon], date, [], all)).toBe(birthday);
    expect(selectCampaign([coven, tarot, moon], date, [], all)).toBe(coven);
    for (const status of ['sent', 'queued', 'sending', 'unconfirmed']) {
      const prior = receipt(coven, '2027-01-11', status);
      expect(selectCampaign([coven, tarot, moon, digest], date, [prior], all)).toBeUndefined();
      expect(selectCampaign([coven, tarot, moon], '2027-01-18', [prior], all)).toBe(tarot);
      expect(selectCampaign([birthday], prior.scheduled_for, [prior], all)).toBeUndefined();
    }
  });

  it('handles existing members, withdrawals and exhausted or cooling retries without repeat sends', () => {
    const history = [receipt(tarot, '2027-01-07')];
    expect(selectCampaign([coven, tarot], date, history, all)).toBe(coven);
    for (const category of ['community', 'discovery']) {
      expect(selectCampaign([coven, tarot], date, history, new Set([category]))).toBeUndefined();
    }
    expect(selectCampaign([coven, tarot], date, [receipt(coven, date, 'failed')], all)).toBeUndefined();
    expect(selectCampaign([coven, tarot], date, [...history, receipt(coven, '2027-01-09')], all)).toBeUndefined();
  });

  it('keeps the two-per-month limit and annual boundary for invitations', () => {
    const history = [receipt(tarot, '2027-01-01'), receipt(coven, '2027-01-09')];
    expect(selectCampaign([invitation, moon], date, history, all)).toBeUndefined();
    expect(selectCampaign([invitation, moon], '2027-02-01', history, all)).toBe(invitation);
    expect(selectCampaign([invitation], date, [receipt({ ...invitation, key: 'previous' }, '2026-12-31')], all)).toBeUndefined();
    expect(selectCampaign([birthday], date, history, all)).toBe(birthday);
  });

  it('allows a separately chosen Sunday digest after the first week, at most weekly and never twice', () => {
    expect(digestDay(date, 6)).toBe(false);
    expect(digestDay(date, 7)).toBe(true);
    expect(digestDay('2027-01-18', 8)).toBe(false);
    const history = [receipt(tarot, '2027-01-01'), receipt(coven, '2027-01-09')];
    expect(selectCampaign([digest], date, history, all)).toBe(digest);
    expect(selectCampaign([digest], date, [receipt(digest, date)], all)).toBeUndefined();
    expect(selectCampaign([digest], date, [receipt({ ...digest, key: 'different' }, '2027-01-11')], all)).toBeUndefined();
    expect(selectCampaign([digest], date, [receipt(moon, '2027-01-14')], all)).toBeUndefined();
    expect(selectCampaign([digest], date, [], new Set(['community']))).toBeUndefined();
  });

  it('rotates each moon phase using the latest actual variant, including across New Year', () => {
    const history = [receipt(moon, '2026-12-20', 'unconfirmed', 'c'), receipt(moon, '2026-11-20', 'sent', 'b'),
      receipt(moon, '2027-01-10', 'failed', 'a')];
    expect(nextMoonVariant('new_moon', history, 'b')).toBe('a');
    expect(nextMoonVariant('full_moon', history, 'c')).toBe('c');
    expect(nextMoonVariant('new_moon', [receipt(moon, date)], 'a')).toBe('b');
  });
});
