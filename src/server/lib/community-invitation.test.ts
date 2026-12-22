import { describe, expect, it } from 'vitest';
import { generateDailyHoroscope } from '@/lib/horoscope-engine';
import { communityPrompt, horoscopeNote, respectsInvitationSpacing } from './community-invitation';
import { buildCommunityInvitation } from './moments-templates';

describe('Coven invitations', () => {
  it('rotates questions and offers a horoscope in two of four quarters', () => {
    const year = [1, 2, 3, 4].map(q => communityPrompt(2027, q));
    expect(new Set(year.map(p => p.question)).size).toBe(4);
    expect(year.filter(p => p.includeHoroscope)).toHaveLength(2);
    expect(year.filter(p => p.owlNote)).toHaveLength(2);
    expect(new Set(year.flatMap(p => p.owlNote ? [p.owlNote] : [])).size).toBe(2);
  });

  it('uses the same daily reading as the app for a valid full or partial birthday', () => {
    const date = '2027-04-12';
    for (const dob of ['1992-02-29', '02-29']) {
      expect(horoscopeNote(dob, '', date)).toEqual({ sign: 'Pisces', headline: generateDailyHoroscope('Pisces', date).headline });
    }
    expect(horoscopeNote('1990-03-21', 'Pisces', date)?.sign).toBe('Pisces');
    for (const invalid of [null, '', 'not a date', '1991-02-29', '04-31', '00-12']) {
      expect(horoscopeNote(invalid, 'Gemini', date)).toBeNull();
    }
  });

  it('keeps a full quarter between invitations, including old return emails across New Year', () => {
    const old = [{ occasion: 're_engagement', status: 'sent', scheduled_for: '2026-12-20' }];
    expect(respectsInvitationSpacing('community_check_in', '2027-01-02', old)).toBe(false);
    expect(respectsInvitationSpacing('community_check_in', '2027-03-20', old)).toBe(true);
  });

  it('enforces a quiet week in both directions while allowing a birthday on its actual day', () => {
    const prior = [{ occasion: 'community_check_in', status: 'unconfirmed', scheduled_for: '2027-05-02' }];
    expect(respectsInvitationSpacing('discovery', '2027-05-08', prior)).toBe(false);
    expect(respectsInvitationSpacing('discovery', '2027-05-09', prior)).toBe(true);
    expect(respectsInvitationSpacing('birthday', '2027-05-04', prior)).toBe(true);
    expect(respectsInvitationSpacing('community_check_in', '2027-05-04', [{ ...prior[0]!, occasion: 'sabbat' }])).toBe(false);
  });

  it('adds Hexley to alternate existing check-ins in both formats without promotions', () => {
    for (const quarter of [1, 2, 3, 4]) {
      const prompt = communityPrompt(2027, quarter);
      const mail = buildCommunityInvitation({ ...prompt, forum: null, horoscope: null, token: 'test' });
      expect(mail.subject.startsWith('Owl Mail: ')).toBe(Boolean(prompt.owlNote));
      expect(mail.html.includes('Owl Mail · Hexley')).toBe(Boolean(prompt.owlNote));
      expect(mail.text.includes('Owl Mail · Hexley')).toBe(Boolean(prompt.owlNote));
      if (prompt.owlNote) expect(mail.text).toContain(prompt.owlNote);
      expect(mail.text).toContain('The High Coven');
      expect(mail.html).not.toContain('/plus');
      expect(mail.text).toContain('/unsubscribe?token=test');
    }
  });

  it('keeps the prompt usable without a birthday or public forum and links to preferences', () => {
    const message = buildCommunityInvitation({ ...communityPrompt(2027, 1), forum: null, horoscope: null, token: 'test' });
    expect(message.text).toContain('/community?view=forums');
    expect(message.text).toContain('/unsubscribe?token=test');
    expect(message.html).toContain('/email-preferences?token=test');
    expect(message.text).not.toContain('/horoscope');
    expect(message.html).not.toContain('/plus');
  });
});
