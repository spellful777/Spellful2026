import type { Request, Response } from 'express';
import { eq } from 'drizzle-orm';
import { db } from '@/server/db/client.js';
import { communityPosts, communityReplies, tarotReadings, user } from '@/server/db/schema.js';
import { getAuthSession } from '@/server/lib/auth-session.js';
import { STARTER_AVATAR, findDefaultAvatar } from '@/lib/default-avatars.js';

/** GET /api/account/member-tour: which welcome steps this member has already done. */
export default async function memberWelcomeSteps(req: Request, res: Response) {
  const viewer = (await getAuthSession(req))?.user.id;
  if (!viewer) return res.sendStatus(401);
  const [[post], [reply], [reading], [member]] = await Promise.all([
    db.select({ id: communityPosts.id }).from(communityPosts).where(eq(communityPosts.userId, viewer)).limit(1),
    db.select({ id: communityReplies.id }).from(communityReplies).where(eq(communityReplies.userId, viewer)).limit(1),
    db.select({ id: tarotReadings.id }).from(tarotReadings).where(eq(tarotReadings.userId, viewer)).limit(1),
    db.select({ image: user.image, preset: user.avatarPreset }).from(user).where(eq(user.id, viewer)).limit(1),
  ]);
  const starter = (value?: string | null) => !value || findDefaultAvatar(value)?.key === STARTER_AVATAR.key;
  return res.set('Cache-Control', 'private, no-store')
    .json({ hello: !!(post || reply), card: !!reading, picture: !!member && !(starter(member.image) && starter(member.preset)) });
}
