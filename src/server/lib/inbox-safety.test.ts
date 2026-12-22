// @vitest-environment node
import { DatabaseSync } from 'node:sqlite';
import { getTableConfig, MySqlDialect } from 'drizzle-orm/mysql-core';
import { sql, type SQL } from 'drizzle-orm';
import { describe,it,expect,vi,beforeEach,afterEach } from 'vitest';
import type {Request,Response} from 'express';

const mocks = vi.hoisted(()=>({
  execute:vi.fn(), transaction:vi.fn(), insert:vi.fn(), values:vi.fn(),
  session:{user:{id:'admin',platformRole:'admin'}},
}));
vi.mock('@/server/db/client.js',()=>({db:mocks}));
vi.mock('@/server/lib/auth-session.js',()=>({getAuthSession:async()=>mocks.session}));
import { canInvite, usableInvitation } from './group-access';
import { denialFor, messagingDefaults, validConfigPatch } from './messaging-enforcement';
import leave from '@/server/api/groups/[id]/leave/POST';
import groupHistory from '@/server/api/groups/[id]/messages/GET';
import groupList from '@/server/api/groups/GET';
import moderate from '@/server/api/admin/messaging/reports/[id]/PATCH';
import register, {publicPoint} from '@/server/api/keys/POST';
import {ensureInboxSchema} from '@/server/db/inbox-migration';
import {
  messageRequests, groupMembers, groupInvitations, groupMessages, groupUserState,
  conversationDrafts, pushSubscriptions,
} from '@/server/db/schema';

const dialect = new MySqlDialect();
let database:DatabaseSync;
beforeEach(()=>{
  vi.clearAllMocks();
  mocks.session.user.platformRole='admin';
  mocks.transaction.mockImplementation(fn=>fn(mocks));
  mocks.insert.mockReturnValue({values:mocks.values});
  database=new DatabaseSync(':memory:');
  database.exec(`
    CREATE TABLE user(id TEXT PRIMARY KEY, deletion_requested_at TEXT, name TEXT, username TEXT, image TEXT);
    CREATE TABLE messaging_privacy_settings(user_id TEXT,group_invite_permission TEXT);
    CREATE TABLE peer_hides(viewer_id TEXT,member_id TEXT);
    CREATE TABLE community_blocks(blocker_id TEXT,blocked_id TEXT);
    CREATE TABLE coven_connections(requester_id TEXT,receiver_id TEXT,status TEXT);
    CREATE TABLE messaging_restrictions(report_id INTEGER PRIMARY KEY,user_id TEXT);
    CREATE TABLE conversation_drafts(group_id INTEGER,user_id TEXT);
    CREATE TABLE group_members(user_id TEXT,group_id INTEGER,left_at TEXT,role TEXT,joined_at TEXT,
      history_visible_from TEXT,history_after_id INTEGER DEFAULT 0,last_read_message_id INTEGER DEFAULT 0);
    CREATE TABLE group_conversations(id INTEGER PRIMARY KEY, name TEXT,description TEXT,avatar_url TEXT, created_by TEXT,
      history_policy TEXT,created_at TEXT,updated_at TEXT);
    CREATE TABLE group_user_state(group_id INTEGER,user_id TEXT,is_muted INTEGER,is_pinned INTEGER,is_archived INTEGER);
    CREATE TABLE group_messages(id INTEGER PRIMARY KEY,group_id INTEGER,sender_id TEXT,content TEXT,system_message TEXT,
      reply_to_id INTEGER,created_at TEXT DEFAULT '2026-12-01',edited_at TEXT,deleted_at TEXT);
    CREATE TABLE group_invitations(group_id INTEGER,invitee_id TEXT,inviter_id TEXT,status TEXT);
    INSERT INTO user(id) VALUES ('sender'),('recipient'),('other');
    INSERT INTO group_members (user_id,group_id) VALUES ('sender',1);
    INSERT INTO group_invitations VALUES (1,'recipient','sender','pending');
    CREATE TABLE message_reports(id INTEGER PRIMARY KEY, reported_user_id TEXT,status TEXT, reviewed_by TEXT,reviewed_at TEXT,created_at TEXT);
    INSERT INTO message_reports VALUES(1,'sender','pending',NULL,NULL,CURRENT_TIMESTAMP);
  `);
  mocks.execute.mockImplementation(async (query:SQL)=>{
    const built=dialect.sqlToQuery(query);
    const statement = database.prepare(built.sql.replace(/ FOR UPDATE/g,'').replace(/NOW\(\)/g,'CURRENT_TIMESTAMP'));
    const params = built.params.map(value => {
      if (value === null || typeof value === 'number' || typeof value === 'string' || typeof value === 'bigint') return value;
      throw new TypeError('Unsupported test database parameter');
    });
    if (/^\s*SELECT/i.test(built.sql)) return [statement.all(...params)];
    return [{affectedRows:statement.run(...params).changes}];
  });
});
afterEach(()=>database.close());
function response(){
  const res={json:vi.fn(),status:vi.fn()};
  res.status.mockReturnValue(res);
  return res;
}

