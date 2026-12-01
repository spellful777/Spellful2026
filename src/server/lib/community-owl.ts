import { and, eq, or, sql } from 'drizzle-orm';
import { db } from '@/server/db/client.js';
import { conversations, messages, messageRequests, covenConnections, communityBlocks, communityFaq, communityMutes, communityNotifications, communityPosts, communityReplies, owlInteractions, owlWelcomeSequence, user } from '@/server/db/schema.js';
import { OWL_HANDLE } from '@/lib/owl-identity';
import { mentionsOwl, OWL_ID } from '@/lib/spellful-owl';
import { sparkBodyHtml } from '@/lib/sparks';
import { readableReplies, visiblePostForMember } from './community-post-access.js';
import { replyPermission } from './conversation-settings.js';
import { notifyConversationReply } from './community-conversation-notification.js';
import { createHash } from 'node:crypto';
import { owlCommand } from './owl-personality.js';
import { owlWelcome, perchIntro } from './owl-welcomes.js';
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
  const [owl] = await tx.select({id:user.id}).from(user).where(and(eq(user.id,OWL_ID), eq(user.usernameNormalized,OWL_HANDLE),
    sql`not exists(select 1 from ${communityBlocks} where
      (${communityBlocks.blockerId}=${member} and ${communityBlocks.blockedId}=${OWL_ID}) or
      (${communityBlocks.blockerId}=${OWL_ID} and ${communityBlocks.blockedId}=${member}))`));
  if (!owl) return;

  const [visible] = await tx.select({canReply:replyPermission(OWL_ID)}).from(communityPosts)
    .where(and(visiblePostForMember(postId,OWL_ID), replyId ? sql`${replyId} in (${readableReplies(OWL_ID)})` : undefined));
  if (!visible?.canReply && !tagged && !first) return;
  // Unsolicited recommendations are rare, with an additional per-member cooldown.
  if (!tagged && !first) {
    if (!visible?.canReply || createHash('sha256').update(String(postId)).digest().readUInt32BE(0) % 10 !== 0) return;
    const [recent] = await tx.select({id:owlInteractions.id}).from(owlInteractions)
      .where(and(eq(owlInteractions.memberId,member),eq(owlInteractions.kind,'recommendation'),
        sql`${owlInteractions.createdAt} > now() - interval 7 day`)).limit(1);
    if (recent) return;
  }
  let answer: OwlAnswer | undefined;
  let kind = 'welcome';
  if (tagged || (learning && visible?.canReply)) {
    if (tagged && !wantsStaff.test(text)) {
      answer = owlCommand(text, member + ':' + postId + ':' + (replyId ?? 0));
      const faqs = await tx.select({id:communityFaq.id,question:communityFaq.question,answer:communityFaq.answer})
        .from(communityFaq).where(eq(communityFaq.isPublished,true));
      answer ??= faqAnswer(text,faqs);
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
    const [author]=await tx.select({name:user.name,handle:user.username}).from(user).where(eq(user.id,member));
    // Use a public-facing name or handle. Never derive a salutation from an email address.
    const familiar=author?.name?.trim().split(/\s+/)[0] ?? '';
    const name=/^[\p{L}][\p{L}’'-]{0,23}$/u.test(familiar) ? familiar : (author?.handle ? '@'+author.handle : '');
    for (let alternative=0;alternative<4;alternative++) {
      const candidate=owlWelcome(counter.issued,name,alternative);
      const key=createHash('sha256').update(candidate.opening.normalize('NFKC').toLowerCase()).digest('hex');
      const [claimed]=await tx.execute(sql`INSERT IGNORE INTO owl_used_intros (intro_hash) VALUES (${key})`);
      if (claimed.affectedRows===1) { greeting=candidate.body; break; }
    }
    // This separate family of intros maps each counter value to a distinct sentence.
    if (!greeting) greeting=perchIntro(counter.issued)+' '+owlWelcome(counter.issued).ending;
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
  // A welcome can appear inside its author's private audience without reading or
  // quoting that post. Honor the member's reply setting and keep support details private.
  if (greeting && privateAnswer) {
    const [thread]=await tx.select({canReply:replyPermission(OWL_ID)}).from(communityPosts)
      .where(and(eq(communityPosts.id,postId),eq(communityPosts.userId,member),eq(communityPosts.isHidden,false)));
    if (thread?.canReply) {
      await deliverThreadReply(tx,input,sparkBodyHtml(greeting));
      await tx.insert(owlInteractions).values({memberId:member,kind:'welcome',status:'done',postId,answer:greeting});
      if (!answer.text) return;
      greeting='';
    }
  }
  const message = [greeting,detail].filter(Boolean).join(' ');
  // Only retain someone's words when they addressed the bot or were talking in public.
  await tx.insert(owlInteractions).values({memberId:member,kind,status:kind==='handoff'?'open':'done',
    postId,replyId,question:tagged || (learning && visible?.canReply) ? text : null,answer:message,path:answer.path});

  if (privateAnswer) {
    const [muted] = await tx.select({id:communityMutes.postId}).from(communityMutes)
      .where(and(eq(communityMutes.userId,member),eq(communityMutes.postId,postId)));
    if (tagged || !muted) {
      const body = message + (answer.path ? '\nhttps://spellful.com' + answer.path : '');
      const delivered = await deliverOwlMail(tx, member, body);
      await tx.insert(communityNotifications).values({userId:member,type:'owl',actorId:OWL_ID,
        message: delivered ? `You have a new message from Hexley.\n/messages?conversation=${delivered.conversationId}&message=${delivered.messageId}` : message+(answer.path?'\n'+answer.path:'')});
    }
    return;
  }
  const body = sparkBodyHtml(message) + (answer.path ? ' <a href="'+answer.path+'">'+sparkBodyHtml(label)+'</a>' : '');
  await deliverThreadReply(tx,input,body);
}

async function deliverThreadReply(tx: OwlTransaction, input: Conversation, body:string) {
  const {member,postId,replyId}=input;
  const [reply] = await tx.insert(communityReplies).values({userId:OWL_ID,postId,body,parentId:replyId,
    depth:replyId ? (input.depth ?? 0)+1 : 0,suppressLinkPreview:true});
  await tx.update(communityPosts).set({replyCount:sql`coalesce(reply_count,0)+1`}).where(eq(communityPosts.id,postId));
  await notifyConversationReply({postId,replyId:reply.insertId,actor:OWL_ID,owner:member,parent:replyId?member:undefined},tx);
}

/** Bot-generated messages use the existing explicitly unencrypted system-message format. */
export async function deliverOwlMail(tx: OwlTransaction, member: string, body: string): Promise<{ conversationId: number; messageId: number } | null> {
  const [recipient] = await tx.select({id:user.id, permission:user.messagePermission}).from(user)
    .where(and(eq(user.id,member), sql`not exists (select 1 from ${communityBlocks} where
      (${communityBlocks.blockerId}=${member} and ${communityBlocks.blockedId}=${OWL_ID}) or
      (${communityBlocks.blockerId}=${OWL_ID} and ${communityBlocks.blockedId}=${member}))`)).for('update');
  if (!recipient || recipient.permission === 'nobody') return null;
  const [privacyResult] = await tx.execute(sql`SELECT who_can_message FROM messaging_privacy_settings WHERE user_id = ${member} LIMIT 1`);
  const privacy = (privacyResult as unknown as {who_can_message:string}[])[0]?.who_can_message ?? 'everyone';
  if (privacy === 'nobody') return null;
  const [connection] = await tx.select({id:covenConnections.id}).from(covenConnections).where(and(
    eq(covenConnections.status,'accepted'), or(
      and(eq(covenConnections.requesterId,member),eq(covenConnections.receiverId,OWL_ID)),
      and(eq(covenConnections.requesterId,OWL_ID),eq(covenConnections.receiverId,member))
    ))).limit(1);
  if (!connection && (privacy === 'connections' || recipient.permission === 'coven')) return null;
  const [p1,p2] = member < OWL_ID ? [member,OWL_ID] : [OWL_ID,member];
  const [existing] = await tx.select({id:conversations.id}).from(conversations).where(or(
    and(eq(conversations.participant1Id,p1),eq(conversations.participant2Id,p2)),
    and(eq(conversations.participant1Id,p2),eq(conversations.participant2Id,p1))
  )).orderBy(conversations.id).limit(1).for('update');
  let id = existing?.id;
  if (id === undefined) {
    const [created] = await tx.insert(conversations).values({participant1Id:p1,participant2Id:p2});
    id = created.insertId;
  }
  const [request] = await tx.select().from(messageRequests).where(eq(messageRequests.conversationId,id)).limit(1);
  if (request?.status === 'declined' || (request?.status === 'pending' && request.recipientId === OWL_ID)) return null;
  if (!request && !connection && privacy === 'requests') {
    const [previous] = await tx.select({id:messages.id}).from(messages).where(and(eq(messages.conversationId,id),eq(messages.status,'sent'))).limit(1);
    if (!previous) await tx.insert(messageRequests).values({conversationId:id,requesterId:OWL_ID,recipientId:member});
  }
  const [sent] = await tx.insert(messages).values({conversationId:id,senderId:OWL_ID,ciphertext:'',iv:'',status:'sent',systemMessage:body});
  await tx.execute(sql`UPDATE conversations c LEFT JOIN conversation_user_state s ON s.conversation_id=c.id AND s.user_id=${member} AND s.cleared_through_message_id < ${sent.insertId} SET c.updated_at=NOW(), s.is_hidden=0 WHERE c.id=${id}`);
  return { conversationId: id, messageId: sent.insertId };
}
