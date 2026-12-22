// Only stand-alone use. Never take a connection URL or database name from the caller.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { generateMySQLDrizzleJson, generateMySQLMigration } from 'drizzle-kit/api';
import mysql, { type Connection, type RowDataPacket } from 'mysql2/promise';
import * as schema from '../src/server/db/schema.ts';

let stage = 'guards';
const addedTables = ['peer_enrollment', 'peer_hides', 'peer_rule_acceptance', 'peer_funnel_daily', 'peer_safety_daily',
  'message_user_hidden', 'messaging_restrictions', 'user_public_keys'];
const addedFields: Record<string, string[]> = {
  user: ['peer_verified_at'],
  community_reports: ['owner_id', 'first_response_at', 'escalated_at', 'alert_hours'],
  messages: ['receipt_at', 'source_draft_id'],
  group_members: ['history_after_id', 'last_read_message_id'],
  push_subscriptions: ['session_id', 'endpoint_hash'],
  community_notifications: ['message'],
};

// Construct an older *shape*, never a copy of customer data. Keep the application's
// ordinary foreign keys so deletes exercise the same cascades as the Drizzle schema.
async function priorFixture() {
  stage = 'fixture';
  const snapshot = await generateMySQLDrizzleJson(schema);
  for (const key of addedTables) delete snapshot.tables[key];
  for (const [key, fields] of Object.entries(addedFields)) {
    const table = snapshot.tables[key];
    for (const col of fields) delete table.columns[col];
    for (const [name, fk] of Object.entries(table.foreignKeys))
      if (fk.columnsFrom.some(c => fields.includes(c))) delete table.foreignKeys[name];
    for (const [name, idx] of Object.entries(table.indexes))
      if (idx.columns.some(c => fields.includes(c))) delete table.indexes[name];
  }
  snapshot.tables.community_reports.columns.target_type.type = 'varchar(10)';
  for (const [name, table] of Object.entries(snapshot.tables)) {
    for (const fk of Object.values(table.foreignKeys)) {
      assert(snapshot.tables[fk.tableTo], 'Missing referenced table for ' + name);
      for (const col of fk.columnsTo) assert(snapshot.tables[fk.tableTo].columns[col]);
      for (const col of fk.columnsFrom) assert(table.columns[col]);
    }
  }
  for (const table of ['user', 'session', 'messages', 'group_messages', 'conversation_drafts',
    'community_reports', 'community_posts', 'community_categories', 'spark_media_uploads'])
    assert(snapshot.tables[table], table);
  const statements = await generateMySQLMigration(await generateMySQLDrizzleJson({}), snapshot);
  assert(statements.length > 0);
  for (const statement of statements) {
    assert(/^(?:CREATE (?:TABLE|(?:UNIQUE )?INDEX)|ALTER TABLE .* ADD CONSTRAINT) /.test(statement));
    assert(!/`[a-zA-Z0-9_]{65,}`/.test(statement), 'Identifier too long for MySQL');
  }
  for (const [table, fields] of Object.entries(addedFields)) {
    const ddl = statements.find(s => s.startsWith('CREATE TABLE `' + table + '` '));
    assert(ddl);
    for (const col of fields) assert(!ddl.includes('`' + col + '`'));
  }
  console.info('PASS synthetic prior schema generated', Object.keys(snapshot.tables).length, 'tables');
  return statements;
}

