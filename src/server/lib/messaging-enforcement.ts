import { sql } from 'drizzle-orm';
import { db } from '@/server/db/client.js';
import { selectRows } from '@/server/db/select-rows.js';

export const messagingDefaults = {
  maxMessageLength: 2000, maxAttachmentSizeMb: 10,
  allowedAttachmentTypes: ['image/jpeg', 'image/png', 'image/gif', 'image/webp'],
  maxGroupSize: 50, maxGroupsPerUser: 20,
  dmEnabled: true, groupsEnabled: true, richCardsEnabled: true, pushNotificationsEnabled: true,
  blockedRoles: [] as string[], minAccountAgeDays: 0, updatedAt: null as string | null,
};
type Config = typeof messagingDefaults;
type Member = { role: string; age: number; restricted: number };
type Kind = 'dm' | 'group' | 'share';

export function validConfigPatch(input: unknown): input is Partial<Config> {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return false;
  const limits: Record<string, [number, number]> = {
    maxGroupSize:[2,500], maxMessageLength:[100,10000], maxGroupsPerUser:[1,200],
    minAccountAgeDays:[0,365], maxAttachmentSizeMb:[1,100],
  };
  return Object.entries(input).every(([key, value]) => {
    if (!Object.hasOwn(messagingDefaults, key) || key === 'updatedAt') return false;
    if (Object.hasOwn(limits,key)) return Number.isInteger(value) && value >= limits[key][0] && value <= limits[key][1];
    if (key === 'blockedRoles' || key === 'allowedAttachmentTypes') {
      return Array.isArray(value) && value.length <= 50 && value.every(item => typeof item === 'string' && item.length < 100);
    }
    return typeof value === 'boolean';
  });
}

export async function messagingConfig() {
  const [rows] = await db.execute(sql`SELECT value, updated_at FROM platform_settings WHERE key_name='messaging_config' LIMIT 1`);
  const row = selectRows<{value:string;updated_at:string}>(rows)[0];
  if (!row) return messagingDefaults;
  return { ...messagingDefaults, ...JSON.parse(row.value) as Partial<Config>, updatedAt: row.updated_at };
}

export function denialFor(member: Member | undefined, kind: Kind, config: Config): string | null {
  if (!member || Number(member.restricted) || config.blockedRoles.includes(member.role)) {
    return 'Messaging is restricted for this account.';
  }
  if (Number(member.age) < config.minAccountAgeDays) return 'This account is too new to send messages.';
  if (kind === 'group' ? !config.groupsEnabled : !config.dmEnabled) return 'Messaging is paused.';
  if (kind === 'share' && !config.richCardsEnabled) return 'Sharing cards in messages is paused.';
  return null;
}

// Deliberately read these settings at send time so a moderator decision also
// applies to sessions, drafts and conversations that were already open.
export async function messagingDenial(userId: string, kind: Kind, config?: Config) {
  const [rows] = await db.execute(sql`
    SELECT u.platform_role AS role, TIMESTAMPDIFF(DAY, u.created_at, NOW()) AS age,
      EXISTS(SELECT 1 FROM messaging_restrictions r WHERE r.user_id = u.id) AS restricted
    FROM user u WHERE u.id = ${userId} AND u.deletion_requested_at IS NULL
  `);
  return denialFor(selectRows<Member>(rows)[0], kind, config ?? await messagingConfig());
}
