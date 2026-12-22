import { selectRows } from '@/server/db/select-rows.js';
import type { Request, Response } from 'express';
import { getAuthSession } from '@/server/lib/auth-session.js';
import { db } from '@/server/db/client.js';
import { circleDirectory } from '@/server/lib/circle-directory.js';
import { communityPosts } from '@/server/db/schema.js';
import { sql } from 'drizzle-orm';

export default async function handler(req: Request, res: Response) {
  res.set('Cache-Control', 'private, no-store');
  const viewer = (await getAuthSession(req))?.user?.id;
  const before = req.query.before === undefined ? undefined : Number(req.query.before);
  if (before !== undefined && (!Number.isSafeInteger(before) || before < 1))
    return res.status(400).json({ error: 'Invalid directory page.' });
  const query = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 72).toLowerCase() : '';
  const size = 24;
  try {
    // Drizzle writes poll timestamps in UTC. Raw queries return timezone-less SQL
    // strings, which browsers otherwise interpret in the viewer's local time.
    const [circles] = await db.execute(sql`
      select c.id, c.slug, coalesce(${communityPosts.title}, c.name) as name,
        coalesce(${communityPosts.body}, c.description) as description,
        c.icon, c.membership_type, c.created_at, s.post_id,
        date_format(poll.closes_at, '%Y-%m-%dT%H:%i:%sZ') as starts_at,
        (select count(*) from circle_memberships where circle_id=c.id and status='active') as member_count,
        ${viewer ? sql`(select status from circle_memberships where circle_id=c.id and user_id=${viewer})` : sql`null`} as my_status
      ${circleDirectory(viewer)}
      ${before ? sql`and c.id < ${before}` : sql``}
      ${query ? sql`and locate(${query}, lower(coalesce(${communityPosts.title}, c.name))) > 0` : sql``}
      order by c.id desc limit ${size + 1}
    `);
    const rows = selectRows<{id: number}>(circles);
    return res.json({ circles: rows.slice(0, size), next: rows.length > size ? rows[size - 1].id : null });
  } catch {
    return res.status(503).json({ error: 'Circles are unavailable. Please try again.' });
  }
}
