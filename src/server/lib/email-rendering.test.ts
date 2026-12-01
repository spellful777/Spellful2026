import { describe, expect, it } from 'vitest';
import { buildEmailHtml, buildEmailText } from './email-template';
import {
  buildOnboardingEmail, buildBirthdayEmail, buildNewMoonEmail, buildFullMoonEmail, buildSabbatEmail,
  buildAnniversaryEmail, buildDiscoveryEmail, buildReEngagementEmail,
} from './moments-templates';

const base = { name: 'Luna Example', token: 'sample+token/=', isPlus: false, plusCtaConsented: false };
const binary = ['a', 'b'] as const;
const cases = [
  ...(['first_practice', 'find_your_people'] as const).map(stage => ({ name: 'onboarding ' + stage, make: () => buildOnboardingEmail({ ...base, stage }) })),
  ...(['c', 'd'] as const).map(variant => ({ name: 'discovery ' + variant, make: () => buildDiscoveryEmail({ ...base, variant }) })),
  ...(['a', 'b', 'c'] as const).map(variant => ({ name: 'birthday ' + variant, make: () => buildBirthdayEmail({ ...base, variant }) })),
  ...binary.flatMap(variant => [
    { name: 'new moon ' + variant, make: () => buildNewMoonEmail({ ...base, variant, moonName: 'New Moon in Aries' }) },
    { name: 'full moon ' + variant, make: () => buildFullMoonEmail({ ...base, variant, moonName: 'Full Moon in Gemini' }) },
    { name: 'anniversary ' + variant, make: () => buildAnniversaryEmail({ ...base, variant, years: 2 }) },
    { name: 'discovery ' + variant, make: () => buildDiscoveryEmail({ ...base, variant }) },
    { name: 're-engagement ' + variant, make: () => buildReEngagementEmail({ ...base, variant }) },
    ...['Imbolc','Ostara','Beltane','Litha','Lughnasadh','Mabon','Samhain','Yule'].map(sabbatName =>
      ({ name: sabbatName + ' ' + variant, make: () => buildSabbatEmail({ ...base, variant, sabbatName, sabbatDescription: 'Seasonal reflection' }) })),
  ]),
];

describe('scheduled email rendering', () => {
  for (const entry of cases) {
    it(entry.name + ' renders complete HTML and plain text', () => {
      const mail = entry.make();
      expect(mail.subject.length).toBeGreaterThan(0);
      expect(mail.html).toContain('<meta name="viewport"');
      expect(mail.html).toContain('class="email-body"');
      expect(mail.html).toContain('The High Coven');
      expect(mail.text).toContain('The High Coven');
      expect(mail.html).toContain('https://spellful.com/unsubscribe?token=sample%2Btoken%2F%3D');
      expect(mail.text).toContain('https://spellful.com/email-preferences?token=sample%2Btoken%2F%3D');
      expect(mail.html).not.toContain('Spellful Team');
      expect(mail.html).not.toContain('href="https://spellful.com/moon-rituals"');
      expect(mail.html).not.toContain('href="https://spellful.com/resources/tarot"');
      expect(mail.html).not.toContain('href="https://spellful.com/profile"');
      expect(mail.html).not.toContain('href="https://spellful.com/moon"');
      expect(mail.html).not.toContain('href="https://spellful.com/plus"');
      const actions = [...mail.html.matchAll(/<a href="(https:\/\/spellful\.com[^"]*)"[^>]*>\s*([^<]+?)\s*<\/a>/g)]
        .map(match => match[1]).filter(url => !url.includes('?token=') && url !== 'https://spellful.com');
      expect(actions.length).toBeGreaterThan(0);
      for (const url of actions) expect(mail.text).toContain(url);
    });
  }
  it('only includes optional Plus content for consenting free members', () => {
    for (const isPlus of [false, true]) for (const plusCtaConsented of [false, true]) {
      const mail = buildDiscoveryEmail({ ...base, variant: 'a', isPlus, plusCtaConsented });
      expect(mail.html.includes('href="https://spellful.com/plus"')).toBe(!isPlus && plusCtaConsented);
      expect(mail.text.includes('https://spellful.com/plus')).toBe(!isPlus && plusCtaConsented);
    }
  });
  it('keeps early-member messages free of Plus offers and uses verified routes', () => {
    const practice = buildOnboardingEmail({ ...base, stage: 'first_practice' });
    const coven = buildOnboardingEmail({ ...base, stage: 'find_your_people' });
    expect(practice.html).toContain('href="https://spellful.com/tarot"');
    expect(coven.html).toContain('href="https://spellful.com/community"');
    for (const mail of [practice, coven]) {
      expect(mail.html).not.toContain('https://spellful.com/plus');
      expect(mail.text).not.toContain('https://spellful.com/plus');
    }
    expect(buildDiscoveryEmail({ ...base, variant: 'c' }).text).toContain('https://spellful.com/learn');
    expect(buildDiscoveryEmail({ ...base, variant: 'd' }).text).toContain('https://spellful.com/birth-chart');
  });
  it('uses Hexley only in selected lifecycle variants, with matching text and HTML', () => {
    const owl = [
      buildOnboardingEmail({ ...base, stage: 'first_practice' }),
      buildDiscoveryEmail({ ...base, variant: 'a' }),
      buildReEngagementEmail({ ...base, variant: 'a' }),
    ];
    const regular = [
      buildOnboardingEmail({ ...base, stage: 'find_your_people' }),
      buildDiscoveryEmail({ ...base, variant: 'b' }),
      buildDiscoveryEmail({ ...base, variant: 'c' }),
      buildDiscoveryEmail({ ...base, variant: 'd' }),
      buildReEngagementEmail({ ...base, variant: 'b' }),
    ];
    for (const mail of owl) {
      expect(mail.html).toContain('Owl Mail · Hexley');
      expect(mail.html).toContain('https://spellful.com/assets/media/spellful-owl.webp');
      expect(mail.text).toContain('Owl Mail · Hexley');
      expect(mail.text).toContain('The High Coven');
      expect(mail.html).toContain('/unsubscribe?token=');
    }
    for (const mail of regular) {
      expect(mail.html).not.toContain('Owl Mail · Hexley');
      expect(mail.text).not.toContain('Owl Mail · Hexley');
    }
  });

  it('escapes markup in names and uses a friendly fallback', () => {
    const mail = buildBirthdayEmail({ ...base, variant: 'a', name: '<img>' });
    expect(mail.html).toContain('&lt;img&gt;');
    expect(mail.html).not.toContain('<img>');
    expect(mail.text).toContain('<img>');
    expect(buildBirthdayEmail({ ...base, variant: 'a', name: '   ' }).subject).toContain('friend');
  });
});

describe('transactional layout', () => {
  it('keeps paragraphs separated and the CTA URL readable', () => {
    const opts = { heading: 'Verify your email', paragraphs: ['First paragraph.', 'Second paragraph.'], cta: { label: 'Continue', url: 'https://spellful.com' } };
    expect(buildEmailHtml(opts)).toContain('class="email-body"');
    expect(buildEmailText(opts)).toContain('First paragraph.\n\nSecond paragraph.');
    expect(buildEmailText(opts)).toContain('Continue: https://spellful.com');
  });
});
