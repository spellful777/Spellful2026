import type { Request, Response } from 'express';
import { getAuthSession } from '@/server/lib/auth-session.js';
import { db } from '@/server/db/client.js';
import { messages } from '@/server/db/schema.js';
import { messageAccess, missing, threadAccess, type DmError } from '@/server/lib/dm-access.js';
import { deliverDm, validEnvelope } from '@/server/lib/dm-delivery.js';
import { currentDeliveryKeys, staleKeys } from '@/server/lib/dm-delivery-keys.js';
import { messagingDenial } from '@/server/lib/messaging-enforcement.js';
import { fanoutToUser } from '@/server/lib/sse-registry.js';
import { sql, eq, and, isNull } from 'drizzle-orm';

type Update = { action: 'edit' | 'delete' | 'trash' | 'restore'; peer: string; shared: boolean };
export default async function handler(req: Request<{ id: string }>, res: Response) {
  const me = (await getAuthSession(req))?.user?.id;
  if (!me) return res.status(401).json({ error: 'Unauthorized' });
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id <= 0) return res.status(400).json({ error: 'Invalid id' });
  const body = req.body ?? {};
  const initial = await messageAccess(me, id, 'owner');
  if ('error' in initial) {
    if (body.status === 'sent') {
      // A committed Send now consumes its draft. A retried request may arrive after
      // that commit if the first response was lost. Confirm only the caller's own send.
      const [sent] = await db.select({ id: messages.id, conversationId: messages.conversationId }).from(messages)
        .where(and(eq(messages.senderId, me),
          sql`(idempotency_key = ${'draft-send:' + id} OR source_draft_id = ${id})`)).limit(1);
      if (sent) {
        const ctx = await threadAccess(me, sent.conversationId, 'owner');
        if (!('error' in ctx)) return res.json({ ok: true, status: 'sent', id: sent.id, duplicate: true });
      }
    }
    return res.status(initial.status).json({ error: initial.error });
  }
  const { conversationId } = initial.msg;
  if (body.deleteForMe === true) {
    await db.execute(sql`INSERT IGNORE INTO message_user_hidden (user_id, message_id) VALUES (${me}, ${id})`);
    fanoutToUser(me, { type: 'message_update', payload: { conversationId, messageId: id, action: 'hide' } });
    return res.json({ ok: true, id, action: 'hide' });
  }
  if (initial.msg.senderId !== me || initial.msg.systemMessage) return res.status(404).json({ error: 'Message unavailable' });
  if (body.status === 'sent') {
    // This path may only send an actual draft. In particular older clients trying to
    // restore a trash item with status=sent cannot accidentally deliver it.
    if (initial.msg.status !== 'draft') return res.status(409).json({ error: 'Restore to drafts first.' });
    const result = await deliverDm(me, conversationId, {
      sendDraft: true, draftId: id, senderPublicKey: body.senderPublicKey, recipientPublicKey: body.recipientPublicKey,
    });
    if ('error' in result) return res.status(result.status).json({ error: result.error });
    return res.json({ ok: true, status: 'sent', ...result });
  }
  if (body.ciphertext || body.iv) {
    const denial = await messagingDenial(me, 'dm');
    if (denial) return res.status(403).json({ error: denial });
  }
  const result = await db.transaction<DmError | Update>(async tx => {
    await tx.execute(sql`SELECT id FROM conversations WHERE id = ${conversationId} FOR UPDATE`);
    const access = await messageAccess(me, id, 'owner', tx);
    if ('error' in access) return access;
    const { msg, ctx } = access;
    if (msg.senderId !== me || msg.systemMessage) return missing;
    let action: Update['action'];
    let changes: Partial<typeof messages.$inferInsert>;
    if (body.softDelete === true) {
      action = 'delete';
      changes = { deletedAt: new Date(), ciphertext: '', iv: '', replyToId: null };
    } else if (body.restore === true && msg.status === 'trashed') {
      // There is no reliable original status on legacy trash. Restore privately, always.
      action = 'restore';
      await tx.update(messages).set({ status: 'trashed' }).where(and(eq(messages.conversationId, conversationId),
        eq(messages.senderId, me), eq(messages.status, 'draft')));
      changes = { status: 'draft' };
    } else if (body.status === 'trashed' && (msg.status === 'sent' || msg.status === 'draft')) {
      action = 'trash';
      changes = { status: 'trashed' };
    } else if (msg.status === 'sent' && validEnvelope(body.ciphertext, body.iv)) {
      if (ctx.pending || ctx.sendPolicy === 'deny') return missing;
      if (!await currentDeliveryKeys(tx, me, ctx.peer, body)) return staleKeys;
      action = 'edit';
      changes = { ciphertext: body.ciphertext, iv: body.iv, editedAt: new Date() };
    } else {
      return { status: 400, error: 'Invalid message update.' };
    }
    await tx.update(messages).set(changes).where(and(eq(messages.id, id), eq(messages.senderId, me), isNull(messages.deletedAt)));
    if (action === 'delete' || action === 'trash') await tx.execute(sql`DELETE FROM message_reactions WHERE message_id = ${id}`);
    if (ctx.pending && msg.status === 'sent' && action !== 'edit') {
      await tx.execute(sql`UPDATE message_requests SET status = 'declined'
        WHERE conversation_id = ${conversationId} AND status = 'pending'`);
    }
    return { action, peer: ctx.peer, shared: msg.status === 'sent' };
  });
  if ('error' in result) return res.status(result.status).json({ error: result.error });
  const payload = { conversationId, messageId: id, action: result.action };
  fanoutToUser(me, { type: 'message_update', payload });
  if (result.shared) fanoutToUser(result.peer, { type: 'message_update', payload });
  res.json({ ok: true, id, action: result.action });
}
