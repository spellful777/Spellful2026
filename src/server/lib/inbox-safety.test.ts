// @vitest-environment node
import { DatabaseSync } from 'node:sqlite';
import { MySqlDialect } from 'drizzle-orm/mysql-core';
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
import groupHistory from '@/server/api/groups/[id]/messages/GET';
import groupList from '@/server/api/groups/GET';
import moderate from '@/server/api/admin/messaging/reports/[id]/PATCH';
import register, {publicPoint} from '@/server/api/keys/POST';
import {ensureInboxSchema} from '@/server/db/inbox-migration';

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
    CREATE TABLE community_blocks(blocker_id TEXT,blocked_id TEXT);
    CREATE TABLE coven_connections(requester_id TEXT,receiver_id TEXT,status TEXT);
    CREATE TABLE messaging_restrictions(report_id INTEGER PRIMARY KEY,user_id TEXT);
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
    CREATE TABLE message_reports(id INTEGER PRIMARY KEY, reported_user_id TEXT,status TEXT, reviewed_by TEXT,reviewed_at TEXT);
    INSERT INTO message_reports VALUES(1,'sender','pending',NULL,NULL);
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

it('runs additive migration once and leaves old subscriptions unbound',async()=>{
  const cols=['user','session'].map(tbl=>({tbl,col:'id',cs:'utf8mb4',coll:'utf8mb4_unicode_ci'}));
  const conn={query:vi.fn(async (query:string)=>query.includes('GET_LOCK') ? [[{acquired:1}]]:[cols]),
    execute:vi.fn(async (query:string)=>{
      const match=query.match(/ALTER TABLE (\w+)\s+ADD COLUMN (\w+)/);
      if (match) cols.push({tbl:match[1],col:match[2],cs:'',coll:''});
    })};
  const migrate=()=>ensureInboxSchema(conn as unknown as Parameters<typeof ensureInboxSchema>[0]);
  await migrate();
  expect(cols).toHaveLength(8);
  expect(conn.execute.mock.calls.some(([q])=>/UPDATE push_subscriptions/.test(q))).toBe(false);
  conn.execute.mockClear();
  await migrate();
  expect(conn.execute.mock.calls.every(([q])=>q.includes('CREATE TABLE IF NOT EXISTS'))).toBe(true);
});
