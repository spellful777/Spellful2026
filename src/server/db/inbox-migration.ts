import type { Connection, RowDataPacket } from 'mysql2/promise';

// CREATE TABLE IF NOT EXISTS does not repair older Drizzle installations.
// Only enforce keys used by the current inbox. Leave legacy DM drafts alone.
const inboxKeys: [string, string, string[]][] = [
  ['messages','uq_dm_draft_send',['conversation_id','sender_id','source_draft_id']],
  ['message_requests', 'uq_msg_req', ['conversation_id']],
  ['group_members', 'uq_gm_group_user', ['group_id', 'user_id']],
  ['group_invitations', 'uq_gi_group_invitee', ['group_id', 'invitee_id']],
  ['group_messages', 'uq_grpmsg_idem', ['group_id', 'idempotency_key']],
  ['group_user_state', 'uq_gus_user_group', ['user_id', 'group_id']],
  ['conversation_drafts', 'uq_draft_user_group', ['user_id', 'group_id']],
  ['push_subscriptions', 'uq_push_endpoint_hash', ['endpoint_hash']],
];

async function ensureInboxKeys(conn: Connection) {
  // A differently named or reordered unique key is fine. A prefix index or
  // an index with an additional column does not enforce the same invariant.
  const [indexes] = await conn.query<RowDataPacket[]>(`
    SELECT TABLE_NAME AS tbl, GROUP_CONCAT(COLUMN_NAME ORDER BY COLUMN_NAME) AS cols
    FROM information_schema.STATISTICS
    WHERE TABLE_SCHEMA=DATABASE() AND NON_UNIQUE=0 AND TABLE_NAME IN (?)
    GROUP BY TABLE_NAME, INDEX_NAME
    HAVING COUNT(SUB_PART)=0 AND COUNT(COLUMN_NAME)=COUNT(*)`, [inboxKeys.map(([table]) => table)]);
  for (const [table, name, columns] of inboxKeys) {
    const expected = [...columns].sort().join(',');
    if (indexes.some(row => row.tbl === table && row.cols === expected)) continue;
    try {
      // Let MySQL validate existing rows atomically, including its own NULL
      // and collation rules. Never delete or merge conflicting member data.
      await conn.execute(`ALTER TABLE ${table} ADD UNIQUE KEY ${name} (${columns.join(', ')})`);
    } catch (error) {
      if ((error as { code?: string }).code !== 'ER_DUP_ENTRY') throw error;
      // MySQL's raw duplicate message may contain a member ID or retry key.
      throw Object.assign(new Error(`Duplicate rows require review before adding ${name}`), {
        code: `INBOX_DUPLICATES_${name.toUpperCase()}`,
      });
    }
  }
}

const messageColumns = {
  // The original pre-draft schema stored sent messages only. Never rewrite
  // any existing status, including a draft or trash of unknown origin.
  status: "VARCHAR(16) NOT NULL DEFAULT 'sent'",
  system_message: 'TEXT NULL',
  reply_to_id: 'INT NULL',
  edited_at: 'TIMESTAMP NULL DEFAULT NULL',
  deleted_at: 'TIMESTAMP NULL DEFAULT NULL',
  delivered_at: 'TIMESTAMP NULL DEFAULT NULL',
  read_at: 'TIMESTAMP NULL DEFAULT NULL',
  receipt_at: 'TIMESTAMP NULL DEFAULT NULL',
  idempotency_key: 'VARCHAR(128) NULL',
};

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
      AND TABLE_NAME IN ('user','messages','group_members','group_messages','session','push_subscriptions','community_notifications')
    `);
    const has = (table: string, col: string) => rows.some(row => row.tbl === table && row.col === col);
    function reference(table: string) {
      const id = rows.find(row => row.tbl === table && row.col === 'id');
      if (!id || !/^[a-zA-Z0-9_]+$/.test(id.cs) || !/^[a-zA-Z0-9_]+$/.test(id.coll)) {
        throw new Error('Missing or unsupported account ID column');
      }
      return `VARCHAR(36) CHARACTER SET ${id.cs} COLLATE ${id.coll}`;
    }
    const missing = Object.entries(messageColumns)
      .filter(([col]) => !has('messages', col))
      .map(([col, definition]) => `ADD COLUMN ${col} ${definition}`);
    if (missing.length) await conn.execute(`ALTER TABLE messages ${missing.join(', ')}`);
    if (!has('group_messages', 'idempotency_key')) {
      await conn.execute('ALTER TABLE group_messages ADD COLUMN idempotency_key VARCHAR(128) NULL');
    }
    // Both audience columns are VARCHAR(20). Mutual followers is an opt-in
    // value, so existing permission rows must never be rewritten on startup.
    if (!has('messages','source_draft_id')) {
      await conn.execute(`ALTER TABLE messages ADD COLUMN source_draft_id INT NULL`);
    }
    if (!has('community_notifications','message')) {
      await conn.execute('ALTER TABLE community_notifications ADD COLUMN message TEXT NULL');
    }
    for (const col of ['history_after_id','last_read_message_id']) {
      if (!has('group_members', col)) {
        await conn.execute(`ALTER TABLE group_members ADD COLUMN ${col} INT NOT NULL DEFAULT 0`);
      }
    }
    if (!has('push_subscriptions','session_id')) {
      await conn.execute(`ALTER TABLE push_subscriptions
        ADD COLUMN session_id ${reference('session')} NULL,
        ADD CONSTRAINT fk_push_session FOREIGN KEY (session_id) REFERENCES session(id) ON DELETE CASCADE`);
    }
    if (!has('push_subscriptions','endpoint_hash')) {
      await conn.execute('ALTER TABLE push_subscriptions ADD COLUMN endpoint_hash VARCHAR(64) NULL');
    }
    await ensureInboxKeys(conn);

    // MySQL DDL commits independently. A restart after ADD COLUMN must still
    // seed the boundary. Retrying after UPDATE is safe and never lowers it.
    await conn.execute(`CREATE TABLE IF NOT EXISTS spellful_data_migrations (
      name VARCHAR(100) PRIMARY KEY
    ) ENGINE=InnoDB`);
    const [seeded] = await conn.query<RowDataPacket[]>(
      "SELECT name FROM spellful_data_migrations WHERE name='inbox_group_history_ids_v1'",
    );
    if (!seeded.length || !has('group_members', 'history_after_id')) {
      await conn.execute(`UPDATE group_members gm SET gm.history_after_id=COALESCE(
        (SELECT MAX(g.id) FROM group_messages g WHERE g.group_id=gm.group_id
          AND g.created_at < gm.history_visible_from),0) WHERE gm.history_after_id=0`);
      if (!seeded.length) await conn.execute(
        "INSERT INTO spellful_data_migrations (name) VALUES ('inbox_group_history_ids_v1')",
      );
    }
    await conn.execute(`CREATE TABLE IF NOT EXISTS user_public_keys (
      user_id ${reference('user')} NOT NULL PRIMARY KEY, public_key TEXT NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      FOREIGN KEY(user_id) REFERENCES user(id) ON DELETE CASCADE
    ) ENGINE=InnoDB`);
    await conn.execute(`CREATE TABLE IF NOT EXISTS messaging_notes (
      user_id ${reference('user')} NOT NULL PRIMARY KEY, note_text VARCHAR(60) CHARACTER SET utf8mb4 NOT NULL,
      expires_at_ms BIGINT NOT NULL, INDEX idx_messaging_note_expiry (expires_at_ms),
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
