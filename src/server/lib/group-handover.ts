import { sql } from 'drizzle-orm';
import type { db } from '@/server/db/client.js';
import { selectRows } from '@/server/db/select-rows.js';

type Tx = Pick<typeof db, 'execute'>;

/** Caller holds a transaction. Transfer both ownership and the admin role
 * before leave or deletion, since group_conversations.created_by cascades. */
export async function handOverGroup(tx: Tx, groupId: number, departing: string) {
  const [groups] = await tx.execute(sql`SELECT created_by FROM group_conversations
    WHERE id=${groupId} FOR UPDATE`);
  const group = selectRows<{created_by: string}>(groups)[0];
  if (!group) return false;
  const [rows] = await tx.execute(sql`SELECT gm.user_id, gm.role, u.deletion_requested_at
    FROM group_members gm JOIN user u ON u.id=gm.user_id
    WHERE gm.group_id=${groupId} AND gm.left_at IS NULL
    ORDER BY CASE WHEN u.deletion_requested_at IS NULL THEN 0 ELSE 1 END,
      CASE WHEN gm.role='admin' THEN 0 ELSE 1 END, gm.joined_at ASC, gm.user_id ASC FOR UPDATE`);
  const members = selectRows<{user_id:string; role:string}>(rows);
  const active = members.some(row => row.user_id === departing);
  if (!active && group.created_by !== departing) return false;
  const next = members.find(row => row.user_id !== departing);
  if (next) {
    if (next.role !== 'admin') await tx.execute(sql`UPDATE group_members SET role='admin'
      WHERE group_id=${groupId} AND user_id=${next.user_id} AND left_at IS NULL`);
    if (group.created_by === departing) await tx.execute(sql`UPDATE group_conversations
      SET created_by=${next.user_id} WHERE id=${groupId} AND created_by=${departing}`);
  }
  return active;
}

export async function handOverGroupsBeforePurge(tx: Tx, departing: string) {
  const [groups] = await tx.execute(sql`SELECT gc.id FROM group_conversations gc
    WHERE gc.created_by=${departing} OR EXISTS (
      SELECT 1 FROM group_members gm WHERE gm.group_id=gc.id AND gm.user_id=${departing}
        AND gm.role='admin' AND gm.left_at IS NULL
    ) ORDER BY gc.id FOR UPDATE`);
  for (const { id } of selectRows<{id:number}>(groups)) await handOverGroup(tx, id, departing);
}
