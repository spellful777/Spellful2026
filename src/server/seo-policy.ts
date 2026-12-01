import { seoRoutes, type SeoRoute } from "../lib/seo-routes";
import { TAROT_CARDS } from "../lib/tarot-data";
import { ZODIAC_SIGNS } from "../lib/zodiac-data";
import { dreamSymbols } from "../lib/dream-symbols";
import { ACADEMY_TOPICS } from "../lib/academy-data";

export const CANONICAL_ORIGIN = "https://spellful.com";
const publicStaticPaths = new Set([
  "/", "/about", "/plus", "/resources", "/tarot", "/birth-chart", "/moon-calendar",
  "/moon/phases", "/moon-ritual", "/spells", "/herbs", "/numerology", "/runes",
  "/compatibility", "/horoscope", "/astrology", "/astrology/planets", "/astrology/houses",
  "/astrology/aspects", "/astrology/live-sky", "/astrology/cosmic-connections",
  "/astrology/celestial-time-machine", "/astronomical-accuracy", "/community",
  "/calendar", "/learn", "/learn/tarot/first-reading", "/dream-symbols", "/seo-guides",
  "/community/help/getting-started", "/community/help/faq", "/community/help/glossary",
  "/community/help/safety", "/privacy", "/terms",
]);
export function normalizePath(path: string): string {
  return path.replace(/\/+$/, "") || "/";
}
export const tarotRoutes: SeoRoute[] = TAROT_CARDS.map(card => ({
  path: "/tarot/cards/" + card.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""),
}));
export const zodiacRoutes: SeoRoute[] = ZODIAC_SIGNS.map(sign => ({ path: "/astrology/" + sign.slug }));
const referencePaths = new Set([...tarotRoutes, ...zodiacRoutes].map(route => route.path));
const dreamPaths = new Set(dreamSymbols.map(symbol => "/dream-symbols/" + symbol.slug));
const academyPaths = new Set(ACADEMY_TOPICS.map(topic => "/learn/" + topic.slug));
const guidePaths = new Set(seoRoutes.filter(route => route.path.startsWith("/seo-guides/")).map(route => route.path));

export function isPublicStaticPath(path: string): boolean {
  const p = normalizePath(path);
  return publicStaticPaths.has(p) || guidePaths.has(p) || referencePaths.has(p);
}
export function isPublicContentPath(path: string): boolean {
  const p = normalizePath(path);
  return isPublicStaticPath(p) ||
    dreamPaths.has(p) || academyPaths.has(p) ||
    /^\/spells\/(?!submit$)[a-z0-9-]+$/.test(p) ||
    /^\/moon\/(?:full-moon|new-moon)\/20\d{2}\/(?:january|february|march|april|may|june|july|august|september|october|november|december)$/.test(p);
}
export function getStaticPublicRoutes(): SeoRoute[] {
  const routes = seoRoutes.filter(route => isPublicStaticPath(route.path));
  return [...new Map([...routes, { path: "/dream-symbols" }, { path: "/learn/tarot/first-reading" }, { path: "/seo-guides" },
    ...tarotRoutes, ...zodiacRoutes].map(route => [route.path, route] as const)).values()];
}
export function isCanonicalHost(hostname?: string | null): boolean {
  return hostname?.toLowerCase().replace(/\.$/, "") === "spellful.com";
}
export function isSpellfulAlias(hostname?: string | null): boolean {
  return hostname?.toLowerCase().replace(/\.$/, "") === "www.spellful.com";
}
export function canonicalUrl(path: string): string {
  return CANONICAL_ORIGIN + normalizePath(path);
}
function escapeAttribute(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
// Helmet-generated tags only. Existing page noindex directives remain authoritative.
export function normalizeSeoHead(head: string, path: string, noindex: boolean): string {
  const canonical = /<link\b(?=[^>]*\brel\s*=\s*["']canonical["'])[^>]*\/?>/gi;
  const robots = /<meta\b(?=[^>]*\bname\s*=\s*["']robots["'])[^>]*\/?>/gi;
  let out = head.replace(canonical, "");
  if (noindex) {
    out = out.replace(robots, "");
    return '<meta name="robots" content="noindex,nofollow">' + out;
  }
  return '<link rel="canonical" data-rh="true" href="' + escapeAttribute(canonicalUrl(path)) + '">' + out;
}
export function isUnknownReference(path: string): boolean {
  const p = normalizePath(path);
  if (/^\/tarot\/cards\/[^/]+$/.test(p)) return !referencePaths.has(p);
  if (/^\/astrology\/[^/]+$/.test(p)) return !isPublicStaticPath(p);
  if (/^\/dream-symbols\/[^/]+$/.test(p)) return !dreamPaths.has(p);
  if (/^\/learn\/[^/]+$/.test(p)) return !academyPaths.has(p);
  return false;
}
