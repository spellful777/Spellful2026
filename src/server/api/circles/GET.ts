import type { Request, Response } from 'express';
import { getAuthSession } from '@/server/lib/auth-session.js';
import { db } from '@/server/db/client.js';
import { circleDirectory } from '@/server/lib/circle-directory.js';
import { communityPosts } from '@/server/db/schema.js';
import { sql } from 'drizzle-orm';

export default async function handler(req: Request, res: Response) {
  res.set('Cache-Control', 'private, no-store');
  const viewer = (await getAuthSession(req))?.user?.id;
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
      order by c.created_at desc, c.id desc
    `);
    return res.json({ circles });
  } catch {
    return res.status(503).json({ error: 'Circles are unavailable. Please try again.' });
  }
}
