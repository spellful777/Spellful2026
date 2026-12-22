import { pendingRequestAllowed } from './dm-visibility.js';
/**
 * Server-side push notification helper.
 * Call sendPushToUser(userId, payload) from any API handler after a new message is saved.
 *
 * web-push is CommonJS. We load it via a dynamic import() so Rollup's CJS interop
 * handles it without injecting a second `createRequire` declaration into the bundle
 * (which caused the "symbol already declared" build error).
 */
import { db } from '../db/client.js';
import { pushSubscriptions } from '../db/schema.js';
import { and, eq, sql } from 'drizzle-orm';
import { messagingConfig } from './messaging-enforcement.js';
import { messageAlertsAllowed, unblockedPair, visibleGroupAuthor } from './message-alert-policy.js';
import { getSecret } from '#airo/secrets';
import type webpushType from 'web-push';

// Lazily loaded so the dynamic import runs once at first use
let webpush: typeof webpushType | null = null;
let configured = false;

async function getWebPush(): Promise<typeof webpushType> {
  if (webpush) return webpush;
  // Dynamic import lets Rollup's CJS interop handle web-push without a
  // top-level createRequire that would collide with Rollup's own injection.
  const mod = await import('web-push');
  webpush = (mod.default ?? mod) as typeof webpushType;
  return webpush;
}

async function ensureConfigured(): Promise<typeof webpushType | null> {
  const wp = await getWebPush();
  if (configured) return wp;
  const publicKey = getSecret('VAPID_PUBLIC_KEY');
  const privateKey = getSecret('VAPID_PRIVATE_KEY');
  if (!publicKey || !privateKey) return null;
  wp.setVapidDetails('mailto:hello@spellful.com', String(publicKey), String(privateKey));
  configured = true;
  return wp;
}

export interface PushPayload {
  title: string;
  body: string;
  url?: string;
  conversationId?: number;
  groupId?: number;
  senderId?: string;
  request?: boolean;
}

export type PushSendResult = 'unconfigured' | 'no-subscriptions' | 'accepted' | 'failed';

export async function sendPushToUser(userId: string, payload: PushPayload): Promise<PushSendResult> {
  try {
    return await deliverPush(userId, payload);
  } catch {
    // No notification on a policy/database failure. Deliberately omit personal data from logs.
    return 'failed';
  }
}

async function deliverPush(userId: string, payload: PushPayload): Promise<PushSendResult> {
  const wp = await ensureConfigured();
  if (!wp) return 'unconfigured';

  // Group send checks the same configuration once before dispatch to every member.
  if (!payload.groupId && !(await messagingConfig()).pushNotificationsEnabled) return 'unconfigured';

  // Test notifications are explicitly requested by the current member. All
  // delivery alerts also require account opt-in, a non-muted thread and no block.
  const { conversationId, groupId, senderId } = payload;
  const eligible = conversationId || groupId
    ? and(messageAlertsAllowed,
        conversationId && senderId ? pendingRequestAllowed(userId, sql`${senderId}`) : undefined,
        senderId ? (groupId ? visibleGroupAuthor : unblockedPair)(userId, sql`${senderId}`) : sql`0=1`,
        conversationId
          ? sql`NOT EXISTS (SELECT 1 FROM conversation_user_state s
              WHERE s.user_id = recipient.id AND s.conversation_id = ${conversationId} AND (s.is_muted=1 OR s.is_hidden=1))
              AND NOT EXISTS (SELECT 1 FROM message_requests r
              WHERE r.conversation_id = ${conversationId} AND r.status='declined')`
          : sql`EXISTS (SELECT 1 FROM group_members gm
              WHERE gm.group_id = ${groupId} AND gm.user_id = recipient.id AND gm.left_at IS NULL)
              AND NOT EXISTS (SELECT 1 FROM group_user_state g
              WHERE g.user_id = recipient.id AND g.group_id = ${groupId} AND g.is_muted=1)`)
    : undefined;

  const subs = await db.select({
    id: sql<number>`p.id`, endpoint: sql<string>`p.endpoint`, auth: sql<string>`p.auth`,
    sessionId: sql<string>`p.session_id`, p256dh: sql<string>`p.p256dh`,
    preview: sql<number>`CASE WHEN recipient.notif_preview_private = 0 AND COALESCE(mp.notification_preview,1) = 1 THEN 1 ELSE 0 END`,
  }).from(sql`push_subscriptions p
      JOIN session active_login ON active_login.id = p.session_id AND active_login.user_id = p.user_id
      JOIN user recipient ON recipient.id = p.user_id
      LEFT JOIN messaging_privacy_settings mp ON mp.user_id = recipient.id`)
    .where(and(sql`p.user_id = ${userId} AND p.endpoint_hash IS NOT NULL
      AND active_login.expires_at > CURRENT_TIMESTAMP AND recipient.deletion_requested_at IS NULL`, eligible));

  if (!subs.length) return 'no-subscriptions';

  // Never forward sender metadata or untrusted text into browser notifications.
  const normal = {
    title: 'Spellful',
    body: payload.request ? 'You have a new message request.' : groupId ? 'You have a new group message.'
      : conversationId ? 'You have a new message.' : 'Your test notification arrived.',
    url: payload.url ?? '/messages',
  };
  const privateAlert = { title: 'Spellful', body: 'You have a new notification', url: '/messages' };

  const results = await Promise.allSettled(
    subs.map(sub =>
      wp.sendNotification(
        { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
        JSON.stringify(Number(sub.preview) === 1 ? normal : privateAlert),
        { TTL: 60, timeout: 8_000 },
      )
    )
  );

  // Remove expired/invalid subscriptions (410 Gone or 404 Not Found)
  for (let i = 0; i < results.length; i++) {
    // eslint-disable-next-line security/detect-object-injection
    const r = results[i];
    if (r.status === 'rejected') {
      const err = r.reason as { statusCode?: number };
      if (err?.statusCode === 410 || err?.statusCode === 404) {
        // eslint-disable-next-line security/detect-object-injection
        await db.delete(pushSubscriptions).where(and(
          eq(pushSubscriptions.id, subs[i].id), eq(pushSubscriptions.sessionId, subs[i].sessionId),
        ));
      }
    }
  }
  return results.some(result => result.status === 'fulfilled') ? 'accepted' : 'failed';
}
