import { blockedText, filterMessage } from '@/server/lib/community-filter.js';
/**
 * PUT /api/community/posts/:id
 * Edit a community post (author only). Updates title, body, tags, audience.
 */
import { validReplyPolicy } from '@/lib/conversation-settings';
import { communityWelcomePin } from '@/server/db/schema.js';
import { SPARK_LIMIT, countSparkCharacters, sparkBodyHtml } from '@/lib/sparks';
import { commentGifUrl } from '@/lib/spark-comments';
import type { Request, Response } from 'express';
import { getAuthSession } from '@/server/lib/auth-session.js';
import { db } from '@/server/db/client.js';
import { communityPosts } from '@/server/db/schema.js';
import { eq, and } from 'drizzle-orm';

export default async function handler(req: Request<{ id: string }>, res: Response) {
  const session = await getAuthSession(req);
  if (!session?.user?.id) return res.status(401).json({ error: 'Unauthorized' });
  if (!db) return res.status(503).json({ error: 'Database unavailable' });
  const myId = session.user.id;
  const postId = parseInt(req.params.id);
  if (isNaN(postId)) return res.status(400).json({ error: 'Invalid id' });

  const { title, body, tags, audience } = req.body as {
    title?: string;
    body?: string;
    tags?: string;
    audience?: string;
  };

  if ([title, body, tags, audience].some(value => value !== undefined && typeof value !== 'string')) {
    return res.status(400).json({ error: 'Invalid post text' });
  }

  if (blockedText(title, body, tags)) return res.status(422).json({ error: filterMessage });
  const VALID_AUDIENCES = ['public', 'coven'];
  if (audience !== undefined && !VALID_AUDIENCES.includes(audience)) {
    return res.status(400).json({ error: 'Invalid audience' });
  }

  // Verify ownership
  const [post] = await db.select({ id: communityPosts.id, type: communityPosts.type, imageUrl: communityPosts.imageUrl, media: communityPosts.sparkMedia, reading: communityPosts.sparkReading, plain:communityPosts.reshareOf, plainReply:communityPosts.replyReshare, original: communityPosts.originalSparkId })
    .from(communityPosts)
    .where(and(eq(communityPosts.id, postId), eq(communityPosts.userId, myId)))
    .limit(1);
  if (!post) return res.status(404).json({ error: 'Post not found or not yours' });

  const { replyPolicy, allowReshares } = req.body;
  if ((replyPolicy !== undefined && !validReplyPolicy(replyPolicy)) || (allowReshares !== undefined && typeof allowReshares !== 'boolean'))
    return res.status(400).json({ error: 'Invalid conversation settings.' });
  if (title === undefined && body === undefined && tags === undefined &&
      (replyPolicy !== undefined || allowReshares !== undefined || audience !== undefined)) {
    await db.transaction(async tx => {
      await tx.update(communityPosts).set({replyPolicy,allowReshares,audience,editedAt:new Date()})
        .where(and(eq(communityPosts.id,postId),eq(communityPosts.userId,myId)));
      if (audience === 'coven') await tx.delete(communityWelcomePin).where(eq(communityWelcomePin.postId,postId));
    });
    return res.json({ok:true});
  }
  if (post.type === 'spark') {
    if (post.plain || post.plainReply) return res.status(400).json({error:'Undo a reshare to remove it.'});
    if (post.original && !title?.trim()) return res.status(400).json({error:'Quote commentary is required.'});
    if (title === undefined || (!title.trim() && !post.media?.length && !post.reading && !post.original && !commentGifUrl(post.imageUrl)) || countSparkCharacters(title) > SPARK_LIMIT || body !== undefined || tags !== undefined) {
      return res.status(400).json({ error: `A Spark must have media, a reference, or text up to ${SPARK_LIMIT} characters` });
    }
    const text = title;
    await db.transaction(async tx => {
      await tx.update(communityPosts).set({
      title: text, body: sparkBodyHtml(text),
      ...(audience !== undefined ? { audience } : {}),
      editedAt: new Date(),
    }).where(and(eq(communityPosts.id, postId), eq(communityPosts.userId, myId)));
      if (audience === 'coven') await tx.delete(communityWelcomePin).where(eq(communityWelcomePin.postId,postId));
    });
    return res.json({ ok: true });
  }

  if (!title?.trim() && !body?.trim()) return res.status(400).json({ error: 'title or body required' });
  await db.update(communityPosts).set({
    ...(title !== undefined ? { title: title.slice(0, 300) } : {}),
    ...(body !== undefined ? { body } : {}),
    ...(tags !== undefined ? { tags: tags.slice(0, 500) } : {}),
    ...(audience !== undefined ? { audience } : {}),
    editedAt: new Date(),
  }).where(eq(communityPosts.id, postId));

  res.json({ ok: true });
}
