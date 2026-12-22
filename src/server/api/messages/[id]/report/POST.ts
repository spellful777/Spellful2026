import {safetyCount} from '@/server/lib/peer-metrics.js';
import { messageAccess } from '@/server/lib/dm-access.js';
/**
 * POST /api/messages/:id/report
 * Report a specific message for abuse/harassment.
 * Report rate limits are enforced in entry.ts.
 * Deduplicates: one report per (reporter, message).
 */
import type { Request, Response } from 'express';
import { getAuthSession } from '@/server/lib/auth-session.js';
import { db } from '@/server/db/client.js';
import { sql } from 'drizzle-orm';

const VALID_REASONS = ['harassment', 'hate_speech', 'spam', 'threats', 'sexual_content', 'misinformation', 'other'];

export default async function handler(req: Request<{ id: string }>, res: Response): Promise<void> {
  const session = await getAuthSession(req);
  if (!session?.user?.id) { res.status(401).json({ error: 'Unauthorized' }); return; }
  if (!db) { res.status(503).json({ error: 'Database unavailable' }); return; }
  const reporterId = session.user.id;
  const messageId = Number(req.params.id);
  if (!Number.isSafeInteger(messageId) || messageId <= 0) { res.status(400).json({ error: 'Invalid message id' }); return; }

  const { reason, details } = (req.body ?? {}) as { reason?: string; details?: string };
  if (!reason || !VALID_REASONS.includes(reason)) {
    res.status(400).json({ error: 'Invalid reason', validReasons: VALID_REASONS }); return;
  }

  if (details != null && (typeof details !== 'string' || details.length > 500)) {
    res.status(400).json({ error: 'Use at most 500 characters in the report.' }); return;
  }
  const access = await messageAccess(reporterId, messageId, 'preview');
  if ('error' in access) { res.status(access.status).json({ error: access.error }); return; }
  const { msg } = access;
  if (msg.senderId === reporterId) {
    res.status(400).json({ error: 'Cannot report your own message' }); return;
  }
  // The unique index makes retries safe, even when the first response was interrupted.
  const [saved]=await db.execute(sql`
    INSERT INTO message_reports (message_id, conversation_id, reporter_id, reported_user_id, reason, details)
    VALUES (${messageId}, ${msg.conversationId}, ${reporterId}, ${msg.senderId}, ${reason}, ${details ?? null})
    ON DUPLICATE KEY UPDATE id=id
  `);
  if(saved?.insertId)safetyCount('report_saved','inbox');
  res.status(201).json({ ok: true });
}
