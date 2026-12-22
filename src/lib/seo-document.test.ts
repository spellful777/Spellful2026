import { describe, expect, it } from 'vitest';
import { completeSocialHead } from './seo-document';
import { guideGroups, guidePath } from './public-guides';
import { publicSitemapRoutes } from '../server/public-sitemap';
import { buildHomepageSameAsJsonLdDocument } from './organization-json-ld';

describe('SEO metadata', () => {
  it('adds missing social tags from actual page metadata without overwriting existing tags', () => {
    const input = '<title>Tarot &amp; Astrology</title><meta name="description" content="Learn tarot &quot;today&quot;"/><link rel="canonical" href="https://spellful.com/tarot"/><meta property="og:title" content="Specific tarot title"/>';
    const output = completeSocialHead(input);
    expect(output).toContain('name="twitter:title" content="Specific tarot title"');
    expect(output).toContain('property="og:url" content="https://spellful.com/tarot"');
    expect(output).toContain('property="og:description" content="Learn tarot &quot;today&quot;"');
    expect(output.match(/property="og:title"/g)).toHaveLength(1);
  });
  it('does not inject an unescaped title into attributes', () => {
    expect(completeSocialHead('<title>Quote "test" &amp; story</title>')).toContain('content="Quote &quot;test&quot; &amp; story"');
  });
  it('links all twelve editorial guide URLs to the canonical sitemap', () => {
    const urls = guideGroups.flatMap(group => group.guides.map(guide => guidePath(guide.slug)));
    expect(urls).toHaveLength(12);
    expect(new Set(urls).size).toBe(12);
    expect(publicSitemapRoutes.map(r => r.path)).toEqual(expect.arrayContaining(urls));
  });
  it('defines the publisher and site identifiers referenced by article structured data', () => {
    const doc = buildHomepageSameAsJsonLdDocument({siteUrl:'https://spellful.com',organizationName:'Spellful'});
    expect(doc['@graph']).toEqual(expect.arrayContaining([
      expect.objectContaining({'@type':'WebSite','@id':'https://spellful.com/#website'}),
      expect.objectContaining({'@type':'Organization','@id':'https://spellful.com/#organization'}),
      expect.objectContaining({'@type':'WebPage','@id':'https://spellful.com/#webpage'}),
    ]));
  });
});
