import { sql } from 'drizzle-orm';
import { communityPosts as post, communityWelcomePin as pin } from '@/server/db/schema.js';
import { covenWithPostAuthor } from './community-post-access.js';

export function replyPermission(viewer?: string) {
  const friend = viewer ? sql`(${post.userId} = ${viewer} or ${covenWithPostAuthor(viewer)})` : sql`false`;
  return sql<number>`(coalesce(${post.isLocked}, false) = false and
    (coalesce(${post.replyPolicy}, 'everyone') = 'everyone' or (${post.replyPolicy} = 'coven' and ${friend})))`.mapWith(Boolean);
}

export function redistributionAllowed() {
  // Null preserves the former public-only behavior for unedited legacy posts.
  return sql<number>`coalesce(${post.allowReshares}, ${post.audience} = 'public')`.mapWith(Boolean);
}

export const welcomePinned = sql<number>`exists(select 1 from ${pin} where ${pin.postId} = ${post.id} and ${pin.slot} = 1)`.mapWith(Boolean);
