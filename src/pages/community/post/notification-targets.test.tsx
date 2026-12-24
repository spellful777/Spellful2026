import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { HelmetProvider } from '@dr.pogodin/react-helmet';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import PostThreadPage from './[id]';
import type { CommunityPostDetail, CommunityReply } from '@/hooks/useCommunityPost';

vi.mock('@/lib/auth/auth-client', () => ({
  useSession: () => ({ session: { user: { id: 'reader' } }, isPending: false }),
}));
vi.mock('@/components/HomeSocialMenu', () => ({ default: () => null }));
vi.mock('@/components/BlockUserSheet', () => ({ BlockUserSheet: () => null }));
vi.mock('@/components/ReportModal', () => ({ ReportModal: () => null }));
vi.mock('@/components/AppealModal', () => ({ default: () => null }));
vi.mock('@/components/FollowMember', () => ({ default: () => null }));
vi.mock('@/components/SparkCommentActions', () => ({ SparkCommentActions: () => null }));
vi.mock('@/components/SparkThreadAuthor', () => ({ SparkThreadAuthor: () => null }));
vi.mock('@/components/CommunityReplyComposer', () => ({
  ReplyComposer: () => null,
  CommentHandle: ({ name }: { name: string }) => <span>@{name}</span>,
  handleName: (author: { authorUsername?: string }) => author.authorUsername ?? 'member',
}));

const post: CommunityPostDetail = {
  id: 41, type: 'discussion', title: 'A community conversation', body: '<p>The original post.</p>',
  imageUrl: null, tags: null, isPinned: false, isLocked: false, isHidden: false, audience: 'public',
  acceptedReplyId: null, likeCount: 0, replyCount: 72, viewCount: 1,
  createdAt: '2026-11-30T12:00:00Z', updatedAt: '2026-11-30T12:00:00Z',
  userId: 'author', categoryId: 1, authorName: 'Rowan', authorImage: null,
  authorUsername: 'rowan', authorLocation: null, categoryName: 'Tarot', categorySlug: 'tarot',
  poll: null, liked: false, bookmarked: false, muted: false,
};

function reply(id: number, parentId: number | null = null): CommunityReply {
  return {
    id, postId: 41, parentId, body: `<p>Reply content ${id}</p>`, likeCount: 0,
    depth: parentId ? 1 : 0, createdAt: '2026-11-30T12:01:00Z', updatedAt: '2026-11-30T12:01:00Z',
    userId: 'author', authorName: 'Rowan', authorUsername: 'rowan', authorImage: null,
    authorLocation: null, liked: false,
  };
}

const scrollIntoView = vi.fn();
const animate = vi.fn();
const routers: ReturnType<typeof createMemoryRouter>[] = [];
const originalScroll = HTMLElement.prototype.scrollIntoView;
const originalAnimate = HTMLElement.prototype.animate;

beforeEach(() => {
  window.history.replaceState({ idx: 1 }, '', '/community/notifications');
  HTMLElement.prototype.scrollIntoView = scrollIntoView;
  HTMLElement.prototype.animate = animate;
  scrollIntoView.mockClear();
  animate.mockClear();
});
afterEach(() => {
  cleanup();
  for (const router of routers.splice(0)) router.dispose();
  HTMLElement.prototype.scrollIntoView = originalScroll;
  HTMLElement.prototype.animate = originalAnimate;
  vi.unstubAllGlobals();
});

function mount(hash = '#reply-702') {
  const router = createMemoryRouter([
    { path: '/community/notifications', element: <h1>Your Activity</h1> },
    { path: '/community/post/:id', loader: () => null, element: <PostThreadPage /> },
  ], {
    initialEntries: [
      '/community/notifications',
      { pathname: '/community/post/41', hash, state: { fromActivity: true } },
    ],
    initialIndex: 1,
  });
  routers.push(router);
  render(<HelmetProvider><QueryClientProvider client={new QueryClient()}><RouterProvider router={router} /></QueryClientProvider></HelmetProvider>);
  return router;
}

