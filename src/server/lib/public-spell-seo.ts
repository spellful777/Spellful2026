import { and, asc, eq } from 'drizzle-orm';
import { db } from '../db/client';
import { spells } from '../db/schema';
import type { SpellDetailResponse } from '../../pages/spells/[slug]';
import type { SeoRoute } from '../../lib/seo-routes';

export const isPublicSpellSlug = (slug: string) => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) && slug !== 'submit';

// Deliberately select only approved, public editorial fields. No account IDs,
// moderation notes, reviews, user save state, or private user content.
const projection = {
  id: spells.id, slug: spells.slug, title: spells.title, subtitle: spells.subtitle,
  purpose: spells.purpose, intention: spells.intention, difficulty: spells.difficulty,
  durationMinutes: spells.durationMinutes, moonPhase: spells.moonPhase, bestTiming: spells.bestTiming,
  materials: spells.materials, steps: spells.steps, safetyNotes: spells.safetyNotes,
  herbCorrespondences: spells.herbCorrespondences, crystalCorrespondences: spells.crystalCorrespondences,
  elementCorrespondences: spells.elementCorrespondences, isFeatured: spells.isFeatured,
  saveCount: spells.saveCount, ratingCount: spells.ratingCount, ratingSum: spells.ratingSum,
};

export async function getPublicSpell(slug: string): Promise<SpellDetailResponse | null> {
  if (!isPublicSpellSlug(slug)) return null;
  const [row] = await db.select(projection).from(spells)
    .where(and(eq(spells.slug, slug), eq(spells.status, 'approved'))).limit(1);
  if (!row) return null;
  return {
    spell: {
      ...row, subtitle: row.subtitle ?? '', moonPhase: row.moonPhase ?? '',
      bestTiming: row.bestTiming ?? '', safetyNotes: row.safetyNotes ?? '',
      herbCorrespondences: row.herbCorrespondences ?? [], crystalCorrespondences: row.crystalCorrespondences ?? [],
      elementCorrespondences: row.elementCorrespondences ?? [], isFeatured: row.isFeatured === true,
    },
    relatedSpells: [], reviews: [],
    ratingDistribution: [],
    userState: {reviewId: null, rating: null, saved: false},
  };
}

// A bounded, cached list protects the database during crawler bursts. Cache
// only slugs of approved spells, never content or member information.
let cached: { expires: number; routes: SeoRoute[] } | undefined;
let pending: Promise<SeoRoute[]> | undefined;
export function getPublicSpellRoutes(): Promise<SeoRoute[]> {
  if (cached && cached.expires > Date.now()) return Promise.resolve(cached.routes);
  if (pending) return pending;
  pending = (async () => {
    try {
      const rows = await db.select({ slug: spells.slug }).from(spells)
        .where(eq(spells.status, 'approved')).orderBy(asc(spells.slug)).limit(10000);
      const routes = rows.filter(row => isPublicSpellSlug(row.slug)).map(row => ({ path: '/spells/' + row.slug }));
      cached = { expires: Date.now() + 60_000, routes };
      return routes;
    } finally { pending = undefined; }
  })();
  return pending;
}
