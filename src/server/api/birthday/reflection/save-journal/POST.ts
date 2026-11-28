/**
 * POST /api/birthday/reflection/save-journal
 * Saves the birthday reflection to the user's grimoire and marks it as saved.
 * Body: { year: number }
 */
import type { Request, Response } from 'express';
import { getAuthSession } from '../../../../lib/auth-session.js';
import { db } from '../../../../db/client.js';
import { and, eq } from 'drizzle-orm';
import { birthdayReflections, grimoireEntries } from '../../../../db/schema.js';

export default async function handler(req: Request, res: Response) {
  const session = await getAuthSession(req);
  if (!session?.user?.id) return res.status(401).json({ error: 'Unauthorized' });
  if (!db) return res.status(503).json({ error: 'Database unavailable' });

  const myId = session.user.id;
  const year = Number(req.body?.year);
  if (!year || year < 2000 || year > 2100) return res.status(400).json({ error: 'Invalid year' });

  try {
    const result = await db.transaction(async tx => {
      const [row] = await tx.select().from(birthdayReflections)
        .where(and(eq(birthdayReflections.userId,myId),eq(birthdayReflections.year,year))).for('update');
      if (!row) return null;
      if (row.journalSaved) return {ok:true, alreadySaved:true};
      await tx.insert(grimoireEntries).values({userId:myId,type:'journal',title:`Solar Return ${year} — My Birthday Reflection`,
        content:row.reflection,tags:'birthday,solar-return',entryDate:new Date().toISOString().slice(0,10)});
      await tx.update(birthdayReflections).set({journalSaved:true,journalSavedAt:new Date()}).where(eq(birthdayReflections.id,row.id));
      return {ok:true};
    });
    return result ? res.json(result) : res.status(404).json({error:'Reflection not found'});
  } catch (err) {
    console.error(JSON.stringify({ event: 'birthday.reflection.save_journal.error', msg: String(err).slice(0, 200) }));
    return res.status(500).json({ error: 'Failed to save to journal' });
  }
}
