import {productCount} from '@/server/lib/peer-metrics.js';
import type { Request, Response } from 'express';
import { getAuthSession } from '@/server/lib/auth-session.js';
import { db } from '@/server/db/client.js';
import { circleDirectory } from '@/server/lib/circle-directory.js';
import { selectRows } from '@/server/db/select-rows.js';
import { sql } from 'drizzle-orm';

export default async function handler(req: Request<{ id: string }>, res: Response) {
  const viewer = (await getAuthSession(req))?.user?.id;
  if (!viewer) return res.status(401).json({ error: 'Sign in to join a circle.' });
  const id = Number(req.params.id);
  const desired = req.body?.joined;
  if (!Number.isSafeInteger(id) || id < 1 || (desired !== undefined && typeof desired !== 'boolean'))
    return res.status(400).json({ error: 'Invalid circle or membership.' });

  try {
    const result = await db.transaction(async tx => {
      const [found] = await tx.execute(sql`select c.id ${circleDirectory(viewer)} and c.id=${id} for update`);
      if (!selectRows(found).length) return null;
      const [existing] = await tx.execute(sql`select status from circle_memberships where circle_id=${id} and user_id=${viewer} for update`);
      const membership = selectRows<{status:string}>(existing)[0];
      if (membership && membership.status !== 'active') return null;
      // Older app builds sent an empty toggle. Explicit state makes retries idempotent.
      const joined = desired ?? !membership;
      if (joined && !membership) {
        await tx.execute(sql`insert into circle_memberships (circle_id,user_id) values (${id},${viewer})`);
      } else if (!joined && membership) {
        await tx.execute(sql`delete from circle_memberships where circle_id=${id} and user_id=${viewer}`);
      }
      await tx.execute(sql`update spellful_circles set member_count=(select count(*) from circle_memberships
        where circle_id=${id} and status='active') where id=${id}`);
      return { joined,created:joined&&!membership };
    });
    if (!result) return res.status(404).json({ error: 'Circle unavailable.' });
    if(result.created)productCount(viewer,'membership_joined','circle');
    return res.json({joined:result.joined});
  } catch {
    return res.status(503).json({ error: 'Could not update your membership.' });
  }
}