async function seed(conn: Connection) {
  for (const id of ['a', 'b', 'c']) await conn.execute(
    'INSERT INTO user (id, name, email, message_permission) VALUES (?,?,?,?)',
    [id, 'Synthetic ' + id, id + '@example.invalid', id === 'a' ? 'nobody' : 'connections']);
  await conn.query("INSERT INTO session (id,user_id,token,expires_at) VALUES ('sa','a','fixture-a',NOW()+INTERVAL 1 DAY),('sb','b','fixture-b',NOW()+INTERVAL 1 DAY)");
  await conn.query("INSERT INTO push_subscriptions (user_id,endpoint,p256dh,auth) VALUES ('a','https://example.invalid/a','fixture','fixture'),('b','https://example.invalid/b','fixture','fixture')");
  await conn.query("INSERT INTO conversations (id,participant1_id,participant2_id) VALUES (101,'a','b'),(102,'b','c')");
  await conn.query(`INSERT INTO messages (id,conversation_id,sender_id,ciphertext,iv,status)
    VALUES (201,101,'a','fixture','fixture','draft'),(202,101,'b','fixture','fixture','sent'),(203,102,'c','fixture','fixture','sent')`);
  await conn.query("INSERT INTO conversation_drafts (user_id,conversation_id,content) VALUES ('a',101,'fixture'),('b',102,'fixture')");
  await conn.query("INSERT INTO group_conversations (id,name,created_by) VALUES (301,'Fixture','a')");
  await conn.query(`INSERT INTO group_members (group_id,user_id,role,history_visible_from)
    VALUES (301,'a','admin',NOW() - INTERVAL 3 DAY),(301,'b','member',NOW() - INTERVAL 1 DAY)`);
  await conn.query(`INSERT INTO group_messages (id,group_id,sender_id,content,created_at)
    VALUES (401,301,'a','fixture',NOW()-INTERVAL 2 DAY),(402,301,'b','fixture',NOW())`);
  await conn.query("INSERT INTO community_reports (reporter_id,target_type,target_id,reason) VALUES ('b','post',1,'spam')");
}

