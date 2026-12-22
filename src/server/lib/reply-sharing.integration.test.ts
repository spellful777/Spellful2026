// @vitest-environment node
// Run against a disposable schema made from src/server/db/schema.ts.
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Request, Response } from 'express';
import { and, eq, inArray } from 'drizzle-orm';
import { communityPosts, communityReplies } from '@/server/db/schema';

const fixtures = vi.hoisted(() => ({
  viewer: 'share-viewer' as string | undefined,
  pool: undefined as import('mysql2/promise').Pool | undefined,
}));
vi.mock('./auth-session.js', () => ({
  getAuthSession: async () => fixtures.viewer ? { user: { id: fixtures.viewer } } : null,
}));
vi.mock('./community-owl.js', () => ({ claimFirstPost: async () => false, owlConversation: async () => {} }));
vi.mock('@/server/db/client.js', async () => {
  const mysql = await import('mysql2/promise');
  const { drizzle } = await import('drizzle-orm/mysql2');
  const schema = await import('@/server/db/schema');
  fixtures.pool = mysql.createPool({
    host: '127.0.0.1', port: Number(process.env.SPELLFUL_REPLY_TEST_PORT || 3306),
    user: 'root', database: 'spellful_reply_test', multipleStatements: true,
  });
  return { db: drizzle(fixtures.pool, { schema, mode: 'default' }) };
});

import { db } from '@/server/db/client';
import reshareReply from '../api/community/replies/[id]/reshare/POST';
import createPost from '../api/community/posts/POST';
import { loadOriginalSparks } from './original-sparks';
import { postAudienceAllows } from './community-post-access';

function response() {
  const state: { status: number; body?: any } = { status: 200 };
  const res = {
    status(code: number) { state.status = code; return res; },
    json(body: unknown) { state.body = body; return res; },
    sendStatus(code: number) { state.status = code; return res; },
  };
  return { res: res as unknown as Response, state };
}
async function reshare(replyId: number, reshared = true) {
  const { res, state } = response();
  await reshareReply({ params: { id: String(replyId) }, body: { reshared } } as unknown as Request<{ id: string }>, res);
  return state;
}
async function quote(postId: number, replyId: number, body = 'My own thoughts on this reply.') {
  const { res, state } = response();
  await createPost({ body: { type: 'spark', audience: 'public', body, quotedPostId: postId, quotedReplyId: replyId } } as Request, res);
  return state;
}
async function visible(ids: number[], viewer?: string) {
  return (await db.select({ id: communityPosts.id }).from(communityPosts)
    .where(and(inArray(communityPosts.id, ids), eq(communityPosts.isHidden, false), postAudienceAllows(viewer))))
    .map(row => row.id);
}

