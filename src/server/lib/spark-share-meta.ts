import type { Request, Response } from 'express';
import { and, eq } from 'drizzle-orm';
import { parseFragment, type DefaultTreeAdapterTypes } from 'parse5';
import { COMMUNITY_DISCARDED_TAGS } from '@/lib/community-mentions';
import { projectTarot } from '@/lib/shared-reading';
import { isSparkMediaId, type SparkMedia } from '@/lib/spark-media';
import { parseSparkReading } from '@/lib/spark-reading';
import { db } from '@/server/db/client.js';
import { communityPosts, user } from '@/server/db/schema.js';
import { getAuthSession } from './auth-session.js';
import { postAudienceAllows } from './community-post-access.js';
import { cardText, postCardVersion, renderPostCard, type PostCard } from './post-card.js';

export async function sparkShareMeta(req: Request<{ id: string }>, res: Response) {
  const id = Number(req.params.id);
  res.setHeader('Cache-Control', 'no-store');
  if (!Number.isSafeInteger(id) || id < 1) return res.sendStatus(404);
  const [post] = await db.select({ reading: communityPosts.sparkReading }).from(communityPosts)
    .where(and(eq(communityPosts.id, id), eq(communityPosts.type, 'spark'), eq(communityPosts.isHidden, false),
      postAudienceAllows())).limit(1);
  const reading = parseSparkReading(post?.reading);
  if (!reading) return res.sendStatus(404);
  return res.json(reading.type === 'horoscope' ? reading : { type: reading.type });
}

// A viewer may narrow the public projection (e.g. a mutual block), never expand
// it. If credentials cannot be verified, leave the thread to the usual API.
export async function previewViewer(req?: Request) {
  if (!req?.headers?.authorization && !req?.headers?.cookie?.includes('better-auth')) return undefined;
  return (await getAuthSession(req))?.user?.id ?? null;
}

export function publicPostCondition(id: number, viewer?: string) {
  return and(eq(communityPosts.id, id), eq(communityPosts.isHidden, false), postAudienceAllows(),
    viewer ? postAudienceAllows(viewer) : undefined);
}

const brand = '/airo-assets/images/pages/og-image';
const excerpt = (value: string, limit = 180) =>
  Array.from(value.replace(/\s+/g, ' ').trim()).slice(0, limit).join('');

function bodyText(html: string): string {
  function text(node: DefaultTreeAdapterTypes.ChildNode): string {
    if ('value' in node && node.nodeName === '#text') return node.value;
    if (!('tagName' in node) || node.namespaceURI !== 'http://www.w3.org/1999/xhtml' ||
        COMMUNITY_DISCARDED_TAGS.has(node.tagName)) return '';
    return node.childNodes.map(text).join('') + (/^(br|p|div|li|h[1-6])$/.test(node.tagName) ? ' ' : '');
  }
  return excerpt(parseFragment(html).childNodes.map(text).join(''));
}

