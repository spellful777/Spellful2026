import type { Request, Response } from 'express';
import { getAuthSession } from '@/server/lib/auth-session';
import { getEntitlement } from '@/server/lib/plus-entitlement';
import { PlayError } from '@/server/lib/google-play-api';
import { reconcilePlayPurchase } from '@/server/lib/google-play-subscriptions';

export default async function handler(req: Request, res: Response) {
  try {
    const session = await getAuthSession(req);
    if (!session?.user?.id) { res.status(401).json({ error: 'UNAUTHORIZED' }); return; }
    await reconcilePlayPurchase(req.body?.purchaseToken, session.user.id);
    res.json({ ok: true, ...await getEntitlement(session.user.id) });
  } catch (err) {
    res.status(err instanceof PlayError ? err.status : 503).json({ error: err instanceof PlayError ? err.message : 'PLAY_VALIDATION_UNAVAILABLE' });
  }
}
