import {delivered} from '@/server/lib/peer-metrics.js';
import { and, eq, gt, isNull, sql } from 'drizzle-orm';
import { db } from '@/server/db/client.js';
import { messages } from '@/server/db/schema.js';
import { selectRows } from '@/server/db/select-rows.js';
import { messagingDenial } from './messaging-enforcement.js';
import { fanoutToUser } from './sse-registry.js';
import { sendPushToUser } from './push-notify.js';
import { forbidden, missing, notHidden, threadAccess, validMessage, requiresRequest, type DmError } from './dm-access.js';
import { currentDeliveryKeys, staleKeys, type DeliveryKeys } from './dm-delivery-keys.js';

type Send = DeliveryKeys & {
  ciphertext?: string; iv?: string; replyToId?: number | null; idempotencyKey?: string;
  draftId?: number; sendDraft?: boolean;
  /** Only pass server-built cards. Never spread the HTTP request into a Send. */
  card?: string;
};

export function validEnvelope(ciphertext: unknown, iv: unknown) {
  return typeof iv === 'string' && /^[a-zA-Z0-9+/]{16}$/.test(iv)
    && typeof ciphertext === 'string' && ciphertext.length >= 24 && ciphertext.length <= 65532
    && ciphertext.length % 4 === 0 && /^[a-zA-Z0-9+/]+={0,2}$/.test(ciphertext);
}

type CommittedMessage = { id: number; peer: string; pending: boolean };
type RetryConfirmation = { id: number; duplicate: true };
const invalid = { status: 400, error: 'Invalid encrypted message' };
export async function deliverDm(me: string, conversationId: number, options: Send):
  Promise<DmError | RetryConfirmation | { id: number; pending: boolean }> {
  const denial = await messagingDenial(me, options.card ? 'share' : 'dm');
  if (denial) return { status: 403, error: denial };
  const { draftId, card, sendDraft } = options;
  const idempotencyKey = sendDraft ? `draft-send:${draftId}` : options.idempotencyKey;
  if (draftId != null && (!Number.isSafeInteger(draftId) || draftId <= 0)) return invalid;
  if (idempotencyKey != null && (typeof idempotencyKey !== 'string' || !idempotencyKey || idempotencyKey.length > 128 || (!sendDraft && /^(?:draft-send:|autosave$)/i.test(idempotencyKey)))) return invalid;

  const result = await db.transaction<DmError | RetryConfirmation | CommittedMessage>(async tx => {
    // Serialize duplicate detection, first-contact requests, and consuming a saved draft.
    await tx.execute(sql`SELECT id FROM conversations WHERE id = ${conversationId} FOR UPDATE`);
    const ctx = await threadAccess(me, conversationId, 'owner', tx);
    if ('error' in ctx) return ctx;
    if (ctx.sendPolicy === 'deny') return { status: 403, error: 'This member is not accepting messages.' };
    if (idempotencyKey || draftId) {
      // A second tab may use a different retry key or use Send now for the
      // same draft. Never republish a committed send after it was removed.
      const [rows] = await tx.execute(sql`SELECT id FROM messages WHERE conversation_id = ${conversationId}
        AND sender_id = ${me} AND (idempotency_key = ${idempotencyKey ?? null}
          OR source_draft_id = ${draftId ?? null}) LIMIT 1`);
      const duplicate = selectRows<{ id: number }>(rows)[0];
      if (duplicate) return { id: duplicate.id, duplicate: true };
    }
    if (ctx.pending) return { status: 403, error: 'Wait for your message request to be accepted.' };
    let { ciphertext, iv, replyToId } = options;
    if (sendDraft) {
      if (!draftId) return invalid;
      const [draft] = await tx.select().from(messages).where(and(
        eq(messages.conversationId, conversationId), eq(messages.id, draftId), gt(messages.id, ctx.cutoff),
        eq(messages.senderId, me), eq(messages.status, 'draft'), isNull(messages.deletedAt), notHidden(me),
      )).limit(1).for('update');
      if (!draft) return missing;
      ({ ciphertext, iv, replyToId } = draft);
    }
    if (!card && !validEnvelope(ciphertext, iv)) return invalid;
    if (!card && !await currentDeliveryKeys(tx, me, ctx.peer, options)) return staleKeys;
    if (replyToId != null) {
      if (!Number.isSafeInteger(replyToId) || replyToId <= 0) return invalid;
      const [parent] = await tx.select({ id: messages.id }).from(messages)
        .where(validMessage(me, conversationId, ctx.cutoff, replyToId)).limit(1);
      if (!parent) return { status: 400, error: 'The original message is unavailable.' };
    }
    const pending = await requiresRequest(ctx, conversationId, tx);
    if (pending) {
      await tx.execute(sql`INSERT INTO message_requests (conversation_id, requester_id, recipient_id, status)
        VALUES (${conversationId}, ${me}, ${ctx.peer}, 'pending')`);
    }
    const [inserted] = await tx.execute(sql`
      INSERT INTO messages (conversation_id, sender_id, ciphertext, iv, status, reply_to_id, idempotency_key, system_message, source_draft_id)
      VALUES (${conversationId}, ${me}, ${ciphertext ?? ''}, ${iv ?? ''}, 'sent', ${replyToId ?? null}, ${idempotencyKey ?? null}, ${card ?? null}, ${draftId ?? null})
    `);
    if (draftId) await tx.delete(messages).where(and(
      eq(messages.conversationId, conversationId), eq(messages.senderId, me),
      eq(messages.id, draftId), eq(messages.status, 'draft'),
    ));
    await tx.execute(sql`UPDATE conversations SET updated_at = NOW() WHERE id = ${conversationId}`);
    await tx.execute(sql`UPDATE conversation_user_state SET is_hidden = 0,
      is_archived = CASE WHEN user_id = ${me} THEN 0 ELSE is_archived END
      WHERE conversation_id = ${conversationId} AND cleared_through_message_id < ${inserted.insertId}`);
    return { id: inserted.insertId, peer: ctx.peer, pending };
  });
  if ('error' in result || 'duplicate' in result) return result;
  const { id, peer, pending } = result;
  delivered(me,peer,conversationId,id,pending);
  if (pending) {
    fanoutToUser(peer, { type: 'request_update', payload: { conversationId, status: 'pending' } });
  } else {
    fanoutToUser(peer, { type: 'new_message', payload: { conversationId, senderId: me, messageId: id } });
  }
  fanoutToUser(me, { type: 'new_message', payload: { conversationId, senderId: me, messageId: id, isMine: true } });
  void sendPushToUser(peer, {
    title: 'Spellful', body: 'You have a new message.', url: `/messages?conversation=${conversationId}&message=${id}`,
    conversationId, senderId: me, request: pending,
  }).catch(() => undefined);
  return { id, pending };
}

