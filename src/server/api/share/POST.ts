/**
 * POST /api/share
 * Share a public content item into a conversation as a content reference/deep link.
 * Only public content types are shareable — never private Grimoire entries.
 *
 * Body: {
 *   conversationId: number,
 *   contentType: 'spell' | 'herb' | 'tarot' | 'moon' | 'post' | 'profile',
 *   contentId: string,
 *   contentTitle: string,
 *   contentUrl: string,
 * }
 */
import type { Request, Response } from 'express';
import { getAuthSession } from '@/server/lib/auth-session.js';
import { deliverDm } from '@/server/lib/dm-delivery.js';
const ALLOWED_CONTENT_TYPES = ['spell', 'herb', 'tarot', 'moon', 'post', 'profile'] as const;
type ContentType = (typeof ALLOWED_CONTENT_TYPES)[number];

export default async function handler(req: Request, res: Response) {
  const session = await getAuthSession(req);
  if (!session?.user?.id) return res.status(401).json({ error: 'Unauthorized' });
  const myId = session.user.id;

  const { conversationId, contentType, contentId, contentTitle, contentUrl } = req.body as {
    conversationId?: number;
    contentType?: string;
    contentId?: string;
    contentTitle?: string;
    contentUrl?: string;
  };

  if (!conversationId || !Number.isSafeInteger(conversationId) || conversationId < 1 || !contentType || typeof contentId !== 'string' || !contentId || typeof contentTitle !== 'string' || !contentTitle || typeof contentUrl !== 'string' || !contentUrl) {
    return res.status(400).json({ error: 'conversationId, contentType, contentId, contentTitle, contentUrl required' });
  }

  if (!ALLOWED_CONTENT_TYPES.includes(contentType as ContentType)) {
    return res.status(400).json({ error: `contentType must be one of: ${ALLOWED_CONTENT_TYPES.join(', ')}` });
  }

  // Validate URL is relative (site-internal) — never allow external URLs to be shared as system messages
  if (!/^\/(?![/\\])/.test(contentUrl) || contentUrl.length > 2048 || contentId.length > 255) {
    return res.status(400).json({ error: 'contentUrl must be a relative path' });
  }

  // Build a system message that renders as a content card
  const shareBody = JSON.stringify({
    type: 'share',
    contentType,
    contentId,
    contentTitle: contentTitle.slice(0, 200),
    contentUrl,
  });

  const result = await deliverDm(myId, conversationId, { card: shareBody });
  if ('error' in result) return res.status(result.status).json({ error: result.error });
  res.status(201).json({ ok: true, ...result });
}
