import { like, or, sql } from 'drizzle-orm';
import { db } from '@/server/db/client.js';
import { selectRows } from '@/server/db/select-rows.js';
import {
  user, profileGallery, communityPosts, communityReplies, groupConversations,
  groupMessages, conversationDrafts, grimoireEntries, timelineEntries,
  profileGuestbookEntries, spellReviews, reviewReplies,
} from '@/server/db/schema.js';

export const isUploadedAvatarFilename = (value: unknown): value is string =>
  typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(?:png|jpe?g|webp|gif)$/i.test(value);

/**
 * Keep reused images as well as current profile photos. These are the supported
 * image/rich-text fields; matching the path also preserves absolute legacy URLs
 * and URLs with a query string. Only a Boolean leaves the database.
 */
export async function hasLiveAvatarReference(filename: string): Promise<boolean> {
  if (!isUploadedAvatarFilename(filename)) throw new Error('Invalid avatar filename');
  const pattern = `%/airo-assets/uploads/avatars/${filename}%`;
  const sources = [
    { table: user, fields: [user.image, user.avatarPreset, user.coverImage, user.featuredAbout, user.socialLinks, user.bio] },
    { table: profileGallery, fields: [profileGallery.imageUrl] },
    { table: communityPosts, fields: [communityPosts.imageUrl, communityPosts.body, communityPosts.title] },
    { table: communityReplies, fields: [communityReplies.body] },
    { table: groupConversations, fields: [groupConversations.avatarUrl] },
    { table: groupMessages, fields: [groupMessages.content] },
    { table: conversationDrafts, fields: [conversationDrafts.content] },
    { table: grimoireEntries, fields: [grimoireEntries.content, grimoireEntries.notes, grimoireEntries.metadata] },
    { table: timelineEntries, fields: [timelineEntries.content, timelineEntries.metadata] },
    { table: profileGuestbookEntries, fields: [profileGuestbookEntries.text] },
    { table: spellReviews, fields: [spellReviews.body] },
    { table: reviewReplies, fields: [reviewReplies.body] },
  ];
  const checks = sources.map(source => sql`EXISTS (SELECT 1 FROM ${source.table}
    WHERE ${or(...source.fields.map(field => like(field, pattern)))} LIMIT 1)`);
  const [result] = await db.execute(sql`SELECT (${sql.join(checks, sql` OR `)}) AS referenced`);
  const rows = selectRows<{ referenced: number | string | boolean }>(result);
  if (rows.length !== 1 || ![0, 1, '0', '1', false, true].includes(rows[0].referenced)) {
    throw new Error('Avatar reference check was incomplete');
  }
  return Number(rows[0].referenced) === 1;
}
