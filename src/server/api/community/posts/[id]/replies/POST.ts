import {productCount,reciprocal} from '@/server/lib/peer-metrics.js';
import { mediaDescriptions } from '@/lib/media-description';
import { blockedText, filterMessage } from '@/server/lib/community-filter.js';
import { communityQuestionText } from '@/lib/community-mentions';
import { OWL_ID, isOwlReport } from '@/lib/spellful-owl';
import { owlConversation } from '@/server/lib/community-owl.js';
import { receiveOwlReport } from '@/server/lib/owl-report.js';
import { isSparkMediaId } from '@/lib/spark-media';
import { fitsSparkMedia, maxSparkPhotos } from '@/server/lib/spark-media.js';
import { replyPreviewFields } from '@/server/lib/reply-preview.js';
import { replyPermission } from '@/server/lib/conversation-settings.js';
import { communityWrite, validWriteToken } from '@/server/lib/community-write.js';
import { sendAppleAlert } from '@/server/lib/apple-alerts.js';
import { notifyConversationReply } from '@/server/lib/community-conversation-notification.js';
import { SPARK_COMMENT_LIMIT, commentGifUrl } from '@/lib/spark-comments';
import { countSparkCharacters, sparkBodyHtml } from '@/lib/sparks';
import { renderSharedReading, sharedReadingSchema } from '@/lib/shared-reading';
import { notifyCommunityFollowUp } from '@/server/lib/community-follow-up.js';
import { notifyCommunityMentions } from '@/server/lib/community-mention-notifications.js';
import { visiblePostForMember, readableReplies } from '@/server/lib/community-post-access.js';
import type { Request, Response } from 'express';
import { db } from '@/server/db/client.js';
import { communityReplies, communityPosts, sparkMediaUploads, user } from '@/server/db/schema.js';
import { and, asc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { getAuthSession } from '@/server/lib/auth-session.js';

import { isBlocked } from '@/server/lib/block-check.js';

const MAX_DEPTH = 4;

export default async function handler(req: Request<{ id: string }>, res: Response) {
  const session = await getAuthSession(req);
  if (!session?.user?.id) return res.status(401).json({ error: 'Sign in to reply' });

  const postId = Number(req.params.id);
  if (!Number.isSafeInteger(postId) || postId < 1) return res.status(400).json({ error: 'Invalid id' });

  const [post] = await db.select({ userId: communityPosts.userId,audience:communityPosts.audience, type: communityPosts.type, isLocked: communityPosts.isLocked }).from(communityPosts).where(visiblePostForMember(postId, session.user.id)).limit(1);
  if (!post) return res.status(404).json({ error: 'Post not found' });
  const questionText = typeof req.body.body !== 'string' ? '' : post.type==='spark' ? req.body.body : communityQuestionText(req.body.body);
  if (isOwlReport(questionText)) {
    if (countSparkCharacters(questionText) > (post.type==='spark' ? SPARK_COMMENT_LIMIT : 500) || req.body.mediaIds?.length || req.body.gifUrl || req.body.sharedReading)
      return res.status(400).json({error:'Send a text-only report of up to 280 characters.'});
    return receiveOwlReport(res,{member:session.user.id,postId,replyId:req.body.parentId ?? undefined,
      details:questionText,token:req.body.draftToken});
  }
  if (blockedText(req.body.body)) return res.status(422).json({ error: filterMessage });
  if (post.isLocked) return res.status(403).json({ error: 'Post is locked' });

  const { suppressLinkPreview, body = '', parentId, followUp = false, sharedReading, gifUrl: rawGif, mediaIds = [] } = req.body as {
    suppressLinkPreview?: boolean; body?: string; parentId?: number; followUp?: boolean; sharedReading?: unknown; gifUrl?: unknown; mediaIds?: unknown;
  };
  const spark = post.type === 'spark';
  if (!Array.isArray(mediaIds) || mediaIds.length > maxSparkPhotos ||
      !mediaIds.every(isSparkMediaId) || new Set(mediaIds).size !== mediaIds.length) {
    return res.status(400).json({ error: 'Invalid reply attachments.' });
  }
  const descriptions = mediaDescriptions(req.body.mediaDescriptions, mediaIds.length);
  if (!descriptions) return res.status(400).json({ error: 'Check the attachment descriptions.' });
  if (blockedText(...descriptions)) return res.status(422).json({ error: filterMessage });
  const gifUrl = commentGifUrl(rawGif);
  if (rawGif != null && !gifUrl) return res.status(400).json({ error: 'Invalid GIF link' });
  if (gifUrl && mediaIds.length) return res.status(400).json({ error: 'Choose one GIF, photos, or one video.' });
  if (typeof body !== 'string' || (!body.trim() && !gifUrl && !mediaIds.length && sharedReading === undefined)) {
    return res.status(400).json({ error: 'body is required' });
  }
  if (spark && countSparkCharacters(body) > SPARK_COMMENT_LIMIT) {
    return res.status(400).json({ error: 'Comments can be up to 280 characters.' });
  }
  const replyBody = spark ? sparkBodyHtml(body) : body.trim();

  if (typeof followUp !== 'boolean' || (followUp && parentId != null)) {
    return res.status(400).json({ error: 'A follow-up must be a top-level reply' });
  }
  if (followUp && post.userId !== session.user.id) {
    return res.status(403).json({ error: 'Only the author can add a follow-up' });
  }

  let readingHtml = '';
  if (sharedReading !== undefined) {
    if (!followUp) return res.status(400).json({ error: 'Readings can only be attached to author follow-ups' });
    const parsed = sharedReadingSchema.safeParse(sharedReading);
    const rendered = parsed.success ? renderSharedReading(parsed.data) : null;
    if (!rendered) return res.status(400).json({ error: 'Invalid shared reading' });
    readingHtml = rendered;
  }

  let depth = 0;
  let parentAuthor: string | undefined;
  if (parentId != null) {
    if (!Number.isSafeInteger(parentId) || parentId < 1) {
      return res.status(400).json({ error: 'Invalid parent reply' });
    }
    const [parent] = await db.select({ depth: communityReplies.depth, userId: communityReplies.userId })
      .from(communityReplies)
      .where(and(eq(communityReplies.id, parentId), eq(communityReplies.postId, postId), sql`${communityReplies.id} in (${readableReplies(session.user.id, postId)})`))
      .limit(1);
    if (!parent || await isBlocked(session.user.id, parent.userId)) {
      return res.status(404).json({ error: 'Parent reply not found' });
    }
    parentAuthor = parent.userId;
    depth = Math.min((parent.depth ?? 0) + 1, MAX_DEPTH);
  }

  if (!validWriteToken(req.body.draftToken)) return res.status(400).json({error:'Invalid draft token.'});
  let invalidMedia = false;
  let alertRecipients: string[] = [];
  const {item, replay, conflict} = await communityWrite(session.user.id, req.body.draftToken, ['reply', postId, req.body], async tx => {
    const [allowed] = await tx.select({ canReply: replyPermission(session.user.id) }).from(communityPosts)
      .where(visiblePostForMember(postId, session.user.id)).limit(1).for('update');
    if (!allowed?.canReply) return null;
    const uploads = mediaIds.length ? await tx.select({ id: sparkMediaUploads.id, kind: sparkMediaUploads.kind }).from(sparkMediaUploads)
      .where(and(inArray(sparkMediaUploads.id, mediaIds), eq(sparkMediaUploads.userId, session.user.id),
        isNull(sparkMediaUploads.postId), isNull(sparkMediaUploads.replyId)))
      .orderBy(asc(sparkMediaUploads.id)).for('update') : [];
    if (uploads.length !== mediaIds.length || !fitsSparkMedia(uploads.map(upload => upload.kind))) {
      invalidMedia = true;
      return null;
    }
    const byId = new Map(uploads.map(upload => [upload.id, upload]));
    const [result] = await tx.insert(communityReplies).values({
      postId,
      userId: session.user.id,
      parentId: parentId ?? null,
      body: followUp ? `<p><strong>Author follow-up</strong></p>${replyBody}${readingHtml}` : replyBody,
      gifUrl,
      sparkMedia: mediaIds.length ? mediaIds.map((id, i) => descriptions[i] ? { ...byId.get(id)!, description: descriptions[i] } : byId.get(id)!) : null,
      suppressLinkPreview: suppressLinkPreview === true,
      depth,
    });
    if (mediaIds.length) await tx.update(sparkMediaUploads).set({ postId, replyId: result.insertId })
      .where(inArray(sparkMediaUploads.id, mediaIds));
    await tx.update(communityPosts).set({ replyCount: sql`COALESCE(reply_count, 0) + 1` })
      .where(eq(communityPosts.id, postId));
    const recipients = await notifyConversationReply({postId,replyId:result.insertId,actor:session.user.id,owner:post.userId,parent:parentAuthor}, tx);
    alertRecipients = recipients;
    if (!followUp) await notifyCommunityMentions({tx,html:replyBody,actorId:session.user.id,postId,replyId:result.insertId,alreadyNotified:recipients});
    await owlConversation(tx,{member:session.user.id,postId,replyId:result.insertId,depth,text:questionText,toOwl:parentAuthor===OWL_ID});
    return {id: result.insertId};
  });
  if (invalidMedia) return res.status(409).json({error:'An attachment is unavailable or exceeds the limits. Remove it and attach it again.'});
  if (!item && !conflict) return res.status(403).json({error:'Replies are restricted by the author.'});
  if (conflict || !item) return res.status(409).json({error:'This submission belongs to a different draft.'});
  const replyId = item.id;
  // Only dispatch after commit. Use recipients already checked for mutes, visibility and blocks.
  if (!replay) for (const recipient of alertRecipients) void sendAppleAlert(recipient, 'reply');
  if (followUp && !replay) {
    await notifyCommunityFollowUp(postId, replyId, session.user.id).catch(() => {
      console.error('community.follow-up-notifications.failed');
    });
  }

  const [reply] = await db.select(replyPreviewFields).from(communityReplies)
    .innerJoin(user, eq(user.id, communityReplies.userId)).where(eq(communityReplies.id, replyId)).limit(1);
  if(!replay){
    productCount(session.user.id,'reply_published','forum');
    if(post.audience==='public')reciprocal(parentAuthor??post.userId,session.user.id);
  }
  res.status(replay ? 200 : 201).json({ id: replyId, reply });
}
