import { sql, type SQL } from 'drizzle-orm';
import { selectRows } from '@/server/db/select-rows.js';
import type { db } from '@/server/db/client.js';
import { unblockedPair } from './message-alert-policy.js';

type Executor = Pick<typeof db, 'execute'>;

// One policy for group creation, later invitations, listing and acceptance.
// An invitation is never a membership grant.
export function inviteAllowed(inviter: SQL, invitee: SQL) {
  return sql`${unblockedPair(invitee, inviter)}
    AND EXISTS (SELECT 1 FROM user receiver
      LEFT JOIN messaging_privacy_settings pref ON pref.user_id=receiver.id
      WHERE receiver.id=${invitee} AND receiver.deletion_requested_at IS NULL AND
        (COALESCE(pref.group_invite_permission, 'everyone')='everyone'
          OR (pref.group_invite_permission='connections' AND EXISTS (
            SELECT 1 FROM coven_connections cc WHERE cc.status='accepted' AND
              ((cc.requester_id=${inviter} AND cc.receiver_id=receiver.id)
                OR (cc.receiver_id=${inviter} AND cc.requester_id=receiver.id))
          ))))
    AND NOT EXISTS (SELECT 1 FROM messaging_restrictions x WHERE x.user_id=${inviter})`;
}

export async function canInvite(conn: Executor, inviter: string, invitees: string[]) {
  if (!invitees.length || invitees.includes(inviter)) return false;
  const [rows] = await conn.execute(sql`SELECT target.id FROM user target
    WHERE target.id IN (${sql.join(invitees.map(id => sql`${id}`), sql`,`)})
      AND ${inviteAllowed(sql`${inviter}`,sql`target.id`)}`);
  const allowed = new Set(selectRows<{id:string}>(rows).map(row=>row.id));
  return invitees.every(id => allowed.has(id));
}

export async function roomAvailable(conn:Executor, userId:string, maxGroups:number) {
  const [rows] = await conn.execute(sql`SELECT COUNT(*) AS n FROM group_members WHERE user_id=${userId} AND left_at IS NULL`);
  return Number(selectRows<{n:number}>(rows)[0].n) < maxGroups;
}

export function usableInvitation(viewer:string) {
  return sql`gi.invitee_id=${viewer} AND gi.status='pending'
    AND EXISTS (SELECT 1 FROM group_members gm WHERE gm.group_id=gi.group_id AND gm.user_id=gi.inviter_id AND gm.left_at IS NULL)
    AND ${inviteAllowed(sql`gi.inviter_id`,sql`gi.invitee_id`)}`;
}