describe('invitation privacy',()=>{
  it('requires opt-in and repeats current checks on existing invitations',async()=>{
    const allowed=()=>canInvite(mocks as unknown as Parameters<typeof canInvite>[0],'sender',['recipient','other']);
    const pending=async()=> (await mocks.execute(sql`SELECT * FROM group_invitations gi WHERE ${usableInvitation('recipient')}`))[0].length;
    expect(await allowed()).toBe(true);
    database.exec("INSERT INTO messaging_privacy_settings VALUES('recipient','connections')");
    expect(await allowed()).toBe(false);
    expect(await pending()).toBe(0);
    database.exec("INSERT INTO coven_connections VALUES('recipient','sender','accepted')");
    expect(await allowed()).toBe(true);
    expect(await pending()).toBe(1);
    database.exec("INSERT INTO community_blocks VALUES('sender','recipient')");
    expect(await allowed()).toBe(false);
    expect(await pending()).toBe(0);
    database.exec("DELETE FROM community_blocks; UPDATE messaging_privacy_settings SET group_invite_permission='nobody'");
    expect(await allowed()).toBe(false);
    expect(await pending()).toBe(0);
  });
});
it('keeps group history, preview and unread badge in agreement after joining, blocking and reading', async()=>{
  database.exec(`
    INSERT INTO group_conversations(id,name) VALUES (1,'Coven');
    INSERT INTO group_members (user_id,group_id,history_visible_from,history_after_id,last_read_message_id)
      VALUES ('admin',1,'2026-12-01',1,1);
    INSERT INTO group_messages(id,group_id,sender_id,content) VALUES (1,1,'sender','before joining'),
      (2,1,'sender','hello'),(3,1,'other','blocked');
    INSERT INTO community_blocks VALUES ('other','admin');
  `);
  const page=async()=>{
    const res=response();
    await groupList({} as Request,res as unknown as Response);
    return res.json.mock.calls[0][0].groups[0];
  };
  const history=response();
  await groupHistory({params:{id:'1'},query:{}} as Request<{id:string}>,history as unknown as Response);
  expect(history.json.mock.calls[0][0].messages.map((m:{id:number})=>m.id)).toEqual([2]);
  expect(await page()).toMatchObject({lastMessage:{content:'hello'},unreadCount:1});
  database.exec("UPDATE group_members SET last_read_message_id=2 WHERE user_id='admin'");
  expect((await page()).unreadCount).toBe(0);
  database.exec("UPDATE group_members SET left_at='2026-12-22' WHERE user_id='admin'");
  expect(await page()).toBeUndefined();
});

