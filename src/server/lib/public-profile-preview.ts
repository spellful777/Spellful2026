import type { Request, Response } from 'express';
import { eq, or, sql } from 'drizzle-orm';
import { db } from '@/server/db/client.js';
import { activeCardLooks } from '@/lib/card-look';
import { user } from '@/server/db/schema.js';
import { isBlocked } from './block-check.js';
import { cardText, postCardVersion } from './post-card.js';
import { profileAudience } from './profile-audience.js';
import { renderProfileCard } from './reading-card.js';
import { previewViewer } from './spark-share-meta.js';
import { profileLocator } from './starter-profile.js';

const brand = '/airo-assets/images/pages/og-image';

/**
 * What a link to a profile may show elsewhere: the name and username of a public profile.
 * Never add the bio or other details. Members write personal things there, and networks keep copies.
 */
export async function publicProfilePreview(raw: string, req?: Request) {
  const { username } = profileLocator(raw);
  const viewer = await previewViewer(req);
  if (!username || viewer === null) return null;
  const [profile] = await db.select({
    id: user.id, name: user.name, username: user.username, profileVisibility: user.profileVisibility,
    platformRole: user.platformRole, deletionRequestedAt: user.deletionRequestedAt,
  }).from(user).where(or(eq(user.usernameNormalized, username),
    sql`(username_normalized IS NULL AND LOWER(username) = ${username})`)).limit(1);
  if (!profile?.username?.trim() || profile.deletionRequestedAt || profile.platformRole === 'banned') return null;
  // Judge it as a signed-out visitor would see it, even when the owner opens the link.
  if (!(await profileAudience(profile, null, undefined))?.allowed) return null;
  if (viewer && viewer !== profile.id && await isBlocked(profile.id, viewer)) return null;
  const handle = '@' + profile.username;
  const name = Array.from(cardText(profile.name ?? '')).slice(0, 60).join('') || profile.username;
  return { name, username: profile.username, image: `/api/profile/${encodeURIComponent(profile.username)}/link-card.png?v=`
    + postCardVersion({ text: 'profile', name, handle }, activeCardLooks.profile) };
}

export async function profileLinkCard(req: Request<{ username: string }>, res: Response) {
  // Check access every time, so a profile made private stops being shown.
  res.setHeader('Cache-Control', 'private, no-store');
  try {
    const profile = await publicProfilePreview(req.params.username, req);
    if (!profile) return res.sendStatus(404);
    return res.type('png').send(await renderProfileCard(profile.name, profile.username));
  } catch (error) {
    console.error('profile.card.failed', error instanceof Error ? error.name : 'unknown');
    return res.redirect(302, brand);
  }
}
