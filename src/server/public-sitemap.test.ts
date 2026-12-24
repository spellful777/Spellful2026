import { describe, expect, it } from 'vitest';
import { isUtilityPage, isUtilityRequest, publicSitemapRoutes } from './public-sitemap';

const paths = publicSitemapRoutes.map(route => route.path);

describe('public search destinations', () => {
  it('includes the WitchTok guide and canonical topic pages exactly once', () => {
    expect(new Set(paths).size).toBe(paths.length);
    expect(paths).toEqual(expect.arrayContaining([
      '/witchtok', '/community', '/seo-guides', '/learn/tarot/first-reading', '/tarot/cards/the-fool',
      '/astrology/aries', '/horoscope', '/horoscope/aries', '/learn/tarot/major-arcana', '/seo-guides/witchcraft-for-beginners/',
    ]));
  });

  it('contains public tarot artwork and authentic monthly full moon destinations', () => {
    expect(publicSitemapRoutes.find(r => r.path === '/')?.images).toContain('/assets/media/welcome-altar.webp');
    expect(publicSitemapRoutes.find(r => r.path === '/tarot/cards/the-fool')?.images).toContain('/airo-assets/images/tarot/major-arcana/the-fool');
    expect(paths.filter(p => p.startsWith('/moon/full-moon/')).length).toBeGreaterThan(20);
  });
  it.each(['/command-center','/u/qa123','/profile/example','/community/search','/explore/people','/learn/tarot/private-lesson','/tarot/share/token','/community/post/1','/account/future-private-page','/spells/submit','/unrecognized-path'])('noindexes private and unknown route %s', path => {
    expect(isUtilityPage(path)).toBe(true);
    expect(paths).not.toContain(path);
  });
  it('keeps tracking URL variants consolidated without indexing feed and search states', () => {
    expect(isUtilityRequest('/', '?utm_source=search')).toBe(false);
    expect(isUtilityRequest('/', '?compose=1')).toBe(true);
    expect(isUtilityRequest('/community','?view=coven')).toBe(true);
    expect(isUtilityRequest('/explore','?q=tarot')).toBe(true);
    expect(isUtilityRequest('/tarot','?airoShareToken=example')).toBe(true);
    expect(isUtilityPage('/spells/approved-spell')).toBe(false);
    expect(isUtilityPage('/herbs/rosemary')).toBe(false);
    expect(isUtilityPage('/horoscope/aries')).toBe(false);
  });
  it('excludes authentication, account, private community and administrative screens', () => {
    expect(isUtilityPage('/account/profile/')).toBe(true);
    expect(isUtilityPage('/astrology/live-sky')).toBe(true);
    expect(isUtilityPage('/witchtok')).toBe(false);
    expect(paths).not.toContain('/astrology/live-sky');
    expect(paths.filter(path => /^\/(?:account|admin|grimoire|messages|dream-journal|login|signup|forgot-password|app-store-submission|community\/(?:new|notifications|bookmarks))(?:\/|$)/.test(path))).toEqual([]);
  });
});
