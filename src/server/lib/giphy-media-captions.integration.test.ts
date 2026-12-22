// @vitest-environment node
// Opt in only against an isolated MariaDB schema created from schema.ts.
import { randomUUID } from 'node:crypto';
import express, { type Request } from 'express';
import request from 'supertest';
import { eq } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';

const fixture = vi.hoisted(() => ({ pool: undefined as import('mysql2/promise').Pool | undefined }));
vi.mock('@/server/lib/auth-session.js', () => ({
  getAuthSession: async (req: Request) => req.get('x-test-member')
    ? { user: { id: req.get('x-test-member') } } : null,
}));
vi.mock('@/server/db/client.js', async () => {
  const mysql = await import('mysql2/promise');
  const { drizzle } = await import('drizzle-orm/mysql2');
  const schema = await import('@/server/db/schema');
  fixture.pool = mysql.createPool({
    host: '127.0.0.1', port: Number(process.env.SPELLFUL_MEDIA_TEST_PORT || 3306),
    user: 'root', database: 'spellful_media_test', multipleStatements: true,
  });
  return { db: drizzle(fixture.pool, { schema, mode: 'default' }) };
});
// These tests isolate user-authored media from Hexley's unrelated responses.
// Routes, validation, transactions, read projections and visibility SQL are real.
vi.mock('@/server/lib/community-owl.js', () => ({
  claimFirstPost: async () => false, owlConversation: async () => {},
}));

import { db } from '@/server/db/client';
import { communityPosts, communityReplies, sparkMediaUploads } from '@/server/db/schema';
import createPost from '../api/community/posts/POST';
import listPosts from '../api/community/posts/GET';
import editPost from '../api/community/posts/[id]/PUT';
import readPost from '../api/community/posts/[id]/GET';
import createReply from '../api/community/posts/[id]/replies/POST';
import readReplies from '../api/community/posts/[id]/replies/GET';

const app = express();
app.use(express.json());
app.post('/posts', createPost);
app.get('/posts', listPosts);
app.get('/posts/:id', readPost);
app.put('/posts/:id', editPost);
app.post('/posts/:id/replies', createReply);
app.get('/posts/:id/replies', readReplies);

const owner = 'media-owner';
const other = 'other-member';
const gif = 'https://media2.giphy.com/media/moonlight/giphy.gif';
const caption = 'My moon <3\nStill glowing. ✨';
const escaped = 'My moon &lt;3\nStill glowing. ✨';
type Target = 'post' | 'reply';

function submit(target: Target, payload: Record<string, unknown>, member = owner) {
  return request(app).post(target === 'post' ? '/posts' : '/posts/100/replies')
    .set('x-test-member', member)
    .send({ ...(target === 'post' ? { type: 'spark', audience: 'public' } : {}), draftToken: randomUUID(), ...payload });
}
async function draft(kind: 'photo' | 'video', extra: {
  userId?: string; postId?: number | null; replyId?: number | null;
} = {}) {
  const id = randomUUID();
  await db.insert(sparkMediaUploads).values({ id, userId: owner, kind, ...extra });
  return id;
}
async function storedUpload(id: string) {
  const [row] = await db.select().from(sparkMediaUploads).where(eq(sparkMediaUploads.id, id));
  return row;
}
async function read(target: Target, id: number, member = owner) {
  if (target === 'post') return (await request(app).get(`/posts/${id}`).set('x-test-member', member).expect(200)).body;
  const result = await request(app).get('/posts/100/replies').set('x-test-member', member).expect(200);
  return result.body.find((reply: { id: number }) => reply.id === id);
}

