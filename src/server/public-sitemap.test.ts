import { describe, expect, it } from 'vitest';
import { isUnknownPublicReference, isUtilityPage, publicSitemapRoutes } from './public-sitemap';

const paths = publicSitemapRoutes.map(route => route.path);

describe('public search destinations', () => {
  it('includes the WitchTok guide and canonical topic pages exactly once', () => {
    expect(new Set(paths).size).toBe(paths.length);
    expect(paths).toEqual(expect.arrayContaining([
      '/witchtok', '/community', '/seo-guides', '/learn/tarot/first-reading', '/tarot/cards/the-fool',
      '/astrology/aries', '/seo-guides/witchcraft-for-beginners/',
    ]));
  });

  it('excludes authentication, account, private community and administrative screens', () => {
    expect(isUtilityPage('/account/profile/')).toBe(true);
    expect(isUtilityPage('/astrology/live-sky')).toBe(true);
    expect(isUtilityPage('/witchtok')).toBe(false);
    expect(paths).not.toContain('/astrology/live-sky');
    expect(paths.filter(path => /^\/(?:account|admin|grimoire|messages|dream-journal|login|signup|forgot-password|app-store-submission|community\/(?:new|notifications|bookmarks))(?:\/|$)/.test(path))).toEqual([]);
  });
});

describe('index policy for dynamic pages', () => {
  it.each(['/profile/member', '/u/member', '/community/post/42', '/community/notifications/5',
    '/community/search', '/community/help/faq', '/tarot/share/123', '/learn/tarot/member-lesson', '/horoscope',
    '/spells/submit', '/spells/client-only-detail', '/moon/new-moon/2026/december'])
  ('keeps non-public or unverified page %s out of indexing', path => {
    expect(isUtilityPage(path)).toBe(true);
    expect(paths).not.toContain(path);
  });
  it('allows known public references and preserves the established guide canonical slash', () => {
    expect(isUtilityPage('/tarot/cards/the-fool')).toBe(false);
    expect(isUtilityPage('/seo-guides/witchcraft-for-beginners')).toBe(false);
    expect(paths).toContain('/seo-guides/witchcraft-for-beginners/');
    expect(paths.filter(path => path.startsWith('/tarot/cards/'))).toHaveLength(78);
  });
  it.each(['/tarot/cards/unknown', '/astrology/unknown', '/dream-symbols/unknown',
    '/learn/unknown', '/folklore/unknown', '/seo-guides/unknown'])
  ('identifies invalid public reference %s', path => expect(isUnknownPublicReference(path)).toBe(true));
  it('does not misclassify valid references or existing utility routes as missing', () => {
    expect(isUnknownPublicReference('/astrology/aries')).toBe(false);
    expect(isUnknownPublicReference('/astrology/live-sky')).toBe(false);
    expect(isUnknownPublicReference('/learn/tarot')).toBe(false);
  });
});
