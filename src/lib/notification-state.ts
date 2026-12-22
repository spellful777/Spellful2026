import type { QueryClient } from '@tanstack/react-query';

export interface NotificationCounts {
  messages: number;
  requests: number;
  groups?: number;
  alertMessages?: number;
  alertRequests?: number;
  community: number;
  newPosts: number;
  total: number;
}

export const ZERO_NOTIFICATION_COUNTS: NotificationCounts = {
  messages: 0, requests: 0, community: 0, newPosts: 0, total: 0,
};

export const notificationCountsKey = (userId: string | undefined) => ['notification-counts', userId] as const;
export const notificationReplySummaryKey = (userId: string | undefined) => ['notification-reply-summary', userId] as const;

interface ReadNotificationsInput {
  ids?: number[];
  conversationPostId?: number | null;
  throughId?: number;
}

export function inboxTotal(counts: NotificationCounts): number {
  return counts.messages + counts.requests + (counts.groups ?? 0);
}

/** New feed posts have their own feed banner; they are not unread alerts. */
export function unreadNotificationTotal(counts: NotificationCounts): number {
  return inboxTotal(counts) + counts.community;
}

/** Update every notification surface only after the server confirms the save.
 * Cancelling older reads prevents an in-flight poll from restoring stale badges. */
export async function markCommunityNotificationsRead(
  client: QueryClient,
  userId: string,
  input: ReadNotificationsInput = {},
): Promise<number> {
  const response = await fetch('/api/community/notifications/read', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
    keepalive: true,
  });
  if (!response.ok) throw new Error('Notifications could not be marked as read.');
  const data = await response.json() as { ok?: boolean; unread?: number };
  if (data.ok !== true || !Number.isSafeInteger(data.unread) || data.unread! < 0) {
    throw new Error('The notification update could not be confirmed.');
  }

  const queryKey = notificationCountsKey(userId);
  const replyKey = notificationReplySummaryKey(userId);
  await Promise.all([
    client.cancelQueries({ queryKey, exact: true }),
    client.cancelQueries({ queryKey: replyKey, exact: true }),
  ]);
  const unread = data.unread!;
  client.setQueryData<NotificationCounts>(queryKey, previous => {
    const next = { ...(previous ?? ZERO_NOTIFICATION_COUNTS), community: unread };
    return { ...next, total: unreadNotificationTotal(next) + next.newPosts };
  });
  if (unread === 0) {
    client.setQueryData(replyKey, { unreadReplies: 0, latestReply: null });
  }
  // Background reconciliation includes any genuinely new activity after the save.
  void client.invalidateQueries({ queryKey, exact: true }).catch(() => undefined);
  void client.invalidateQueries({ queryKey: replyKey, exact: true }).catch(() => undefined);
  return unread;
}
