import { mediaDescriptions } from '@/lib/media-description';
import { blockedText, filterMessage } from '@/server/lib/community-filter.js';
import { communityQuestionText } from '@/lib/community-mentions';
import { claimFirstPost, owlConversation } from '@/server/lib/community-owl.js';
import { isOwlReport } from '@/lib/spellful-owl';
import { receiveOwlReport } from '@/server/lib/owl-report.js';
import { communityWrite, validWriteToken } from '@/server/lib/community-write.js';
import { localReadingDay } from '@/lib/coven-reading';
import { generateDailyHoroscope } from '@/lib/horoscope-engine';
import { findTopic } from '@/lib/spark-topics';
import { parseSparkReading } from '@/lib/spark-reading';
import { isSparkMediaId } from '@/lib/spark-media';
import { fitsSparkMedia, maxSparkPhotos } from '@/server/lib/spark-media.js';
import { SPARK_LIMIT, countSparkCharacters, sparkBodyHtml } from '@/lib/sparks';
import { commentGifUrl } from '@/lib/spark-comments';
import { renderSharedReading, sharedReadingSchema } from '@/lib/shared-reading';
import { notifyCommunityMentions } from '@/server/lib/community-mention-notifications.js';
/**
 * POST /api/community/posts — create a new post (auth required)
 */