async function rehearse(conn: Connection) {
  const count = async (from: string, expected: number) => {
    const [rows] = await conn.query<RowDataPacket[]>('SELECT COUNT(*) AS n FROM ' + from);
    assert.equal(Number(rows[0].n), expected, from);
  };
  const shape = async () => {
    const [cols] = await conn.query(`SELECT TABLE_NAME,COLUMN_NAME,COLUMN_TYPE,IS_NULLABLE,COLUMN_DEFAULT
      FROM information_schema.columns WHERE table_schema=DATABASE() ORDER BY table_name,ordinal_position`);
    const [keys] = await conn.query(`SELECT TABLE_NAME,INDEX_NAME,SEQ_IN_INDEX,COLUMN_NAME,NON_UNIQUE
      FROM information_schema.statistics WHERE table_schema=DATABASE() ORDER BY table_name,index_name,seq_in_index`);
    return {cols, keys};
  };
  const { runStartupMigration } = await import('../src/server/db/migrate-startup.ts');
  let first;
  for (const pass of [1,2]) {
    stage = 'startup-' + pass;
    await runStartupMigration();
    for (const table of addedTables)
      await count(`information_schema.tables WHERE table_schema=DATABASE() AND table_name='${table}'`, 1);
    for (const [table, fields] of Object.entries(addedFields))
      for (const column of fields) await count(`information_schema.columns WHERE table_schema=DATABASE()
        AND table_name='${table}' AND column_name='${column}'`, 1);
    await count("information_schema.columns WHERE table_schema=DATABASE() AND table_name='community_reports' AND column_name='target_type' AND character_maximum_length>=20",1);
    for (const [index, size] of Object.entries({idx_peer_expiry:1,idx_pending_age:4, uq_dm_draft_send:3, uq_push_endpoint_hash:1}))
      await count(`information_schema.statistics WHERE table_schema=DATABASE() AND index_name='${index}'`, size);
    await count("community_reports WHERE reporter_id='b' AND owner_id IS NULL AND first_response_at IS NULL AND status='pending'",1);
    await count("user WHERE id='a' AND message_permission='nobody'",1);
    await count("messages WHERE id=201 AND status='draft' AND receipt_at IS NULL AND source_draft_id IS NULL",1);
    await count('push_subscriptions WHERE session_id IS NULL AND endpoint_hash IS NULL',2);
    await count("group_members WHERE group_id=301 AND user_id='b' AND history_after_id=401",1);
    const current = await shape();
    if (pass === 1) first = current;
    else assert.deepEqual(current, first, 'schema changed on second startup');
    assert.equal(errors.length,0,'startup errors');
    console.info('PASS startup',pass);
  }
  stage = 'T20-enrollment';
  const { verifiedAt, reciprocal, pruneEnrollments } = await import('../src/server/lib/peer-metrics.ts');
  await conn.query("UPDATE user SET email_verified=1, is_internal_qa=0 WHERE id IN ('a','b','c')");
  for (const id of ['a','b','c']) await verifiedAt(id);
  await count("user WHERE id IN ('a','b','c') AND peer_verified_at IS NOT NULL",3);
  // Only A is a current, consenting member. B is opted out. C is past retention.
  await conn.query("UPDATE user SET peer_verified_at=UTC_TIMESTAMP()-INTERVAL 15 DAY WHERE id='c'");
  await conn.query(`INSERT INTO peer_enrollment(user_id,mask,expires_at)
    SELECT id,IF(id='b',128,0),peer_verified_at+INTERVAL 14 DAY FROM user WHERE id IN ('a','b','c')`);
  await reciprocal('a','a');
  await reciprocal('b','a');
  await reciprocal('c','b');
  await count("peer_funnel_daily WHERE event_name='peer_reciprocated'",0);
  await Promise.all([reciprocal('a','b'),reciprocal('a','c')]);
  await reciprocal('a','b');
  await count("peer_funnel_daily WHERE event_name='peer_reciprocated'",1);
  await count("peer_funnel_daily WHERE event_name='peer_reciprocated' AND total=1",1);
  await count("peer_enrollment WHERE user_id='a' AND (mask & 2)=2",1);
  await pruneEnrollments();
  await count("peer_enrollment WHERE user_id='c'",0);
  await count("user WHERE id='c' AND peer_verified_at IS NULL",1);
  await count("peer_enrollment WHERE user_id IN ('a','b')",2);
  assert.equal(errors.length,0,'metric errors');
  console.info('PASS T20 reciprocity deduplication, opt-out and expiry');
  stage = 'deletion-fixture';
  await conn.query("INSERT INTO peer_hides (viewer_id, member_id) VALUES ('b','a'),('a','c')");
  await conn.query("INSERT INTO peer_rule_acceptance (user_id,version,locale) VALUES ('a','fixture','en')");
  await conn.query("INSERT INTO message_user_hidden (user_id,message_id) VALUES ('b',202)");
  await conn.query("INSERT INTO user_public_keys (user_id,public_key) VALUES ('a','fixture')");
  await conn.query("INSERT INTO community_posts (id,user_id,category_id,title,body) SELECT 9001,'a',id,'fixture','fixture' FROM community_categories LIMIT 1");
  await conn.query("INSERT INTO spark_media_uploads (id,user_id,post_id,kind) VALUES ('media-a','a',9001,'photo')");
  await conn.query("UPDATE push_subscriptions SET session_id='sa' WHERE user_id='a'");
  const { runDeletionPurge } = await import('../src/server/lib/deletion-purge.ts');
  const preserved = async () => {
    for (const from of ["user WHERE id='a'", "session WHERE user_id='a'", "push_subscriptions WHERE user_id='a'",
      "community_posts WHERE id=9001","spark_media_uploads WHERE user_id='a'", "group_conversations WHERE created_by='a' AND id=301"])
      await count(from, 1);
    await count('messages WHERE conversation_id=101',2);
    await count("audit_events WHERE action='account.purged'",0);
  };
  stage = 'cancel';
  await conn.query("UPDATE user SET deletion_requested_at=NOW() WHERE id='a'");
  await count("user WHERE id='a' AND deletion_requested_at IS NOT NULL",1);
  await conn.query("UPDATE user SET deletion_requested_at=NULL WHERE id='a'");
  await runDeletionPurge();
  await count("user WHERE id='a' AND deletion_requested_at IS NULL",1);
  await preserved();
  stage = 'grace-period';
  await conn.query("UPDATE user SET deletion_requested_at=NOW()-INTERVAL 29 DAY WHERE id='a'");
  await runDeletionPurge();
  await preserved();
  console.info('PASS cancellation and day 29');
  await conn.query("UPDATE user SET deletion_requested_at=NOW()-INTERVAL 31 DAY WHERE id='a'");
  for (const pass of [1,2]) {
    stage = 'expired-purge-' + pass;
    await runDeletionPurge();
    for (const from of ["user WHERE id='a'","session WHERE user_id='a'","push_subscriptions WHERE user_id='a'",
      "user_public_keys WHERE user_id='a'",'messages WHERE conversation_id=101','conversations WHERE id=101',
      'conversation_drafts WHERE conversation_id=101','message_user_hidden WHERE message_id=202',
      "group_members WHERE user_id='a'","group_messages WHERE sender_id='a'",'community_posts WHERE id=9001',
      "spark_media_uploads WHERE id='media-a'", "peer_hides WHERE viewer_id='a' OR member_id='a'",
      "peer_enrollment WHERE user_id='a'", "peer_rule_acceptance WHERE user_id='a'"]) await count(from,0);
    for (const from of ["peer_enrollment WHERE user_id='b'", "peer_funnel_daily WHERE event_name='peer_reciprocated' AND total=1",
      "session WHERE id='sb'", "push_subscriptions WHERE user_id='b'", 'messages WHERE id=203',
      'conversation_drafts WHERE conversation_id=102', "group_conversations WHERE id=301 AND created_by='b'",
      "group_members WHERE group_id=301 AND user_id='b' AND role='admin'", "group_messages WHERE id=402",
      "audit_events WHERE action='account.purged' AND target_id IS NULL"]) await count(from,1);
    assert.equal(errors.length,0,'purge errors');
    console.info('PASS day 31 purge',pass);
  }
}

