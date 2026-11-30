import { and, eq, sql } from 'drizzle-orm';
import { db } from '@/server/db/client.js';
import { communityBlocks, communityFaq, communityMutes, communityNotifications, communityPosts, communityReplies, owlInteractions, owlWelcomeSequence, user } from '@/server/db/schema.js';
import { mentionsOwl, OWL_ID } from '@/lib/spellful-owl';
import { sparkBodyHtml } from '@/lib/sparks';
import { readableReplies, visiblePostForMember } from './community-post-access.js';
import { replyPermission } from './conversation-settings.js';
import { notifyConversationReply } from './community-conversation-notification.js';
import { owlWelcome } from './owl-welcomes.js';
import { faqAnswer, guideAnswer, learningIntent, needsStaff, wantsStaff, type OwlAnswer } from './owl-guide.js';

export type OwlTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
interface Conversation { member: string; postId: number; text: string; replyId?: number; depth?: number; first?: boolean; toOwl?: boolean }

export async function claimFirstPost(tx: OwlTransaction, member: string) {
  const [result] = await tx.execute(sql`INSERT IGNORE INTO owl_welcomes(member_id) VALUES (${member})`);
  return result.affectedRows === 1;
}

export async function owlConversation(tx: OwlTransaction, input: Conversation) {
  const { member, postId, replyId, text, first } = input;
  const tagged = mentionsOwl(text) || input.toOwl;
  const learning = !replyId && learningIntent.test(text) && !/\b(?:don’t|don't|do not|never) want to learn\b/i.test(text);
  if (member === OWL_ID || (!first && !tagged && !learning)) return;
  const [owl] = await tx.select({id:user.id}).from(user).where(and(eq(user.id,OWL_ID), eq(user.usernameNormalized,'spellful'),
    sql`not exists(select 1 from ${communityBlocks} where
      (${communityBlocks.blockerId}=${member} and ${communityBlocks.blockedId}=${OWL_ID}) or
      (${communityBlocks.blockerId}=${OWL_ID} and ${communityBlocks.blockedId}=${member}))`));
  if (!owl) return;

  const [visible] = await tx.select({canReply:replyPermission(OWL_ID)}).from(communityPosts)
    .where(and(visiblePostForMember(postId,OWL_ID), replyId ? sql`${replyId} in (${readableReplies(OWL_ID)})` : undefined));
  if (!visible?.canReply && !tagged && !first) return;
  let answer: OwlAnswer | undefined;
  let kind = 'welcome';
  if (tagged || (learning && visible?.canReply)) {
    if (tagged && !wantsStaff.test(text)) {
      const faqs = await tx.select({id:communityFaq.id,question:communityFaq.question,answer:communityFaq.answer})
        .from(communityFaq).where(eq(communityFaq.isPublished,true));
      answer = faqAnswer(text,faqs);
    }
    if (!answer && !(tagged && wantsStaff.test(text))) answer = guideAnswer(text);
    if (answer) kind = tagged ? 'answer' : 'recommendation';
    else if (tagged) { kind = 'handoff'; answer = {text:needsStaff}; }
  }
  if (!answer && !first) return;
  if (!tagged && !first && answer?.path) {
    const [recent] = await tx.select({id:owlInteractions.id}).from(owlInteractions)
      .where(and(eq(owlInteractions.memberId,member),eq(owlInteractions.path,answer.path),
        sql`${owlInteractions.createdAt} > now() - interval 1 day`)).limit(1);
    if (recent) return;
  }
  let greeting = '';
  if (first) {
    // The singleton is locked until this post and its welcome commit. Rollbacks
    // give the slot back, and member deletion never rewinds the catalog.
    await tx.execute(sql`INSERT INTO owl_welcome_sequence (id, issued) VALUES (1,1)
      ON DUPLICATE KEY UPDATE issued=issued+1`);
    const [counter] = await tx.select({issued:owlWelcomeSequence.issued}).from(owlWelcomeSequence)
      .where(eq(owlWelcomeSequence.id,1)).for('update');
    greeting = owlWelcome(counter.issued);
  }
  answer ??= {text:''};
  const privateAnswer = !visible?.canReply || kind === 'handoff' || (input.depth ?? 0) >= 4;
  const label = (answer.label?.length ?? 0) > 48 ? 'Read more' : answer.label ?? 'Read more';
  let detail = answer.text;
  if (!privateAnswer && answer.path) {
    // Preserve the entire assigned greeting even when a long FAQ follows it.
    const room = 278 - Array.from(greeting).length - Array.from(label).length;
    const characters = Array.from(detail);
    if (characters.length > room) detail = room < 24 ? '' : characters.slice(0,room-1).join('').replace(/\s+\S*$/, '') + '…';
  }
  const message = [greeting,detail].filter(Boolean).join(' ');
  // Only retain someone's words when they addressed the bot or were talking in public.
  await tx.insert(owlInteractions).values({memberId:member,kind,status:kind==='handoff'?'open':'done',
    postId,replyId,question:tagged || (learning && visible?.canReply) ? text : null,answer:message,path:answer.path});

  if (privateAnswer) {
    const [muted] = await tx.select({id:communityMutes.postId}).from(communityMutes)
      .where(and(eq(communityMutes.userId,member),eq(communityMutes.postId,postId)));
    if (tagged || !muted) await tx.insert(communityNotifications).values({userId:member,type:'owl',actorId:OWL_ID,
      message:message+(answer.path?'\n'+answer.path:'')});
    return;
  }
  const body = sparkBodyHtml(message) + (answer.path ? ' <a href="'+answer.path+'">'+sparkBodyHtml(label)+'</a>' : '');
  const [reply] = await tx.insert(communityReplies).values({userId:OWL_ID,postId,body,parentId:replyId,
    depth:replyId ? (input.depth ?? 0)+1 : 0,suppressLinkPreview:true});
  await tx.update(communityPosts).set({replyCount:sql`coalesce(reply_count,0)+1`}).where(eq(communityPosts.id,postId));
  await notifyConversationReply({postId,replyId:reply.insertId,actor:OWL_ID,owner:member,parent:replyId?member:undefined},tx);
}
