import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import net from 'node:net';
import tls from 'node:tls';
import mysql from 'mysql2/promise';
import { databaseTlsOptions } from '../src/server/db/tls-options.mjs';
import { checkDatabaseTls, readPreflightConfiguration } from './database-tls-preflight.mjs';

let directory, certificate, server, port, context;
let authentications = 0;
const sockets = new Set();
const packet = (sequence, bytes) => {
  const header = Buffer.alloc(4); header.writeUIntLE(bytes.length, 0, 3); header[3] = sequence;
  return Buffer.concat([header, bytes]);
};

before(async () => {
  directory = mkdtempSync(join(tmpdir(), 'spellful-tls-fixture-'));
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1',
    '-subj', '/CN=localhost', '-addext', 'subjectAltName=DNS:localhost',
    '-keyout', join(directory, 'key.pem'), '-out', join(directory, 'ca.pem')], { stdio: 'ignore' });
  certificate = readFileSync(join(directory, 'ca.pem'), 'utf8');
  context = tls.createSecureContext({ key: readFileSync(join(directory, 'key.pem')), cert: certificate });
  server = net.createServer(socket => {
    sockets.add(socket); socket.on('close', () => sockets.delete(socket));
    socket.on('error', () => {});
    const flags = 1 | 8 | 512 | 2048 | 32768 | 524288; // password, database, protocol 4.1, SSL, secure auth, plugin auth
    const connectionId = Buffer.alloc(4); connectionId.writeUInt32LE(1);
    const capabilitiesLow = Buffer.alloc(2); capabilitiesLow.writeUInt16LE(flags & 0xffff);
    const capabilitiesHigh = Buffer.alloc(2); capabilitiesHigh.writeUInt16LE(flags >>> 16);
    socket.write(packet(0, Buffer.concat([
      Buffer.from([10]), Buffer.from('8.0.0-test\0'), connectionId,
      Buffer.from('12345678\0'), capabilitiesLow, Buffer.from([45, 2, 0]),
      capabilitiesHigh, Buffer.from([21]), Buffer.alloc(10),
      Buffer.from('abcdefghijkl\0mysql_native_password\0'),
    ])));
    let pending = Buffer.alloc(0);
    function receiveSslRequest(chunk) {
      pending = Buffer.concat([pending, chunk]);
      if (pending.length < 4) return;
      const size = pending.readUIntLE(0, 3) + 4;
      if (pending.length < size) return;
      // The SSL request and TLS ClientHello may share one TCP chunk. Pause the
      // flowing socket before unshifting its tail; otherwise those handshake
      // bytes are emitted with no data listener and lost before TLSSocket owns it.
      socket.pause();
      socket.removeListener('data', receiveSslRequest);
      if (pending.length > size) socket.unshift(pending.subarray(size));
      const secure = new tls.TLSSocket(socket, { isServer: true, secureContext: context });
      secure.on('error', () => {});
      let authenticated = false;
      secure.on('data', () => {
        if (authenticated) { secure.end(); return; }
        authenticated = true; authentications++;
        secure.write(packet(3, Buffer.from([0, 0, 0, 2, 0, 0, 0])));
      });
    }
    socket.on('data', receiveSslRequest);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  port = server.address().port;
});

after(async () => {
  for (const socket of sockets) socket.destroy();
  if (server) await new Promise(resolve => server.close(resolve));
  if (directory) rmSync(directory, { recursive: true, force: true });
});

function fixtureConnection(host, environment = {}) {
  return mysql.createConnection({ host, port, user: 'fixture', password: 'fixture',
    ssl: databaseTlsOptions(host, environment), connectTimeout: 3000,
    stream: () => net.connect(port, '127.0.0.1') });
}

test('real MySQL TLS rejects an untrusted certificate before authentication', async () => {
  const count = authentications;
  await assert.rejects(fixtureConnection('localhost'), /self.signed|certificate/iu);
  assert.equal(authentications, count);
});

test('real MySQL TLS authenticates with the trusted certificate and matching hostname', async () => {
  const count = authentications;
  const connection = await fixtureConnection('localhost', { SPELLFUL_DATABASE_CA_PEM: certificate });
  assert.equal(authentications, count + 1);
  await connection.end();
});

test('real MySQL TLS rejects a trusted certificate for the wrong hostname before authentication', async () => {
  const count = authentications;
  await assert.rejects(fixtureConnection('other.example', { SPELLFUL_DATABASE_CA_PEM: certificate }), /hostname|altnames|certificate/iu);
  assert.equal(authentications, count);
});

test('CA input errors and IP destinations fail closed without exposing the configured value', () => {
  for (const host of ['127.0.0.1', 'https://db.example', ' db.example', '']) {
    assert.throws(() => databaseTlsOptions(host, {}), /provider hostname/u);
  }
  assert.throws(() => databaseTlsOptions('db.example', { SPELLFUL_DATABASE_CA_PEM: 'private-value' }), error => {
    assert.equal(error.message.includes('private-value'), false); return true;
  });
  assert.throws(() => databaseTlsOptions('db.example', {
    SPELLFUL_DATABASE_CA_PEM: certificate, SPELLFUL_DATABASE_CA_FILE: '/missing',
  }), /only one/u);
  assert.equal(databaseTlsOptions('db.example', { SPELLFUL_DATABASE_CA_PEM: certificate.replace(/\n/gu, '\\n') }).ca, certificate.trim());
});

test('hosting secret format supplies a CA without exposing credentials in the result', () => {
  writeFileSync(join(directory, 'config.json'), JSON.stringify({
    DATABASE: { VALUE: { HOST: 'localhost', PORT: port, USERNAME: 'fixture', PASSWORD: 'fixture', NAME: 'fixture' } },
    SPELLFUL_DATABASE_CA_PEM: { VALUE: certificate },
  }));
  const options = readPreflightConfiguration({ NOMAD_TASK_DIR: directory });
  assert.equal(options.ssl.ca, certificate.trim());
  assert.equal(databaseTlsOptions('localhost', { NOMAD_TASK_DIR: directory }).ca, certificate.trim());
  assert.equal(options.ssl.verifyIdentity, true);
  assert.equal(options.ssl.rejectUnauthorized, true);
});

test('preflight uses only ping and TLS status, closes on failure, and refuses absent encryption', async () => {
  const calls = [];
  const options = { ssl: databaseTlsOptions('localhost', {}) };
  const connection = {
    ping: async () => calls.push('ping'),
    query: async sql => { calls.push(sql); return [[{ Value: '' }]]; },
    end: async () => calls.push('end'),
  };
  await assert.rejects(checkDatabaseTls(options, async () => connection), /encrypted session/u);
  assert.deepEqual(calls, ['ping', "SHOW SESSION STATUS LIKE 'Ssl_cipher'", 'end']);
  await assert.rejects(checkDatabaseTls({ ssl: { rejectUnauthorized: false } }, async () => { throw new Error('must not connect'); }), /requires certificate/u);
});
