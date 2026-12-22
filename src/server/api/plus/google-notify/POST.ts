import type { Request, Response } from 'express';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { PLAY_PACKAGE } from '@/lib/google-play';
import { reconcilePlayPurchase } from '@/server/lib/google-play-subscriptions';
import { PlayError } from '@/server/lib/google-play-api';

const keys = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));

export default async function handler(req: Request, res: Response) {
  const audience = process.env.GOOGLE_PLAY_PUSH_AUDIENCE;
  const email = process.env.GOOGLE_PLAY_PUSH_EMAIL;
  if (!audience || !email) { res.sendStatus(503); return; }
  try {
    const { payload } = await jwtVerify((req.get('Authorization') ?? '').replace(/^Bearer /, ''), keys, {
      algorithms: ['RS256'], audience, issuer: ['https://accounts.google.com', 'accounts.google.com'] });
    if (payload.email !== email || payload.email_verified !== true) { res.sendStatus(403); return; }
  } catch { res.sendStatus(401); return; }
  try {
    const event = JSON.parse(Buffer.from(req.body?.message?.data ?? '', 'base64').toString('utf8'));
    if (event.packageName === PLAY_PACKAGE) {
      const token = event.subscriptionNotification?.purchaseToken ??
        (event.voidedPurchaseNotification?.productType === 1 ? event.voidedPurchaseNotification.purchaseToken : undefined);
      if (token) await reconcilePlayPurchase(token);
    }
    res.sendStatus(204);
  } catch (err) {
    if (err instanceof PlayError && err.status < 500) { res.sendStatus(204); return; }
    res.sendStatus(err instanceof SyntaxError ? 400 : 503);
  }
}
