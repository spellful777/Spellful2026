import { randomUUID } from 'node:crypto';
import type { Request, Response } from 'express';
import { and, eq, isNull, ne, sql } from 'drizzle-orm';
import { db } from '@/server/db/client.js';
import { user, communityPosts, communityCategories, conversationSources, communityPolls } from '@/server/db/schema.js';
import { getAuthSession } from '@/server/lib/auth-session.js';
import { communityWrite, validWriteToken } from '@/server/lib/community-write.js';
import { blockedText, filterMessage } from '@/server/lib/community-filter.js';
import { sparkBodyHtml } from '@/lib/sparks.js';

export default async function handler(req: Request, res: Response) {
  const viewer = (await getAuthSession(req))?.user?.id;
  if (!viewer) return res.status(401).json({ error: 'Please sign in.' });
  const { name, description, startsAt, draftToken } = req.body ?? {};
  if (!draftToken || !validWriteToken(draftToken) || typeof name !== 'string' || !name.trim() || name.length > 72 ||
      typeof description !== 'string' || !description.trim() || description.length > 500)
    return res.status(400).json({ error: 'Enter a name and a short invitation.' });
  if (blockedText(name, description)) return res.status(422).json({ error: filterMessage });
  if (startsAt != null && typeof startsAt !== 'string')
    return res.status(400).json({ error: 'Invalid gathering time.' });
  const start = startsAt == null ? null : new Date(startsAt);
  if (start && (!(start.getTime() > Date.now()) || start.getTime() > Date.now() + 366 * 86400000))
    return res.status(400).json({ error: 'Choose a future date within the next year.' });

  try {
    const [host] = await db.select({ id: user.id }).from(user).where(and(eq(user.id, viewer),
      eq(user.profileVisibility, 'public'), ne(user.platformRole, 'banned'), isNull(user.deletionRequestedAt))).limit(1);
    if (!host) return res.status(403).json({ error: 'Hosting requires a public profile. You can also start a private group in Messages.' });
    const [forum] = await db.select({ id: communityCategories.id }).from(communityCategories)
      .where(and(eq(communityCategories.slug, 'witches-lounge'), eq(communityCategories.isActive, true), eq(communityCategories.membersOnly, false))).limit(1);
    if (!forum) return res.status(503).json({ error: 'The community forum is unavailable.' });

    const result = await communityWrite(viewer, draftToken, ['circle', name, description, startsAt], async tx => {
      const slug = 'member-' + randomUUID();
      const [post] = await tx.insert(communityPosts).values({
        userId: viewer, categoryId: forum.id, type: 'discussion', forumPost: true,
        title: name.trim(), body: sparkBodyHtml(description.trim()), audience: 'public', replyPolicy: 'everyone',
      }).$returningId();
      if (start) {
        await tx.insert(communityPolls).values({ postId: post.id, question: 'Will you join us on ' +
          start.toISOString().slice(0,16).replace('T', ' at ') + ' UTC?', choices: ['Going', 'Interested', 'Can’t make it'], closesAt: start });
      }
      await tx.insert(conversationSources).values({ key: 'circle:' + slug, postId: post.id, published: true });
      await tx.execute(sql`insert into spellful_circles (slug,name,description,created_by,member_count)
        values (${slug},'Member circle','',${viewer},1)`);
      await tx.execute(sql`insert into circle_memberships (circle_id,user_id,role)
        select id,${viewer},'host' from spellful_circles where slug=${slug}`);
      return post;
    });
    if (result.conflict || !result.item) return res.status(409).json({ error: 'Refresh your draft and try again.' });
    return res.status(201).json({ postId: result.item.id });
  } catch {
    return res.status(503).json({ error: 'Could not open this circle. Please try again.' });
  }
}