import type { Request, Response } from 'express';
import { db } from '@/server/db/client.js';
import { communityPosts, communityReplies, communityCategories, communityPolls, sparkMediaUploads, spells } from '@/server/db/schema.js';
import { and, asc, desc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { postAudienceAllows, visiblePostForMember, forumAllows, readableReplies } from '@/server/lib/community-post-access.js';
import { getAuthSession } from '@/server/lib/auth-session.js';

import { validReplyPolicy } from '@/lib/conversation-settings';
import { redistributionAllowed } from '@/server/lib/conversation-settings.js';

export default async function handler(req: Request, res: Response) {
  const session = await getAuthSession(req);
  if (!session?.user?.id) return res.status(401).json({ error: 'Sign in to post' });

  const { categoryId, type = 'discussion', title, body = '', tags = '', imageUrl, gifUrl: rawGif, poll, audience = 'public', quotedPostId, quotedReplyId, sharedReading, postLocation, sparkTopic, sparkReading, mediaIds = [] } = req.body as {
    categoryId?: number;
    type?: string;
    title?: string;
    body?: string;
    tags?: string;
    imageUrl?: string;
    gifUrl?: unknown;
    audience?: string;
    quotedPostId?: number;
    quotedReplyId?: number;
    sharedReading?: unknown;
    postLocation?: unknown;
    sparkTopic?: unknown;
    sparkReading?: unknown;
    mediaIds?: unknown;
    poll?: { question: string; choices: string[]; closesAt?: string };
  };

  const { replyPolicy = 'everyone', allowReshares = audience === 'public' } = req.body;
  if (!validReplyPolicy(replyPolicy) || typeof allowReshares !== 'boolean') {
    return res.status(400).json({ error: 'Choose valid conversation settings.' });
  }
  const questionText = typeof body !== 'string' ? '' : type==='spark' ? body : communityQuestionText(body);
  const reportText = isOwlReport(questionText) ? questionText : (type !== 'spark' && typeof title==='string' && isOwlReport(title) ? title+' '+questionText : '');
  if (reportText) {
    if (countSparkCharacters(reportText) > (type==='spark' ? SPARK_LIMIT : 500) || (Array.isArray(mediaIds) && mediaIds.length) || sparkReading || sharedReading || imageUrl || rawGif != null)
      return res.status(400).json({error:'Please send a short text-only report.'});
    const link = reportText.match(/(?:^|\s)(?:https:\/\/spellful\.com)?\/community\/post\/(\d+)\b(?:#reply-(\d+))?/i);
    return receiveOwlReport(res,{member:session.user.id,postId:quotedPostId ?? (link ? Number(link[1]) : undefined),
      replyId:quotedReplyId ?? (link?.[2] ? Number(link[2]) : undefined),details:reportText,token:req.body.draftToken});
  }
  if (blockedText(title, body, tags, postLocation, poll?.question, ...(Array.isArray(poll?.choices) ? poll.choices.slice(0,6) : []))) return res.status(422).json({ error: filterMessage });
  if (type === 'spark') {
    const gifUrl = commentGifUrl(rawGif);
    if (rawGif != null && !gifUrl) return res.status(400).json({ error: 'Invalid GIF link' });
    if (gifUrl && imageUrl !== undefined) return res.status(400).json({ error: 'Choose one GIF or image attachment.' });
    // Existing image storage and feed projections also carry animated GIFs.
    // Keep the member's message separate so choosing a GIF never replaces it.
    const postImageUrl = gifUrl ?? imageUrl;
    if (postLocation != null && (typeof postLocation !== 'string' || postLocation.length > 80 || /\p{Cc}/u.test(postLocation))) {
      return res.status(400).json({ error: 'Enter a city or place of up to 80 characters.' });
    }
    const location = typeof postLocation === 'string' ? postLocation.trim() || null : null;
    const answerDay = req.body.covenAnswerDay;
    if (answerDay !== undefined && (audience !== 'coven' || answerDay !== localReadingDay(new Date(), req.body.timeZone).day ||
      typeof body !== 'string' || !body.trim() || countSparkCharacters(body.trim()) > 160)) {
      return res.status(400).json({ error: 'Refresh today’s question and share up to 160 characters with your Coven.' });
    }
    const topic = findTopic(sparkTopic);
    let reading = parseSparkReading(sparkReading);
    if ((sparkTopic != null && !topic) || (sparkReading != null && !reading))
      return res.status(400).json({ error: 'Choose a valid topic or share attachment.' });
    if (reading?.type === 'resource' && reading.path.startsWith('/spells/')) {
      const slug = reading.path.slice('/spells/'.length);
      const [spell] = await db.select({ title: spells.title }).from(spells)
        .where(and(eq(spells.slug, slug), eq(spells.status, 'approved'))).limit(1);
      if (!spell) return res.status(404).json({error:'This spell is not available to share.'});
      reading = { ...reading, title: spell.title.trim().slice(0,160) };
    }
    if (reading?.type === 'horoscope') {
      const canonical = generateDailyHoroscope(reading.sign, reading.date);
      if (canonical.headline !== reading.headline || canonical.body !== reading.body)
        return res.status(400).json({ error: 'This forecast has changed. Reopen the share from Home.' });
    }
    if (!Array.isArray(mediaIds) || mediaIds.length > maxSparkPhotos || !mediaIds.every(isSparkMediaId) ||
        new Set(mediaIds).size !== mediaIds.length || (mediaIds.length && postImageUrl !== undefined)) {
      return res.status(400).json({ error: `Choose one GIF, up to ${maxSparkPhotos} photos, or one video.` });
    }
    if (typeof body !== 'string' || countSparkCharacters(body) > SPARK_LIMIT ||
        (!body.trim() && !mediaIds.length && !reading && !gifUrl)) {
      return res.status(400).json({ error: `Add text up to ${SPARK_LIMIT} characters or attach media.` });
    }
    if (title !== undefined || tags || poll || sharedReading !== undefined) {
      return res.status(400).json({ error: 'Use a discussion for titles, polls, or readings.' });
    }
    if (reading && (mediaIds.length || postImageUrl !== undefined || quotedPostId !== undefined))
      return res.status(400).json({ error: 'A reading Spark can contain one reading attachment.' });
    if (quotedReplyId !== undefined && (!Number.isSafeInteger(quotedReplyId) || quotedReplyId < 1 || !quotedPostId)) return res.sendStatus(400);
    let originalSparkId: number | null = null;
    if (quotedPostId !== undefined) {
      if (!Number.isSafeInteger(quotedPostId) || quotedPostId < 1 || !body.trim()) return res.status(400).json({ error: 'Add a comment to quote.' });
      const [source] = await db.select({ id: communityPosts.id, original: communityPosts.reshareOf })
        .from(communityPosts).where(and(visiblePostForMember(quotedPostId, session.user.id),
          quotedReplyId === undefined ? eq(communityPosts.type, 'spark') : undefined,
          quotedReplyId === undefined ? isNull(communityPosts.originalSparkId) : undefined,
          redistributionAllowed())).limit(1);
      if (!source) return res.status(404).json({ error: 'Original post unavailable.' });
      originalSparkId = source.id;
      if (quotedReplyId !== undefined) {
        const [reply] = await db.select({ id: communityReplies.id }).from(communityReplies)
          .where(and(eq(communityReplies.id, quotedReplyId), eq(communityReplies.postId, source.id),
            sql`${communityReplies.id} in (${readableReplies(session.user.id)})`)).limit(1);
        if (!reply) return res.status(404).json({error: 'Original reply unavailable.'});
      }
      if (mediaIds.length || postImageUrl !== undefined) {
        return res.status(400).json({ error: 'Quotes and reshares use the original Spark’s attachments.' });
      }
    }
    if (imageUrl !== undefined) {
      try {
        if (typeof imageUrl !== 'string' || imageUrl.length > 2048) throw new Error('Invalid URL');
        const parsed = new URL(imageUrl);
        if (parsed.protocol !== 'https:' || parsed.username || parsed.password) throw new Error('Invalid URL');
      } catch {
        return res.status(400).json({ error: 'Enter a valid HTTPS image URL' });
      }
    }
    if (audience !== 'public' && audience !== 'coven') {
      return res.status(400).json({ error: 'Invalid audience' });
    }
    if (categoryId !== undefined && audience === 'coven') {
      return res.status(400).json({error: 'Choose the community audience or remove the community to keep this post Coven only.'});
    }
    const [category] = await db.select({ id: communityCategories.id }).from(communityCategories)
      .where(and(forumAllows(session.user.id), categoryId === undefined ? eq(communityCategories.membersOnly, false) : eq(communityCategories.id, categoryId)))
      .orderBy(desc(sql`${communityCategories.slug} = 'witches-lounge'`), asc(communityCategories.sortOrder), asc(communityCategories.id))
      .limit(1);
    if (!category) return res.status(503).json({ error: 'Sparks are temporarily unavailable' });

    const descriptions = mediaDescriptions(req.body.mediaDescriptions, mediaIds.length);
    if (!descriptions) return res.status(400).json({ error: 'Check the attachment descriptions.' });
    if (blockedText(...descriptions)) return res.status(422).json({ error: filterMessage });
    const text = body;
    if (!validWriteToken(req.body.draftToken)) return res.status(400).json({error:'Invalid draft token.'});
    const {item:spark, conflict} = await communityWrite(session.user.id, req.body.draftToken, ['post', req.body], async tx => {
      if (originalSparkId !== null) {
        const [source] = await tx.select({id:communityPosts.id}).from(communityPosts)
          .where(and(visiblePostForMember(originalSparkId,session.user.id),redistributionAllowed())).for('update');
        if (!source) return null;
        if (quotedReplyId !== undefined) {
          const [reply] = await tx.select({id:communityReplies.id}).from(communityReplies)
            .where(and(eq(communityReplies.id,quotedReplyId),eq(communityReplies.postId,originalSparkId),
              sql`${communityReplies.id} in (${readableReplies(session.user.id)})`)).for('update');
          if (!reply) return null;
        }
      }
      const uploads = mediaIds.length ? await tx.select({ id: sparkMediaUploads.id, kind: sparkMediaUploads.kind })
        .from(sparkMediaUploads).where(and(inArray(sparkMediaUploads.id, mediaIds),
          eq(sparkMediaUploads.userId, session.user.id), isNull(sparkMediaUploads.postId), isNull(sparkMediaUploads.replyId)))
        .orderBy(asc(sparkMediaUploads.id)).for('update') : [];
      if (uploads.length !== mediaIds.length || !fitsSparkMedia(uploads.map(upload => upload.kind))) return null;
      const byId = new Map(uploads.map(upload => [upload.id, upload]));
      const first = await claimFirstPost(tx,session.user.id);
      const [created] = await tx.insert(communityPosts).values({
        userId: session.user.id, categoryId: category.id, forumPost: categoryId !== undefined, type, title: text, body: sparkBodyHtml(text),
        ...(answerDay ? { tags: `hexley-daily-${answerDay}` } : {}),
        replyPolicy, allowReshares, audience, imageUrl: postImageUrl ?? null, originalSparkId, originalReplyId: quotedReplyId ?? null, postLocation: location, sparkTopic: topic, sparkReading: reading,
        sparkMedia: mediaIds.length ? mediaIds.map((id, i) => descriptions[i] ? { ...byId.get(id)!, description: descriptions[i] } : byId.get(id)!) : null,
      }).$returningId();
      if (uploads.length) await tx.update(sparkMediaUploads).set({ postId: created.id })
        .where(inArray(sparkMediaUploads.id, mediaIds));
      await owlConversation(tx,{member:session.user.id,postId:created.id,text,first});
      return created;
    });
    if (conflict) return res.status(409).json({error:'This submission belongs to a different draft.'});
    if (!spark && originalSparkId !== null) return res.status(404).json({error:'Original post unavailable.'});
    if (!spark) return res.status(400).json({ error: 'An attachment expired or exceeds the limits. Remove it and try again.' });
    if (audience === 'public' && categoryId === undefined) {
      // A private profile or restricted quote can make a nominally public post
      // readable only by its author or friends. Use the same rules as visitors.
      const [visible] = await db.select({ id: communityPosts.id }).from(communityPosts)
        .where(and(eq(communityPosts.id, spark.id), eq(communityPosts.isHidden, false), postAudienceAllows())).limit(1);
      return res.status(201).json({ id: spark.id, publiclyVisible: Boolean(visible) });
    }
    return res.status(201).json({ id: spark.id });
  }

  if (!Array.isArray(mediaIds) || mediaIds.length || rawGif != null) return res.status(400).json({ error: 'Attachments are available for feed posts.' });
  if (!categoryId || typeof title !== 'string' || !title.trim() || typeof body !== 'string' ||
      (!body.trim() && sharedReading === undefined)) {
    return res.status(400).json({ error: 'Category, title, and a body or reading are required' });
  }
  if (!['discussion', 'question'].includes(type)) {
    return res.status(400).json({ error: 'Invalid post type' });
  }

  if (audience !== 'public' && audience !== 'coven') {
    return res.status(400).json({ error: 'Invalid audience' });
  }

  let postBody = body.trim();
  if (sharedReading !== undefined) {
    const parsed = sharedReadingSchema.safeParse(sharedReading);
    const preview = parsed.success ? renderSharedReading(parsed.data) : null;
    if (!preview) return res.status(400).json({ error: 'Invalid shared reading' });
    postBody += preview;
  }
  if (quotedPostId !== undefined) {
    if (!Number.isSafeInteger(quotedPostId) || quotedPostId < 1) {
      return res.status(400).json({ error: 'Invalid original post' });
    }
    const [source] = await db.select({ id: communityPosts.id }).from(communityPosts)
      .where(and(visiblePostForMember(quotedPostId, session.user.id), redistributionAllowed())).limit(1);
    if (!source) return res.status(404).json({ error: 'Original post unavailable' });
    postBody += `<p><a href="/community/post/${source.id}">View original Coven post</a></p>`;
  }

  // Verify category exists
  const [cat] = await db.select({ id: communityCategories.id }).from(communityCategories).where(and(eq(communityCategories.id, categoryId), forumAllows(session.user.id))).limit(1);
  if (!cat) return res.status(404).json({ error: 'Category not found' });

  const postId = await db.transaction(async tx => {
    const [result] = await tx.insert(communityPosts).values({
      userId: session.user.id,
      categoryId,
      type,
      title: title.trim().slice(0, 300),
      body: postBody, replyPolicy, allowReshares,
      audience,
      tags: tags.slice(0, 500),
      imageUrl: imageUrl ?? null,
    });

    const postId = result.insertId;

    // Create poll if provided
    if (poll?.question && Array.isArray(poll.choices) && poll.choices.length >= 2 && poll.choices.length <= 6) {
      await tx.insert(communityPolls).values({
        postId,
        question: poll.question.slice(0, 500),
        choices: poll.choices.map((c: string) => c.trim()).filter(Boolean),
        closesAt: poll.closesAt ? new Date(poll.closesAt) : null,
      });
    }
    await owlConversation(tx,{member:session.user.id,postId,text:title.trim()+' '+questionText});
    return postId;
  });

  await notifyCommunityMentions({ html: body, actorId: session.user.id, postId }).catch(() => {
    console.error('community.mention-notifications.failed');
  });

  res.status(201).json({ id: postId });
}
