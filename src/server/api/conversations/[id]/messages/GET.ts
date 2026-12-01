import { messageRequests } from '@/server/db/schema.js';
/**
 * GET /api/conversations/:id/messages
 * Returns all messages in a conversation (caller must be a participant).
 * Also marks unread messages from the other user as read.
 * Includes replyToId, editedAt, deletedAt, and per-message reactions.
 */
import type { Request, Response } from 'express';
import { getAuthSession } from '@/server/lib/auth-session.js';
import { db } from '@/server/db/client.js';
import { conversationUserState, conversations, messages } from '@/server/db/schema.js';
import { gt, eq, desc, asc, sql, and, ne, lt, lte, isNull } from 'drizzle-orm';
import { isBlocked } from '@/server/lib/block-check.js';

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

  // Verify participant
  const [conv] = await db.select().from(conversations).where(eq(conversations.id, convId)).limit(1);
  if (!conv) return res.status(404).json({ error: 'Not found' });
  if (conv.participant1Id !== myId && conv.participant2Id !== myId) {
    return res.status(403).json({ error: 'Forbidden' });
  }

  const otherId = conv.participant1Id === myId ? conv.participant2Id : conv.participant1Id;
  try {
    if (otherId && await isBlocked(myId, otherId)) return res.status(404).json({ error: 'Not found' });
  } catch {
    return res.status(503).json({ error: 'Service temporarily unavailable' });
  }

  const [state] = await db.select({ cutoff: conversationUserState.clearedThroughMessageId })
    .from(conversationUserState)
    .where(and(eq(conversationUserState.userId, myId), eq(conversationUserState.conversationId, convId)))
    .limit(1);
  const cutoff = state?.cutoff ?? 0;

  const [request] = await db.select({ id: messageRequests.id, status: messageRequests.status }).from(messageRequests)
    .where(and(eq(messageRequests.conversationId, convId), eq(messageRequests.recipientId, myId)))
    .limit(1);
  if (request && request.status !== 'pending' && request.status !== 'accepted') {
    return res.status(404).json({ error: 'Not found' });
  }
  const pending = request?.status === 'pending';

  // Validate the exact target before exposing context or changing read receipts.
  if (targetId !== null) {
    const [target] = await db.select({ id: messages.id }).from(messages).where(and(
      eq(messages.id, targetId), eq(messages.conversationId, convId),
      eq(messages.status, 'sent'), isNull(messages.deletedAt), gt(messages.id, cutoff),
    )).limit(1);
    if (!target) return res.status(404).json({ error: 'Message unavailable' });
  }

  // Mark incoming messages as delivered (first fetch) and read (thread is open).
  if (!pending) await db.execute(sql`
    UPDATE messages
    SET
      delivered_at = COALESCE(delivered_at, NOW()),
      read_at      = COALESCE(read_at, NOW())
    WHERE conversation_id = ${convId}
      AND id > ${cutoff}
      AND sender_id != ${myId}
      AND status = 'sent'
      AND read_at IS NULL
  `);

  // ?status=draft returns only the caller's drafts; default returns all non-deleted sent messages
  const statusFilter = targetId !== null ? undefined : (req.query as Record<string, string>).status;
  let whereClause;
  if (statusFilter === 'draft') {
    whereClause = and(
      eq(messages.conversationId, convId),
      eq(messages.senderId, myId),
      eq(messages.status, 'draft'),
    );
  } else if (statusFilter === 'trashed') {
    whereClause = and(
      eq(messages.conversationId, convId),
      eq(messages.senderId, myId),
      eq(messages.status, 'trashed'),
    );
  } else {
    // Default: sent messages only (exclude drafts and deleted)
    whereClause = and(
      eq(messages.conversationId, convId),
      eq(messages.status, 'sent'),
      ne(messages.status, 'deleted'),
    );
  }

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
    ...m,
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
