import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';
import type { CommunityReply } from '@/hooks/useCommunityPost';
import { ReplyCard } from './CommunityThreadReply';

vi.mock('@/lib/auth/auth-client', () => ({ useSession: () => ({ session: null }) }));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const reply: CommunityReply = {
  id: 27, postId: 12, parentId: null, body: 'Bright moon.', depth: 0,
  likeCount: 2, liked: false, userId: 'sky', authorName: 'Sky', authorUsername: 'sky',
  authorImage: null, authorLocation: null, createdAt: '2026-03-01T12:00:00Z', updatedAt: '2026-03-01T12:00:00Z',
};
const child = { ...reply, id: 28, parentId: 27, depth: 1, body: 'Two moons.' };
function props(viewer?: string) {
  return {
    reply, postId: reply.postId, postType: 'spark' as const, currentUserId: viewer,
    sparkContext: { original: '@luna', parent: '@sky', audience: 'public', locked: false, canInteract: !!viewer },
    isPostAuthor: false, isAccepted: false, onUpdate: vi.fn(), onAccept: vi.fn(),
    onReplyTo: vi.fn(), onDeleted: vi.fn(),
  };
}

it('renders the public reply branch before hydration and shares the selected fragment', () => {
  const tree = <MemoryRouter><ReplyCard {...props()}>
    <ReplyCard {...props()} reply={child} depth={1} />
  </ReplyCard></MemoryRouter>;
  const html = renderToString(tree);
  expect(html).toContain('Bright moon.');
  expect(html).toContain('Two moons.');
  expect(html).not.toContain('opacity:0');
  render(tree);
  const row = within(document.getElementById('reply-28')!);
  expect(row.getByRole('link', { name: 'Sign in to like reply' })).toHaveAttribute(
    'href', '/login?redirect=%2Fcommunity%2Fpost%2F12%23reply-28');
  fireEvent.click(row.getByRole('button', { name: 'Share reply or copy link' }));
  expect(screen.getByLabelText('Reply link')).toHaveValue(window.location.origin + '/community/post/12#reply-28');
});

it('keeps forum actions and answer selection bound to the selected reply', async () => {
  const actions = props('reader');
  const request = vi.fn(async () => Response.json({ liked: true, likeCount: 3 }));
  vi.stubGlobal('fetch', request);
  render(<MemoryRouter><ReplyCard {...actions} isPostAuthor postType="question" /></MemoryRouter>);
  fireEvent.click(screen.getByRole('button', { name: 'Reply' }));
  expect(actions.onReplyTo).toHaveBeenCalledWith(reply);
  fireEvent.click(screen.getByRole('button', { name: /Like · 2 likes/ }));
  await waitFor(() => expect(actions.onUpdate).toHaveBeenCalledWith({ ...reply, liked: true, likeCount: 3 }));
  expect(request).toHaveBeenCalledWith('/api/community/replies/27/like', expect.objectContaining({
    method: 'POST', body: JSON.stringify({ liked: true }),
  }));
  fireEvent.keyDown(screen.getByRole('button', { name: 'Comment options' }), { key: 'Enter' });
  expect(await screen.findByRole('menuitem', { name: 'Report reply' })).toBeVisible();
  expect(screen.getByRole('menuitem', { name: 'Safety options for this member' })).toBeVisible();
  fireEvent.click(screen.getByRole('menuitem', { name: 'Mark as Answer' }));
  expect(actions.onAccept).toHaveBeenCalledWith(27);
});

it('decodes escaped spark text for editing and updates the same reply', async () => {
  const actions = props('sky');
  const request = vi.fn(async () => Response.json({ body: 'Earth &amp; sky' }));
  vi.stubGlobal('fetch', request);
  render(<MemoryRouter><ReplyCard {...actions} reply={{ ...reply, body: 'Moon &amp; sun' }} /></MemoryRouter>);
  fireEvent.keyDown(screen.getByRole('button', { name: 'Comment options' }), { key: 'Enter' });
  fireEvent.click(await screen.findByRole('menuitem', { name: 'Edit' }));
  const field = await screen.findByLabelText('Edit reply');
  expect(field).toHaveValue('Moon & sun');
  fireEvent.change(field, { target: { value: 'Earth & sky' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(actions.onUpdate).toHaveBeenCalledWith({ ...reply, body: 'Earth &amp; sky' }));
  expect(request).toHaveBeenCalledWith('/api/community/replies/27', expect.objectContaining({
    method: 'PUT', body: JSON.stringify({ body: 'Earth & sky' }),
  }));
});
