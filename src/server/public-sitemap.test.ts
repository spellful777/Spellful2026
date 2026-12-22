import { describe, expect, it } from 'vitest';
import { isUtilityPage, publicSitemapRoutes } from './public-sitemap';

const paths = publicSitemapRoutes.map(route => route.path);

describe('public search destinations', () => {
  it('includes the WitchTok guide and canonical topic pages exactly once', () => {
    expect(new Set(paths).size).toBe(paths.length);
    expect(paths).toEqual(expect.arrayContaining([
      '/witchtok', '/community', '/learn/tarot/first-reading', '/tarot/cards/the-fool',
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
