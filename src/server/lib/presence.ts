import { sql, type SQLWrapper } from 'drizzle-orm';
import { userPresence } from '@/server/db/schema.js';
import { acceptedFriend, authorVisible } from './community-post-access.js';

export function presenceVisible(author: SQLWrapper, viewer: string | SQLWrapper) {
  return sql`(${authorVisible(author, viewer)} and exists (
    select 1 from user presence_owner left join messaging_privacy_settings prefs on prefs.user_id=presence_owner.id
    where presence_owner.id=${author} and coalesce(presence_owner.hide_online_status, false)=false
    and (coalesce(prefs.presence_visibility, 'everyone')='everyone'
      or (prefs.presence_visibility='connections' and ${acceptedFriend(viewer, author)}))))`;
}

// Use the database clock for both the heartbeat and the returned UTC instant.
export const lastSeenMillis = sql<number>`unix_timestamp(${userPresence.lastSeen}) * 1000`.mapWith(Number);
