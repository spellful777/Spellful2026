/** GET /api/community/voices: a few recent public replies from real members, readable before signing in. */
import type { Request, Response } from 'express';
import { and, desc, eq, inArray, isNotNull, notInArray, sql } from 'drizzle-orm';
import { db } from '@/server/db/client.js';
import { communityPosts as posts, communityReplies as replies, user } from '@/server/db/schema.js';
import { postAudienceAllows, readableReplies } from '@/server/lib/community-post-access.js';
import { OWL_ID } from '@/lib/owl-identity.js';
import { SPELLFUL_TEAM_ID } from '@/lib/team-identity.js';
import { voiceText } from '@/server/lib/voice-text.js';

export default async function voices(_req: Request, res: Response) {
  // Always the signed-out view, so nothing personal can reach a shared preview.
  const rows = await db.select({ id: replies.id, postId: posts.id, title: posts.title, username: user.username, body: replies.body })
    .from(replies).innerJoin(posts, eq(posts.id, replies.postId)).innerJoin(user, eq(user.id, replies.userId))
    .where(and(eq(posts.isHidden, false), postAudienceAllows(), sql`${replies.id} in (${readableReplies()})`,
      isNotNull(user.username), eq(user.isInternalQa, false), notInArray(user.id, [OWL_ID, SPELLFUL_TEAM_ID]),
      inArray(posts.type, ['question', 'discussion', 'spark'])))
    .orderBy(desc(replies.createdAt), desc(replies.id)).limit(24);
  const seen = new Set<string>();
  const list = [];
  for (const row of rows) {
    const text = voiceText(row.body);
    // One voice per member keeps a small room from looking like a single person talking.
    if (text.length < 3 || seen.has(row.username!)) continue;
    seen.add(row.username!);
    list.push({ id: row.id, postId: row.postId, title: voiceText(row.title ?? '').slice(0, 120), username: row.username, text });
    if (list.length === 3) break;
  }
  res.set('Cache-Control', 'no-store').json({ voices: list });
}