describe.skipIf(!process.env.SPELLFUL_MEDIA_TEST_PORT)('media captions through real MariaDB routes', () => {
  beforeEach(async () => {
    await fixture.pool!.query(`
      SET FOREIGN_KEY_CHECKS=0;
      DELETE FROM community_notifications; DELETE FROM community_write_receipts;
      DELETE FROM spark_media_uploads; DELETE FROM community_replies; DELETE FROM community_posts;
      DELETE FROM community_blocks; DELETE FROM coven_connections; DELETE FROM community_likes;
      DELETE FROM community_reply_favorites; DELETE FROM community_bookmarks; DELETE FROM community_mutes;
      DELETE FROM community_forum_memberships; DELETE FROM community_categories; DELETE FROM user;
      INSERT INTO user(id,name,email,username,profile_visibility) VALUES
        ('media-owner','Media Member','media@example.test','media-member','public'),
        ('other-member','Other Member','other@example.test','other-member','public');
      INSERT INTO community_categories(id,name,slug,description,icon,is_active,members_only) VALUES
        (1,'Lounge','witches-lounge','Isolated media fixture','stars',1,0);
      INSERT INTO community_posts(id,user_id,category_id,type,title,body,audience,allow_reshares) VALUES
        (100,'media-owner',1,'spark','Original post','Original post','public',1);
      INSERT INTO community_replies(id,post_id,user_id,body,depth) VALUES
        (101,100,'media-owner','Existing reply',0);
      SET FOREIGN_KEY_CHECKS=1;
    `);
  });
  afterAll(async () => { await fixture.pool?.end(); });

  it('keeps the public timeline chronological and separate from forums, including polling', async () => {
    const timeline = '/posts?filter=public&kind=social';
    const created = await submit('post', { body: caption, gifUrl: gif }).expect(201);
    expect(created.body.publiclyVisible).toBe(true);
    const id = created.body.id;
    const forum = await submit('post', { body: 'Forum only', categoryId: 1 }).expect(201);
    await submit('post', { body: 'Friends only', audience: 'coven' }).expect(201);
    const visitor = await request(app).get(timeline).expect(200);
    const member = await request(app).get(timeline).set('x-test-member', other).expect(200);
    for (const result of [visitor, member]) {
      expect(result.body.posts.map((post: { id: number }) => post.id)).toEqual([id, 100]);
      expect(result.body.newestId).toBe(id);
    }
    expect((await request(app).get(timeline + '&afterId=' + id).expect(200)).body.hasNewPosts).toBe(false);
    const threads = await request(app).get('/posts?filter=forums').expect(200);
    expect(threads.body.posts.map((post: { id: number }) => post.id)).toEqual([forum.body.id]);
  });

  it('reports when profile privacy prevents public visibility', async () => {
    await fixture.pool!.query("UPDATE user SET profile_visibility='private' WHERE id=?", [owner]);
    const post = await submit('post', { body: caption }).expect(201);
    expect(post.body.publiclyVisible).toBe(false);
    const visitor = await request(app).get('/posts?filter=public&kind=social').expect(200);
    expect(visitor.body.posts).toEqual([]);
  });

  it.each(['post', 'reply'] as const)('creates and retrieves a %s with a GIF and its exact caption', async target => {
    const result = await submit(target, { body: caption, gifUrl: gif }).expect(201);
    expect(await read(target, result.body.id)).toMatchObject({
      body: escaped, [target === 'post' ? 'imageUrl' : 'gifUrl']: gif,
      ...(target === 'post' ? { title: caption } : {}),
    });
  });

  it('creates a GIF-only post, adds text, and clears text while retaining the GIF', async () => {
    const created = await submit('post', { body: '', gifUrl: gif }).expect(201);
    expect(await read('post', created.body.id)).toMatchObject({ title: '', body: '', imageUrl: gif });
    await request(app).put(`/posts/${created.body.id}`).set('x-test-member', owner).send({ title: caption }).expect(200);
    expect(await read('post', created.body.id)).toMatchObject({ title: caption, body: escaped, imageUrl: gif });
    await request(app).put(`/posts/${created.body.id}`).set('x-test-member', owner).send({ title: '' }).expect(200);
    expect(await read('post', created.body.id)).toMatchObject({ title: '', body: '', imageUrl: gif });
  });

  it('creates and retrieves a GIF-only reply', async () => {
    const result = await submit('reply', { body: '', gifUrl: gif }).expect(201);
    expect(await read('reply', result.body.id)).toMatchObject({ body: '', gifUrl: gif });
  });

  describe.each(['post', 'reply'] as const)('%s upload association', target => {
    it.each(['photo', 'video'] as const)('retains the %s kind and caption in subsequent reads', async kind => {
      const id = await draft(kind);
      const result = await submit(target, { body: caption, mediaIds: [id] }).expect(201);
      expect(await read(target, result.body.id)).toMatchObject({ body: escaped, sparkMedia: [{ id, kind }] });
      expect(await storedUpload(id)).toMatchObject({
        postId: target === 'post' ? result.body.id : 100,
        replyId: target === 'reply' ? result.body.id : null,
      });
    });

    it('rejects foreign and previously claimed media without moving ownership or creating content', async () => {
      const variants = [{ userId: other }, { postId: 100 }, { postId: 100, replyId: 101 }];
      const existingPosts = await db.select({ id: communityPosts.id }).from(communityPosts);
      const existingReplies = await db.select({ id: communityReplies.id }).from(communityReplies);
      for (const state of variants) {
        const id = await draft('video', state);
        const before = await storedUpload(id);
        await submit(target, { body: caption, mediaIds: [id] }).expect(target === 'post' ? 400 : 409);
        expect(await storedUpload(id)).toEqual(before);
      }
      expect(await db.select({ id: communityPosts.id }).from(communityPosts)).toEqual(existingPosts);
      expect(await db.select({ id: communityReplies.id }).from(communityReplies)).toEqual(existingReplies);
    });

    it('rejects GIF/upload and photo/video combinations while leaving drafts unclaimed', async () => {
      const photo = await draft('photo'), video = await draft('video');
      await submit(target, { body: caption, gifUrl: gif, mediaIds: [photo] }).expect(400);
      await submit(target, { body: caption, mediaIds: [photo, video] }).expect(target === 'post' ? 400 : 409);
      for (const id of [photo, video]) expect(await storedUpload(id)).toMatchObject({ postId: null, replyId: null });
    });
  });

  it('keeps a Coven-only GIF post and its video reply inaccessible to unrelated members', async () => {
    const created = await submit('post', { body: caption, gifUrl: gif, audience: 'coven' }).expect(201);
    const video = await draft('video');
    await request(app).post(`/posts/${created.body.id}/replies`).set('x-test-member', owner)
      .send({ body: caption, mediaIds: [video], draftToken: randomUUID() }).expect(201);
    await request(app).get(`/posts/${created.body.id}`).set('x-test-member', other).expect(404);
    await request(app).get(`/posts/${created.body.id}`).expect(404);
    const replies = await request(app).get(`/posts/${created.body.id}/replies`).set('x-test-member', other).expect(200);
    expect(replies.body).toEqual([]);
    const mine = await request(app).get(`/posts/${created.body.id}/replies`).set('x-test-member', owner).expect(200);
    expect(mine.body).toEqual([expect.objectContaining({ body: escaped, sparkMedia: [{ id: video, kind: 'video' }] })]);
  });
});
