import { db } from '@/server/db/client.js';
import { user, messagingPrivacySettings } from '@/server/db/schema.js';
import { and, eq } from 'drizzle-orm';
import { accountPermission, inboxPermission } from './dm-permissions.js';

type Privacy = typeof messagingPrivacySettings.$inferInsert;
type MemberChanges = Partial<typeof user.$inferInsert>;

export async function readDmSettings(id: string) {
  const [row] = await db.select({
    permission: user.messagePermission, hideStatus: user.hideOnlineStatus,
    hidePreview: user.notifPreviewPrivate, privacy: messagingPrivacySettings,
  }).from(user).leftJoin(messagingPrivacySettings, eq(messagingPrivacySettings.userId, user.id))
    .where(eq(user.id, id)).limit(1);
  if (!row) return null;
  const p = row.privacy;
  return {
    whoCanMessage: inboxPermission(row.permission, p?.whoCanMessage),
    presenceVisibility: row.hideStatus ? 'nobody' : p?.presenceVisibility ?? 'everyone',
    showReadReceipts: p?.showReadReceipts ?? true,
    showTypingIndicators: p?.showTypingIndicators ?? true,
    notificationPreview: !row.hidePreview && (p?.notificationPreview ?? true),
    groupInvitePermission: p?.groupInvitePermission ?? 'everyone',
    allowVoiceMessages: p?.allowVoiceMessages ?? true,
  };
}

/** Update the two existing representations atomically. Omitted keys must never reset privacy. */
export async function saveMemberSettings(id: string, fields: MemberChanges, privacy: Partial<Privacy> = {}) {
  const member = { ...fields };
  const settings = { ...privacy };
  if (fields.messagePermission) settings.whoCanMessage = inboxPermission(fields.messagePermission);
  if (settings.whoCanMessage) member.messagePermission = accountPermission(settings.whoCanMessage);
  if (settings.presenceVisibility) member.hideOnlineStatus = settings.presenceVisibility === 'nobody';
  if (fields.notifPreviewPrivate != null) settings.notificationPreview = !fields.notifPreviewPrivate;
  if (settings.notificationPreview != null) member.notifPreviewPrivate = !settings.notificationPreview;
  if (!Object.keys(settings).length && member.hideOnlineStatus == null) {
    await db.update(user).set(member).where(eq(user.id, id));
    return;
  }
  await db.transaction(async tx => {
    if (Object.keys(member).length) await tx.update(user).set(member).where(eq(user.id, id));
    if (fields.hideOnlineStatus === true) settings.presenceVisibility = 'nobody';
    if (fields.hideOnlineStatus === false) {
      await tx.update(messagingPrivacySettings).set({ presenceVisibility: 'connections' })
        .where(and(eq(messagingPrivacySettings.userId, id), eq(messagingPrivacySettings.presenceVisibility, 'nobody')))
        .execute(); // Unhiding should not expose history to strangers by default.
    }
    if (Object.keys(settings).length) {
      await tx.insert(messagingPrivacySettings).values({ userId: id, ...settings })
        .onDuplicateKeyUpdate({ set: settings });
    }
  });
}
