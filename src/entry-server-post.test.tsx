// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Request } from 'express';
import { MySqlDialect } from 'drizzle-orm/mysql-core';
// Compile the route before the real 8s render deadline, as the production build does.
import './pages/community/post/[id]';
import { render } from './entry-server';
import { publicPostThread } from './server/lib/public-post-thread';

const mock = vi.hoisted(() => ({ session: vi.fn(), select: vi.fn(), where: vi.fn(), limit: vi.fn() }));
vi.mock('./server/lib/auth-session.js', () => ({ getAuthSession: mock.session }));
vi.mock('./server/db/client.js', () => ({ db: { select: mock.select } }));

const site = 'https://spellful.com';
const path = '/community/post/73';
const mediaId = '22222222-2222-4222-8222-222222222222';
const createdAt = new Date('2026-10-13T07:23:00Z');
const post = {
  id: 73, type: 'spark', authorName: 'Luna Grove', authorUsername: 'LunaG', userId: 'author-id',
  title: 'My first moon altar', body: 'My first moon altar', sparkMedia: [{ kind: 'photo', id: mediaId }],
  createdAt, categoryId: 1, categoryName: 'Moon magic', categorySlug: 'moon-magic',
  canReply: true, allowReshares: true, likeCount: 5,
};
const reply = {
  id: 171, postId: 73, authorName: 'Sage Woods', authorUsername: 'SageW', userId: 'reply-id',
  body: '<p>Where did you find those candles?</p>', total: 34, createdAt, parentId: null,
};
const member = { headers: { cookie: '__Secure-better-auth.session_token=test' } } as Request;
const sql = (index: number) => new MySqlDialect().sqlToQuery(mock.where.mock.calls[index][0]);
beforeEach(() => {
  vi.resetAllMocks();
  const query = {
    from: vi.fn().mockReturnThis(), innerJoin: vi.fn().mockReturnThis(), where: mock.where.mockReturnThis(),
    orderBy: vi.fn().mockReturnThis(), limit: mock.limit,
  };
  mock.select.mockReturnValue(query);
});

describe('public permalink server render', () => {
  it('renders visible HTML, share metadata and ten or fewer chronological replies before JS', async () => {
    mock.limit.mockResolvedValueOnce([post]).mockResolvedValueOnce([reply]);
    const { status, html, head } = await render(path + '?ref=example', site);
    const visible = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, '');
    expect(status).toBe(200);
    expect(visible).not.toContain('<!--$!-->');
    for (const text of ['Luna Grove', 'My first moon altar', 'Sage Woods', 'Where did you find those candles?']) {
      expect(visible).toContain(text);
    }
    expect(head).toContain('property="og:title" content="Luna Grove (@LunaG) on Spellful"');
    expect(head).toContain('property="og:description" content="My first moon altar"');
    expect(head).toContain('property="og:image" content="' + site + '/api/community/spark-media/' + mediaId + '"');
    expect(head).toContain('name="twitter:card" content="summary_large_image"');
    expect(head).toContain('rel="canonical" href="' + site + path + '"');
    expect(head).not.toContain('?ref=');
    expect(mock.limit.mock.calls).toEqual([[1], [10]]);
    expect(sql(0).sql).toContain("= 'public'");
    expect(sql(0).sql).toContain('members_only');
    expect(sql(1).sql).toContain('parent_id');
    expect(sql(1).sql).toContain('r.post_id = ?');
    expect(sql(1).sql).toContain('profile_visibility');
    expect(mock.session).not.toHaveBeenCalled();
  }, 30000);

  it('escapes authored content in Helmet and in router hydration data', async () => {
    const marker = '</script><script>hello()</script>';
    mock.limit.mockResolvedValueOnce([{ ...post, title: marker + ' Moonlight', body: marker, authorName: 'Sage " & <Moon>' }])
      .mockResolvedValueOnce([{ ...reply, body: marker }]);
    const { html, head } = await render(path, site);
    expect(html).toContain('__staticRouterHydrationData');
    expect(html).not.toContain(marker);
    expect(head).not.toContain(marker);
    expect(head).toContain('&lt;Moon&gt;');
    expect(head).toContain('Moonlight');
  });

  it('does not serialize credentials, non-public posts, or unverified viewer data', async () => {
    mock.session.mockResolvedValueOnce(null);
    const { html, head } = await render(path, site, undefined, member);
    expect(mock.select).not.toHaveBeenCalled();
    expect(html + head).not.toContain('session_token');
    expect(head).not.toContain('rel="canonical"');
    mock.limit.mockResolvedValueOnce([]);
    expect(await publicPostThread(73)).toBeNull();
    expect(mock.limit).toHaveBeenCalledTimes(1);
  });

  it('applies both public visibility and member block checks to post and reply queries', async () => {
    mock.session.mockResolvedValueOnce({ user: { id: 'viewer-id' } });
    mock.limit.mockResolvedValueOnce([post]).mockResolvedValueOnce([reply]);
    const result = await publicPostThread(73, member);
    for (const index of [0, 1]) {
      expect(sql(index).sql).toContain("= 'public'");
      expect(sql(index).sql).toContain('community_blocks');
      expect(sql(index).sql).toContain('peer_hides');
      expect(sql(index).params).toContain('viewer-id');
    }
    expect(result?.post?.replyCount).toBe(34);
    expect(JSON.stringify(result)).not.toContain('viewer-id');
  });

  it('redirects plain public reshares to their source and tolerates an unavailable replies query', async () => {
    mock.limit.mockResolvedValueOnce([{ ...post, originalSparkId: 6, originalReplyId: 9, replyReshare: true }]);
    const result = await render(path, site);
    expect(result.redirect).toBe('/community/post/6#reply-9');
    mock.limit.mockResolvedValueOnce([post]).mockRejectedValueOnce(new Error('Unavailable'));
    const thread = await publicPostThread(73);
    expect(thread?.post?.title).toBe(post.title);
    expect(thread?.replies).toBeUndefined();
  });
});
