import type { Request, Response } from 'express';
import { getAuthSession } from '@/server/lib/auth-session.js';
import { deliverDm, saveDmDraft } from '@/server/lib/dm-delivery.js';

export default async function handler(req: Request<{ id: string }>, res: Response) {
  const me = (await getAuthSession(req))?.user?.id;
  if (!me) return res.status(401).json({ error: 'Unauthorized' });
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id <= 0) return res.status(400).json({ error: 'Invalid id' });
  const { status = 'sent', ciphertext, iv, replyToId, idempotencyKey, draftId, clearDraft } = req.body ?? {};
  const { senderPublicKey, recipientPublicKey } = req.body ?? {};
  if (!['draft', 'sent'].includes(status)) return res.status(400).json({ error: 'Invalid status' });
  const result = status === 'draft'
    ? await saveDmDraft(me, id, { senderPublicKey, recipientPublicKey, ciphertext, iv, draftId, clearDraft })
    : await deliverDm(me, id, { senderPublicKey, recipientPublicKey, ciphertext, iv, replyToId, idempotencyKey, draftId });
  if ('error' in result) return res.status(result.status).json({ error: result.error });
  res.status(201).json(result);
}
