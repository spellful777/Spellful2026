import { countUnreadCommunityNotifications } from '@/server/lib/community-notification-groups.js';
import { postAudienceAllows } from '@/server/lib/community-post-access.js';
/**
 * GET /api/notifications/summary
 *
 * Returns shared counts for notification indicators and Coven activity alerts:
 *   messages  — visible unread DMs
 *   groups    — visible unread group messages
 *   requests  — pending message requests addressed to this user
 *   community — unread Activity groups (including unavailable placeholders)
 *   newPosts  — community posts published after the user's feed cursor
 *   total     — sum of unread and pending counts, including new posts
 *
 * Polled every 30 s from the client. Community groups use the Activity list's
 * visibility/redaction rules; no unavailable content is exposed by this count.
 */
import type { Request, Response } from 'express';
import { getAuthSession } from '@/server/lib/auth-session.js';
import { db } from '@/server/db/client.js';
import {
  communityPosts, communityFeedCursors,
} from '@/server/db/schema.js';
import { eq, and, gt, count, ne } from 'drizzle-orm';
import { inboxCounts } from '@/server/lib/inbox-counts.js';
import { unblockedPair } from '@/server/lib/message-alert-policy.js';
import { sql } from 'drizzle-orm';

export default async function handler(req: Request, res: Response) {
  const session = await getAuthSession(req);
  if (!session?.user?.id) return res.status(401).json({ error: 'Unauthorized' });
  const myId = session.user.id;
  res.setHeader('Cache-Control', 'private, no-store');

  if (!db) return res.status(503).json({ error: 'Database unavailable' });

  const inbox = await inboxCounts(myId);

  // ── 3. Unread community notifications ────────────────────────────────────────
  const unreadCommunity = await countUnreadCommunityNotifications(myId);

  // ── 4. New community posts since feed cursor ─────────────────────────────────
  const [cursorRow] = await db
    .select({ lastSeenAt: communityFeedCursors.lastSeenAt })
    .from(communityFeedCursors)
    .where(eq(communityFeedCursors.userId, myId))
    .limit(1);

  let newPosts = 0;
  if (cursorRow) {
    const conditions = [
      gt(communityPosts.createdAt, cursorRow.lastSeenAt),
      ne(communityPosts.userId, myId),
      eq(communityPosts.isHidden, false),
      postAudienceAllows(myId),
    ];
    const [row] = await db.select({ total: count() })
      .from(communityPosts)
      .where(and(...conditions, unblockedPair(myId, sql`${communityPosts.userId}`)));
    newPosts = Number(row?.total ?? 0);
  }

  const total = inbox.messages + inbox.requests + inbox.groups + unreadCommunity + newPosts;
  res.json({ ...inbox, community: unreadCommunity, newPosts, total });
}
