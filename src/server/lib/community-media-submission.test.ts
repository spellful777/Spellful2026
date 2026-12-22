// @vitest-environment node
import express, { type Request } from 'express';
import request from 'supertest';
import { getTableColumns, type SQL, type Table } from 'drizzle-orm';
import { MySqlDialect } from 'drizzle-orm/mysql-core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const boundary = vi.hoisted(() => ({ select: vi.fn(), insert: vi.fn(), update: vi.fn() }));
vi.mock('@/server/lib/auth-session.js', () => ({
  getAuthSession: async (req: Request) => req.get('x-test-member')
    ? { user: { id: req.get('x-test-member') } } : null,
}));
vi.mock('@/server/db/client.js', () => {
  const db = {
    select: boundary.select, insert: boundary.insert, update: boundary.update,
    transaction: async (run: (tx: unknown) => Promise<unknown>) => run(db),
  };
  return { db };
});
vi.mock('@/server/lib/community-owl.js', () => ({ claimFirstPost: async () => false, owlConversation: async () => {} }));
vi.mock('@/server/lib/community-mention-notifications.js', () => ({ notifyCommunityMentions: async () => {} }));
vi.mock('@/server/lib/community-conversation-notification.js', () => ({ notifyConversationReply: async () => [] }));
vi.mock('@/server/lib/community-follow-up.js', () => ({ notifyCommunityFollowUp: async () => {} }));

import createPost from '../api/community/posts/POST';
import editPost from '../api/community/posts/[id]/PUT';
import createReply from '../api/community/posts/[id]/replies/POST';
import { communityCategories, communityPosts, communityReplies, sparkMediaUploads } from '@/server/db/schema';
import { horoscopeSnapshot } from '@/lib/spark-reading';
import { generateDailyHoroscope } from '@/lib/horoscope-engine';

type Row = Record<string, unknown>;
type Upload = { id: string; userId: string; kind: 'photo' | 'video'; postId: number | null; replyId: number | null };
const posts = new Map<number, Row>();
const replies = new Map<number, Row>();
const uploads = new Map<string, Upload>();
const dialect = new MySqlDialect();
const member = 'caption-member';
const gif = 'https://media2.giphy.com/media/moonlight/giphy.gif';
const firstMedia = '11111111-1111-4111-8111-111111111111';
const secondMedia = '22222222-2222-4222-8222-222222222222';
const caption = 'My moon <3\nStill glowing.';
let nextId: number;

const app = express();
app.use(express.json());
app.post('/posts', createPost);
app.put('/posts/:id', editPost);
app.post('/posts/:id/replies', createReply);

function projected(table: Table, fields: Record<string, unknown>, row: Row): Row {
  const columns = Object.entries(getTableColumns(table));
  return Object.fromEntries(Object.entries(fields).map(([key, column]) => {
    const source = columns.find(([, candidate]) => candidate === column)?.[0];
    return [key, source ? row[source] : row[key]];
  }));
}

function queryOwner(condition: SQL, table: string): unknown {
  const query = dialect.sqlToQuery(condition);
  const predicate = '`' + table + '`.`user_id` = ?';
  const position = query.sql.indexOf(predicate);
  expect(position).toBeGreaterThanOrEqual(0);
  return query.params[(query.sql.slice(0, position).match(/\?/g) ?? []).length];
}

// Exercise the real handlers, validators, transaction callbacks, and SQL
// predicates. Replace only persistence and unrelated notifications. Draft-media
// reads apply the actual owner and publication predicates to fixture rows.
function read(table: Table, fields: Record<string, unknown>, condition: SQL, locked: boolean): Row[] {
  const query = dialect.sqlToQuery(condition);
  if (table === communityCategories) return [{ id: 1 }];
  if (table === sparkMediaUploads) {
    expect(locked).toBe(true);
    expect(query.sql).toContain('`spark_media_uploads`.`post_id` is null');
    expect(query.sql).toContain('`spark_media_uploads`.`reply_id` is null');
    const owner = queryOwner(condition, 'spark_media_uploads');
    return [...uploads.values()].filter(row => query.params.includes(row.id) && row.userId === owner &&
      row.postId === null && row.replyId === null).map(row => projected(table, fields, row));
  }
  if (table === communityPosts) {
    if ('canReply' in fields) return [{ canReply: true }];
    const id = query.params.find(value => typeof value === 'number') as number;
    const row = posts.get(id);
    if (!row) return [];
    if ('media' in fields && row.userId !== queryOwner(condition, 'community_posts')) return [];
    return [projected(table, fields, row)];
  }
  if (table === communityReplies) {
    const id = query.params.find(value => typeof value === 'number') as number;
    const row = replies.get(id);
    return row ? [projected(table, fields, row)] : [];
  }
  throw new Error('Unexpected persistence read');
}

