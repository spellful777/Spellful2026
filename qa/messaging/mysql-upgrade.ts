// Run with Node 24 against a disposable, empty MySQL 8.4 database.
// No application bootstrap, secret loader, production URL or schema teardown.
import assert from 'node:assert/strict';
import { createConnection, type Connection, type RowDataPacket } from 'mysql2/promise';
import { ensurePeerSchema } from '../../src/server/db/peer-migration.ts';
import { ensureInboxSchema } from '../../src/server/db/inbox-migration.ts';

const dbName = 'spellful_qa';
const port = process.env.SPELLFUL_TEST_MYSQL_PORT ?? '';
const password = process.env.SPELLFUL_TEST_MYSQL_PASSWORD;
assert(/^[1-9]\d{0,4}$/.test(port) && Number(port) <= 65535, 'Set SPELLFUL_TEST_MYSQL_PORT to the mapped test port');
assert(password, 'Set SPELLFUL_TEST_MYSQL_PASSWORD for the disposable database');

const fixtures = [
  // The two foreign key targets intentionally differ from one another.
  'CREATE TABLE user (id VARCHAR(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin PRIMARY KEY)',
  'CREATE TABLE session (id VARCHAR(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci PRIMARY KEY)',
  'CREATE TABLE messages (id INT PRIMARY KEY, status VARCHAR(20) NOT NULL, conversation_id INT DEFAULT 1,sender_id VARCHAR(36) DEFAULT NULL)',
  'CREATE TABLE community_reports (id INT PRIMARY KEY, status VARCHAR(20), target_type VARCHAR(10) NOT NULL, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)',
  "INSERT INTO community_reports (id,status,target_type) VALUES (1,'pending','post')",
  'CREATE TABLE community_notifications (id INT PRIMARY KEY)',
  'CREATE TABLE push_subscriptions (id INT PRIMARY KEY)',
  `CREATE TABLE group_members (
    id INT AUTO_INCREMENT PRIMARY KEY, group_id INT NOT NULL, user_id VARCHAR(36) NOT NULL,
    role VARCHAR(20) NOT NULL, joined_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    history_visible_from TIMESTAMP NOT NULL, left_at TIMESTAMP NULL)`,
  `CREATE TABLE group_messages (
    id INT AUTO_INCREMENT PRIMARY KEY, group_id INT NOT NULL, created_at TIMESTAMP NOT NULL)`,
  'CREATE TABLE group_invitations (group_id INT NOT NULL, invitee_id VARCHAR(36) NOT NULL)',
  'CREATE TABLE group_user_state (group_id INT NOT NULL, user_id VARCHAR(36) NOT NULL)',
  'CREATE TABLE message_requests (conversation_id INT NOT NULL)',
  `CREATE TABLE conversation_drafts (
    id INT AUTO_INCREMENT PRIMARY KEY, user_id VARCHAR(36) NOT NULL, group_id INT NULL,
    conversation_id INT NULL, content TEXT NOT NULL, updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_draft_user_conv(user_id,conversation_id))`,
  "INSERT INTO user VALUES ('reader'),('peer')",
  "INSERT INTO session VALUES ('browser')",
  "INSERT INTO messages(id,status) VALUES (1,'draft'),(2,'sent')",
  'INSERT INTO community_notifications VALUES (1)',
  'INSERT INTO push_subscriptions VALUES (1),(2)',
  `INSERT INTO group_messages (id,group_id,created_at) VALUES
    (7,1,'2025-01-01'),(8,1,'2025-01-02'),(9,2,'2025-01-01'),(10,1,'2025-01-03')`,
  `INSERT INTO group_members (id,group_id,user_id,role,history_visible_from,left_at) VALUES
    (1,1,'reader','admin','2025-01-03','2025-01-04'),
    (2,1,'reader','member','2025-01-01',NULL),
    (3,1,'peer','member','1971-01-01',NULL)`,
  `INSERT INTO conversation_drafts(user_id,conversation_id,content)
    VALUES ('reader',1,'first'),('reader',2,'second')`,
];

