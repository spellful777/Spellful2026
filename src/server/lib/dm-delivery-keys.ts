import { sql } from 'drizzle-orm';
import type { DmDb } from './dm-access.js';
import { selectRows } from '../db/select-rows.js';
import { publicPoint } from './dm-public-key.js';

export type DeliveryKeys = { senderPublicKey?: string; recipientPublicKey?: string };

export const staleKeys = { status: 409, error: 'Messaging keys changed. Check this device and try again.' };

/** Hold the same directory rows as a reset until this write commits. Keys are
 * assertions about the envelope, never a way to register a new identity. */
export async function currentDeliveryKeys(tx: DmDb, me: string, peer: string, keys: DeliveryKeys) {
  const { senderPublicKey, recipientPublicKey } = keys;
  // Existing native clients send neither field. A partial assertion is invalid.
  if (senderPublicKey === undefined && recipientPublicKey === undefined) return true;
  if (!senderPublicKey || !recipientPublicKey) return false;
  const [rows] = await tx.execute(sql`SELECT user_id, public_key FROM user_public_keys
    WHERE user_id IN (${me}, ${peer}) ORDER BY user_id FOR UPDATE`);
  const registered = new Map(selectRows<{ user_id: string; public_key: string }>(rows)
    .map(row => [row.user_id, row.public_key]));
  try {
    return publicPoint(registered.get(me)) === publicPoint(senderPublicKey)
      && publicPoint(registered.get(peer)) === publicPoint(recipientPublicKey);
  } catch {
    return false;
  }
}
