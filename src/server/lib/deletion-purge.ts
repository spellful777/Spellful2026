import { handOverGroupsBeforePurge } from './group-handover.js';
import { sql } from 'drizzle-orm';
import { db } from '@/server/db/client.js';
import { selectRows } from '@/server/db/select-rows';
import { closeMemberStreams } from './sse-registry.js';
import { ensureTeamUser, SPELLFUL_TEAM_ID } from './welcome-message.js';

const gracePeriod = 30 * 24 * 60 * 60 * 1000;

/** Only finalize requests that are still expired when we hold the member row lock. */
export async function runDeletionPurge(): Promise<void> {
  try {
    const cutoff = new Date(Date.now() - gracePeriod).toISOString().slice(0, 19).replace('T', ' ');
    const expired = sql`deletion_requested_at <= ${cutoff} AND id <> ${SPELLFUL_TEAM_ID}`;
    const [rows] = await db.execute(sql`SELECT id FROM \`user\` WHERE ${expired}`);
    const users = selectRows<{ id: string }>(rows);
    if (!users.length) return;
    // The audit actor must reference a real, stable system account.
    await ensureTeamUser();
    for (const { id } of users) {
      try {
        const deleted = await db.transaction(async tx => {
          const [current] = await tx.execute(sql`SELECT id FROM \`user\` WHERE id = ${id} AND ${expired} FOR UPDATE`);
          if (!selectRows(current).length) return false;
          await handOverGroupsBeforePurge(tx, id);
          await tx.execute(sql`DELETE FROM session WHERE user_id = ${id}`);
          await tx.execute(sql`DELETE FROM push_subscriptions WHERE user_id = ${id}`);
          // Match the declared cascade policy even on older installs missing
          // the participant FKs. The other member's unrelated chats must survive.
          const threads = sql`SELECT id FROM conversations WHERE participant1_id = ${id} OR participant2_id = ${id}`;
          const threadMessages = sql`SELECT id FROM messages WHERE conversation_id IN (${threads})`;
          await tx.execute(sql`DELETE FROM message_user_hidden WHERE user_id = ${id} OR message_id IN (${threadMessages})`);
          await tx.execute(sql`DELETE FROM message_reactions WHERE user_id = ${id} OR message_id IN (${threadMessages})`);
          await tx.execute(sql`DELETE FROM messaging_restrictions WHERE user_id = ${id}`);
          await tx.execute(sql`DELETE FROM message_reports WHERE reporter_id = ${id} OR reported_user_id = ${id}`);
          await tx.execute(sql`DELETE FROM message_requests WHERE conversation_id IN (${threads})`);
          await tx.execute(sql`DELETE FROM messenger_wallpapers WHERE conversation_id IN (${threads})`);
          await tx.execute(sql`DELETE FROM typing_indicators WHERE conversation_id IN (${threads})`);
          await tx.execute(sql`DELETE FROM conversation_user_state WHERE conversation_id IN (${threads})`);
          await tx.execute(sql`DELETE FROM conversation_drafts WHERE user_id = ${id} OR conversation_id IN (${threads})`);
          await tx.execute(sql`DELETE FROM messages WHERE conversation_id IN (${threads})`);
          await tx.execute(sql`DELETE FROM conversations WHERE participant1_id = ${id} OR participant2_id = ${id}`);
          await tx.execute(sql`DELETE FROM messaging_privacy_settings WHERE user_id = ${id}`);
          await tx.execute(sql`DELETE FROM user_public_keys WHERE user_id = ${id}`);
          await tx.execute(sql`DELETE FROM user_presence WHERE user_id = ${id}`);
          await tx.execute(sql`DELETE FROM marketing_consent WHERE user_id = ${id}`);
          await tx.execute(sql`DELETE FROM moments_email_sends WHERE user_id = ${id}`);
          await tx.execute(sql`DELETE FROM \`user\` WHERE id = ${id}`);
          await tx.execute(sql`
            INSERT INTO audit_events (actor_id, target_id, action, old_value, new_value, reason)
            VALUES (${SPELLFUL_TEAM_ID}, NULL, 'account.purged', 'active', 'deleted', 'grace_period_expired')
          `);
          return true;
        });
        if (deleted) {
          closeMemberStreams(id);
          console.info(JSON.stringify({ event: 'deletion.purge.completed' }));
        }
      } catch {
        // A failed operation rolls back the entire member cleanup, including sessions.
        console.error(JSON.stringify({ event: 'deletion.purge.error' }));
      }
    }
  } catch {
    console.error(JSON.stringify({ event: 'deletion.purge.uncaught' }));
  }
}
