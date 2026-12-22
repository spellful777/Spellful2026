import type { Connection, RowDataPacket } from 'mysql2/promise';

// Roll forward without inferring that old drafts were sent, granting an old
// subscription a session, or retroactively enforcing past moderator decisions.
export async function ensureInboxSchema(conn: Connection) {
  const [locks] = await conn.query<RowDataPacket[]>(
    "SELECT GET_LOCK(CONCAT('spellful.inbox.', MD5(DATABASE())), 30) AS acquired",
  );
  if (locks[0]?.acquired !== 1) throw new Error('Inbox schema is locked');
  try {
    const [rows] = await conn.query<RowDataPacket[]>(`
      SELECT TABLE_NAME AS tbl, COLUMN_NAME AS col, CHARACTER_SET_NAME AS cs, COLLATION_NAME AS coll
      FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE()
      AND TABLE_NAME IN ('user','messages','group_members','session','push_subscriptions','community_notifications')
    `);
    const has = (table: string, col: string) => rows.some(row => row.tbl === table && row.col === col);
    function reference(table: string) {
      const id = rows.find(row => row.tbl === table && row.col === 'id');
      if (!id || !/^[a-zA-Z0-9_]+$/.test(id.cs) || !/^[a-zA-Z0-9_]+$/.test(id.coll)) {
        throw new Error('Missing or unsupported account ID column');
      }
      return `VARCHAR(36) CHARACTER SET ${id.cs} COLLATE ${id.coll}`;
    }
    if (!has('messages','receipt_at')) {
      await conn.execute('ALTER TABLE messages ADD COLUMN receipt_at TIMESTAMP NULL DEFAULT NULL');
    }
    if (!has('community_notifications','message')) {
      await conn.execute('ALTER TABLE community_notifications ADD COLUMN message TEXT NULL');
    }
    for (const col of ['history_after_id','last_read_message_id']) {
      if (!has('group_members', col)) {
        await conn.execute(`ALTER TABLE group_members ADD COLUMN ${col} INT NOT NULL DEFAULT 0`);
      }
    }
    // Seed old memberships once so badges and history start at the same point.
    if (!has('group_members','history_after_id')) {
      await conn.execute(`UPDATE group_members gm SET gm.history_after_id=COALESCE(
        (SELECT MAX(g.id) FROM group_messages g WHERE g.group_id=gm.group_id
          AND g.created_at < gm.history_visible_from),0) WHERE gm.history_after_id=0`);
    }
    if (!has('push_subscriptions','session_id')) {
      await conn.execute(`ALTER TABLE push_subscriptions
        ADD COLUMN session_id ${reference('session')} NULL,
        ADD CONSTRAINT fk_push_session FOREIGN KEY (session_id) REFERENCES session(id) ON DELETE CASCADE`);
    }
    if (!has('push_subscriptions','endpoint_hash')) {
      await conn.execute(`ALTER TABLE push_subscriptions ADD COLUMN endpoint_hash VARCHAR(64) NULL,
        ADD UNIQUE INDEX uq_push_endpoint_hash (endpoint_hash)`);
    }
    await conn.execute(`CREATE TABLE IF NOT EXISTS user_public_keys (
      user_id ${reference('user')} NOT NULL PRIMARY KEY, public_key TEXT NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      FOREIGN KEY(user_id) REFERENCES user(id) ON DELETE CASCADE
    ) ENGINE=InnoDB`);
    await conn.execute(`CREATE TABLE IF NOT EXISTS message_user_hidden (
      user_id ${reference('user')} NOT NULL, message_id INT NOT NULL,
      PRIMARY KEY(user_id, message_id),
      FOREIGN KEY(user_id) REFERENCES user(id) ON DELETE CASCADE,
      FOREIGN KEY(message_id) REFERENCES messages(id) ON DELETE CASCADE
    ) ENGINE=InnoDB`);
    await conn.execute(`CREATE TABLE IF NOT EXISTS messaging_restrictions (
      report_id INT NOT NULL PRIMARY KEY, user_id ${reference('user')} NOT NULL,
      INDEX idx_messaging_restricted_user (user_id),
      FOREIGN KEY(user_id) REFERENCES user(id) ON DELETE CASCADE
    ) ENGINE=InnoDB`);
  } finally {
    await conn.query("SELECT RELEASE_LOCK(CONCAT('spellful.inbox.', MD5(DATABASE())))");
  }
}