it('leaves the oldest active member in charge, expires invitations and refuses stale group reads',async()=>{
  database.exec(`
    INSERT INTO user(id) VALUES('admin');
    INSERT INTO group_conversations(id,created_by) VALUES(1,'admin');
    UPDATE group_members SET role='member', joined_at='2026-01-02';
    INSERT INTO group_members(user_id,group_id,role,joined_at) VALUES('admin',1,'admin','2026-01-01'), ('other',1,'member','2026-01-03');
    INSERT INTO group_invitations VALUES(1,'other','admin','pending');
    INSERT INTO conversation_drafts VALUES(1,'admin');
  `);
  const req={params:{id:'1'}, query:{}} as Request<{id:string}>;
  const result=response();
  await leave(req,result as unknown as Response);
  expect(result.json).toHaveBeenCalledWith({ok:true});
  expect(database.prepare("SELECT user_id FROM group_members WHERE role='admin'").all()).toEqual([{user_id:'sender'}]);
  expect(database.prepare('SELECT created_by FROM group_conversations').get()?.created_by).toBe('sender');
  expect(database.prepare("SELECT status FROM group_invitations WHERE inviter_id='admin'").get()?.status).toBe('declined');
  expect(database.prepare('SELECT * FROM conversation_drafts').all()).toHaveLength(0);
  await groupHistory(req,result as unknown as Response);
  expect(result.status).toHaveBeenCalledWith(404);
});

it('excludes a hidden group author from messages, previews and badges without blocking unrelated members', async()=>{
  database.exec(`
    INSERT INTO group_conversations(id,name) VALUES (1,'Coven');
    INSERT INTO group_members(user_id,group_id,history_visible_from) VALUES('admin',1,'2026-12-01');
    INSERT INTO group_messages(id,group_id,sender_id,content) VALUES(1,1,'other','allowed'),(2,1,'sender','hidden');
    INSERT INTO peer_hides VALUES('admin','sender');
  `);
  const history=response(),list=response();
  await groupList({} as Request,list as unknown as Response);
  await groupHistory({params:{id:'1'},query:{}} as Request<{id:string}>,history as unknown as Response);
  expect(history.json.mock.calls[0][0].messages.map((m:{id:number})=>m.id)).toEqual([1]);
  expect(list.json.mock.calls[0][0].groups[0]).toMatchObject({lastMessage:{content:'allowed'},unreadCount:1});
});

describe('moderation',()=>{
  const act=async(action:string)=>{
    const res=response();
    await moderate({params:{id:'1'},body:{action}} as Request<{id:string}>,res as unknown as Response);
    return res;
  };
  it('creates enforceable restrictions and can lift only the selected decision',async()=>{
    expect((await act('restrict')).json).toHaveBeenCalledWith({ok:true,action:'restrict'});
    expect(database.prepare('SELECT * FROM messaging_restrictions').all()).toHaveLength(1);
    expect((await act('warn')).status).toHaveBeenCalledWith(409);
    await act('lift');
    expect(database.prepare('SELECT * FROM messaging_restrictions').all()).toHaveLength(0);
  });
  it('keeps a restriction reviewable after the original reporter is purged',async()=>{
    await act('restrict');
    database.exec('DELETE FROM message_reports');
    expect((await act('lift')).json).toHaveBeenCalledWith({ok:true,action:'lift'});
    expect(database.prepare('SELECT * FROM messaging_restrictions').all()).toHaveLength(0);
  });
  it('denies non-admins and sends one private warning without disclosing the reporter',async()=>{
    mocks.session.user.platformRole='member';
    expect((await act('warn')).status).toHaveBeenCalledWith(403);
    expect(mocks.transaction).not.toHaveBeenCalled();
    mocks.session.user.platformRole='admin';
    await act('warn');
    expect(mocks.values).toHaveBeenCalledWith({type:'mod_notice',userId:'sender',message:expect.stringContaining('warned')});
    expect(mocks.values).toHaveBeenCalledTimes(2);
  });
  it('honors all pause switches, account restrictions and minimum age',()=>{
    const me={role:'member',age:2,restricted:0};
    for (const kind of ['dm','share','group'] as const){
      expect(denialFor(me,kind,messagingDefaults)).toBeNull();
      expect(denialFor({...me,restricted:1},kind,messagingDefaults)).toBeTruthy();
      expect(denialFor(me,kind,{...messagingDefaults, minAccountAgeDays:3})).toBeTruthy();
      expect(denialFor(me,kind,{...messagingDefaults, blockedRoles:['member']})).toBeTruthy();
    }
    expect(denialFor(me,'share',{...messagingDefaults,dmEnabled:false})).toBeTruthy();
    expect(denialFor(me,'share',{...messagingDefaults,richCardsEnabled:false})).toBeTruthy();
    expect(denialFor(me,'group',{...messagingDefaults,groupsEnabled:false})).toBeTruthy();
    expect(validConfigPatch({dmEnabled:'false'})).toBe(false);
    expect(validConfigPatch({maxGroupSize:3})).toBe(true);
  });
});

