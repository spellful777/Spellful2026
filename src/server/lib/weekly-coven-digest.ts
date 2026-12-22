import { and, count, desc, eq, gte, isNull, lt, ne, or } from 'drizzle-orm';
import { db } from '@/server/db/client.js';
import { communityCategories as forum, communityPosts as post, user } from '@/server/db/schema.js';
import { authorVisible, forumAllows } from './community-post-access.js';

// Public, original forum posts only. Never pull titles, text, media, or authors into email.
export async function loadDigestTopics(now: Date) {
  const since = new Date(now.getTime() - 7 * 86_400_000);
  return db.select({ name: forum.name, slug: forum.slug, posts: count() })
    .from(post)
    .innerJoin(forum, eq(post.categoryId, forum.id))
    .innerJoin(user, eq(user.id, post.userId))
    .where(and(
      gte(post.createdAt, since), lt(post.createdAt, now),
      eq(post.isHidden, false), eq(post.audience, 'public'), forumAllows(), authorVisible(post.userId),
      eq(user.isInternalQa, false), or(ne(post.type, 'spark'), eq(post.forumPost, true)),
      isNull(post.originalSparkId), isNull(post.originalReplyId), isNull(post.reshareOf),
    ))
    .groupBy(forum.id, forum.name, forum.slug)
    .orderBy(desc(count()), forum.id).limit(3);
}