beforeEach(() => {
  vi.clearAllMocks();
  posts.clear(); replies.clear(); uploads.clear(); nextId = 200;
  posts.set(100, { id: 100, userId: 'post-owner', type: 'spark', title: 'Original', body: 'Original',
    isLocked: false, allowReshares: true, sparkMedia: null, sparkReading: null, imageUrl: null, originalSparkId: null });
  boundary.select.mockImplementation((fields: Record<string, unknown>) => {
    let table: Table, condition: SQL, locked = false;
    const chain = {
      from(value: Table) { table = value; return chain; },
      innerJoin() { return chain; },
      where(value: SQL) { condition = value; return chain; },
      orderBy() { return chain; },
      limit() { return chain; },
      for() { locked = true; return chain; },
      then(resolve: (rows: Row[]) => unknown, reject: (error: unknown) => unknown) {
        return Promise.resolve().then(() => read(table, fields, condition, locked)).then(resolve, reject);
      },
    };
    return chain;
  });
  boundary.insert.mockImplementation((table: Table) => ({
    values(value: Row) {
      const id = ++nextId;
      if (table === communityPosts) posts.set(id, { ...value, id });
      else if (table === communityReplies) replies.set(id, { ...value, id });
      else throw new Error('Unexpected persistence insert');
      return Object.assign(Promise.resolve([{ insertId: id }]), { $returningId: async () => [{ id }] });
    },
  }));
  boundary.update.mockImplementation((table: Table) => ({
    set(value: Row) {
      return { where: async (condition: SQL) => {
        const { params } = dialect.sqlToQuery(condition);
        if (table === sparkMediaUploads) {
          for (const id of params) if (uploads.has(String(id))) Object.assign(uploads.get(String(id))!, value);
        } else if (table === communityPosts) {
          const id = params.find(item => typeof item === 'number') as number;
          Object.assign(posts.get(id)!, value);
        } else throw new Error('Unexpected persistence update');
        return [{ affectedRows: 1 }];
      } };
    },
  }));
});

function submit(where: 'post' | 'reply', body: Row) {
  return request(app).post(where === 'post' ? '/posts' : '/posts/100/replies').set('x-test-member', member)
    .send({ ...(where === 'post' ? { type: 'spark' } : {}), ...body });
}
function stored(where: 'post' | 'reply', id: number) {
  return (where === 'post' ? posts : replies).get(id);
}
function draft(kind: 'photo' | 'video', extra: Partial<Upload> = {}) {
  const row: Upload = { id: firstMedia, userId: member, kind, postId: null, replyId: null, ...extra };
  uploads.set(row.id, row);
  return row.id;
}

describe.each(['post', 'reply'] as const)('%s media and messages', where => {
  it.each([caption, ''])('saves a GIPHY selection with its exact message %j', async body => {
    const result = await submit(where, { body, gifUrl: gif }).expect(201);
    expect(stored(where, result.body.id)).toMatchObject({
      body: body.replace('<', '&lt;'), [where === 'post' ? 'imageUrl' : 'gifUrl']: gif,
      ...(where === 'post' ? { title: body } : {}),
    });
    if (where === 'reply') expect(result.body.reply).toMatchObject({ body: body.replace('<', '&lt;'), gifUrl: gif });
  });

  it.each(['javascript:alert(1)', 'http://media.giphy.com/media/test/giphy.gif',
    'https://media.giphy.com.evil.example/giphy.gif', 'https://member@media.giphy.com/giphy.gif',
    'https://media.giphy.com/media/test/preview.mp4', { url: gif }])('rejects malformed or unsafe GIF %j', async gifUrl => {
    await submit(where, { body: caption, gifUrl }).expect(400);
    expect(boundary.insert).not.toHaveBeenCalled();
  });

  it.each(['photo', 'video'] as const)('preserves a caption and the actual %s attachment kind', async kind => {
    draft(kind);
    const result = await submit(where, { body: caption, mediaIds: [firstMedia] }).expect(201);
    expect(stored(where, result.body.id)).toMatchObject({ body: 'My moon &lt;3\nStill glowing.',
      sparkMedia: [{ id: firstMedia, kind }] });
    expect(uploads.get(firstMedia)).toMatchObject({ postId: where === 'post' ? result.body.id : 100,
      replyId: where === 'reply' ? result.body.id : null });
    if (where === 'reply') expect(result.body.reply.sparkMedia).toEqual([{ id: firstMedia, kind }]);
  });

  it.each([{ userId: 'another-member' }, { postId: 100 }, { replyId: 300 }])('rejects media that is not an owned unpublished draft: %j', async state => {
    draft('video', state);
    await submit(where, { body: caption, mediaIds: [firstMedia] }).expect(where === 'post' ? 400 : 409);
    expect(boundary.insert).not.toHaveBeenCalled();
    expect(boundary.update).not.toHaveBeenCalled();
  });

  it('rejects a GIF combined with uploaded media without discarding or attaching the draft', async () => {
    draft('photo');
    await submit(where, { body: caption, gifUrl: gif, mediaIds: [firstMedia] }).expect(400);
    expect(boundary.insert).not.toHaveBeenCalled();
    expect(uploads.get(firstMedia)?.postId).toBeNull();
  });

  it('rejects a photo/video mixture and more than one video', async () => {
    draft('video');
    for (const kind of ['photo', 'video'] as const) {
      draft(kind, { id: secondMedia });
      await submit(where, { body: caption, mediaIds: [firstMedia, secondMedia] }).expect(where === 'post' ? 400 : 409);
    }
    expect(boundary.insert).not.toHaveBeenCalled();
  });

  it('retains the message length and sign-in requirements with a GIF', async () => {
    await submit(where, { body: 'x'.repeat(281), gifUrl: gif }).expect(400);
    await request(app).post(where === 'post' ? '/posts' : '/posts/100/replies')
      .send({ type: 'spark', body: caption, gifUrl: gif }).expect(401);
    expect(boundary.insert).not.toHaveBeenCalled();
  });
});

