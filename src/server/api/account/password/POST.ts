/**
 * POST /api/account/password
 * Change the authenticated user's password.
 * Body: { currentPassword: string; newPassword: string }
 * Verifies the current password via BetterAuth before updating.
 */
import type { Request, Response } from 'express';
import { isAPIError } from 'better-auth/api';
import { getAuthSession } from '@/server/lib/auth-session.js';
import { getAuth } from '@/lib/auth/auth.js';
import { sendWebResponse, toWebRequest } from '@/lib/auth/express-adapter.js';
import { validatePasswordFormat } from '@/lib/password-policy';

export default async function handler(req: Request, res: Response) {
  res.setHeader('Cache-Control', 'private, no-store');
  const session = await getAuthSession(req);
  if (!session?.user?.id) return res.status(401).json({ error: 'Unauthorized' });

  const body = req.body as Record<string, unknown> | null | undefined;
  const currentPassword = body?.currentPassword;
  const newPassword = body?.newPassword;
  if (typeof currentPassword !== 'string' || !currentPassword || typeof newPassword !== 'string') {
    return res.status(400).json({ error: 'Enter your current password and a new password.' });
  }
  const formatError = validatePasswordFormat(newPassword);
  if (formatError) return res.status(400).json({ error: formatError });

  try {
    const response = await getAuth().api.changePassword({
      body: { currentPassword, newPassword, revokeOtherSessions: true },
      headers: toWebRequest(req).headers,
      asResponse: true,
    });
    if (!response.ok) {
      await sendWebResponse(response, res);
      return;
    }

    // Revoking other sessions also rotates the current session. Forward the
    // provider's cookies without exposing its raw session token in JSON.
    const headers = new Headers(response.headers);
    headers.set('content-type', 'application/json');
    headers.delete('content-length');
    headers.set('cache-control', 'private, no-store');
    await sendWebResponse(new globalThis.Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers,
    }), res);
  } catch (error) {
    // Better Auth's before hooks can throw APIError even with asResponse:true.
    // Preserve intentional policy/recovery errors without exposing internal 5xx
    // details that the provider may attach to an unexpected failure.
    if (isAPIError(error)) {
      const code = error.body?.code;
      const expectedUnavailable = code === 'PASSWORD_CHECK_UNAVAILABLE' || code === 'AUTH_SECURITY_UNAVAILABLE';
      if ((error.statusCode >= 400 && error.statusCode < 500) || (error.statusCode === 503 && expectedUnavailable)) {
        return res.status(error.statusCode).json({
          code: typeof code === 'string' && /^[A-Z0-9_]{1,80}$/.test(code) ? code : 'PASSWORD_CHANGE_REJECTED',
          message: typeof error.body?.message === 'string' ? error.body.message : 'Your password could not be updated.',
        });
      }
    }
    res.status(503).json({ error: 'Your password could not be updated. Please try again shortly.' });
  }
}