const errors: string[] = [];
async function main() {
  const mode = process.argv[2];
  assert(process.argv.length === 3 && (mode === '--check' || mode === '--run'), 'Specify --check or --run');
  if (mode === '--check') return void await priorFixture();
  const password = process.env.SPELLFUL_PEER_TEST_PASSWORD;
  const port = Number(process.env.SPELLFUL_PEER_TEST_PORT);
  assert(process.env.SPELLFUL_DISPOSABLE_DB === 'yes' && password && Number.isInteger(port) &&
    port > 1024 && port < 65536 && port !== 3306, 'Require opt-in, nonstandard local port and test password');
  const statements = await priorFixture();
  const database = 'spellful_peer_test_' + randomUUID().replaceAll('-','');
  const host = '127.0.0.1', user = 'spellful_peer_test';
  stage = 'connect';
  const conn = await mysql.createConnection({host, user, password, port, ssl: {rejectUnauthorized:false}});
  let created = false;
  let temp: string | undefined;
  let closePool: (()=>Promise<void>) | undefined;
  const report = console.error;
  const warn = console.warn;
  try {
    stage = 'create-isolated-database';
    assert(/^spellful_peer_test_[a-f0-9]{32}$/.test(database));
    await conn.query('CREATE DATABASE `' + database + '` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci');
    created = true;
    await conn.query('USE `' + database + '`');
    const [config] = await conn.query<RowDataPacket[]>('SELECT DATABASE() AS db, NOW() = UTC_TIMESTAMP() AS utc, VERSION() AS version');
    assert.equal(config[0].db,database);
    assert.equal(Number(config[0].utc),1,'test server must use UTC');
    console.info('Disposable database engine',String(config[0].version).match(/^[\d.]+/)?.[0]);
    temp = await mkdtemp(join(tmpdir(),'peer-proof-'));
    await writeFile(join(temp,'config.json'), JSON.stringify({DATABASE:{VALUE:{
      HOST:host,USERNAME:user,PASSWORD:password,PORT:port,NAME:database,
    }}}), {mode:0o600});
    process.env.NOMAD_TASK_DIR = temp;
    const {getDatabaseCredentials} = await import('../src/server/db/config.ts');
    assert.deepEqual(getDatabaseCredentials(),{host,user,password,port,database},'Unexpected fixture configuration');
    stage = 'install-prior-schema';
    for (const statement of statements) await conn.query(statement);
    stage = 'seed';
    await seed(conn);
    closePool = (await import('../src/server/db/client.ts')).closeConnection;
    // Migration and purge log and catch some failures. Treat all of them as test failures.
    console.error = value => {
      const safe = String(value).match(/startup\.migration\.failed step=[\w-]+ code=[\w-]+|(?:startup\.migration|deletion\.purge)\.[\w.]+/)?.[0];
      errors.push(safe ?? 'unclassified server error');
    };
    console.warn = value => {
      if (/^peer\./.test(String(value))) errors.push('peer counter error');
    };
    await rehearse(conn);
  } finally {
    console.error = report;
    console.warn = warn;
    try {
      await closePool?.();
    } finally {
      try {
        if (temp) await rm(temp,{recursive:true, force:true});
      } finally {
        try {
          if (created && /^spellful_peer_test_[a-f0-9]{32}$/.test(database))
            await conn.query('DROP DATABASE `' + database + '`');
        } finally { await conn.end(); }
      }
    }
  }
  console.info('PASS test database and credentials removed');
}

main().catch(error => {
  const reason = error instanceof assert.AssertionError ? error.message.split('\n')[0].slice(0,140)
    : String(error?.code ?? 'UNKNOWN').replace(/[^A-Z0-9_]/g,'');
  console.error('FAIL', stage, reason, errors);
  process.exitCode = 1;
});
