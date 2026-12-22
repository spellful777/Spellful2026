// Populate a disposable development database with verified members and sample activity.
import { createHash, randomBytes } from 'node:crypto';
import { hashPassword } from 'better-auth/crypto';
import { and, eq, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/mysql2';
import mysql, { type RowDataPacket } from 'mysql2/promise';
import { getDatabaseCredentials } from '../src/server/db/config';
import {
  account, communityCategories, communityPosts, communityReplies, grimoireEntries,
  moonRituals, tarotReadings, timelineEntries, user,
} from '../src/server/db/schema';

const categories = [
  { slug: 'general', name: 'General', icon: 'sparkles' },
  { slug: 'tarot', name: 'Tarot', icon: 'moon' },
  { slug: 'spells', name: 'Spellcraft', icon: 'wand' },
  { slug: 'moon', name: 'Moon', icon: 'moon' },
  { slug: 'herbs', name: 'Herbs', icon: 'leaf' },
  { slug: 'crystals', name: 'Crystals', icon: 'gem' },
  { slug: 'astrology', name: 'Astrology', icon: 'star' },
  { slug: 'shadow-work', name: 'Shadow Work', icon: 'book' },
];
const members = [
  { email: 'admin@spellful.test', name: 'Admin', role: 'admin' },
  { email: 'sage@spellful.test', name: 'Sage', role: 'member' },
  { email: 'raven@spellful.test', name: 'Raven', role: 'member' },
  { email: 'ember@spellful.test', name: 'Ember', role: 'member' },
];

const config = getDatabaseCredentials();
if (!['localhost', '127.0.0.1', '::1'].includes(config.host) ||
    !/^(qa_spellful_[a-z0-9_]+|spellful_(test|dev))$/.test(config.database)) {
  throw new Error('Use a disposable Spellful development database on loopback for fixtures.');
}

const connection = await mysql.createConnection(config);
const db = drizzle(connection);
type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
const fixtureId = (email: string) => createHash('sha256').update('spellful-fixture/' + email).digest('hex').slice(0, 32);

async function seedMember(tx: Transaction, member: typeof members[number], password: string) {
  const { email, name, role } = member;
  const id = fixtureId(email);
  const existing = await tx.select({ id: user.id }).from(user).where(eq(user.email, email)).limit(1);
  if (existing.length > 0) {
    if (existing[0].id !== id) throw new Error('A fixture email already belongs to another member');
    return;
  }
  await tx.insert(user).values({
    id, email, name, username: name, usernameNormalized: name.toLowerCase(),
    emailVerified: true, profileVisibility: role === 'admin' ? 'public' : 'private', platformRole: role, isAdmin: role === 'admin',
  });
  await tx.insert(account).values({ id, userId: id, accountId: id, providerId: 'credential', password: await hashPassword(password) });
}

async function seedGrimoireEntries(tx: Transaction, userId: string) {
  const title = 'Observing the moon';
  const existing = await tx.select({ id: grimoireEntries.id }).from(grimoireEntries)
    .where(and(eq(grimoireEntries.userId, userId), eq(grimoireEntries.title, title))).limit(1);
  if (existing.length > 0) return;
  await tx.insert(grimoireEntries).values({ userId, type: 'journal', title, content: 'I sketched the crescent above the trees.' });
}

async function seedTimelineEntries(tx: Transaction, userId: string) {
  const title = 'First reading';
  const existing = await tx.select({ id: timelineEntries.id }).from(timelineEntries)
    .where(and(eq(timelineEntries.userId, userId), eq(timelineEntries.title, title))).limit(1);
  if (existing.length > 0) return;
  await tx.insert(timelineEntries).values({ userId, type: 'milestone', title, content: 'Tried a one-card spread.', eventDate: '2026-01-01', isPrivate: true });
}

async function seedTarotReadings(tx: Transaction, userId: string) {
  const spreadName = 'Daily reflection';
  const existing = await tx.select({ id: tarotReadings.id }).from(tarotReadings)
    .where(and(eq(tarotReadings.userId, userId), eq(tarotReadings.spreadName, spreadName))).limit(1);
  if (existing.length > 0) return;
  await tx.insert(tarotReadings).values({ userId, spreadType: 'one-card', spreadName, cards: [{ position: 'Advice', cardId: 9, reversed: false }] });
}

async function seedMoonRituals(tx: Transaction, userId: string) {
  const ritualName = 'New moon journal';
  const existing = await tx.select({ id: moonRituals.id }).from(moonRituals)
    .where(and(eq(moonRituals.userId, userId), eq(moonRituals.ritualName, ritualName))).limit(1);
  if (existing.length > 0) return;
  await tx.insert(moonRituals).values({
    userId, ritualName, moonPhase: 'New Moon', intention: 'Reflection', herbs: [], crystals: [],
    affirmations: [], journalPrompts: ['What would you like to begin?'], steps: ['Write down one intention.'],
  });
}

async function seedReplies(tx: Transaction, postId: number, userId: string) {
  const body = 'I am learning how to read a one-card spread.';
  const existing = await tx.select({ id: communityReplies.id }).from(communityReplies)
    .where(and(eq(communityReplies.postId, postId), eq(communityReplies.userId, userId), eq(communityReplies.body, body))).limit(1);
  if (existing.length > 0) return;
  await tx.insert(communityReplies).values({ postId, userId, body });
  await tx.update(communityPosts).set({ replyCount: sql`COALESCE(${communityPosts.replyCount}, 0) + 1` }).where(eq(communityPosts.id, postId));
}

try {
  const [locks] = await connection.execute<RowDataPacket[]>('SELECT GET_LOCK(?, 15) AS acquired', ['seed:' + fixtureId(config.database)]);
  if (Number(locks[0].acquired) !== 1) throw new Error('Another fixture run is in progress');
  const password = process.env.SPELLFUL_SEED_PASSWORD || randomBytes(32).toString('hex');
  if (password.length < 12) throw new Error('Use at least 12 characters for the local fixture password');
  await db.transaction(async tx => {
    for (const member of members) await seedMember(tx, member, password);
    for (const [sortOrder, category] of categories.entries()) {
      const [existing] = await tx.select({ id: communityCategories.id }).from(communityCategories)
        .where(eq(communityCategories.slug, category.slug)).limit(1);
      if (!existing) await tx.insert(communityCategories).values({ ...category, description: category.name + ' discussions', sortOrder });
    }
    const author = fixtureId(members[0].email);
    const reader = fixtureId(members[1].email);
    await seedGrimoireEntries(tx, reader);
    await seedTimelineEntries(tx, reader);
    await seedTarotReadings(tx, reader);
    await seedMoonRituals(tx, reader);
    const title = 'Welcome to the Spellful Community';
    const [general] = await tx.select().from(communityCategories).where(eq(communityCategories.slug, 'general'));
    const [welcome] = await tx.select({ id: communityPosts.id }).from(communityPosts)
      .where(and(eq(communityPosts.userId, author), eq(communityPosts.categoryId, general.id), eq(communityPosts.title, title))).limit(1);
    const post = welcome ?? (await tx.insert(communityPosts).values({
      userId: author, categoryId: general.id, title, body: 'What are you exploring this week?', isPinned: true,
    }).$returningId())[0];
    await seedReplies(tx, post.id, reader);
  });
  console.log('Local Spellful fixtures ready.');
} finally {
  await connection.end();
}