describe.skipIf(!process.env.SPELLFUL_REPLY_TEST_PORT)('reply shares against MariaDB', () => {
  beforeEach(async () => {
    fixtures.viewer = 'share-viewer';
    await fixtures.pool!.query(`
      SET FOREIGN_KEY_CHECKS=0;
      DELETE FROM community_replies; DELETE FROM community_posts;
      DELETE FROM community_blocks; DELETE FROM coven_connections;
      DELETE FROM community_forum_memberships; DELETE FROM community_categories; DELETE FROM user;
      INSERT INTO user(id,name,email,username,profile_visibility) VALUES
        ('share-viewer','Quoting Member','viewer@example.test','quoting-member','public'),
        ('post-author','Post Author','author@example.test','post-author','public'),
        ('parent-author','Parent Author','parent@example.test','parent-author','public'),
        ('reply-author','Reply Author','reply@example.test','reply-author','public');
      INSERT INTO community_categories(id,name,slug,description,icon,is_active,members_only) VALUES
        (1,'Lounge','witches-lounge','Fixture public forum','stars',1,0),(2,'Private forum','private-forum','Fixture private forum','stars',1,1);
      INSERT INTO community_posts(id,user_id,category_id,type,title,body,audience,allow_reshares,original_spark_id,original_reply_id) VALUES
        (100,'post-author',1,'spark','Original post','Original post','public',1,null,null),
        (200,'share-viewer',1,'spark','Quote commentary','Quote commentary','public',1,100,101),
        (300,'post-author',1,'discussion','Forum conversation','Forum body','public',1,null,null);
      INSERT INTO community_replies(id,post_id,parent_id,user_id,body,depth) VALUES
        (101,100,null,'parent-author','First reply',0),(102,100,101,'reply-author','Nested reply',1),
        (201,200,null,'parent-author','Reply to the quote',0),(202,200,201,'reply-author','Nested reply to quote',1),
        (301,300,null,'parent-author','Forum reply',0),(302,300,301,'reply-author','Nested forum reply',1);
      SET FOREIGN_KEY_CHECKS=1;
    `);
  });
  afterAll(async () => { await fixtures.pool?.end(); });

  it('reshares the exact nested reply, repeats idempotently, and supports undo', async () => {
    const first = await reshare(102);
    expect(first.status).toBe(200);
    expect(first.body).toMatchObject({ reshared: true });
    const [stored] = await db.select().from(communityPosts).where(eq(communityPosts.id, first.body.id));
    expect(stored).toMatchObject({ userId: 'share-viewer', originalSparkId: 100, originalReplyId: 102, replyReshare: true, title: '', body: '' });
    expect(await reshare(102)).toEqual(first);
    expect(await visible([first.body.id])).toEqual([first.body.id]);
    expect(await reshare(102, false)).toEqual({ status: 200, body: { reshared: false } });
    expect(await visible([first.body.id])).toEqual([]);
  });

  it.each([[100, 102], [200, 202], [300, 302]])('publishes attributed custom quotes of replies in conversation %i', async (postId, replyId) => {
    const created = await quote(postId, replyId, 'My comment <3');
    expect(created.status).toBe(201);
    const [stored] = await db.select().from(communityPosts).where(eq(communityPosts.id, created.body.id));
    expect(stored).toMatchObject({ userId: 'share-viewer', title: 'My comment <3', body: 'My comment &lt;3', originalSparkId: postId, originalReplyId: replyId, replyReshare: false });
    const source = (await loadOriginalSparks([stored])).get(stored.id);
    expect(source).toMatchObject({ id: postId, replyId, authorUsername: 'reply-author', recipient: 'parent-author' });
    expect(await visible([stored.id])).toEqual([stored.id]);
    const shared = await reshare(replyId);
    expect(shared.status).toBe(200);
    expect(await visible([shared.body.id])).toEqual([shared.body.id]);
  });

  it('removes both share types when a quoted ancestor or reply parent becomes unavailable', async () => {
    const quoted = await quote(200, 202), shared = await reshare(202);
    const ids = [quoted.body.id, shared.body.id];
    expect(await visible(ids)).toHaveLength(2);
    await db.update(communityReplies).set({ isHidden: true }).where(eq(communityReplies.id, 101));
    expect(await visible(ids)).toEqual([]);
    expect(await visible(ids, 'share-viewer')).toEqual([]);
    await db.update(communityReplies).set({ isHidden: false }).where(eq(communityReplies.id, 101));
    await db.update(communityPosts).set({ audience: 'coven' }).where(eq(communityPosts.id, 100));
    expect(await visible(ids)).toEqual([]);
    expect(await visible(ids, 'share-viewer')).toEqual([]);
    await fixtures.pool!.query("INSERT INTO coven_connections(requester_id,receiver_id,status) VALUES('share-viewer','post-author','accepted')");
    expect(await visible(ids, 'share-viewer')).toHaveLength(2);
    expect(await visible(ids)).toEqual([]);
    await db.update(communityReplies).set({ isHidden: true }).where(eq(communityReplies.id, 201));
    expect(await visible(ids, 'share-viewer')).toEqual([]);
  });

  it('honors disabled reshares and rejects an inaccessible reply without creating a post', async () => {
    await db.update(communityPosts).set({ allowReshares: false }).where(eq(communityPosts.id, 300));
    expect((await reshare(302)).status).toBe(404);
    expect((await quote(300, 302)).status).toBe(404);
    await db.update(communityReplies).set({ isHidden: true }).where(eq(communityReplies.id, 101));
    expect((await reshare(102)).status).toBe(404);
    expect((await quote(100, 102)).status).toBe(404);
    expect(await db.select({ id: communityPosts.id }).from(communityPosts)).toHaveLength(3);
  });

  it('still undoes a reshare after its original reply is deleted', async () => {
    const shared = await reshare(202);
    await db.delete(communityReplies).where(eq(communityReplies.id, 202));
    expect(await visible([shared.body.id])).toEqual([]);
    expect(await reshare(202, false)).toEqual({ status: 200, body: { reshared: false } });
    expect(await db.select({ id: communityPosts.id }).from(communityPosts).where(eq(communityPosts.id, shared.body.id))).toEqual([]);
  });
});
