// @vitest-environment node
import { DatabaseSync } from 'node:sqlite';
import type { Request, Response } from 'express';
import { MySqlDialect } from 'drizzle-orm/mysql-core';
import type { SQL } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import get from '@/server/api/keys/GET';
import post from '@/server/api/keys/POST';
import { keyVersion, publicPoint } from './dm-public-key';

const mocks = vi.hoisted(() => ({
  select: vi.fn(), execute: vi.fn(), transaction: vi.fn(), session: vi.fn(),
}));
vi.mock('@/server/db/client.js', () => ({ db: mocks }));
vi.mock('@/server/lib/auth-session.js', () => ({ getAuthSession: mocks.session }));

const dialect = new MySqlDialect();
let database: DatabaseSync;
const pair = async () => {
  const keys = await crypto.subtle.generateKey({name:'ECDH',namedCurve:'P-256'}, true, ['deriveKey']);
  return JSON.stringify(await crypto.subtle.exportKey('jwk',keys.publicKey));
};
const response = () => {
  const res = { status: vi.fn(), json: vi.fn(), setHeader: vi.fn() };
  res.status.mockReturnValue(res);
  return res;
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.session.mockResolvedValue({user:{id:'owner'}});
  database = new DatabaseSync(':memory:');
  database.exec('CREATE TABLE user_public_keys (user_id TEXT PRIMARY KEY, public_key TEXT NOT NULL)');
  mocks.select.mockReturnValue({from: () => ({where: () => ({limit: () =>
    database.prepare("SELECT public_key AS publicKey FROM user_public_keys WHERE user_id='owner'").all(),
  })})});
  mocks.transaction.mockImplementation(fn => fn(mocks));
  mocks.execute.mockImplementation(async (query: SQL) => {
    const built = dialect.sqlToQuery(query);
    const stmt = database.prepare(built.sql.replace(' FOR UPDATE','').replace('ON DUPLICATE KEY UPDATE user_id = user_id', 'ON CONFLICT DO NOTHING'));
    const params = built.params as string[];
    if (built.sql.startsWith('SELECT')) return [stmt.all(...params)];
    return [{affectedRows:stmt.run(...params).changes}];
  });
});
afterEach(() => database.close());

async function read(query: Record<string,string> = {self:'owner'}) {
  const res = response();
  await get({query} as Request, res as unknown as Response);
  return res;
}
async function write(publicKey: string, extra = {}) {
  const res = response();
  await post({body:{userId:'owner',publicKey,...extra}} as Request, res as unknown as Response);
  return res;
}

describe('session-bound messaging key directory', () => {
  it('only reports a verified missing registration to the matching signed-in account', async () => {
    expect((await read()).json).toHaveBeenCalledWith({publicKey:null,keyVersion:null});
    expect((await read({userId:'owner'})).status).toHaveBeenCalledWith(404);
    expect((await read({self:'other'})).status).toHaveBeenCalledWith(409);
    mocks.session.mockResolvedValue(null);
    expect((await read()).status).toHaveBeenCalledWith(401);
    expect((await write(await pair())).status).toHaveBeenCalledWith(401);
    expect(mocks.execute).not.toHaveBeenCalled();
  });

  it('only rotates once, with explicit consent and the current account and version', async () => {
    const original = await pair();
    const next = await pair();
    expect((await write(original)).json).toHaveBeenCalledWith({ok:true});
    const verified = await read();
    expect(verified.setHeader).toHaveBeenCalledWith('Cache-Control','private, no-store');
    const expectedKeyVersion = keyVersion(publicPoint(original));
    expect(verified.json).toHaveBeenCalledWith({publicKey:publicPoint(original),keyVersion:expectedKeyVersion});
    expect((await read({userId:'owner'})).json).toHaveBeenCalledWith({publicKey:publicPoint(original)});
    expect((await write(next)).status).toHaveBeenCalledWith(409);
    expect((await write(next, {reset:true})).status).toHaveBeenCalledWith(400);
    expect((await write(next, {expectedKeyVersion})).status).toHaveBeenCalledWith(400);
    const confirmation = {reset:true,expectedKeyVersion};
    expect((await write(next, {...confirmation,userId:'other'})).status).toHaveBeenCalledWith(409);
    expect(mocks.transaction).not.toHaveBeenCalled();
    mocks.execute.mockClear();
    expect((await write(next, confirmation)).json).toHaveBeenCalledWith({ok:true});
    expect(dialect.sqlToQuery(mocks.execute.mock.calls[0][0]).sql).toContain('FOR UPDATE');
    expect((await write(original, confirmation)).status).toHaveBeenCalledWith(409);
    expect((await read({userId:'owner'})).json).toHaveBeenCalledWith({publicKey:publicPoint(next)});
  });

  it('never exposes or silently overwrites a broken legacy row', async () => {
    database.exec("INSERT INTO user_public_keys VALUES('owner','broken')");
    const expectedKeyVersion = keyVersion('broken');
    expect((await read()).json).toHaveBeenCalledWith({publicKey:null,keyVersion:expectedKeyVersion});
    const key = await pair();
    expect((await write(key)).status).toHaveBeenCalledWith(409);
    expect((await write(key, {reset:true,expectedKeyVersion})).json).toHaveBeenCalledWith({ok:true});
  });
});
