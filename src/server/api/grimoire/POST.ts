import { folkloreEntries, folklorePath } from '../../../lib/folklore-data.js';
import type { Request, Response } from 'express';
import { db } from '../../db/client.js';
import { and, eq, sql } from 'drizzle-orm';
import { grimoireEntries, user } from '../../db/schema.js';
import { getAuthSession } from '../../lib/auth-session.js';

function hasEncryptedField(value: unknown): boolean {
  if (!value || typeof value !== 'object') return false;
  return 'ciphertext' in value && typeof value.ciphertext === 'string' && value.ciphertext.length > 0
    && 'iv' in value && typeof value.iv === 'string' && value.iv.length > 0;
}

export default async function handler(req: Request, res: Response) {
  res.setHeader('Cache-Control', 'private, no-store');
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

  // The journal sends an empty plaintext column and stores the encrypted fields in metadata.
  const encryptedDream = type === 'dream' && content === '' && metadata?.enc === true
    && hasEncryptedField(metadata.title) && hasEncryptedField(metadata.content) && hasEncryptedField(metadata.tags);
  if (!type || !title || (!content && !encryptedDream)) {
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
  // A public folklore bookmark uses an owner-scoped, idempotent journal entry.
  if (type === 'journal' && metadata?.folkloreSlug !== undefined) {
    const entry = folkloreEntries.find(item => item.slug === metadata.folkloreSlug);
    if (!entry) return res.status(400).json({ error: 'Unknown folklore entry' });
    try {
      const result = await db.transaction(async tx => {
        await tx.select({ id: user.id }).from(user).where(eq(user.id, session.user.id)).for('update');
        const [existing] = await tx.select({ id: grimoireEntries.id }).from(grimoireEntries).where(and(
          eq(grimoireEntries.userId, session.user.id), eq(grimoireEntries.type, 'journal'),
          sql`JSON_UNQUOTE(JSON_EXTRACT(${grimoireEntries.metadata}, '$.folkloreSlug')) = ${entry.slug}`,
        )).limit(1);
        if (existing) return { id: existing.id, status: 200 };
        const [created] = await tx.insert(grimoireEntries).values({
          userId: session.user.id, type: 'journal', title: entry.title,
          content: entry.summary + '\n\nSource: https://spellful.com' + folklorePath(entry.slug),
          category: 'Folklore Library', tags: ['folklore', ...entry.tags].join(', '),
          entryDate: new Date().toISOString().slice(0, 10), metadata: { folkloreSlug: entry.slug },
        }).$returningId();
        return { id: created.id, status: 201 };
      });
      return res.status(result.status).json({ id: result.id });
    } catch {
      return res.status(500).json({ error: 'Could not save folklore entry' });
    }
  }
  // Guided reflections carry a client request ID so retrying a lost response
  // does not create a second entry. Ordinary Grimoire edits still use the same row.
  if (type === 'shadow-work' && req.body.requestId !== undefined) {
    const { requestId, authorId } = req.body;
    if (authorId !== session.user.id) return res.sendStatus(403);
    if (typeof requestId !== 'string' || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(requestId)
      || typeof title !== 'string' || !title.trim() || title.length > 255
      || typeof content !== 'string' || !content.trim() || content.length > 9000) return res.sendStatus(400);
    const owner = session.user.id;
    const result = await db.transaction(async tx => {
      await tx.select({ id: user.id }).from(user).where(eq(user.id, owner)).for('update');
      const [previous] = await tx.select({ id: grimoireEntries.id, content: grimoireEntries.content })
        .from(grimoireEntries).where(and(eq(grimoireEntries.userId, owner), eq(grimoireEntries.type, type),
          sql`json_unquote(json_extract(${grimoireEntries.metadata}, '$.shadowRequestId')) = ${requestId}`)).limit(1);
      if (previous) return { id: previous.id, status: previous.content === content ? 200 : 409 };
      const [entry] = await tx.insert(grimoireEntries).values({
        userId: owner, type, title, content, entryDate: new Date().toISOString().slice(0, 10),
        metadata: { shadowRequestId: requestId },
      }).$returningId();
      return { id: entry.id, status: 201 };
    });
    return res.status(result.status).json({ id: result.id });
  }
  const validTypes = ['shadow-work', 'spell', 'herb', 'crystal', 'ritual', 'tarot', 'dream', 'journal', 'rune', 'numerology'];
  if (!validTypes.includes(type)) {
    return res.status(400).json({ error: 'Invalid entry type' });
  }

  try {
    const readingId = metadata?.academyReadingId;
    if (type === 'tarot' && readingId !== undefined) {
      if (typeof readingId !== 'string' || !/^[0-9a-f-]{36}$/i.test(readingId) || typeof content !== 'string' || content.length > 4000) {
        return res.status(400).json({ error: 'Invalid Academy reading' });
      }
      const id = await db.transaction(async tx => {
        await tx.select({ id: user.id }).from(user).where(eq(user.id, session.user.id)).for('update');
        const [existing] = await tx.select({ id: grimoireEntries.id }).from(grimoireEntries).where(and(
          eq(grimoireEntries.userId, session.user.id), eq(grimoireEntries.type, 'tarot'),
          sql`JSON_UNQUOTE(JSON_EXTRACT(${grimoireEntries.metadata}, '$.academyReadingId')) = ${readingId}`
        )).limit(1);
        if (existing) return existing.id;
        const [entry] = await tx.insert(grimoireEntries).values({ userId: session.user.id, type, title, content,
          category: 'Spellful Academy', entryDate: new Date().toISOString().slice(0, 10), metadata }).$returningId();
        return entry.id;
      });
      return res.status(201).json({ id });
    }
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
  } catch {
    console.error('[grimoire/POST] Could not write the private entry');
    res.status(500).json({ error: 'Failed to create entry', message: 'Internal server error' });
  }
}