it('rejects private material, a stale login and a second key without overwriting the first',async()=>{
  const make=()=>crypto.subtle.generateKey({name:'ECDH',namedCurve:'P-256'},true,['deriveKey']);
  const pair=await make();
  const original=publicPoint(JSON.stringify(await crypto.subtle.exportKey('jwk',pair.publicKey)));
  const next=JSON.stringify(await crypto.subtle.exportKey('jwk',(await make()).publicKey));
  expect(()=>publicPoint('{"kty":"EC"}')).toThrow();
  const privateJwk=JSON.stringify(await crypto.subtle.exportKey('jwk',pair.privateKey));
  expect(()=>publicPoint(privateJwk)).toThrow();
  const res=response();
  await register({body:{userId:'other',publicKey:next}} as Request,res as unknown as Response);
  expect(mocks.execute).not.toHaveBeenCalled();
  mocks.execute.mockResolvedValueOnce([{}]).mockResolvedValueOnce([[{public_key:original}]]);
  await register({body:{userId:'admin',publicKey:next}} as Request,res as unknown as Response);
  expect(res.status).toHaveBeenCalledTimes(2);
  expect(res.status).toHaveBeenLastCalledWith(409);
  expect(dialect.sqlToQuery(mocks.execute.mock.calls[0][0]).sql).not.toMatch(/update\s+public_key/i);
});

function migrationFixture() {
  const columns = [
    {tbl:'user', col:'id', cs:'utf8mb4', coll:'utf8mb4_unicode_ci'},
    {tbl:'session', col:'id', cs:'utf8mb4', coll:'utf8mb4_0900_ai_ci'},
  ];
  const indexes: {tbl:string; cols:string}[] = [];
  const state = {seeded:false, duplicate:false, interrupt:false};
  const query = vi.fn(async (q:string) => {
    if (q.includes('GET_LOCK')) return [[{acquired:1}]];
    if (q.includes('RELEASE_LOCK')) return [[]];
    if (q.includes('information_schema.COLUMNS')) return [columns];
    if (q.includes('information_schema.STATISTICS')) return [indexes];
    if (q.includes('SELECT name FROM spellful_data_migrations')) return [state.seeded ? [{}] : []];
    throw new Error('Unexpected metadata query');
  });
  const execute = vi.fn(async (q:string) => {
    const table = q.match(/ALTER TABLE (\w+)/)?.[1];
    if (table) {
      for (const [, col] of q.matchAll(/ADD COLUMN (\w+)/g)) columns.push({tbl:table,col,cs:'',coll:''});
      const key = q.match(/ADD UNIQUE KEY (\w+) \(([^)]+)\)/);
      if (key) {
        if (state.duplicate && table === 'group_members') {
          throw Object.assign(new Error('Duplicate entry: private-value'), {code:'ER_DUP_ENTRY'});
        }
        indexes.push({tbl:table,cols:key[2].split(', ').sort().join(',')});
      }
    } else if (q.startsWith('UPDATE group_members')) {
      database.exec(q.replace('UPDATE group_members gm SET gm.', 'UPDATE group_members AS gm SET '));
    } else if (q.startsWith('INSERT INTO spellful_data_migrations')) {
      if (state.interrupt) throw new Error('Lost connection');
      state.seeded = true;
    } else if (!q.startsWith('CREATE TABLE IF NOT EXISTS')) throw new Error('Unexpected migration write');
  });
  const migrate = () => ensureInboxSchema({query,execute} as unknown as Parameters<typeof ensureInboxSchema>[0]);
  return {columns,indexes,state,query,execute,migrate};
}