function attachmentUrl(raw: string | null) {
  if (!raw || raw.length > 2048 || /[\\\p{Cc}]/u.test(raw)) return;
  try {
    if (/^\/(?:assets|airo-assets|uploads)\//.test(raw)) {
      const path = new URL(raw, 'https://spellful.com');
      if (/^\/(?:assets|airo-assets|uploads)\//.test(path.pathname)) return path.pathname;
    }
    const url = new URL(raw);
    if (url.protocol === 'https:' && !url.username && !url.password) return url.href;
  } catch { /* Invalid legacy attachment. */ }
}

type PreviewSource = {
  id?: number;
  title: string;
  body: string;
  type: string;
  imageUrl: string | null;
  sparkReading?: unknown;
  sparkMedia?: SparkMedia[] | null;
  authorName: string | null;
  authorUsername: string | null;
};

// The post's own words, for a post without a picture of its own.
function cardForPost(post: PreviewSource): PostCard | null {
  const text = cardText(excerpt(post.title, 400));
  if (!/[\p{L}\p{N}]/u.test(text)) return null;
  return { text, name: excerpt(post.authorName ?? '', 60), handle: post.authorUsername ? '@' + post.authorUsername : '' };
}

function textCardUrl(post: PreviewSource) {
  const card = post.id ? cardForPost(post) : null;
  return card && `/api/community/posts/${post.id}/link-card.png?v=${postCardVersion(card)}`;
}

export function previewForPost(post: PreviewSource) {
  const reading = parseSparkReading(post.sparkReading);
  const tarot = reading?.type === 'tarot' ? projectTarot(reading)?.[0] : undefined;
  const names = {
    synastry: 'Natal compatibility chart', tarot: 'Tarot reading', natal: 'Astrology reading',
    horoscope: 'Daily horoscope', runes: 'Rune reading', numerology: 'Numerology reading',
    planet: 'Astrology reading', resource: 'Spellful resource',
  };
  const handle = post.authorUsername ? '@' + post.authorUsername : '';
  const name = excerpt(post.authorName ?? '', 60);
  const author = name && handle ? name + ' (' + handle + ')' : name || handle;
  const headline = post.type !== 'spark' && post.title ? excerpt(post.title, 90) : '';
  const subject = headline || tarot?.name || (reading && names[reading.type]);
  const title = author || subject || 'A post';
  const caption = post.type === 'spark' ? excerpt(post.title) : bodyText(post.body);
  const photo = post.sparkMedia?.find(item => item.kind === 'photo' && isSparkMediaId(item.id));
  const video = post.sparkMedia?.find(item => item.kind === 'video' && isSparkMediaId(item.id));
  return {
    title: title + ' on Spellful',
    description: excerpt([headline, caption].filter(Boolean).join(' — ')) || (reading?.type === 'horoscope' ? excerpt(reading.headline) : '')
      || excerpt(post.title) || subject || 'Open this conversation on Spellful.',
    image: photo ? '/api/community/spark-media/' + photo.id
      : video ? '/api/community/spark-media/' + video.id + '/poster'
      : attachmentUrl(post.imageUrl) || attachmentUrl(tarot?.image ?? null) || textCardUrl(post) || brand,
  };
}

async function publicPost(id: number, viewer?: string | null): Promise<PreviewSource | null> {
  if (!Number.isSafeInteger(id) || id < 1 || viewer === null) return null;
  const [post] = await db.select({
    title: communityPosts.title, body: communityPosts.body, type: communityPosts.type,
    sparkReading: communityPosts.sparkReading, sparkMedia: communityPosts.sparkMedia, imageUrl: communityPosts.imageUrl,
    authorName: user.name, authorUsername: user.username,
  }).from(communityPosts).leftJoin(user, eq(user.id, communityPosts.userId))
    .where(publicPostCondition(id, viewer)).limit(1);
  return post ? { ...post, id } : null;
}

export async function publicPostPreview(id: number, viewer?: string | null) {
  const post = await publicPost(id, viewer);
  return post && previewForPost(post);
}

export async function postLinkPreview(req: Request<{id: string}>, res: Response) {
  res.setHeader('Cache-Control', 'private, no-store');
  return res.json(await publicPostPreview(Number(req.params.id), await previewViewer(req)));
}

export async function postLinkImage(req: Request<{id: string}>, res: Response) {
  res.setHeader('Cache-Control', 'private, no-store');
  const card = await publicPostPreview(Number(req.params.id), await previewViewer(req));
  // Direct metadata may use an HTTPS image. This redirect stays on our site.
  return res.redirect(302, card?.image.startsWith('/') ? card.image : brand);
}

export async function postLinkCard(req: Request<{id: string}>, res: Response) {
  // Check access every time, so a hidden or deleted post stops being shown.
  res.setHeader('Cache-Control', 'private, no-store');
  const post = await publicPost(Number(req.params.id), await previewViewer(req));
  if (!post) return res.sendStatus(404);
  const card = cardForPost(post);
  const png = card && await renderPostCard(card).catch(error => {
    console.error('post.card.failed', error instanceof Error ? error.name : 'unknown');
    return null;
  });
  return png ? res.type('png').send(png) : res.redirect(302, brand);
}
