import type { Connection, RowDataPacket } from 'mysql2/promise';

// Early Drizzle installs omitted the unique key used by "delete for me".
// Keep the last settings for a member and never lower their history cutoff.
export async function ensureConversationStateKey(conn: Connection) {
  async function hasKey() {
    const [keys] = await conn.query<RowDataPacket[]>(`
      SELECT INDEX_NAME FROM information_schema.STATISTICS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'conversation_user_state'
        AND NON_UNIQUE = 0
      GROUP BY INDEX_NAME
      HAVING COUNT(*) = 2 AND COUNT(SUB_PART) = 0
        AND COUNT(DISTINCT CASE WHEN COLUMN_NAME IN ('conversation_id', 'user_id')
          THEN COLUMN_NAME END) = 2`);
    return keys.length > 0;
  }
  if (await hasKey()) return;
  const [locks] = await conn.query<RowDataPacket[]>(`
    SELECT GET_LOCK(CONCAT('spellful.cus.', MD5(DATABASE())), 30) AS acquired`);
  if (locks[0]?.acquired !== 1) throw new Error('Could not lock conversation state migration');
  try {
    if (await hasKey()) return;
    const [pairs] = await conn.query<RowDataPacket[]>(`
      SELECT user_id, conversation_id FROM conversation_user_state
      GROUP BY user_id, conversation_id HAVING COUNT(*) > 1`);
    for (const pair of pairs) {
      const args = [pair.user_id, pair.conversation_id];
      await conn.beginTransaction();
      try {
        const [rows] = await conn.execute<RowDataPacket[]>(`
          SELECT id, cleared_through_message_id FROM conversation_user_state
          WHERE user_id = ? AND conversation_id = ?
          ORDER BY updated_at DESC, id DESC FOR UPDATE`, args);
        if (rows.length > 1) {
          const cutoff = rows.reduce((max, row) => Math.max(max, row.cleared_through_message_id), 0);
          await conn.execute(`UPDATE conversation_user_state
            SET cleared_through_message_id = ?, updated_at = updated_at WHERE id = ?`,
            [cutoff, rows[0].id]);
          // Only discard superseded preferences. Never delete a conversation or a message.
          await conn.query('DELETE FROM conversation_user_state WHERE id IN (?)',
            [rows.slice(1).map(row => row.id)]);
        }
        await conn.commit();
      } catch (error) {
        await conn.rollback();
        throw error;
      }
    }
    await conn.execute(`ALTER TABLE conversation_user_state
      ADD UNIQUE KEY uq_cus_user_conv (user_id, conversation_id)`);
  } finally {
    await conn.query("SELECT RELEASE_LOCK(CONCAT('spellful.cus.', MD5(DATABASE())))");
  }
}
