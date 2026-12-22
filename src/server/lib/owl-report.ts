import {safetyCount} from '@/server/lib/peer-metrics.js';
import type { Response } from 'express';
import { and, eq, sql } from 'drizzle-orm';
import { communityNotifications, communityPosts, communityReplies, communityReports, owlInteractions, user } from '@/server/db/schema.js';
import { readableReplies, visiblePostForMember } from './community-post-access.js';
import { OWL_ID } from '@/lib/spellful-owl';
import { communityWrite, validWriteToken } from './community-write.js';

interface Input { member: string; postId?: number; replyId?: number; profile?: string; reason?: string; details: string; token?: string }
export async function receiveOwlReport(res: Response, input: Input) {
  const {member,postId,replyId,profile,token} = input;
  if (!validWriteToken(token) || [postId,replyId].some(id => id != null && (!Number.isSafeInteger(id) || id < 1)))
    return res.status(400).json({error:'Choose a valid post or reply.'});
  let alreadyReported = false,created=false;
  const {item,conflict} = await communityWrite(member,token,['owl-report',postId,replyId,profile,input.reason,input.details],async tx => {
    // Serialize pending reports for the same member even across different submission methods.
    await tx.execute(sql`INSERT INTO owl_report_locks(member_id) VALUES (${member}) ON DUPLICATE KEY UPDATE member_id=VALUES(member_id)`);
    let targetPost = postId;
    if (replyId) {
      const [reply] = await tx.select({postId:communityReplies.postId}).from(communityReplies)
        .where(and(eq(communityReplies.id,replyId),sql`${replyId} in (${readableReplies(member)})`));
      if (!reply || (postId && reply.postId!==postId)) return null;
      targetPost=reply.postId;
    }
    if (targetPost) {
      const [post] = await tx.select({id:communityPosts.id}).from(communityPosts).where(visiblePostForMember(targetPost,member));
      if (!post) return null;
    }
    if (profile) {
      const [target] = await tx.select({id:user.id}).from(user).where(eq(user.id,profile));
      if (!target) return null;
    }
    let reportId: number | undefined;
    if (targetPost || profile) {
      const targetType = profile?'profile':replyId?'reply':'post';
      const targetId = profile?0:replyId ?? targetPost!;
      const [existing] = await tx.select({id:communityReports.id}).from(communityReports)
        .where(and(eq(communityReports.reporterId,member),eq(communityReports.targetType,targetType),
          eq(communityReports.targetId,targetId),profile?eq(communityReports.targetStringId,profile):undefined,
          eq(communityReports.status,'pending'))).limit(1).for('update');
      reportId=existing?.id;
      if (reportId) {
        const [prior] = await tx.select({id:owlInteractions.id}).from(owlInteractions).where(eq(owlInteractions.reportId,reportId)).for('update');
        if (prior) { alreadyReported = true; return prior; }
      } else {
        const [row] = await tx.insert(communityReports).values({reporterId:member,targetType,targetId,
          targetStringId:profile,reason:input.reason??'other',details:input.details.slice(0,500)});
        reportId=row.insertId;created=true;
      }
    }
    const message = reportId ? 'Your private report is in the moderation queue. Thank you for flagging it.'
      : 'Your message reached the Spellful team privately. To flag a specific post or reply, open its menu and choose Report.';
    const [row] = await tx.insert(owlInteractions).values({memberId:member,postId:targetPost,replyId,
      reportId,kind:'report',status:'open',question:input.details,answer:message});
    await tx.insert(communityNotifications).values({userId:member,actorId:OWL_ID,type:'owl',message});
    return {id:row.insertId};
  });
  if (conflict) return res.status(409).json({error:'This submission belongs to a different draft.'});
  if (!item) return res.status(404).json({error:'That item is unavailable.'});
  if (alreadyReported && input.reason) return res.status(409).json({error:'Already reported'});
  if(created)safetyCount('report_saved',profile?'profile':'forum');
  return res.status(201).json({ok:true,privateReport:true,caseId:item.id});
}
