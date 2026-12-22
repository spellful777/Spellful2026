import type { Request, Response } from 'express';
import { and, eq } from 'drizzle-orm';
import { resources } from 'virtual:content';
import {
  shadowPrompt,
  spreadPositions,
} from '../../../../lib/resource-spreads.js';
import { db } from '../../../db/client.js';
import { grimoireEntries, user } from '../../../db/schema.js';
import { getAuthSession } from '../../../lib/auth-session.js';
import { spreadId } from './GET.js';

export default async function handler(req: Request, res: Response) {
  res.setHeader('Cache-Control', 'private, no-store');
  const viewer = (await getAuthSession(req))?.user.id;
  if (!viewer) return res.sendStatus(401);
  const spread = resources.spreads.items.find(
    (item) => item.id === req.body?.spread,
  );
  if (!spread) return res.status(400).json({ error: 'Unknown spread' });

  const result = await db.transaction(async (tx) => {
    await tx
      .select({ id: user.id })
      .from(user)
      .where(eq(user.id, viewer))
      .for('update');
    const [existing] = await tx
      .select({ id: grimoireEntries.id })
      .from(grimoireEntries)
      .where(
        and(
          eq(grimoireEntries.userId, viewer),
          eq(grimoireEntries.type, 'tarot'),
          eq(spreadId, spread.id),
        ),
      )
      .limit(1);
    if (existing) return existing;
    const positions = spreadPositions[spread.id].map(
      (position, i) => i + 1 + '. ' + position,
    );
    const content = [
      spread.description,
      positions.join('\n'),
      spread.id === 'shadow-work' ? shadowPrompt : '',
    ]
      .filter(Boolean)
      .join('\n\n');
    const [entry] = await tx
      .insert(grimoireEntries)
      .values({
        userId: viewer,
        type: 'tarot',
        title: spread.name,
        content,
        tags: 'tarot, spread layout',
        metadata: { source: 'resource-spread', resourceSpread: spread.id },
      })
      .$returningId();
    return entry;
  });
  return res.json(result);
}
