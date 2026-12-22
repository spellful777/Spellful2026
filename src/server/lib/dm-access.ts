import { db } from '@/server/db/client.js';
import { selectRows } from '@/server/db/select-rows.js';
import { messages } from '@/server/db/schema.js';
import { sql, and, eq, gt, isNull } from 'drizzle-orm';
import { unblockedPair } from './message-alert-policy.js';
import { mutualFollowers } from './dm-visibility.js';
import { contactPolicy, inboxPermission } from './dm-permissions.js';

export type DmDb = Pick<typeof db, 'execute' | 'select'>;
export type DmError = { status: number; error: string };
export const missing = { status: 404, error: 'Not found' };
export const forbidden = { status: 403, error: 'Forbidden' };

export const notHidden = (me: string, id = sql`${messages.id}`) => sql`NOT EXISTS (
  SELECT 1 FROM message_user_hidden h WHERE h.user_id = ${me} AND h.message_id = ${id}
)`;

type AccessRow = {
  p1: string; p2: string; peer: string; cutoff: number; allowed: number;
  state: string | null; recipient: string | null; connected: number; mutual: number;
  sendReceipts: number; sendTyping: number; peerReceipts: number; peerTyping: number;
  peerAccount: string | null; peerInbox: string | null; myAccount: string | null; myInbox: string | null;
};

/** All thread actions, including the polling paths, consult the same two-way block and request state. */
export async function threadAccess(me: string, id: number, access: 'member' | 'preview' | 'owner' = 'member', conn: DmDb = db) {
  const peer = sql`CASE WHEN c.participant1_id = ${me} THEN c.participant2_id ELSE c.participant1_id END`;
  const [rows] = await conn.execute(sql`
    SELECT c.participant1_id AS p1, c.participant2_id AS p2, other.id AS peer,
      COALESCE(s.cleared_through_message_id, 0) AS cutoff,
      ${unblockedPair(me, peer)} AS allowed,
      r.status AS state, r.recipient_id AS recipient,
      COALESCE(mine.show_read_receipts, 1) AS sendReceipts,
      COALESCE(mine.show_typing_indicators, 1) AS sendTyping,
      COALESCE(theirs.show_read_receipts, 1) AS peerReceipts,
      COALESCE(theirs.show_typing_indicators, 1) AS peerTyping,
      mine.who_can_message AS myInbox, viewer.message_permission AS myAccount,
      theirs.who_can_message AS peerInbox, other.message_permission AS peerAccount,
      ${mutualFollowers(me, sql`other.id`)} AS mutual,
      EXISTS (SELECT 1 FROM coven_connections cc WHERE cc.status = 'accepted'
        AND ((cc.requester_id = ${me} AND cc.receiver_id = other.id)
          OR (cc.receiver_id = ${me} AND cc.requester_id = other.id))) AS connected
    FROM conversations c
    JOIN user viewer ON viewer.id = ${me}
    JOIN user other ON other.id = ${peer} AND other.deletion_requested_at IS NULL
    LEFT JOIN conversation_user_state s ON s.user_id = ${me} AND s.conversation_id = c.id
    LEFT JOIN message_requests r ON r.conversation_id = c.id
    LEFT JOIN messaging_privacy_settings mine ON mine.user_id = ${me}
    LEFT JOIN messaging_privacy_settings theirs ON theirs.user_id = other.id
    WHERE c.id = ${id} LIMIT 1
  `);
  const row = selectRows<AccessRow>(rows)[0];
  if (!row) return missing;
  if (me !== row.p1 && me !== row.p2) return forbidden;
  if (!row.allowed || (row.state && !['accepted', 'pending'].includes(row.state))) return missing;
  const pending = row.state === 'pending';
  const incoming = pending && me === row.recipient;
  const sendPolicy = contactPolicy(inboxPermission(row.peerAccount, row.peerInbox), !!row.connected, !!row.mutual);
  const receivePolicy = contactPolicy(inboxPermission(row.myAccount, row.myInbox), !!row.connected, !!row.mutual);
  if (pending && (access === 'member' || (incoming && (access === 'owner' || receivePolicy === 'deny')))) return missing;
  // Past accepted conversations remain readable for reporting or removal.
  // Don't broadcast activity when either party is no longer eligible.
  const shareActivity = sendPolicy !== 'deny' && receivePolicy !== 'deny' && !pending;
  return { ...row, pending, incoming, sendPolicy, receivePolicy,
    sendReceipts: shareActivity && !!row.sendReceipts, peerReceipts: shareActivity && !!row.peerReceipts,
    sendTyping: shareActivity && !!row.sendTyping, peerTyping: shareActivity && !!row.peerTyping };
}
export type DmThread = Exclude<Awaited<ReturnType<typeof threadAccess>>, DmError>;

// Creating a conversation or sending an earlier unanswered message is not consent.
export async function requiresRequest(ctx: DmThread, conversationId: number, conn: DmDb = db) {
  if (ctx.state || ctx.sendPolicy !== 'request') return false;
  const [reply] = await conn.select({ id: messages.id }).from(messages).where(and(
    eq(messages.conversationId, conversationId), eq(messages.senderId, ctx.peer),
    eq(messages.status, 'sent'), isNull(messages.deletedAt), isNull(messages.systemMessage),
  )).limit(1);
  return !reply;
}

export async function messageAccess(me: string, id: number, access: 'member' | 'preview' | 'owner' = 'member', conn: DmDb = db) {
  const [msg] = await conn.select().from(messages)
    .where(and(eq(messages.id, id), isNull(messages.deletedAt), notHidden(me))).limit(1);
  if (!msg || (msg.status !== 'sent' && (access !== 'owner' || msg.senderId !== me))) return missing;
  const ctx = await threadAccess(me, msg.conversationId, access, conn);
  if ('error' in ctx) return ctx;
  if (msg.id <= ctx.cutoff) return missing;
  return { ctx, msg };
}

export function validMessage(me: string, conversationId: number, cutoff: number, id: number) {
  return and(eq(messages.id, id), eq(messages.conversationId, conversationId),
    gt(messages.id, cutoff), eq(messages.status, 'sent'), isNull(messages.deletedAt), notHidden(me));
}

/** Private read markers stay on the server. Never expose a suppressed receipt later. */
export function presentMessage(row: typeof messages.$inferSelect, me: string, ctx: DmThread) {
  const { receiptAt, idempotencyKey: _internalRetryKey, sourceDraftId: _internalDraft, ...m } = row;
  const share = m.senderId === me && !ctx.pending && ctx.peerReceipts && !!receiptAt;
  return { ...m, readAt: share ? receiptAt : null, deliveredAt: share ? m.deliveredAt : null };
}
