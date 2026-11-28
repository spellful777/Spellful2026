import type { Request, Response } from 'express';
import { sql } from 'drizzle-orm';
import { db } from '@/server/db/client.js';
import { getAuthSession } from '@/server/lib/auth-session.js';
import { interests, isArea } from '@/lib/people-discovery.js';

export default async function handler(req: Request, res: Response) {
  res.setHeader('Cache-Control', 'private, no-store');
  const viewer = (await getAuthSession(req))?.user.id;
  if (!viewer) return res.status(401).json({ error: 'Sign in to update discovery.' });
  const input = req.body ?? {};
  try {
    if (input.action === 'hide' || input.action === 'undo') {
      if (typeof input.id !== 'string' || !input.id || input.id.length > 36 || input.id === viewer)
        return res.status(400).json({ error: 'Invalid account.' });
      if (input.action === 'hide') {
        await db.execute(sql`insert into people_dismissals(viewer_id,member_id) values (${viewer},${input.id})
          on duplicate key update member_id=values(member_id)`);
      } else {
        await db.execute(sql`delete from people_dismissals where viewer_id=${viewer} and member_id=${input.id}`);
      }
    } else if (input.action === 'area' && (input.area === null || isArea(input.area))) {
      await db.execute(sql`insert into people_preferences(user_id,listed_area) values (${viewer},${input.area})
        on duplicate key update listed_area=values(listed_area)`);
    } else if (input.action === 'interests' && typeof input.personalized === 'boolean' && Array.isArray(input.topics)
        && input.topics.length <= interests.length && input.topics.every((t: unknown) => typeof t === 'string' && interests.includes(t))) {
      await db.execute(sql`insert into people_preferences(user_id,topics,personalized) values
        (${viewer},${JSON.stringify([...new Set(input.topics)])},${input.personalized})
        on duplicate key update topics=values(topics), personalized=values(personalized)`);
    } else return res.status(400).json({error:'Choose valid discovery settings.'});
    return res.json({ok:true});
  } catch { return res.status(503).json({error:'Could not update discovery. Try again.'}); }
}
