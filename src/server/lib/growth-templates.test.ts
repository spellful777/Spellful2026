import { describe, expect, it } from 'vitest';
import {
  buildCommunityInvitation, buildDiscoveryEmail, buildFullMoonEmail, buildNewMoonEmail,
  buildOnboardingEmail, buildSabbatEmail, buildWeeklyDigestEmail,
} from './moments-templates';

const base = { name: 'Luna Example', token: 'personal+token/=', isPlus: false, plusCtaConsented: false };
const publicLink = 'https://www.spellful.com/community';
const topics = [
  { name: 'Herbs & <Nature>', slug: 'herbs & nature', posts: 1 },
  { name: 'Tarot', slug: 'tarot', posts: 12 },
  { name: 'Moon', slug: 'moon', posts: 4 },
  { name: 'Extra topic', slug: 'extra', posts: 2 },
];

describe('Spellful community and practice emails', () => {
  it('shows up to three active public forum counts and links in both digest formats', () => {
    const mail = buildWeeklyDigestEmail({ topics: [{ name: 'Quiet', slug: 'quiet', posts: 0 }, ...topics], token: base.token });
    expect(mail.html).toContain('Herbs &amp; &lt;Nature&gt;');
    expect(mail.html).not.toContain('<Nature>');
    expect(mail.text).toContain('Herbs & <Nature>');
    for (const body of [mail.html, mail.text]) {
      for (const topic of topics.slice(0, 3)) {
        expect(body).toContain('https://spellful.com/community/' + encodeURIComponent(topic.slug));
      }
      expect(body).toContain('1 public post');
      expect(body).not.toContain('1 public posts');
      expect(body).toContain('12 public posts');
      expect(body).not.toContain('Extra topic');
      expect(body).not.toContain('Quiet');
    }
  });

  it('restricts the copyable public link to community messages and keeps it separate from personal controls', () => {
    const community = [
      buildWeeklyDigestEmail({ topics, token: base.token }),
      buildOnboardingEmail({ ...base, stage: 'find_your_people' }),
      buildCommunityInvitation({ question: 'Favorite card?', invitation: 'Pick one.', forum: topics[1], horoscope: null, token: base.token }),
    ];
    for (const mail of community) {
      expect(mail.text.split('\n')).toContain(publicLink);
      expect(mail.html).toContain('>' + publicLink + '</p>');
      expect(mail.html).not.toContain('href="' + publicLink);
      for (const body of [mail.html, mail.text]) {
        expect(body).toContain('don’t forward this email');
        expect(body).not.toContain('mailto:');
        expect(body).not.toContain('/plus');
        expect(body).toContain('/unsubscribe?token=' + encodeURIComponent(base.token));
        expect(body).toContain('/email-preferences?token=' + encodeURIComponent(base.token));
      }
    }
    for (const mail of [
      buildOnboardingEmail({ ...base, stage: 'first_practice' }),
      buildDiscoveryEmail({ ...base, variant: 'a' }),
      buildSabbatEmail({ ...base, variant: 'a', sabbatName: 'Yule', sabbatDescription: 'A holiday' }),
    ]) {
      expect(mail.html).not.toContain(publicLink);
      expect(mail.text).not.toContain(publicLink);
    }
  });

  it('rotates each lunar phase through distinct subjects and matching actions', () => {
    for (const [build, moonName] of [[buildNewMoonEmail, 'New Moon in Libra'], [buildFullMoonEmail, 'Full Moon in Aries']] as const) {
      const variants = (['a', 'b', 'c'] as const).map(variant => build({ ...base, moonName, variant }));
      expect(new Set(variants.map(mail => mail.subject)).size).toBe(3);
      for (const [index, path] of ['/moon-ritual', '/grimoire', '/tarot'].entries()) {
        const mail = variants[index];
        expect(mail.html).toContain('href="https://spellful.com' + path + '"');
        expect(mail.text).toContain('https://spellful.com' + path);
        for (const body of [mail.html, mail.text]) {
          expect(body).toContain(moonName);
          expect(body).not.toContain(publicLink);
          expect(body).not.toContain('/plus');
        }
      }
    }
  });
});