/** Use a new row ID for each autosave so a late send can only clear its own snapshot.
 * Preserve pre-upgrade drafts privately in Trash rather than deleting them. */
export async function saveDmDraft(me: string, conversationId: number, body: Send & { clearDraft?: boolean }) {
  if (body.clearDraft !== true && !validEnvelope(body.ciphertext, body.iv)) return invalid;
  return db.transaction<DmError | { id: number } | { cleared: boolean }>(async tx => {
    await tx.execute(sql`SELECT id FROM conversations WHERE id = ${conversationId} FOR UPDATE`);
    const ctx = await threadAccess(me, conversationId, 'owner', tx);
    if ('error' in ctx) return ctx;
    if (body.clearDraft === true) {
      if (!body.draftId || !Number.isSafeInteger(body.draftId)) return invalid;
      await tx.delete(messages).where(and(eq(messages.id, body.draftId), eq(messages.conversationId, conversationId),
        eq(messages.senderId, me), eq(messages.status, 'draft')));
      return { cleared: true };
    }
    if (ctx.sendPolicy === 'deny') return forbidden;
    if (!await currentDeliveryKeys(tx, me, ctx.peer, body)) return staleKeys;
    await tx.execute(sql`DELETE FROM messages WHERE conversation_id = ${conversationId}
      AND sender_id = ${me} AND status = 'draft' AND idempotency_key = 'autosave'`);
    await tx.execute(sql`UPDATE messages SET status = 'trashed'
      WHERE conversation_id = ${conversationId} AND sender_id = ${me} AND status = 'draft'`);
    const [inserted] = await tx.execute(sql`
      INSERT INTO messages (conversation_id, sender_id, ciphertext, iv, status, idempotency_key)
      VALUES (${conversationId}, ${me}, ${body.ciphertext}, ${body.iv}, 'draft', 'autosave')
    `);
    await tx.execute(sql`UPDATE conversation_user_state SET is_hidden = 0
      WHERE user_id = ${me} AND conversation_id = ${conversationId} AND cleared_through_message_id < ${inserted.insertId}`);
    return { id: inserted.insertId };
  });
}