describe('post GIF attachment compatibility', () => {
  it.each([
    { imageUrl: 'https://example.test/photo.jpg' },
    { quotedPostId: 100 },
    { sparkReading: { type: 'tarot', spreadType: 'one-card', includePositions: true, includeInterpretations: false,
      cards: [{ cardId: 'the-hermit', displayOrder: 0, reversed: false }] } },
  ])('rejects a GIF alongside another attachment mode: %j', async extra => {
    await submit('post', { body: caption, gifUrl: gif, ...extra }).expect(400);
    expect(boundary.insert).not.toHaveBeenCalled();
  });

  it('preserves the selected GIF when editing or removing its message', async () => {
    const created = await submit('post', { body: caption, gifUrl: gif }).expect(201);
    for (const title of ['A revised caption.', '']) {
      await request(app).put('/posts/' + created.body.id).set('x-test-member', member).send({ title }).expect(200);
      expect(posts.get(created.body.id)).toMatchObject({ title, body: title, imageUrl: gif });
    }
  });

  it('does not treat an arbitrary image URL as a valid GIF when removing a message', async () => {
    const created = await submit('post', { body: caption, imageUrl: 'https://example.test/photo.jpg' }).expect(201);
    await request(app).put('/posts/' + created.body.id).set('x-test-member', member).send({ title: '' }).expect(400);
    expect(posts.get(created.body.id)).toMatchObject({ title: caption, imageUrl: 'https://example.test/photo.jpg' });
  });
});

const canonicalHoroscope = horoscopeSnapshot(generateDailyHoroscope('Sagittarius', '2026-12-01', 'Leo', 'Virgo'));
const shareCases = [
  { reading: canonicalHoroscope, topic: 'Astrology' },
  { reading: { type: 'tarot', spreadType: 'one-card', includePositions: true, includeInterpretations: false,
      cards: [{ cardId: 'the-hermit', displayOrder: 0, reversed: true }] }, topic: 'Tarot' },
  { reading: { type: 'natal', ascendant: 22, houses: Array.from({ length: 12 }, (_, i) => i * 30),
      planets: Array.from({ length: 10 }, (_, i) => i * 32) }, topic: 'Astrology' },
];

describe('reading shares through the real create-post handler', () => {
  it.each(shareCases)('stores an actual $reading.type attachment on the feed for both audience choices', async ({ reading, topic }) => {
    for (const audience of ['public', 'coven']) {
      const created = await submit('post', { body: '', sparkReading: reading, sparkTopic: topic, audience }).expect(201);
      expect(stored('post', created.body.id)).toMatchObject({
        type: 'spark', forumPost: false, userId: member, audience, sparkReading: reading, sparkTopic: topic, title: '',
      });
    }
  });

  it('rejects malformed or forged readings and never stores private inputs', async () => {
    for (const reading of [
      { ...canonicalHoroscope, body: 'Forged forecast' },
      { ...canonicalHoroscope, risingContext: 'private' },
      { ...shareCases[1].reading, question: 'private' },
      { ...shareCases[2].reading, birthTime: '00:00', birthLocation: 'private' },
    ]) await submit('post', { body: '', sparkReading: reading, audience: 'coven' }).expect(400);
    expect(boundary.insert).not.toHaveBeenCalled();
  });

  it('does not create a reading post without an authenticated member', async () => {
    await request(app).post('/posts').send({ type: 'spark', sparkReading: canonicalHoroscope, audience: 'coven' }).expect(401);
    expect(boundary.insert).not.toHaveBeenCalled();
  });
});
