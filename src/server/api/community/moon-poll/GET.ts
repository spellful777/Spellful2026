import type { Request, Response } from 'express';
import { and, eq } from 'drizzle-orm';
import { db } from '@/server/db/client.js';
import { communityPolls, communityPollVotes, communityPosts } from '@/server/db/schema.js';
import { getAuthSession } from '@/server/lib/auth-session.js';
import { postAudienceAllows } from '@/server/lib/community-post-access.js';
import { officialThread } from '@/server/lib/official-thread.js';
import { moonPollChoices, moonPollTitle, openMoonPoll } from '@/lib/moon-poll.js';

export default async function moonPoll(req: Request, res: Response) {
  res.set('Cache-Control', 'private, no-store');
  const open = openMoonPoll(new Date());
  if (!open) return res.json({ poll: null });
  const viewer = (await getAuthSession(req))?.user?.id;
  const postId = await officialThread(open.source, moonPollTitle, 'witches-lounge', 'One tap is enough. Tell us more in a reply if you like.',
    { choices: moonPollChoices, closesAt: open.closesAt });
  if (!postId) return res.json({ poll: null });
  const [poll] = await db.select({ id: communityPolls.id, choices: communityPolls.choices }).from(communityPolls)
    .innerJoin(communityPosts, eq(communityPosts.id, communityPolls.postId))
    .where(and(eq(communityPosts.id, postId), eq(communityPosts.isHidden, false), postAudienceAllows(viewer))).limit(1);
  if (!poll) return res.json({ poll: null });
  const votes = await db.select({ choice: communityPollVotes.choiceIndex, member: communityPollVotes.userId })
    .from(communityPollVotes).where(eq(communityPollVotes.pollId, poll.id));
  return res.json({ poll: { postId, title: moonPollTitle, choices: poll.choices, total: votes.length,
    tallies: poll.choices.map((_, index) => votes.filter(vote => vote.choice === index).length),
    myVote: votes.find(vote => vote.member === viewer)?.choice ?? null } });
}
