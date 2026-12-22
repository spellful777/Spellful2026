import type { Request, Response } from 'express';
import { alias } from 'drizzle-orm/mysql-core';
import { and, asc, desc, eq, exists, inArray, isNotNull, notExists, or } from 'drizzle-orm';
import { covenChartSchema, connectionReading, dailyQuestions, localReadingDay, type CovenUpdate } from '@/lib/coven-reading';
import { db } from '@/server/db/client';
import { covenConnections, covenReadingCharts, communityBlocks, communityPosts, user } from '@/server/db/schema';
import { postAudienceAllows } from '@/server/lib/community-post-access';
import { getAuthSession } from '@/server/lib/auth-session';

function storedChart(value: unknown) {
  // MySQL returns JSON values, while MariaDB can return the same column as text.
  try { return covenChartSchema.safeParse(typeof value === 'string' ? JSON.parse(value) : value); }
  catch { return covenChartSchema.safeParse(null); }
}

export default async function covenReading(req: Request, res: Response) {
  res.set('Cache-Control', 'private, no-store');
  const uid = (await getAuthSession(req))?.user?.id;
  if (!uid) return res.sendStatus(401);
  const { day, ordinal } = localReadingDay(new Date(), req.query.tz);
  const [own] = await db.select({ id: covenReadingCharts.userId }).from(covenReadingCharts)
    .where(eq(covenReadingCharts.userId, uid)).limit(1);
  const result: CovenUpdate = { day, question: dailyQuestions[ordinal % dailyQuestions.length], participating: !!own, connection: null, answers: [] };
  async function withQuestion(viewer: string) {
    const posts = await db.select({ postId: communityPosts.id, username: user.username, answer: communityPosts.title })
      .from(communityPosts).innerJoin(user, eq(user.id, communityPosts.userId)).where(and(
        eq(communityPosts.tags, `hexley-daily-${day}`), eq(communityPosts.audience, 'coven'),
        eq(communityPosts.type, 'spark'), eq(communityPosts.isHidden, false), isNotNull(user.username),
        postAudienceAllows(viewer),
      )).orderBy(desc(communityPosts.id)).limit(5);
    result.answers = posts.flatMap(p => p.username ? [{ ...p, username: p.username }] : []);
    return res.json(result);
  }
  if (!own) return withQuestion(uid);

  const myChart = alias(covenReadingCharts, 'my_chart');
  const me = alias(user, 'viewer');
  const visible = ['public', 'coven'];
  // Check both grants and both block directions in the same statement that reads placements.
  const friends = await db.select({
    id: user.id, username: user.username, permission: user.messagePermission,
    mine: myChart.placements, theirs: covenReadingCharts.placements,
  }).from(user).innerJoin(me, eq(me.id, uid)).innerJoin(myChart, eq(myChart.userId, me.id))
    .innerJoin(covenReadingCharts, eq(covenReadingCharts.userId, user.id))
    .where(and(exists(db.select({ id: covenConnections.id }).from(covenConnections).where(and(
      eq(covenConnections.status, 'accepted'), or(
        and(eq(covenConnections.requesterId, uid), eq(covenConnections.receiverId, user.id)),
        and(eq(covenConnections.receiverId, uid), eq(covenConnections.requesterId, user.id)),
      )))), isNotNull(user.username),
      inArray(user.profileVisibility, visible), inArray(user.zodiacVisibility, visible),
      inArray(me.profileVisibility, visible), inArray(me.zodiacVisibility, visible),
      notExists(db.select({ id: communityBlocks.id }).from(communityBlocks).where(or(
        and(eq(communityBlocks.blockerId, uid), eq(communityBlocks.blockedId, user.id)),
        and(eq(communityBlocks.blockedId, uid), eq(communityBlocks.blockerId, user.id)),
      ))),
    )).orderBy(asc(user.id));
  const eligible = friends.flatMap(f => {
    const mine = storedChart(f.mine);
    const theirs = storedChart(f.theirs);
    return f.username && mine.success && theirs.success ? [{
      username: f.username, canMessage: f.permission === 'everyone' || f.permission === 'coven',
      mine: mine.data, theirs: theirs.data,
    }] : [];
  });
  if (eligible.length) {
    const friend = eligible[ordinal % eligible.length];
    result.connection = { username: friend.username, canMessage: friend.canMessage,
      reading: connectionReading(friend.mine, friend.theirs, Math.floor(ordinal / eligible.length)) };
  }
  return result.connection ? res.json(result) : withQuestion(uid);
}
