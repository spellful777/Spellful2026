// Run after npm run build with a disposable local MySQL server.
// Only this newly created database and user are used by the application.
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { execFileSync, spawn } from 'node:child_process';
import { mkdtemp, open, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import mysql from 'mysql2/promise';
import { verifyMobileSignup, verifyReplyLink, verifyReadingResults, verifyTarotGroupShare } from './member-browser.mjs';

const host = '127.0.0.1';
const port = Number(process.env.QA_MYSQL_PORT || 3306);
const origin = 'http://127.0.0.1:17173';
const dbName = 'qa_spellful_' + randomBytes(6).toString('hex');
const password = randomBytes(32).toString('hex');
const temp = await mkdtemp(join(tmpdir(), 'spellful-qa-'));
const log = await open(join(temp, 'server.log'), 'w', 0o600);
const mailbox = new Map();
const mail = createServer(async (req, res) => {
  try {
    assert.equal(req.url, '/api/email/send');
    let body = '';
    for await (const chunk of req) body += chunk;
    const message = JSON.parse(body);
    assert.ok(message.to.every((address) => address.endsWith('@spellful.test')));
    const code = message.text?.match(/\b\d{6}\b/);
    if (code && message.subject === 'Verify your Spellful email') mailbox.set(message.to[0], code[0]);
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ success: true, messageId: randomUUID() }));
  } catch {
    res.writeHead(400).end();
  }
});
let db, server, root;
let createdSchema = false,
  createdUser = false;
function client(initialCookies = []) {
  const cookies = new Map(initialCookies.map(({ name, value }) => [name, value]));
  return async (path, { method = 'GET', data, status = 200 } = {}) => {
    const send = () =>
      fetch(origin + path, {
        method,
        redirect: 'error',
        signal: AbortSignal.timeout(15000),
        headers: {
          origin,
          'content-type': 'application/json',
          cookie: [...cookies].map(([k, v]) => k + '=' + v).join('; '),
        },
        body: data === undefined ? undefined : JSON.stringify(data),
      });
    let response = await send();
    if (response.status === 429 && path.startsWith('/api/auth/')) {
      const seconds = Number(
        response.headers.get('retry-after') || response.headers.get('x-retry-after') || 12,
      );
      if (seconds > 0 && seconds <= 60) {
        await response.body?.cancel();
        await delay((seconds + 1) * 1000);
        response = await send();
      }
    }
    for (const header of response.headers.getSetCookie()) {
      const pair = header.split(';')[0];
      const i = pair.indexOf('=');
      cookies.set(pair.slice(0, i), pair.slice(i + 1));
    }
    const result = await response.json();
    assert.equal(
      response.status,
      status,
      method + ' ' + path + ' returned ' + response.status + ' ' + (result.error || result.message || ''),
    );
    return result;
  };
}
async function createMember(name, role) {
  const request = client();
  const email = name.toLowerCase() + '@spellful.test';
  const password = randomBytes(24).toString('hex');
  const signup = await request('/api/auth/sign-up/email', {
    method: 'POST',
    data: { name, email, password },
  });
  assert.ok(signup.user.id);
  for (let i = 0; i < 50 && !mailbox.has(email); i++) await delay(100);
  assert.ok(mailbox.has(email), 'verification email received for ' + name);
  await request('/api/auth/email-otp/verify-email', {
    method: 'POST',
    data: { email, otp: mailbox.get(email) },
  });
  if (role) await db.execute('UPDATE user SET platform_role=? WHERE id=?', [role, signup.user.id]);
  await request('/api/auth/sign-in/email', { method: 'POST', data: { email, password } });
  await request('/api/username/change', { method: 'POST', data: { username: name } });
  const session = await request('/api/auth/get-session');
  assert.equal(session.user.id, signup.user.id);
  return { id: signup.user.id, request, email, password };
}

