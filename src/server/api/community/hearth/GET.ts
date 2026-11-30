import { postAudienceAllows } from '@/server/lib/community-post-access.js';
import { getAuthSession } from '@/server/lib/auth-session.js';
/**
 * GET /api/community/hearth
 *
 * Returns the Coven Hearth hub payload for today:
 *   qotd        - today's Question of the Day (auto-seeded if missing)
 *   moonEvent   - next upcoming moon phase event (computed, no DB)
 *   featured    - most-liked visible post from the last 7 days
 *   recent      - 4 most-recent visible posts (excluding featured)
 *
 * Auth is optional. Featured and recent posts respect the viewer’s access.
 */
import type { Request, Response } from 'express';
import { db } from '@/server/db/client.js';
import { communityPosts, communityCategories, user } from '@/server/db/schema.js';
import { eq, and, desc, gt, ne } from 'drizzle-orm';
import { dailyCovenQuestion } from '@/server/lib/daily-coven-question.js';

// -- QOTD seed bank -----------------------------------------------------------
// 60 questions cycling by day-of-year mod 60
// -- Moon phase calculator (no external deps) ---------------------------------
function getMoonPhase(date: Date): { phase: string; emoji: string; daysUntil: number } {
  const knownNewMoon = new Date('2000-01-06T18:14:00Z').getTime();
  const synodicMonth = 29.530588853 * 24 * 60 * 60 * 1000;
  const now = date.getTime();
  const elapsed = (now - knownNewMoon) % synodicMonth;
  const age = elapsed / synodicMonth;

  const daysToNewMoon = (1 - age) * 29.530588853;
  const daysToFullMoon = (age < 0.5 ? 0.5 - age : 1.5 - age) * 29.530588853;

  if (daysToNewMoon <= daysToFullMoon) {
    return { phase: 'New Moon', emoji: '🌑', daysUntil: Math.round(daysToNewMoon) };
  }
  return { phase: 'Full Moon', emoji: '🌕', daysUntil: Math.round(daysToFullMoon) };
}

// -- Handler ------------------------------------------------------------------
export default async function handler(req: Request, res: Response) {
  if (!db) return res.status(503).json({ error: 'Database unavailable' });



  const session = await getAuthSession(req);
  res.set("Cache-Control", "private, no-store");
  const audience = postAudienceAllows(session?.user?.id);
  const today = new Date();
  const qotd = await dailyCovenQuestion(today);

  // 2. Moon event
  const moonEvent = getMoonPhase(today);

  // 3. Featured post - most-liked visible post in last 7 days
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  let featured: {
    id: number; title: string; likeCount: number | null; replyCount: number | null;
    username: string | null; createdAt: Date | null; categoryName: string | null;
  } | null = null;

  try {
    const [fp] = await db
      .select({
        id: communityPosts.id,
        title: communityPosts.title,
        likeCount: communityPosts.likeCount,
        replyCount: communityPosts.replyCount,
        username: user.username,
        createdAt: communityPosts.createdAt,
        categoryName: communityCategories.name,
      })
      .from(communityPosts)
      .leftJoin(user, eq(communityPosts.userId, user.id))
      .leftJoin(communityCategories, eq(communityPosts.categoryId, communityCategories.id))
      .where(and(eq(communityPosts.isHidden, false), audience, gt(communityPosts.createdAt, sevenDaysAgo)))
      .orderBy(desc(communityPosts.likeCount))
      .limit(1);
    featured = fp ?? null;
  } catch { /* posts table may be empty */ }

  // 4. Recent discussions - 4 newest, excluding featured
  type RecentPost = { id: number; title: string; replyCount: number | null; username: string | null; createdAt: Date | null; categoryName: string | null };
  let recent: RecentPost[] = [];
  try {
    const conditions = [eq(communityPosts.isHidden, false), audience];
    if (featured) conditions.push(ne(communityPosts.id, featured.id));
    recent = await db
      .select({
        id: communityPosts.id,
        title: communityPosts.title,
        replyCount: communityPosts.replyCount,
        username: user.username,
        createdAt: communityPosts.createdAt,
        categoryName: communityCategories.name,
      })
      .from(communityPosts)
      .leftJoin(user, eq(communityPosts.userId, user.id))
      .leftJoin(communityCategories, eq(communityPosts.categoryId, communityCategories.id))
      .where(and(...conditions))
      .orderBy(desc(communityPosts.createdAt))
      .limit(4);
  } catch { /* empty */ }

  res.json({ qotd, moonEvent, featured, recent });
}
