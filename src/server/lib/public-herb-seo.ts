import { asc, eq } from 'drizzle-orm';
import { db } from '../db/client';
import { herbs } from '../db/schema';
import { herbPath, herbSlug, isHerbSlug, type HerbEntry, type HerbPageData } from '../../lib/herb-page';
import type { SeoRoute } from '../../lib/seo-routes';

// Approved editorial fields only: no moderation state or member reports.
const projection = {
  id: herbs.id, name: herbs.name, aliases: herbs.aliases, category: herbs.category, element: herbs.element,
  planet: herbs.planet, zodiac: herbs.zodiac, magicalUses: herbs.magicalUses, spellTypes: herbs.spellTypes,
  bestTiming: herbs.bestTiming, moonPhase: herbs.moonPhase, notes: herbs.notes, spellComponents: herbs.spellComponents,
  botanicalName: herbs.botanicalName, plantFamily: herbs.plantFamily, plantPart: herbs.plantPart, region: herbs.region,
  identityWarning: herbs.identityWarning, safetyNotes: herbs.safetyNotes, pregnancyCaution: herbs.pregnancyCaution,
  petToxicity: herbs.petToxicity, drugInteractions: herbs.drugInteractions, ingestionWarning: herbs.ingestionWarning,
  smokeWarning: herbs.smokeWarning, topicalWarning: herbs.topicalWarning, sourceLabel: herbs.sourceLabel,
  traditionAttribution: herbs.traditionAttribution, correspondenceProvenance: herbs.correspondenceProvenance,
};

// The library is small and changes rarely. One short-lived copy protects the database from crawler bursts.
let cached: { expires: number; rows: HerbEntry[] } | undefined;
let pending: Promise<HerbEntry[]> | undefined;
export function publicHerbs(): Promise<HerbEntry[]> {
  if (cached && cached.expires > Date.now()) return Promise.resolve(cached.rows);
  pending ??= (async () => {
    try {
      const rows = await db.select(projection).from(herbs).where(eq(herbs.status, 'approved')).orderBy(asc(herbs.name)).limit(5000) as HerbEntry[];
      const seen = new Set<string>();
      const unique = rows.filter(row => { const slug = herbSlug(row.name); return slug && !seen.has(slug) && seen.add(slug); });
      cached = { expires: Date.now() + 60_000, rows: unique };
      return unique;
    } finally { pending = undefined; }
  })();
  return pending;
}

const words = (list: string | null) => (list ?? '').split(',').map(word => word.trim().toLowerCase()).filter(Boolean);

export function herbPage(rows: HerbEntry[], slug: string): HerbPageData | null {
  if (!isHerbSlug(slug)) return null;
  const herb = rows.find(row => herbSlug(row.name) === slug);
  if (!herb) return null;
  const uses = new Set(words(herb.spellTypes));
  const closeness = (row: HerbEntry) => words(row.spellTypes).filter(use => uses.has(use)).length * 2
    + Number(row.element === herb.element) + Number(row.category === herb.category);
  const related = rows.filter(row => row !== herb).sort((a, b) => closeness(b) - closeness(a)).slice(0, 6)
    .map(({ name, magicalUses }) => ({ name, magicalUses }));
  return { herb, related };
}

export const getPublicHerb = async (slug: string) => isHerbSlug(slug) ? herbPage(await publicHerbs(), slug) : null;
export const getPublicHerbRoutes = async (): Promise<SeoRoute[]> => (await publicHerbs()).map(row => ({ path: herbPath(row.name) }));