try {
  root = await mysql.createConnection({
    host,
    port,
    user: 'root',
    password: process.env.QA_MYSQL_ROOT_PASSWORD || '',
  });
  await root.query('CREATE DATABASE ?? CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci', [dbName]);
  createdSchema = true;
  await root.query("CREATE USER ?@'%' IDENTIFIED BY ?", [dbName, password]);
  createdUser = true;
  await root.query("GRANT ALL ON ??.* TO ?@'%'", [dbName, dbName]);
  const config = {
    DATABASE: { VALUE: { HOST: host, PORT: port, NAME: dbName, USERNAME: dbName, PASSWORD: password } },
  };
  await writeFile(join(temp, 'config.json'), JSON.stringify(config), { mode: 0o600 });
  const env = {
    ...process.env,
    NOMAD_TASK_DIR: temp,
    BETTER_AUTH_URL: origin,
    HOST: host,
    PORT: '17173',
    BETTER_AUTH_SECRET: randomBytes(32).toString('hex'),
    NODE_ENV: 'production',
  };
  delete env.QA_MYSQL_ROOT_PASSWORD;
  const exported = execFileSync(
    'node_modules/.bin/drizzle-kit',
    ['export', '--config', 'drizzle.config.ts'],
    { env, encoding: 'utf8' },
  );
  const start = exported.indexOf('CREATE TABLE');
  assert.ok(start >= 0);
  db = await mysql.createConnection({
    host,
    port,
    user: dbName,
    password,
    database: dbName,
    multipleStatements: true,
  });
  await db.query('SET FOREIGN_KEY_CHECKS=0;\n' + exported.slice(start) + '\nSET FOREIGN_KEY_CHECKS=1;');
  await new Promise((resolve, reject) => mail.once('error', reject).listen(2525, host, resolve));
  server = spawn(process.execPath, ['dist/server.bundle.mjs'], { env, stdio: ['ignore', log.fd, log.fd] });
  let ready = false;
  for (let i = 0; i < 180 && !ready; i++) {
    if (server.exitCode !== null) throw Error('Web server exited before readiness');
    try {
      const [rows] = await db.query("SELECT id FROM spellful_circles WHERE slug='tarot-study-circle'");
      ready =
        rows.length > 0 && (await fetch(origin + '/api/health', { signal: AbortSignal.timeout(1500) })).ok;
    } catch {}
    if (!ready) await delay(250);
  }
  assert.ok(ready, 'web app and circle migration ready');
  await client()('/api/community/posts', { status: 401 });
  const mobile = await verifyMobileSignup(origin, mailbox);
  const author = { ...mobile, request: client(mobile.cookies) };
  const reader = await createMember('StarReader');
  const owner = await createMember('GroupOwner', 'owner');
  console.log('PASS three verified email signups, password sessions, username claims');
  const [[circle]] = await db.query("SELECT id FROM spellful_circles WHERE slug='tarot-study-circle'");
  const [category] = await db.execute(
    "INSERT INTO community_categories(name,slug,description,icon) VALUES ('QA Tarot','qa-tarot','Reading tests','moon')",
  );
  for (const member of [author, reader]) {
    assert.ok((await member.request('/api/circles/' + circle.id + '/join', { method: 'POST' })).joined);
  }
  const drawnPostId = await verifyTarotGroupShare(origin, mobile.cookies, circle.id, category.insertId);
  const drawnPost = await reader.request('/api/community/posts/' + drawnPostId);
  assert.equal(drawnPost.circleId, circle.id);
  assert.doesNotMatch(drawnPost.body, /A private intention for this test/);
  await owner.request('/api/community/posts/' + drawnPostId, { status: 404 });
  const reading = {
    type: 'tarot',
    spreadType: 'three-card',
    cards: [{ cardId: 'the-hermit', displayOrder: 1, reversed: false }],
    includePositions: true,
    includeInterpretations: true,
  };
  const post = {
    title: 'Hermit reflection',
    body: 'How would you read this?',
    categoryId: category.insertId,
    circleId: circle.id,
    sharedReading: reading,
  };
  await author.request('/api/community/posts', {
    method: 'POST',
    status: 400,
    data: { ...post, sharedReading: { ...reading, privateNotes: 'private QA note' } },
  });
  const { id } = await author.request('/api/community/posts', { method: 'POST', status: 201, data: post });
  const thread = '/api/community/posts/' + id;
  async function canFind(request, expected) {
    for (const path of ['/api/community/posts?filter=discover', '/api/community/search?q=Hermit']) {
      const { posts } = await request(path);
      assert.equal(
        posts.some((p) => p.id === id),
        expected,
        path,
      );
    }
  }
  await canFind(reader.request, true);
  const group = await reader.request('/api/community/posts?circle=' + circle.id);
  assert.ok(group.posts.some((p) => p.id === id));
  const original = await reader.request(thread);
  assert.match(original.body, /The Hermit/i);
  assert.doesNotMatch(JSON.stringify(original), /private QA note/);
  await canFind(owner.request, false);
  await owner.request(thread, { status: 404 });
  const replies = thread + '/replies';
  const reply = await reader.request(replies, {
    method: 'POST',
    status: 201,
    data: { body: 'A pause for reflection.' },
  });
  const notifications = '/api/community/notifications';
  const received = await author.request(notifications);
  assert.ok(received.notifications.some((n) => n.postId === id && n.replyId === reply.id));
  assert.ok((await author.request(replies)).some((r) => r.id === reply.id));
  await verifyReplyLink(origin, author, id, reply.id);
  const nested = await author.request(replies, {
    method: 'POST',
    status: 201,
    data: { parentId: reply.id, body: 'Thank you for the advice.' },
  });
  assert.ok(
    (await reader.request(notifications)).notifications.some(
      (n) => n.replyId === nested.id && n.postId === id,
    ),
  );
  const update = await author.request(replies, {
    method: 'POST',
    status: 201,
    data: { followUp: true, body: 'The next pull clarified it.', sharedReading: reading },
  });
  const updates = await reader.request(notifications);
  assert.ok(
    updates.notifications.some(
      (n) => n.replyId === update.id && n.message === 'An update to a post you replied to',
    ),
  );
  assert.equal((await reader.request('/api/notifications/summary')).community, 2);
  console.log('PASS shared tarot group discussion, Home and search, reply notification and author follow-up');
  await reader.request('/api/community/reports', {
    method: 'POST',
    status: 201,
    data: { targetType: 'post', targetId: id, reason: 'harassment' },
  });
  await reader.request('/api/admin/community/reports', { status: 403 });
  assert.ok(
    (await owner.request('/api/admin/community/reports')).some(
      (r) => r.targetId === id && r.reason === 'harassment',
    ),
  );
  assert.equal(
    (await reader.request('/api/circles/' + circle.id + '/join', { method: 'POST' })).joined,
    false,
  );
  await canFind(reader.request, false);
  await reader.request(thread, { status: 404 });
  const revoked = await reader.request(notifications);
  assert.equal(revoked.notifications.length, 0);
  assert.equal(Number(revoked.unread), 0);
  assert.equal((await reader.request('/api/notifications/summary')).community, 0);
  const follow = await reader.request('/api/community/follows', {
    method: 'POST',
    data: { targetUserId: author.id },
  });
  assert.equal(follow.following, true);
  const list = '/api/profile/' + author.username + '/followers';
  await reader.request(list, { status: 404 });
  await author.request('/api/account/privacy-settings', {
    method: 'PATCH',
    data: { profileVisibility: 'coven', shareFollowers: true },
  });
  await reader.request(list, { status: 404 });
  const invite = await reader.request('/api/coven/request', {
    method: 'POST',
    status: 201,
    data: { receiverId: author.id },
  });
  await author.request('/api/coven/respond', {
    method: 'POST',
    data: { connectionId: invite.connectionId, action: 'accept' },
  });
  const followers = await reader.request(list);
  assert.ok(followers.followers.some((f) => f.username === 'StarReader'));
  await owner.request(list, { status: 404 });
  await author.request('/api/account/privacy-settings', { method: 'PATCH', data: { shareFollowers: false } });
  await reader.request(list, { status: 404 });
  await verifyReadingResults(origin, mobile.cookies, category.insertId);
  console.log('PASS follow, Coven request and acceptance, opt-in follower list, and opt-out');
  console.log(
    'PASS owner report queue and revoked member permissions on feed, search, thread, notifications and badge',
  );
} finally {
  if (server && server.exitCode === null) {
    const exited = new Promise((resolve) => server.once('exit', resolve));
    server.kill();
    await exited;
  }
  mail.close();
  await db?.end();
  if (createdSchema) await root.query('DROP DATABASE ??', [dbName]);
  if (createdUser) await root.query("DROP USER ?@'%' ", [dbName]);
  await root?.end();
  await log.close();
  await rm(join(temp, 'config.json'), { force: true });
  if (process.env.QA_KEEP_LOG === '1') console.log('Local test output:', temp);
  else await rm(temp, { recursive: true, force: true });
}
