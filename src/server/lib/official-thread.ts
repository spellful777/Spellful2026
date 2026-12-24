import { and, eq } from 'drizzle-orm';
import { db } from '@/server/db/client.js';
import { communityCategories as forums, communityPolls, communityPosts as posts, conversationSources as sources } from '@/server/db/schema.js';
import { ensureTeamUser, SPELLFUL_TEAM_ID } from '@/server/lib/welcome-message.js';

export async function officialThread(key: string, title: string, forum: string, body: string, poll?: { choices: string[]; closesAt: Date }) {
  await ensureTeamUser();
  return db.transaction(async tx => {
    // Concurrent first visits share this lock. A removed thread keeps its key.
    await tx.insert(sources).values({ key }).onDuplicateKeyUpdate({ set: { key } });
    const [source] = await tx.select().from(sources).where(eq(sources.key, key)).for('update');
    if (source.published) return source.postId;
    const [category] = await tx.select({ id: forums.id }).from(forums)
      .where(and(eq(forums.slug, forum), eq(forums.isActive, true), eq(forums.membersOnly, false))).limit(1);
    if (!category) return null;
    const [row] = await tx.insert(posts).values({ userId: SPELLFUL_TEAM_ID, categoryId: category.id,
      title, body, type: 'question', forumPost: true, audience: 'public' });
    if (poll) await tx.insert(communityPolls).values({ postId: row.insertId, question: title, ...poll });
    await tx.update(sources).set({ postId: row.insertId, published: true }).where(eq(sources.key, key));
    return row.insertId;
  });
}
