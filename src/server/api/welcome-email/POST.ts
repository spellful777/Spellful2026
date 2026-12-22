/** Compatibility route for clients that explicitly request their verified welcome email. */
import type { Request, Response } from 'express';
import { getAuthSession } from '@/server/lib/auth-session.js';
import { sendWelcomeEmail } from '@/server/lib/welcome-email.js';

export default async function handler(req: Request, res: Response) {
  try {
    const session = await getAuthSession(req);
    if (!session?.user?.id) return res.status(401).json({ error: 'Unauthorized' });

    await sendWelcomeEmail(session.user.id);

    res.json({ ok: true });
  } catch (error) {
    console.error(JSON.stringify({ event: 'welcome_email.api.error', msg: String(error).slice(0, 200) }));
    res.status(503).json({ error: 'Could not queue welcome email.' });
  }
}
