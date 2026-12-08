/**
 * GET /api/admin/command-center/integrations
 * Owner-only: live status for every platform integration.
 * Checks local configuration and database counts, not external provider health.
 * External setup that cannot be checked is explicitly marked unverified.
 */
import type { Request, Response } from 'express';
import { db } from '@/server/db/client.js';
import { account, pushSubscriptions } from '@/server/db/schema.js';
import { eq, count } from 'drizzle-orm';
import { getAuthSession } from '@/server/lib/auth-session.js';
import { hasRole } from '@/server/lib/require-role.js';
import { getSecret } from '#airo/secrets';

type IntegrationStatus = 'ok' | 'warning' | 'error' | 'pending' | 'optional';

interface IntegrationItem {
  id: string;
  name: string;
  category: string;
  status: IntegrationStatus;
  note: string;
  detail?: string;
  docUrl?: string;
}

export default async function handler(req: Request, res: Response) {
  const session = await getAuthSession(req);
  if (!session?.user?.id || !hasRole(session as { user?: Record<string, unknown> }, 'admin')) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  if (!db) return res.status(503).json({ error: 'Database unavailable' });

  // ── Secret presence checks ─────────────────────────────────────────────────
  const googleClientId     = getSecret('GOOGLE_CLIENT_ID');
  const googleClientSecret = getSecret('GOOGLE_CLIENT_SECRET');
  const appleClientId      = getSecret('APPLE_CLIENT_ID');
  const appleClientSecret  = getSecret('APPLE_CLIENT_SECRET');
  const appleAppId = Number(getSecret('APPLE_APP_ID') ?? process.env.APPLE_APP_ID);
  const appleStoreMode = process.env.APPLE_STORE_ENVIRONMENT ?? 'Production';
  const purchaseVerifierConfigured = appleStoreMode === 'Sandbox' || (appleStoreMode === 'Production' && Number.isSafeInteger(appleAppId) && appleAppId > 0);
  const vapidPublic        = getSecret('VAPID_PUBLIC_KEY');
  const vapidPrivate       = getSecret('VAPID_PRIVATE_KEY');
  const betterAuthSecret   = getSecret('BETTER_AUTH_SECRET');
  const codemagicToken     = getSecret('CODEMAGIC_API_TOKEN');

  // ── DB counts ─────────────────────────────────────────────────────────────
  const [googleAccounts, appleAccounts, pushSubCount] = await Promise.all([
    db.select({ n: count() }).from(account).where(eq(account.providerId, 'google')),
    db.select({ n: count() }).from(account).where(eq(account.providerId, 'apple')),
    db.select({ n: count() }).from(pushSubscriptions),
  ]);

  const googleUserCount = Number(googleAccounts[0]?.n ?? 0);
  const appleUserCount  = Number(appleAccounts[0]?.n ?? 0);
  const pushCount       = Number(pushSubCount[0]?.n ?? 0);

  // ── Build integration list ─────────────────────────────────────────────────
  const integrations: IntegrationItem[] = [

    // ── Auth / OAuth ──────────────────────────────────────────────────────────
    {
      id: 'google-oauth',
      name: 'Google OAuth',
      category: 'Auth',
      status: googleClientId && googleClientSecret ? 'ok' : googleClientId || googleClientSecret || googleUserCount > 0 ? 'warning' : 'optional',
      note: googleClientId && googleClientSecret
        ? `Credentials present — ${googleUserCount} Google-linked accounts`
        : googleClientId
        ? 'GOOGLE_CLIENT_SECRET missing'
        : googleClientSecret ? 'GOOGLE_CLIENT_ID missing' : 'Google sign-in is not configured',
      detail: 'Verify that sign-in works if offered to members; existing linked accounts: ' + googleUserCount,
      docUrl: 'https://console.cloud.google.com/apis/credentials',
    },
    {
      id: 'apple-siwa',
      name: 'Sign in with Apple',
      category: 'Auth',
      status: appleClientId && appleClientSecret ? 'ok' : appleClientId || appleClientSecret || appleUserCount > 0 ? 'warning' : 'optional',
      note: appleClientId && appleClientSecret
        ? `Credentials present — ${appleUserCount} Apple-linked accounts`
        : 'Apple sign-in credentials incomplete or not configured',
      detail: appleClientId && appleClientSecret
        ? `${appleUserCount} Apple-linked account${appleUserCount !== 1 ? 's' : ''} in DB`
        : 'Required if applicable under App Review login rules; verify the login options offered to members.',
      docUrl: 'https://developer.apple.com/account/resources/identifiers/list/serviceId',
    },
    {
      id: 'better-auth',
      name: 'BetterAuth (session)',
      category: 'Auth',
      status: betterAuthSecret ? 'ok' : 'error',
      note: betterAuthSecret ? 'BETTER_AUTH_SECRET configured' : 'BETTER_AUTH_SECRET missing — verify session configuration',
      docUrl: 'https://www.better-auth.com/docs',
    },

    // ── Business integrations ─────────────────────────────────────────────────
    {
      id: 'facebook-business',
      name: 'Facebook Business Page',
      category: 'Business',
      status: 'pending',
      note: 'Connection status not verified by this dashboard',
      detail: 'Optional marketing integration; verify in provider settings if used',
      docUrl: 'https://developers.facebook.com/apps',
    },
    {
      id: 'gbp-oauth',
      name: 'Google Business Profile',
      category: 'Business',
      status: 'pending',
      note: 'Connection status not verified by this dashboard',
      detail: 'Optional business integration; verify in provider settings if used',
      docUrl: 'https://business.google.com',
    },

    // ── Push / Notifications ──────────────────────────────────────────────────
    {
      id: 'vapid-push',
      name: 'VAPID Push Notifications',
      category: 'Notifications',
      status: vapidPublic && vapidPrivate ? 'ok' : vapidPublic || vapidPrivate || pushCount > 0 ? 'warning' : 'optional',
      note: vapidPublic && vapidPrivate
        ? `Keys present — ${pushCount.toLocaleString()} stored browser push subscriptions`
        : 'VAPID keys missing — browser push is unavailable',
      detail: vapidPublic && vapidPrivate ? `${pushCount} device${pushCount !== 1 ? 's' : ''} subscribed` : undefined,
      docUrl: 'https://web.dev/push-notifications-overview/',
    },

    // ── Apple IAP / Webhooks ──────────────────────────────────────────────────
    {
      id: 'apple-iap-webhook',
      name: 'Apple App Store Notifications',
      category: 'Payments',
      status: purchaseVerifierConfigured ? 'ok' : 'warning',
      note: purchaseVerifierConfigured
        ? `Local verifier prerequisites present (${appleStoreMode}); notification delivery not verified`
        : appleStoreMode !== 'Production' && appleStoreMode !== 'Sandbox' ? 'Invalid APPLE_STORE_ENVIRONMENT' : 'Set the numeric APPLE_APP_ID for production signature verification',
      detail: 'Verify the server URL, test notification delivery, purchase and restoration in App Store Connect.',
      docUrl: 'https://developer.apple.com/documentation/appstoreservernotifications',
    },
    {
      id: 'apple-iap-product',
      name: 'IAP Product (com.spellful.plus.monthly)',
      category: 'Payments',
      status: 'pending',
      note: 'Product registration and review status are not checked by this dashboard',
      detail: 'Verify the existing subscription product, purchase and restore in App Store Connect; do not create a duplicate.',
      docUrl: 'https://appstoreconnect.apple.com',
    },

    // ── CI/CD ─────────────────────────────────────────────────────────────────
    {
      id: 'codemagic',
      name: 'Codemagic CI/CD',
      category: 'CI/CD',
      status: codemagicToken ? 'ok' : 'optional',
      note: codemagicToken
        ? 'API token present — CI credentials and build health not verified'
        : 'Codemagic API token not configured; alternative CI may be used',
      detail: 'Check the CI provider actually used for the submitted build.',
      docUrl: 'https://docs.codemagic.io/yaml-code-signing/signing-ios/',
    },
  ];

  // Group by category
  const categories = Array.from(new Set(integrations.map(i => i.category)));
  const grouped = categories.map(cat => ({
    category: cat,
    items: integrations.filter(i => i.category === cat),
  }));

  const summary = {
    total: integrations.length,
    ok:      integrations.filter(i => i.status === 'ok').length,
    warning: integrations.filter(i => i.status === 'warning').length,
    error:   integrations.filter(i => i.status === 'error').length,
    pending: integrations.filter(i => i.status === 'pending').length,
    optional: integrations.filter(i => i.status === 'optional').length,
  };

  return res.json({ grouped, summary });
}
