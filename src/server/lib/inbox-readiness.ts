import type { RequestHandler } from 'express';

// A failed upgrade must not let an older schema accept sends or expose
// incorrect privacy or activity state. Keep unrelated features available.
const guarded = /^\/(?:health|conversations|messages|message-requests|messaging|keys|groups|presence|push|share|stream\/messages|account\/privacy-settings|admin\/messaging|admin\/command-center\/messaging|notifications\/summary)(?:\/|$)/i;

export function inboxReadiness(ready: () => Promise<boolean>): RequestHandler {
  return async (req, res, next) => {
    const available = await ready();
    if (!available && (guarded.test(req.path) || (req.method === 'PATCH' && /^\/profile\/?$/i.test(req.path)))) {
      res.set('Cache-Control', 'no-store').status(503).json({ error: 'Messaging is temporarily unavailable.' });
      return;
    }
    next();
  };
}
