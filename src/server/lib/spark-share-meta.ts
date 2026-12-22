import { postAudienceAllows } from './community-post-access.js';
import type { Request, Response } from 'express';
import { and, eq } from 'drizzle-orm';
import { db } from '@/server/db/client.js';
import { communityPosts } from '@/server/db/schema.js';
import { parseSparkReading } from '@/lib/spark-reading';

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

// This projection is always anonymous, even when a signed-in member requests it.
export async function publicPostPreview(id:number) {
  if (!Number.isSafeInteger(id) || id < 1) return null;
  const [post] = await db.select({title:communityPosts.title,reading:communityPosts.sparkReading,media:communityPosts.sparkMedia})
    .from(communityPosts).where(and(eq(communityPosts.id,id),eq(communityPosts.isHidden,false),postAudienceAllows())).limit(1);
  if (!post) return null;
  const reading = parseSparkReading(post.reading);
  const names:Record<string,string>={synastry:'Natal compatibility chart',tarot:'Tarot reading',natal:'Astrology reading',horoscope:'Daily horoscope',runes:'Rune reading',numerology:'Numerology reading',astrology:'Astrology reading',planet:'Astrology reading',resource:'Spellful resource'};
  const text=Array.from((post.title || '').replace(/\s+/g,' ').trim()).slice(0,180).join('');
  const tarot=reading?.type==='tarot' ? projectTarot(reading)?.[0] : undefined;
  const photo=post.media?.find(item=>item.kind==='photo' && isSparkMediaId(item.id));
  const brand='/airo-assets/images/pages/og-image';
  const approvedArt=tarot?.image && /^\/(?!\/)/.test(tarot.image) ? tarot.image : undefined;
  return {
    title:reading ? (tarot?.name || names[reading.type] || 'Reading')+' on Spellful' : 'A post on Spellful',
    description:text || (reading?.type==='horoscope' ? Array.from(reading.headline).slice(0,180).join('') : 'Open this conversation on Spellful.'),
    image: photo ? '/api/community/spark-media/'+photo.id : approvedArt || brand,
  };
}

import { projectTarot } from '@/lib/shared-reading';
import { isSparkMediaId } from '@/lib/spark-media';
export async function postLinkPreview(req:Request<{id:string}>,res:Response) {
  res.setHeader('Cache-Control','private, no-store');
  return res.json(await publicPostPreview(Number(req.params.id)));
}

export async function postLinkImage(req:Request<{id:string}>,res:Response) {
  res.setHeader('Cache-Control','private, no-store');
  const card=await publicPostPreview(Number(req.params.id));
  return res.redirect(302,card?.image || '/airo-assets/images/pages/og-image');
}
