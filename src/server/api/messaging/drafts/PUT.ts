// PUT /api/messaging/drafts — save or clear a group draft
import type { Request, Response } from 'express';
import { getAuthSession } from '@/server/lib/auth-session.js';
import { db } from '@/server/db/client.js';
import { sql } from 'drizzle-orm';

export default async function handler(req: Request, res: Response): Promise<void> {
  const session = await getAuthSession(req);
  if (!session?.user?.id) { res.status(401).json({ error: 'Unauthorized' }); return; }
  if (!db) { res.status(503).json({ error: 'Database unavailable' }); return; }
  const userId = session.user.id;

  const { conversationId, groupId, content } = req.body as {
    conversationId?: number;
    groupId?: number;
    content?: string;
  };

  // One-to-one drafts must use the encrypted message endpoint.
  if (conversationId) { res.status(400).json({ error: 'Use encrypted direct-message drafts.' }); return; }
  if (!groupId) {
    res.status(400).json({ error: 'conversationId or groupId is required' }); return;
  }

  const [members] = await db.execute(sql`
    SELECT 1 FROM group_members WHERE group_id = ${groupId} AND user_id = ${userId} AND left_at IS NULL LIMIT 1
  `);
  if (!Array.isArray(members) || !members.length) { res.status(404).json({ error: 'Group unavailable' }); return; }
  if (!content?.trim()) {
    await db.execute(sql`
      DELETE FROM conversation_drafts WHERE user_id = ${userId} AND group_id = ${groupId}
    `);
    res.json({ ok: true, cleared: true });
    return;
  }
  if (content.length > 4000) {
    res.status(400).json({ error: 'Draft too long' }); return;
  }
  await db.execute(sql`
    INSERT INTO conversation_drafts (user_id, group_id, content)
    VALUES (${userId}, ${groupId}, ${content})
    ON DUPLICATE KEY UPDATE content = VALUES(content), updated_at = NOW()
  `);
  res.json({ ok: true });
}
