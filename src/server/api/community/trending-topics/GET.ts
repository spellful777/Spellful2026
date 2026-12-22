import { exploreDiscussions } from '@/server/lib/explore-discussions.js';
import type { Request, Response } from 'express';
import { and, desc, eq, gte, isNull } from 'drizzle-orm';
import { db } from '@/server/db/client.js';
import { communityCategories, communityPosts } from '@/server/db/schema.js';
import { getAuthSession } from '@/server/lib/auth-session.js';
import { postAudienceAllows, visibleReplyCount } from '@/server/lib/community-post-access.js';
import { getTrendingTopics } from '@/lib/community-trending-topics';

export default async function handler(req: Request, res: Response) {
  res.setHeader('Cache-Control', 'private, no-store');
  const viewer = (await getAuthSession(req))?.user.id;
  if (req.query.view === 'discussions') return res.json(await exploreDiscussions(viewer));
  const since = new Date(Date.now() - 7 * 86400000);
  const rows = await db.select({
    tags: communityPosts.tags, topic: communityPosts.sparkTopic,
    forumPost: communityPosts.forumPost, type: communityPosts.type,
    forum: communityCategories.name, slug: communityCategories.slug,
    likeCount: communityPosts.likeCount, replyCount: visibleReplyCount(viewer),
  }).from(communityPosts)
    .innerJoin(communityCategories, eq(communityPosts.categoryId, communityCategories.id))
    .where(and(gte(communityPosts.createdAt, since), eq(communityPosts.isHidden, false),
      isNull(communityPosts.originalSparkId), postAudienceAllows(), viewer ? postAudienceAllows(viewer) : undefined))
    .orderBy(desc(communityPosts.createdAt), desc(communityPosts.id)).limit(250);

  const links = new Map<string, string>();
  const discussions = rows.flatMap(row => {
    const labels = [row.topic, ...(row.tags ?? '').split(',')].map(label => label?.trim()).filter((label): label is string => !!label);
    if (!labels.length && (row.forumPost || row.type !== 'spark')) {
      labels.push(row.forum);
      if (!links.has(row.forum.toLowerCase())) links.set(row.forum.toLowerCase(), '/community/' + encodeURIComponent(row.slug));
    } else {
      for (const label of labels) links.set(label.toLowerCase(), '/community/search?' + new URLSearchParams({ tag: label }));
    }
    return labels.length ? [{ ...row, tags: labels.join(',') }] : [];
  });
  const topics = getTrendingTopics(discussions)
    .filter(topic => topic.count > 1 || topic.engagement > 0)
    .map(topic => ({ label: topic.tag, posts: topic.count, href: links.get(topic.tag.toLowerCase()) }));
  res.json({ topics });
}
