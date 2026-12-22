import { notHidden, presentMessage, threadAccess, validMessage } from '@/server/lib/dm-access.js';
/**
 * GET /api/conversations/:id/messages
 * Returns all messages in a conversation (caller must be a participant).
 * Read state only advances through the explicit read endpoint.
 * Includes replyToId, editedAt, deletedAt, and per-message reactions.
 */
import type { Request, Response } from 'express';
import { getAuthSession } from '@/server/lib/auth-session.js';
import { db } from '@/server/db/client.js';
import { messages } from '@/server/db/schema.js';
import { gt, eq, desc, asc, sql, and, lt, lte, isNull } from 'drizzle-orm';


export default async function handler(req: Request<{ id: string }>, res: Response) {
  const session = await getAuthSession(req);
  if (!session?.user?.id) return res.status(401).json({ error: 'Unauthorized' });
  const myId = session.user.id;
  const convId = Number(req.params.id);
  if (!Number.isSafeInteger(convId) || convId <= 0) return res.status(400).json({ error: 'Invalid id' });
  res.set('Cache-Control', 'private, no-store');
  const targetId = req.query.target === undefined ? null : Number(req.query.target);
  if (targetId !== null && (!Number.isSafeInteger(targetId) || targetId <= 0)) {
    return res.status(400).json({ error: 'Invalid message id' });
  }

  const ctx = await threadAccess(myId, convId, 'preview');
  if ('error' in ctx) return res.status(ctx.status).json({ error: ctx.error });
  const { cutoff } = ctx;
  if (targetId !== null) {
    const [target] = await db.select({ id: messages.id }).from(messages)
      .where(validMessage(myId, convId, cutoff, targetId)).limit(1);
    if (!target) return res.status(404).json({ error: 'Message unavailable' });
  }
  const status = targetId !== null ? 'sent' : (req.query.status ?? 'sent');
  if (status !== 'draft' && status !== 'trashed' && status !== 'sent')
    return res.status(400).json({ error: 'Invalid folder.' });
  if (ctx.incoming && status !== 'sent') return res.status(404).json({ error: 'Not found' });
  const whereClause = and(
    eq(messages.conversationId, convId), eq(messages.status, status), isNull(messages.deletedAt),
    notHidden(myId), status === 'sent' ? undefined : eq(messages.senderId, myId),
  );

  // Cursor-based pagination: ?before=<messageId>&limit=50
  // Returns messages older than the cursor, newest-first, then reversed for display
  const beforeId = req.query.before ? parseInt(req.query.before as string) : null;
  const requestedLimit = Number(req.query.limit ?? 50);
  const pageLimit = Number.isSafeInteger(requestedLimit) && requestedLimit > 0 ? Math.min(requestedLimit, 100) : 50;

  const paginatedWhere = beforeId && !isNaN(beforeId)
    ? and(whereClause, gt(messages.id, cutoff), lt(messages.id, beforeId))
    : and(whereClause, gt(messages.id, cutoff));

  let msgs: (typeof messages.$inferSelect)[];
  let hasMore: boolean;
  let hasNewer = false;
  if (targetId !== null) {
    // A bounded window around the exact message works even in long conversations.
    const visible = and(whereClause, gt(messages.id, cutoff));
    const [older, newer] = await Promise.all([
      db.select().from(messages).where(and(visible, lte(messages.id, targetId)))
        .orderBy(desc(messages.id)).limit(pageLimit + 1),
      db.select().from(messages).where(and(visible, gt(messages.id, targetId)))
        .orderBy(asc(messages.id)).limit(pageLimit + 1),
    ]);
    hasMore = older.length > pageLimit;
    hasNewer = newer.length > pageLimit;
    msgs = [...older.slice(0, pageLimit).reverse(), ...newer.slice(0, pageLimit)];
  } else {
    msgs = await db.select().from(messages).where(paginatedWhere)
      .orderBy(desc(messages.id)).limit(pageLimit + 1);
    hasMore = msgs.length > pageLimit;
    if (hasMore) msgs.pop();
    msgs.reverse();
  }

  if (!msgs.length) return res.json({ messages: [], hasMore: false, oldestId: null });

  // Fetch reactions for all messages in one query
  const msgIds = msgs.map(m => m.id);
  const reactionsRaw = await db.execute(sql`
    SELECT message_id, emoji, user_id
    FROM message_reactions
    WHERE message_id IN (${sql.join(msgIds.map(id => sql`${id}`), sql`, `)})
    ORDER BY created_at ASC
  `) as unknown as [{ message_id: number; emoji: string; user_id: string }[], unknown];

  // db.execute returns a [rows, fields] tuple — take the first element
  const reactionsRows = reactionsRaw[0] as { message_id: number; emoji: string; user_id: string }[];

  // Group reactions by message_id → emoji → userIds
  const reactionsByMsg: Record<number, { emoji: string; count: number; userIds: string[] }[]> = {};
  for (const row of reactionsRows) {
    if (!reactionsByMsg[row.message_id]) reactionsByMsg[row.message_id] = [];
    const existing = reactionsByMsg[row.message_id].find(r => r.emoji === row.emoji);
    if (existing) {
      existing.count++;
      existing.userIds.push(row.user_id);
    } else {
      reactionsByMsg[row.message_id].push({ emoji: row.emoji, count: 1, userIds: [row.user_id] });
    }
  }

  const mapped = msgs.map(m => ({
    ...presentMessage(m, myId, ctx),
    systemMessage: m.systemMessage ?? null,
    reactions: reactionsByMsg[m.id] ?? [],
  }));

  res.json({
    messages: mapped,
    hasMore,
    hasNewer,
    targetId,
    oldestId: mapped.length > 0 ? mapped[0].id : null,
  });
}
