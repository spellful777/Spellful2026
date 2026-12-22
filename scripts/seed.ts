// Populate a local development database with isolated sample content. No sample
// account has a usable password, an admin role, or a production member identity.
import { randomUUID } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { db, closeConnection } from '../src/server/db/client';
import { getDatabaseCredentials } from '../src/server/db/config';
import {
  communityCategories, communityPosts, communityReplies, grimoireEntries,
  moonRituals, tarotReadings, timelineEntries, user,
} from '../src/server/db/schema';

const accounts = [
  { name: 'Admin Fixture', email: 'admin@spellful.test' },
  { name: 'Sage', email: 'sage@spellful.test' },
  { name: 'Raven', email: 'raven@spellful.test' },
  { name: 'Ember', email: 'ember@spellful.test' },
];
const categories = [
  { slug: 'general', name: 'General' }, { slug: 'tarot', name: 'Tarot' },
  { slug: 'spells', name: 'Spells' }, { slug: 'moon', name: 'Moon' },
  { slug: 'herbs', name: 'Herbs' }, { slug: 'crystals', name: 'Crystals' },
  { slug: 'astrology', name: 'Astrology' }, { slug: 'shadow-work', name: 'Shadow Work' },
];
type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

async function seedGrimoireEntries(tx: Tx, userId: string) {
  const title = 'A quiet evening';
  const existing = await tx.select({ id: grimoireEntries.id }).from(grimoireEntries)
    .where(and(eq(grimoireEntries.userId, userId), eq(grimoireEntries.title, title))).limit(1);
  if (existing.length > 0) return;
  await tx.insert(grimoireEntries).values({ userId, type: 'journal', title, content: 'I made time to reflect.' });
}

async function seedTimelineEntries(tx: Tx, userId: string) {
  const title = 'Started a grimoire';
  const existing = await tx.select({ id: timelineEntries.id }).from(timelineEntries)
    .where(and(eq(timelineEntries.userId, userId), eq(timelineEntries.title, title))).limit(1);
  if (existing.length > 0) return;
  await tx.insert(timelineEntries).values({ userId, type: 'milestone', title, content: 'First entry in the practice journal.', eventDate: '2026-01-01' });
}

async function seedTarotReadings(tx: Tx, userId: string) {
  const spreadName = 'Daily card';
  const existing = await tx.select({ id: tarotReadings.id }).from(tarotReadings)
    .where(and(eq(tarotReadings.userId, userId), eq(tarotReadings.spreadName, spreadName))).limit(1);
  if (existing.length > 0) return;
  await tx.insert(tarotReadings).values({ userId, spreadType: 'one-card', spreadName, cards: [{ cardId: 0, position: 'Today', reversed: false }] });
}

async function seedMoonRituals(tx: Tx, userId: string) {
  const ritualName = 'New moon reflection';
  const existing = await tx.select({ id: moonRituals.id }).from(moonRituals)
    .where(and(eq(moonRituals.userId, userId), eq(moonRituals.ritualName, ritualName))).limit(1);
  if (existing.length > 0) return;
  await tx.insert(moonRituals).values({ userId, ritualName, moonPhase: 'New Moon', intention: 'Reflection', herbs: [], crystals: [],
    affirmations: [], journalPrompts: ['What would you like to begin?'], steps: ['Write down an intention.'] });
}

async function seedReplies(tx: Tx, postId: number, userId: string) {
  const body = 'Glad to be here.';
  const existing = await tx.select({ id: communityReplies.id }).from(communityReplies)
    .where(and(eq(communityReplies.postId, postId), eq(communityReplies.userId, userId), eq(communityReplies.body, body))).limit(1);
  if (existing.length > 0) return;
  await tx.insert(communityReplies).values({ userId, postId, body });
}

async function main() {
  const config = getDatabaseCredentials();
  if (process.env.NODE_ENV === 'production' || !['localhost', '127.0.0.1', '::1'].includes(config.host)
    || !/(?:_test|_dev)$/.test(config.database)) throw new Error('Choose a local database ending in _test or _dev.');
  await db.transaction(async tx => {
    const ids = [];
    for (const account of accounts) {
      await tx.insert(user).values({ id: randomUUID(), ...account, emailVerified: true })
        .onDuplicateKeyUpdate({ set: { email: account.email } });
      const [member] = await tx.select({ id: user.id }).from(user).where(eq(user.email, account.email)).for('update');
      ids.push(member.id);
    }
    for (const category of categories) {
      await tx.insert(communityCategories).values({
        ...category, description: category.name + ' discussions', icon: 'stars',
      }).onDuplicateKeyUpdate({ set: { slug: category.slug } });
    }
    const [general] = await tx.select({ id: communityCategories.id }).from(communityCategories).where(eq(communityCategories.slug, 'general'));
    const title = 'Welcome to the Spellful Community';
    const [previous] = await tx.select({ id: communityPosts.id }).from(communityPosts)
      .where(and(eq(communityPosts.userId, ids[0]), eq(communityPosts.categoryId, general.id), eq(communityPosts.title, title))).limit(1);
    const post = previous ?? (await tx.insert(communityPosts).values({ categoryId: general.id, userId: ids[0], title,
      body: 'Introduce yourself and share an interest.', isPinned: true }).$returningId())[0];
    await seedReplies(tx, post.id, ids[1]);
    await seedGrimoireEntries(tx, ids[1]);
    await seedTimelineEntries(tx, ids[1]);
    await seedTarotReadings(tx, ids[1]);
    await seedMoonRituals(tx, ids[1]);
  });
}

main().catch(error => { console.error(error.message); process.exitCode = 1; }).finally(closeConnection);
