import { authorOfficial } from '@/server/lib/official-author.js';
import { memberAvatar } from '@/server/lib/member-avatar.js';
import { communityLikePreviews } from '@/server/lib/community-like-previews.js';
import { authorVisible, postAudienceAllows, readableReplies } from '@/server/lib/community-post-access.js';
import type { Request, Response } from 'express';
import { db } from '@/server/db/client.js';
import { communityPosts, communityReplies, communityLikes, communityReplyFavorites, user } from '@/server/db/schema.js';
import { eq, and, asc, desc, inArray, isNull, notInArray, sql, type SQL } from 'drizzle-orm';
import { getAuthSession } from '@/server/lib/auth-session.js';

export default async function handler(req: Request<{ id: string }>, res: Response) {
  const session = await getAuthSession(req);
  const myId = session?.user?.id;
  const postId = Number(req.params.id);
  if (!Number.isSafeInteger(postId) || postId < 1) return res.status(400).json({ error: 'Invalid id' });

  const sort = req.query.sort === 'liked' ? 'liked' : 'chrono';

  const paged = req.query.paged === '1';
  const parent = Number(req.query.parent ?? 0);
  const focus = Number(req.query.focus ?? 0);
  const after = Number(req.query.after ?? 0);
  const score = Number(req.query.score ?? 0);
  if (![parent, focus, after, score].every(n => Number.isSafeInteger(n) && n >= 0)
    || (req.query.after === undefined) !== (req.query.score === undefined)
    || (focus && (parent || after))) return res.status(400).json({ error: 'Invalid reply page' });
  const pageSize = parent ? 10 : 25;
  const orderKey = sort === 'liked'
    ? sql<number>`coalesce(${communityReplies.likeCount}, 0)`
    : sql<number>`coalesce(unix_timestamp(${communityReplies.createdAt}), 0)`;
  const cursor = after ? sql`(${orderKey} ${sort === 'liked' ? sql`<` : sql`>`} ${score}
    or (${orderKey} = ${score} and ${communityReplies.id} > ${after}))` : undefined;

  // Get all blocked user IDs in both directions (mutual block)
  let blockedIds: string[] = [];
  if (myId) {
    const { getBlockedUserIds } = await import('@/server/lib/block-check.js');
    try {
      const blockedSet = await getBlockedUserIds(myId);
      blockedIds = Array.from(blockedSet);
    } catch {
      return res.status(503).json({ error: 'Service temporarily unavailable' });
    }
  }

  const conditions = [eq(communityReplies.postId, postId), sql`${communityReplies.id} in (${readableReplies(myId, postId)})`];
  if (blockedIds.length) conditions.push(notInArray(communityReplies.userId, blockedIds));

  const selectReplies = (where: SQL | undefined, limit: number) => db.select({
    pageScore: orderKey.mapWith(Number),
    hasChildren: sql<number>`exists(select 1 from community_replies child
      where child.post_id=${postId} and child.parent_id=${communityReplies.id}
        and child.is_hidden=false and ${authorVisible(sql`child.user_id`, myId)})`.mapWith(Boolean),
    id: communityReplies.id,
    postId: communityReplies.postId,
    parentId: communityReplies.parentId,
    body: communityReplies.body,
    suppressLinkPreview: communityReplies.suppressLinkPreview,
    sparkMedia: communityReplies.sparkMedia, gifUrl: communityReplies.gifUrl,
    reshared: myId ? sql<number>`exists(select 1 from community_posts rr where rr.user_id=${myId} and rr.original_reply_id=${communityReplies.id} and rr.reply_reshare=true)`.mapWith(Boolean) : sql`false`,
    likeCount: communityReplies.likeCount,
    depth: communityReplies.depth,
    createdAt: communityReplies.createdAt,
    updatedAt: communityReplies.updatedAt,
    userId: communityReplies.userId,
    authorName: user.name, authorOfficial,
    authorImage: memberAvatar,
    authorFrame: user.avatarFrame,
    authorPreset: user.avatarPreset,
    authorUsername: user.username,
    authorLocation: sql<string | null>`case when ${user.locationVisibility} = 'public' then ${user.location} else null end`,
  })
    .from(communityReplies)
    .innerJoin(communityPosts, eq(communityPosts.id, communityReplies.postId))
    .leftJoin(user, eq(communityReplies.userId, user.id))
    .where(and(...conditions, eq(communityPosts.isHidden, false), postAudienceAllows(myId), where))
    .orderBy(sort === 'liked' ? desc(orderKey) : asc(orderKey), asc(communityReplies.id))
    .limit(limit);

  // Keep the old array shape for older app clients. The current client pages siblings
  // independently, so expanding one large branch never fetches the entire thread.
  const siblings = parent ? eq(communityReplies.parentId, parent) : isNull(communityReplies.parentId);
  const page = focus && req.query.contextOnly === '1' ? []
    : await selectReplies(and(paged ? siblings : undefined, cursor), pageSize + 1);
  const replies = page.slice(0, pageSize);
  const tail = replies.at(-1);
  const next = tail && page.length > pageSize ? { after: tail.id, score: tail.pageScore } : null;
  // An Activity link, a quoted reply or a newly sent reply can be outside the
  // current page. Reapply the same viewer and post predicates to every ancestor.
  if (focus) {
    const path = await selectReplies(sql`${communityReplies.id} in (
      with recursive ancestors(id, parent_id, depth) as (
        select id, parent_id, 0 from community_replies where post_id=${postId} and id=${focus}
        union all select r.id, r.parent_id, a.depth + 1 from community_replies r
          join ancestors a on r.id=a.parent_id where r.post_id=${postId} and a.depth < 4
      ) select id from ancestors)`, 5);
    if (path.some(row => row.id === focus)) {
      const ids = new Set(replies.map(row => row.id));
      replies.push(...path.filter(row => !ids.has(row.id)));
    }
  }

  // Liked state
  let favoriteIds = new Set<number>();
  let likedIds = new Set<number>();
  if (myId && replies.length) {
    const replyIds = replies.map((r) => r.id);
    const likes = await db.select({ targetId: communityLikes.targetId }).from(communityLikes)
      .where(and(eq(communityLikes.userId, myId), eq(communityLikes.targetType, 'reply'), inArray(communityLikes.targetId, replyIds)));
    const favorites = await db.select({ id: communityReplyFavorites.replyId }).from(communityReplyFavorites)
      .where(and(eq(communityReplyFavorites.userId, myId), inArray(communityReplyFavorites.replyId, replyIds)));
    favoriteIds = new Set(favorites.map(({ id }) => id));
    likedIds = new Set(likes.map((l) => l.targetId));
  }

  const previews = myId ? await communityLikePreviews('reply', replies.map(reply => reply.id), myId) : new Map<number, string[]>();
  res.setHeader('Cache-Control', 'private, no-store');
  const rows = replies.map(r => ({ ...r, likedBy: previews.get(r.id) ?? [], liked: likedIds.has(r.id),
    favorited: favoriteIds.has(r.id), isOwner: myId === r.userId }));
  res.json(paged ? { replies: rows, next } : rows);
}
