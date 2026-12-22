
export const SPARK_COMMENT_LIMIT = 280;

export function sparkReplyPath(postId: number, replyId: number) {
  return `/community/post/${postId}#reply-${replyId}`;
}

export function isGifAttachment(value: unknown): boolean {
  if (typeof value !== 'string') return false;
  try {
    const url = new URL(value, 'https://spellful.com');
    return /\.gif$/i.test(url.pathname) || /(^|\.)(giphy\.com|tenor\.com)$/i.test(url.hostname);
  } catch {
    return false;
  }
}
