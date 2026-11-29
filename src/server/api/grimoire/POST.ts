import { isEncryptedDreamWrite } from '@/server/lib/dream-entry-write';
import type { Request, Response } from 'express';
import { db } from '../../db/client.js';
import { and, eq } from 'drizzle-orm';
import { grimoireEntries, user } from '../../db/schema.js';
import { getAuthSession } from '../../lib/auth-session.js';

export default async function handler(req: Request, res: Response) {
  const session = await getAuthSession(req);
  if (!session) return res.status(401).json({ error: 'Unauthorized' });

  const { type, title, content, notes, tags, category, isFavorite, moonPhase, entryDate, metadata } = req.body as {
    type: string;
    title: string;
    content: string;
    notes?: string;
    tags?: string;
    category?: string;
    isFavorite?: boolean;
    moonPhase?: string;
    entryDate?: string;
    metadata?: Record<string, unknown>;
  };

  if (type === 'dream' && !isEncryptedDreamWrite(req.body)) {
    return res.status(400).json({error: 'Save dreams through your encrypted Dream Journal.'});
  }
  if (!type || !title || (type !== 'dream' && !content)) {
    return res.status(400).json({ error: 'type, title, and content are required' });
  }

  if (type === 'dream_vault_config') {
    if (!metadata || !['salt','iv','wrappedKey'].every(key => typeof metadata[key] === 'string' && String(metadata[key]).length > 0)) return res.sendStatus(400);
    const result = await db.transaction(async tx => {
      await tx.select({id:user.id}).from(user).where(eq(user.id,session.user.id)).for('update');
      const [existing] = await tx.select({id:grimoireEntries.id}).from(grimoireEntries)
        .where(and(eq(grimoireEntries.userId,session.user.id),eq(grimoireEntries.type,type))).limit(1);
      if (existing) return null;
      const [entry] = await tx.insert(grimoireEntries).values({userId:session.user.id,type,title:'__vault_config__',content:'__vault_config__',metadata}).$returningId();
      return entry;
    });
    return result ? res.status(201).json(result) : res.status(409).json({error:'A dream vault already exists.'});
  }
  const validTypes = ['spell', 'herb', 'crystal', 'ritual', 'tarot', 'dream', 'journal', 'rune', 'numerology'];
  if (!validTypes.includes(type)) {
    return res.status(400).json({ error: 'Invalid entry type' });
  }

  try {
    const [result] = await db.insert(grimoireEntries).values({
      userId: session.user.id,
      type,
      title,
      content,
      notes: notes ?? '',
      tags: tags ?? '',
      category: category ?? '',
      isFavorite: isFavorite ?? false,
      moonPhase: moonPhase ?? '',
      entryDate: entryDate ?? new Date().toISOString().split('T')[0],
      metadata: metadata ?? {},
    });

    res.status(201).json({ id: result.insertId, message: 'Entry created' });
  } catch (error) {
    console.error('[grimoire/POST] DB error:', error);
    res.status(500).json({ error: 'Failed to create entry', message: 'Internal server error' });
  }
}