it('waits for replies and lands on the exact nested reply after more than a page of earlier replies', async () => {
  let deliver!: (response: Response) => void;
  const pending = new Promise<Response>(resolve => { deliver = resolve; });
  vi.stubGlobal('fetch', vi.fn(async (url: string) => url.includes('/replies') ? pending : Response.json(post)));
  mount();
  expect(await screen.findByText('A community conversation')).toBeVisible();
  expect(screen.queryByText(/that reply is unavailable/i)).toBeNull();
  expect(scrollIntoView).not.toHaveBeenCalled();

  await act(async () => deliver(Response.json([
    ...Array.from({ length: 70 }, (_, index) => reply(index + 1)), reply(701, 70), reply(702, 701),
  ])));
  const target = (await screen.findByText('Reply content 702')).closest('#reply-702');
  await waitFor(() => expect(target).toHaveFocus());
  expect(target).toBeVisible();
  expect(scrollIntoView).toHaveBeenCalledWith({ block: 'center' });
  expect(scrollIntoView.mock.instances.at(-1)).toBe(target);
  expect(animate).toHaveBeenCalled();
});

it('does not pull the reader back to the original destination after reordering the replies', async () => {
  const request = vi.fn(async (url: string) => {
    if (url.endsWith('/like')) return Response.json({ liked: true });
    return Response.json(url.includes('/replies') ? [reply(701), reply(702)] : post);
  });
  vi.stubGlobal('fetch', request);
  mount();
  const target = (await screen.findByText('Reply content 702')).closest('#reply-702');
  await waitFor(() => expect(target).toHaveFocus());
  scrollIntoView.mockClear();
  fireEvent.click(screen.getByRole('button', { name: 'Top' }));
  await waitFor(() => expect(request.mock.calls.filter(([url]) => url.includes('/replies?'))).toHaveLength(2));
  await waitFor(() => expect(screen.getByText('Reply content 702')).toBeVisible());
  expect(scrollIntoView).not.toHaveBeenCalled();
});

it.each(['discussion', 'spark'] as const)('returns from a %s notification to the original Activity history entry', async type => {
  vi.stubGlobal('fetch', vi.fn(async (url: string) => Response.json(url.includes('/replies') ? [] : { ...post, type })));
  const router = mount('');
  await waitFor(() => expect(document.getElementById('post-41')).toHaveFocus());
  fireEvent.click(screen.getByRole('button', { name: 'Back to Activity' }));
  expect(await screen.findByRole('heading', { name: 'Your Activity' })).toBeVisible();
  expect(router.state.location.pathname).toBe('/community/notifications');
});

it('preserves the Activity return through a reshare redirect to the original reply', async () => {
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    if (url.includes('/replies')) return Response.json([{ ...reply(702), postId: 55 }]);
    return Response.json(url === '/api/community/posts/41'
      ? { ...post, reshareOf: 55, originalSpark: { id: 55, replyId: 702 } }
      : { ...post, id: 55 });
  }));
  const router = mount('');
  await waitFor(() => expect(router.state.location.pathname + router.state.location.hash).toBe('/community/post/55#reply-702'));
  await waitFor(() => expect(document.getElementById('reply-702')).toHaveFocus());
  fireEvent.click(screen.getByRole('button', { name: 'Back to Activity' }));
  expect(await screen.findByRole('heading', { name: 'Your Activity' })).toBeVisible();
});

it('provides a direct Activity return when the notified reply has been removed', async () => {
  vi.stubGlobal('fetch', vi.fn(async (url: string) => Response.json(url.includes('/replies') ? [reply(1)] : post)));
  mount();
  expect(await screen.findByRole('status')).toHaveTextContent('That reply is unavailable.');
  expect(screen.queryByText('Reply content 702')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Return to Activity' }));
  expect(await screen.findByRole('heading', { name: 'Your Activity' })).toBeVisible();
});

it('hides reply details if access to the notified post is denied', async () => {
  vi.stubGlobal('fetch', vi.fn(async (url: string) => url.includes('/replies')
    ? Response.json([reply(702)]) : Response.json({ error: 'Forbidden' }, { status: 403 })));
  mount();
  expect(await screen.findByRole('button', { name: 'Return to Activity' })).toBeVisible();
  expect(screen.queryByText('A community conversation')).toBeNull();
  expect(screen.queryByText('Reply content 702')).toBeNull();
  expect(scrollIntoView).not.toHaveBeenCalled();
});

it('offers retry for a temporary failure and focuses the requested reply after recovery', async () => {
  let attempts = 0;
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    if (url.includes('/replies')) return Response.json([reply(702)]);
    return ++attempts === 1 ? Response.json({ error: 'Offline' }, { status: 503 }) : Response.json(post);
  }));
  mount();
  expect(await screen.findByRole('status')).toHaveTextContent('Could not load the conversation');
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  const target = (await screen.findByText('Reply content 702')).closest('#reply-702');
  await waitFor(() => expect(target).toHaveFocus());
  expect(screen.queryByText('Could not load the conversation')).toBeNull();
});
