import { describe, it, expect } from "vitest";
import { canonicalUrl, getStaticPublicRoutes, isPublicContentPath, isUnknownReference, normalizeSeoHead, tarotRoutes, zodiacRoutes } from "./seo-policy";
describe("Spellful publishing policy", () => {
  it("publishes all 78 card meanings and 12 zodiac guides exactly once", () => {
    expect(tarotRoutes).toHaveLength(78);
    expect(zodiacRoutes).toHaveLength(12);
    const paths = getStaticPublicRoutes().map(route => route.path);
    expect(new Set(paths).size).toBe(paths.length);
    expect(paths).toContain("/tarot/cards/the-fool");
    expect(paths).toContain("/astrology/sagittarius");
    expect(paths).toContain("/community");
    expect(paths).toContain("/seo-guides");
    expect(paths.filter(path => path.startsWith("/seo-guides/"))).toHaveLength(12);
  });
  it.each(["/account", "/account/security", "/admin/dashboard", "/messages", "/dream-journal", "/grimoire", "/profile/seeker", "/u/seeker", "/community/post/123", "/community/bookmarks", "/community/notifications/1", "/community/search", "/spells/submit", "/learn/tarot/private-lesson", "/login", "/unsubscribe", "/app-store-submission"])("keeps %s out of public indexing", path => {
    expect(isPublicContentPath(path)).toBe(false);
    expect(getStaticPublicRoutes().some(route => route.path === path)).toBe(false);
  });
  it("normalizes the preferred HTTPS origin and trailing slash", () => {
    expect(canonicalUrl("/tarot/")).toBe("https://spellful.com/tarot");
    expect(canonicalUrl("/")).toBe("https://spellful.com/");
    const head = normalizeSeoHead('<link data-rh="true" rel="canonical" href="https://www.spellful.com/tarot/"><title>Tarot</title>', "/tarot", false);
    expect(head.match(/rel="canonical"/g)).toHaveLength(1);
    expect(head).toContain('href="https://spellful.com/tarot"');
    expect(head).toContain("<title>Tarot</title>");
  });
  it("keeps preview and non-public routes noindexed, without contradicting tags", () => {
    const head = normalizeSeoHead('<meta name="robots" content="index,follow"><link rel="canonical" href="https://spellful.com/account">', "/account", true);
    expect(head).toBe('<meta name="robots" content="noindex,nofollow">');
    expect(normalizeSeoHead('<meta name="robots" content="noindex">', "/tarot", false)).toContain('content="noindex"');
  });
  it("recognizes nonexistent reference paths as 404 candidates", () => {
    expect(isUnknownReference("/tarot/cards/no-such-card")).toBe(true);
    expect(isUnknownReference("/astrology/no-such-sign")).toBe(true);
    expect(isUnknownReference("/astrology/planets")).toBe(false);
    expect(isUnknownReference("/dream-symbols/not-an-existing-symbol")).toBe(true);
    expect(isUnknownReference("/learn/not-an-existing-topic")).toBe(true);
  });
});