const indexes = [
  'message_requests.uq_msg_req:conversation_id',
  'group_members.uq_gm_group_user:group_id,user_id',
  'group_invitations.uq_gi_group_invitee:group_id,invitee_id',
  'group_messages.uq_grpmsg_idem:group_id,idempotency_key',
  'group_user_state.uq_gus_user_group:user_id,group_id',
  'conversation_drafts.uq_draft_user_group:user_id,group_id',
  'push_subscriptions.uq_push_endpoint_hash:endpoint_hash',
];

async function verify(db: Connection) {
  async function rows(sql: string) {
    const [result] = await db.query<RowDataPacket[]>(sql);
    return result;
  }
  async function count(from: string, expected: number) {
    const [row] = await rows('SELECT COUNT(*) AS n FROM ' + from);
    assert.equal(row.n, expected, from);
  }
  async function verifyIndexes() {
    const actual = await rows(`SELECT TABLE_NAME AS tbl, INDEX_NAME AS idx,
      GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX) AS fields
      FROM information_schema.STATISTICS
      WHERE TABLE_SCHEMA=DATABASE() AND NON_UNIQUE=0
      GROUP BY TABLE_NAME, INDEX_NAME`);
    const unique = new Set(actual.map(r => r.tbl + '.' + r.idx + ':' + r.fields));
    for (const index of indexes) assert(unique.has(index), 'Missing unique index ' + index);
  }

  const [identity] = await rows("SELECT DATABASE() AS dbname, SUBSTRING_INDEX(CURRENT_USER(),'@',1) AS account");
  assert(identity.dbname === dbName && identity.account === dbName, 'Refusing a non-QA connection');
  await count('information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE()', 0);
  await db.execute("SET SESSION time_zone='+00:00'");
  for (const sql of fixtures) await db.execute(sql);

  // The duplicate interrupts migration after MySQL auto-commits the new
  // columns. Restarting must backfill history despite their presence.
  await assert.rejects(ensureInboxSchema(db), { code: 'INBOX_DUPLICATES_UQ_GM_GROUP_USER' });
  await count('group_members WHERE history_after_id=0', 3);
  await count("group_members WHERE group_id=1 AND user_id='reader'", 2);
  await count("group_members WHERE id=1 AND role='admin' AND left_at IS NOT NULL", 1);
  await count("group_members WHERE id=2 AND role='member' AND left_at IS NULL", 1);
  // Simulate an operator resolving a misassigned row. Neither record is deleted.
  await db.execute('UPDATE group_members SET group_id=2 WHERE id=2');

  await ensureInboxSchema(db);
  await ensurePeerSchema(db);
  await count("community_reports WHERE id=1 AND owner_id IS NULL AND first_response_at IS NULL AND alert_hours=0",1);
  await count("information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('peer_hides','peer_enrollment','peer_rule_acceptance','peer_funnel_daily','peer_safety_daily')",5);
  await count("information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='messages' AND INDEX_NAME='uq_dm_draft_send' AND NON_UNIQUE=0",3);
  await verifyIndexes();
  await count("messages WHERE id=1 AND status='draft' AND receipt_at IS NULL", 1);
  await count('community_notifications WHERE id=1 AND message IS NULL', 1);
  await count('push_subscriptions WHERE session_id IS NULL AND endpoint_hash IS NULL', 2);
  await count('group_members WHERE id=1 AND history_after_id=8 AND last_read_message_id=0', 1);
  await count('group_members WHERE id=3 AND history_after_id=0', 1);
  await count("spellful_data_migrations WHERE name='inbox_group_history_ids_v1'", 1);

  // A rejoin must reuse the same membership and hide earlier same-second rows.
  await db.execute(`INSERT INTO group_messages(id,group_id,created_at,idempotency_key) VALUES
    (20,1,'2025-01-05','before'),(21,1,'2025-01-05','join'),(22,1,'2025-01-05','after')`);
  await db.execute(`INSERT INTO group_members
    (group_id,user_id,role,history_after_id,last_read_message_id,history_visible_from)
    VALUES (1,'reader','member',20,21,'2025-01-05')
    ON DUPLICATE KEY UPDATE role='member',left_at=NULL,joined_at=NOW(),
      history_visible_from=VALUES(history_visible_from),history_after_id=VALUES(history_after_id),
      last_read_message_id=VALUES(last_read_message_id)`);
  for (const content of ['old', 'replacement']) {
    await db.execute(`INSERT INTO conversation_drafts (user_id,group_id,content) VALUES ('reader',1,?)
      ON DUPLICATE KEY UPDATE content=VALUES(content), updated_at=NOW()`, [content]);
  }
  await db.execute("INSERT INTO messaging_notes (user_id,note_text,expires_at_ms) VALUES ('reader','The Moon',1800000000000)");
  await db.execute("INSERT INTO user_public_keys (user_id,public_key) VALUES ('reader','fixture')");
  await db.execute("INSERT INTO message_user_hidden VALUES ('reader',1),('reader',2)");
  await db.execute("INSERT INTO messaging_restrictions (report_id,user_id) VALUES (7,'reader')");
  await db.execute("INSERT INTO push_subscriptions(id,session_id,endpoint_hash) VALUES (3,'browser',REPEAT('a',64))");
  await assert.rejects(db.execute("INSERT INTO push_subscriptions(id,session_id) VALUES (4,'unknown')"),
    { code: 'ER_NO_REFERENCED_ROW_2' });
  await assert.rejects(db.execute("INSERT INTO push_subscriptions(id,endpoint_hash) VALUES (5,REPEAT('a',64))"),
    { code: 'ER_DUP_ENTRY' });

  await ensureInboxSchema(db);
  await ensurePeerSchema(db);
  await count("community_reports WHERE id=1 AND owner_id IS NULL AND first_response_at IS NULL AND alert_hours=0",1);
  await count("information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('peer_hides','peer_enrollment','peer_rule_acceptance','peer_funnel_daily','peer_safety_daily')",5);
  await count("information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='messages' AND INDEX_NAME='uq_dm_draft_send' AND NON_UNIQUE=0",3);
  await verifyIndexes();
  await count('group_members', 3);
  await count("group_members WHERE id=1 AND role='member' AND left_at IS NULL AND last_read_message_id=21", 1);
  const visible = await rows(`SELECT m.id FROM group_messages m JOIN group_members gm ON gm.group_id=m.group_id
    WHERE gm.id=1 AND m.id>gm.history_after_id AND m.created_at>=gm.history_visible_from ORDER BY m.id`);
  assert.deepEqual(visible.map(row => row.id), [21,22]);
  await count("conversation_drafts WHERE user_id='reader' AND group_id=1 AND content='replacement'", 1);
  await count("conversation_drafts WHERE user_id='reader' AND group_id IS NULL", 2);
  await count("messaging_notes WHERE user_id='reader' AND note_text='The Moon' AND expires_at_ms=1800000000000", 1);
  await count("user_public_keys WHERE user_id='reader' AND public_key='fixture'", 1);
  await count('push_subscriptions WHERE session_id IS NULL AND endpoint_hash IS NULL', 2);
  await count("push_subscriptions WHERE session_id='browser'", 1);

  await db.execute("DELETE FROM session WHERE id='browser'");
  await count('push_subscriptions', 2);
  await db.execute('DELETE FROM messages WHERE id=1');
  await count('message_user_hidden WHERE message_id=1', 0);
  await count('message_user_hidden WHERE message_id=2', 1);
  await db.execute("DELETE FROM user WHERE id='reader'");
  for (const table of ['messaging_notes','user_public_keys','message_user_hidden','messaging_restrictions']) await count(table, 0);
  console.log('Inbox upgrade passed twice, including duplicate recovery, history, drafts, subscriptions and cascades.');
}

const db = await createConnection({ ssl: { rejectUnauthorized: false },
  host: '127.0.0.1', port: Number(port), user: dbName, database: dbName, password,
  connectTimeout: 10_000, multipleStatements: false,
});
try {
  await verify(db);
} finally {
  await db.end();
}