describe('upgrading the inbox schema', () => {
  it('repairs old installations once, leaves push sessions unbound and matches fresh indexes', async () => {
    const {migrate,execute} = migrationFixture();
    await migrate();
    const statements = execute.mock.calls.map(([q]) => q).join('\n');
    expect(statements).toContain("ADD COLUMN status VARCHAR(16) NOT NULL DEFAULT 'sent'");
    for (const col of ['read_at','delivered_at','receipt_at','idempotency_key','source_draft_id']) {
      expect(statements).toContain('ADD COLUMN ' + col);
    }
    expect(statements).toContain('ALTER TABLE messages ADD UNIQUE KEY uq_dm_draft_send (conversation_id, sender_id, source_draft_id)');
    expect(statements).toContain('session_id VARCHAR(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci NULL');
    expect(statements).toContain('user_id VARCHAR(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci');
    expect(statements).not.toMatch(/UPDATE push_subscriptions|UPDATE messages|DELETE FROM|DROP TABLE/i);
    const tables = [messageRequests,groupMembers,groupInvitations,groupMessages,groupUserState,conversationDrafts,pushSubscriptions];
    for (const table of tables) {
      const {name,indexes} = getTableConfig(table);
      for (const {config} of indexes) {
        if (!config.unique || config.name === 'uq_draft_user_conv') continue;
        const names = config.columns.map(column => 'name' in column ? column.name : '');
        expect(statements).toContain('ALTER TABLE ' + name + ' ADD UNIQUE KEY ' + config.name + ' (' + names.join(', ') + ')');
      }
    }
    execute.mockClear();
    await migrate();
    expect(execute.mock.calls.every(([q]) => q.startsWith('CREATE TABLE IF NOT EXISTS'))).toBe(true);
  });

  it('preserves existing statuses and accepts equivalent keys without rebuilding them', async () => {
    const {columns,indexes,migrate,execute} = migrationFixture();
    columns.push({tbl:'messages',col:'status',cs:'',coll:''});
    indexes.push({tbl:'group_members',cols:'group_id,user_id'});
    await migrate();
    const statements = execute.mock.calls.map(([q]) => q).join('\n');
    expect(statements).not.toMatch(/ADD COLUMN status|UPDATE messages|ADD UNIQUE KEY uq_gm_group_user/);
    expect(statements).toContain('ADD UNIQUE KEY uq_gi_group_invitee');
  });

  it('resumes an interrupted history backfill without lowering an existing boundary', async () => {
    const {state,migrate,query} = migrationFixture();
    database.exec(`
      UPDATE group_members SET history_visible_from='2026-12-01';
      INSERT INTO group_members(group_id,user_id,history_visible_from,history_after_id)
        VALUES (1,'recipient','2026-12-01',10);
      INSERT INTO group_messages(id,group_id,created_at) VALUES
        (5,1,'2026-11-01'),(6,1,'2026-12-01'),(7,2,'2026-11-01');
    `);
    state.interrupt = true;
    await expect(migrate()).rejects.toThrow('Lost connection');
    expect(query).toHaveBeenLastCalledWith(expect.stringContaining('RELEASE_LOCK'));
    expect(state.seeded).toBe(false);
    database.exec("UPDATE group_members SET history_after_id=0 WHERE user_id='sender'");
    state.interrupt = false;
    await migrate();
    expect(state.seeded).toBe(true);
    expect(database.prepare('SELECT history_after_id FROM group_members ORDER BY user_id').all())
      .toEqual([{history_after_id:10},{history_after_id:5}]);
  });

  it('stops on ambiguous rows, preserves them and releases the migration lock', async () => {
    const {state,migrate,query,execute} = migrationFixture();
    state.duplicate = true;
    await expect(migrate()).rejects.toMatchObject({
      code:'INBOX_DUPLICATES_UQ_GM_GROUP_USER', message:expect.not.stringContaining('private-value'),
    });
    expect(query).toHaveBeenLastCalledWith(expect.stringContaining('RELEASE_LOCK'));
    expect(execute.mock.calls.some(([q]) => /DELETE FROM|TRUNCATE|UPDATE group_members/i.test(q))).toBe(false);
    expect(state.seeded).toBe(false);
    state.duplicate = false;
    await migrate();
    expect(state.seeded).toBe(true);
  });
});
