/** Activity destinations are in-app routes. Never turn stored notification text
 * into an external, protocol-relative, or API navigation. */
export function safeActivityHref(value: unknown): string | null {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//') || /[\\\s\u0000-\u001f\u007f]/.test(value)) return null;
  try {
    const url = new URL(value, 'https://spellful.invalid');
    if (url.origin !== 'https://spellful.invalid' || /^\/api(?:\/|$)/i.test(url.pathname)) return null;
    return url.pathname + url.search + url.hash;
  } catch {
    return null;
  }
}

interface ActivityDestinationInput {
  type: string;
  href?: string | null;
  postId?: number | null;
  replyId?: number | null;
  actorUsername?: string | null;
  message?: string | null;
}

const positiveId = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value > 0;

function legacyResource(message: string | null | undefined) {
  const match = message?.match(/\n(\/[^\r\n]+)\s*$/);
  return match && safeActivityHref(match[1]);
}

export function activityDestination(notification: ActivityDestinationInput): string | null {
  if (notification.type === 'unavailable') return null;
  // An explicit null means the server could not verify a readable destination.
  if (notification.href !== undefined) return safeActivityHref(notification.href);
  // Compatibility with notifications loaded before the server update.
  if (positiveId(notification.postId)) {
    return `/community/post/${notification.postId}${positiveId(notification.replyId) ? `#reply-${notification.replyId}` : ''}`;
  }
  if (notification.type === 'follow' && notification.actorUsername) {
    return `/u/${encodeURIComponent(notification.actorUsername)}`;
  }
  if (notification.type === 'owl' || notification.type === 'owl_staff') return legacyResource(notification.message) || null;
  return null;
}

export function activityMessage(notification: ActivityDestinationInput): string | null {
  if (!notification.message) return null;
  if (notification.href === undefined && (notification.type === 'owl' || notification.type === 'owl_staff') && legacyResource(notification.message)) {
    return notification.message.replace(/\n\/[^\r\n]+\s*$/, '');
  }
  return notification.message;
}

export function activityDestinationLabel(href: string, replyId?: number | null): string {
  if (href.startsWith('/messages')) return 'Open message';
  if (href.startsWith('/community/post/')) return positiveId(replyId) || /#reply-\d+$/.test(href) ? 'View reply' : 'View post';
  if (href.startsWith('/u/')) return 'View profile';
  if (href.includes('tab=requests')) return 'View Coven requests';
  return 'View update';
}
