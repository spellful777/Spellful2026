import type { Request, Response } from 'express';
import { and, desc, eq, like, ne, sql } from 'drizzle-orm';
import { db } from '@/server/db/client.js';
import { communityCategories as forums, communityPosts as posts, communityReplies as replies, conversationSources as sources, user } from '@/server/db/schema.js';
import { getAuthSession } from '@/server/lib/auth-session.js';
import { postAudienceAllows, readableReplies } from '@/server/lib/community-post-access.js';
import { replyPermission, redistributionAllowed } from '@/server/lib/conversation-settings.js';
import { conversationSource } from '@/server/lib/conversation-source.js';
import { weeklyPractice } from '@/lib/weekly-practice.js';
import { dailyCovenQuestion } from '@/server/lib/daily-coven-question.js';
import { ensureTeamUser, SPELLFUL_TEAM_ID, SPELLFUL_TEAM_NAME } from '@/server/lib/welcome-message.js';

async function officialThread(key: string, title: string, forum: string, body: string) {
  await ensureTeamUser();
  return db.transaction(async tx => {
    // Concurrent first visits share this lock. A removed thread keeps its key.
    await tx.insert(sources).values({ key }).onDuplicateKeyUpdate({ set: { key } });
    const [source] = await tx.select().from(sources).where(eq(sources.key, key)).for('update');
    if (source.published) return source.postId;
    const [category] = await tx.select({ id: forums.id }).from(forums)
      .where(and(eq(forums.slug, forum), eq(forums.isActive, true), eq(forums.membersOnly, false))).limit(1);
    if (!category) return null;
    const [row] = await tx.insert(posts).values({ userId: SPELLFUL_TEAM_ID, categoryId: category.id,
      title, body, type: 'question', forumPost: true, audience: 'public' });
    await tx.update(sources).set({ postId: row.insertId, published: true }).where(eq(sources.key, key));
    return row.insertId;
  });
}

export default async function conversation(req: Request, res: Response) {
  res.set('Cache-Control', 'private, no-store');
  const key = req.query.source;
  if (typeof key !== 'string' || key.length > 145) return res.sendStatus(400);
  const viewer = (await getAuthSession(req))?.user?.id;
  if (req.method === 'POST' && !viewer) return res.sendStatus(401);
  const daily = key === 'daily' ? await dailyCovenQuestion() : null;
  const practice = key.startsWith('weekly-ritual:') ? weeklyPractice(new Date()) : null;
  const ritual = practice && key === practice.source;
  const spec = ritual ? { title: practice.question, search: '', forum: 'moon-magic-rituals' } : daily ? { title: daily.question, search: '', forum: 'witches-lounge' } : conversationSource(key);
  if (!spec) return res.sendStatus(404);
  const sourceKey = daily ? 'daily:' + daily.date : key;
  const visible = and(eq(posts.isHidden, false), postAudienceAllows(), postAudienceAllows(viewer));
  const selectPost = () => db.select({ id: posts.id, title: posts.title,
    // An already-published daily thread may predate the system-account rename.
    author: sql<string>`CASE WHEN ${user.id} = ${SPELLFUL_TEAM_ID} THEN ${SPELLFUL_TEAM_NAME} ELSE ${user.name} END`,
    canReply: replyPermission(viewer), audience: posts.audience, allowReshares: redistributionAllowed() })
    .from(posts).innerJoin(user, eq(posts.userId, user.id));
  const [mapping] = await db.select().from(sources).where(eq(sources.key, sourceKey)).limit(1);
  let id = mapping?.postId;
  if (!daily && !ritual && !mapping?.published) {
    // Prefer a real public question about this subject, including a differently named forum.
    const [memberQuestion] = await selectPost().where(and(visible, eq(posts.type, 'question'),
      ne(posts.userId, SPELLFUL_TEAM_ID), replyPermission(viewer), like(posts.title, '%' + spec.search + '%')))
      .orderBy(desc(posts.createdAt), desc(posts.id)).limit(1);
    id = memberQuestion?.id;
  }
  if (!id && !mapping?.published && (daily || req.method === 'POST')) {
    id = await officialThread(sourceKey, spec.title, spec.forum, ritual ? practice.intro : daily?.prompt ?? '');
  }
  if (!id) {
    if (mapping?.published || daily || req.method === 'POST') return res.sendStatus(404);
    return res.json({ id: null, title: spec.title, author: SPELLFUL_TEAM_NAME });
  }
  const [post] = await selectPost().where(and(visible, eq(posts.id, id))).limit(1);
  if (!post) return res.sendStatus(404);
  const [preview] = await db.select({ id: replies.id, name: user.name, body: replies.body })
    .from(replies).innerJoin(user, eq(user.id, replies.userId))
    .where(and(eq(replies.postId, id), sql`${replies.id} in (${readableReplies(viewer)})`))
    .orderBy(desc(replies.createdAt), desc(replies.id)).limit(1);
  return res.json({ ...post, preview: preview ?? null });
}
