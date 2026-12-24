import { and, eq, gt, isNull, or, sql } from 'drizzle-orm';
import { db } from '@/server/db/client.js';
import { conversations, conversationUserState, messages, messageRequests } from '@/server/db/schema.js';
import { voiceText } from './voice-text.js';
import { OWL_ID } from '@/lib/owl-identity';

interface ActivityTarget {
  id: number;
  type: string;
  postId: number | null;
  replyId: number | null;
  actorId: string | null;
  actorUsername: string | null;
  message: string;
  createdAt: Date | null;
}

export interface NotificationPresentationRow extends ActivityTarget {
  visible: number;
  reading: string | null;
  /** The reply this activity is about. Read only after the visibility check. */
  replyBody?: string | null;
  actors: number;
  unread: number;
  muted: number;
  actorName: string | null;
  actorImage: string | null;
}

interface Destination {
  href: string | null;
  destinationLabel?: string;
  message: string;
  unavailable?: boolean;
}

/** Older Hexley updates already store a resource URL on the final line. */
function resourceLink(message: string): { text: string; path: string | null } {
  const newline = message.lastIndexOf('\n');
  const candidate = message.slice(newline + 1).trim();
  if (newline < 0 || !/^\/(?!\/)/.test(candidate) || /[\\\s\p{Cc}]/u.test(candidate))
    return { text: message, path: null };
  try {
    const url = new URL(candidate, 'https://spellful.com');
    if (url.origin !== 'https://spellful.com' || url.pathname.startsWith('/api/'))
      return { text: message, path: null };
    return { text: message.slice(0, newline).trimEnd(), path: url.pathname + url.search + url.hash };
  } catch {
    return { text: message, path: null };
  }
}

function positiveId(value: string | null): number | null {
  if (!value || !/^[1-9]\d*$/.test(value)) return null;
  const number = Number(value);
  return Number.isSafeInteger(number) ? number : null;
}

function readableOwlMail(viewer: string) {
  return and(
    or(eq(conversations.participant1Id, viewer), eq(conversations.participant2Id, viewer)),
    eq(messages.senderId, OWL_ID),
    eq(messages.status, 'sent'),
    isNull(messages.deletedAt),
    sql`NOT EXISTS (SELECT 1 FROM message_user_hidden h WHERE h.user_id = ${viewer} AND h.message_id = ${messages.id})`,
    gt(messages.id, sql`coalesce(${conversationUserState.clearedThroughMessageId}, 0)`),
    sql`not exists(select 1 from ${messageRequests} where ${messageRequests.conversationId} = ${conversations.id}
      and ${messageRequests.status} = 'declined')`,
  );
}

function owlMail(viewer: string) {
  return db.select({ id: messages.id, conversationId: messages.conversationId }).from(messages)
    .innerJoin(conversations, eq(conversations.id, messages.conversationId))
    .leftJoin(conversationUserState, and(eq(conversationUserState.conversationId, conversations.id), eq(conversationUserState.userId, viewer)));
}

function messageDestination(message: string, conversationId: number, messageId: number): Destination {
  return { message, href: `/messages?conversation=${conversationId}&message=${messageId}`, destinationLabel: 'View message' };
}

/** Resolve only real, readable destinations. Do not guess an Inbox for a support update. */
export async function communityNotificationDestination(viewer: string, row: ActivityTarget): Promise<Destination> {
  const details: Destination = { message: row.message, href: `/community/notifications/${row.id}`, destinationLabel: 'View update' };
  if (row.postId) return {
    message: row.message,
    href: `/community/post/${row.postId}${row.replyId ? `#reply-${row.replyId}` : ''}`,
    destinationLabel: row.replyId ? 'View reply' : 'View post',
  };

  if (row.type === 'mod_notice' && !/application/i.test(row.message)) return details;
  if (row.type === 'mod_notice') return { message: row.message, href: '/account/applications', destinationLabel: 'View application' };
  if (row.type === 'follow' && row.actorUsername) return {
    message: row.message, href: '/u/' + encodeURIComponent(row.actorUsername), destinationLabel: 'View profile',
  };
  if (row.type === 'coven_request') return {
    message: row.message, href: '/community?view=coven&tab=requests', destinationLabel: 'View Coven request',
  };

  if (row.type !== 'owl' || row.actorId !== OWL_ID) return details;
  const resource = resourceLink(row.message);
  if (resource.path) {
    const url = new URL(resource.path, 'https://spellful.com');
    if (url.pathname === '/messages' && (url.searchParams.has('conversation') || url.searchParams.has('message'))) {
      const conversationId = positiveId(url.searchParams.get('conversation'));
      const messageId = positiveId(url.searchParams.get('message'));
      if (!conversationId || !messageId) return { message: resource.text, href: null, unavailable: true };
      const [mail] = await owlMail(viewer).where(and(readableOwlMail(viewer), eq(messages.id, messageId), eq(conversations.id, conversationId))).limit(1);
      return mail ? messageDestination(resource.text, mail.conversationId, mail.id) : { message: resource.text, href: null, unavailable: true };
    }
    return { message: resource.text, href: resource.path, destinationLabel: 'Open resource' };
  }

  // Before target IDs were saved, the delivery transaction wrote both records
  // with the same timestamp. Recover only a unique match, never someone's
  // newest unrelated message. The old notification-only answers have no mail.
  if (row.createdAt) {
    const isDeliveryNotice = row.message === 'You have a new message from Hexley. Open your Inbox.';
    const matches = await owlMail(viewer).where(and(readableOwlMail(viewer), eq(messages.createdAt, row.createdAt),
      isDeliveryNotice ? sql`${messages.systemMessage} is not null` : eq(messages.systemMessage, row.message),
    )).limit(2);
    if (matches.length === 1) return messageDestination(row.message, matches[0].conversationId, matches[0].id);
  }
  return details;
}

/** Shared by the feed and the read-only detail endpoint, with access checked first. */
export async function presentCommunityNotification(viewer: string, record: NotificationPresentationRow) {
  const { visible, reading, actors, unread, replyBody, ...row } = record;
  const base = { id: row.id, isRead: !Number(unread), createdAt: row.createdAt };
  const unavailable = { ...base, type: 'unavailable', postId: null, replyId: null, actorName: null,
    actorUsername: null, actorImage: null, message: 'This activity is unavailable.', href: null };
  if (!Number(visible)) return unavailable;
  const grouped = row.type.startsWith('conversation_') && row.type.endsWith('_like');
  const who = row.actorName || 'A member';
  const other = Number(actors) - 1;
  const message = grouped ? who + (other ? ' and ' + other + (other === 1 ? ' other' : ' others') : '') + ' liked your ' + (row.replyId ? 'comment.' : 'post.')
    : row.type === 'direct_reply' ? who + ' replied to your comment.'
    : row.type === 'reply' ? who + ' replied to your ' + (reading === 'tarot' ? 'tarot reading.' : reading === 'natal' ? 'astrology reading.' : 'post.') : row.message;
  const destination = await communityNotificationDestination(viewer, { ...row, message });
  if (destination.unavailable) return unavailable;
  const { actorId, ...publicRow } = row;
  const preview = ['reply', 'direct_reply', 'mention', 'follow_up', 'conversation'].includes(row.type) && replyBody ? voiceText(replyBody) : '';
  return { ...publicRow, ...base, preview: preview || null, muted: !!Number(row.muted), ...destination, type: grouped ? 'like' : row.type };
}
