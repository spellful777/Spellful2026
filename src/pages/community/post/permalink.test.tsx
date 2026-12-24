import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { HelmetProvider } from '@dr.pogodin/react-helmet';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';
import PostThreadPage from './[id]';
import { getMoonPhase } from '@/lib/moon-phase-engine';

const auth = vi.hoisted(() => ({ session: null as { user: { id: string } } | null, isPending: false }));
vi.mock('@/lib/auth/auth-client', () => ({ useSession: () => auth }));
vi.mock('@/components/HomeSocialMenu', () => ({ default: () => <header>Spellful Social</header> }));
vi.mock('@/components/BlockUserSheet', () => ({ BlockUserSheet: () => null }));
vi.mock('@/components/ReportModal', () => ({ ReportModal: () => null }));
vi.mock('@/components/AppealModal', () => ({ default: () => null }));
vi.mock('@/components/SparkAttachments', () => ({
  useSparkAttachments: () => ({ uploads: [], restoreReady: vi.fn() }),
  SparkAttachments: () => null,
}));
vi.mock('@/hooks/useCommentGifsEnabled', () => ({ useCommentGifsEnabled: () => false }));

const createdAt = '2026-10-21T08:33:00.000Z';
const post = {
  id: 17, userId: 'writer', authorUsername: 'rowan', authorName: 'Rowan', createdAt, updatedAt: createdAt,
  title: 'A quiet moment under the stars', body: '', type: 'spark', sparkTopic: 'Moon Magic',
  audience: 'public', canReply: true, allowReshares: true, replyCount: 1, reshareCount: 3, liked: false, likeCount: 6,
  bookmarked: false, isLocked: false,
};
const reply = {
  id: 22, postId: 17, userId: 'other', authorUsername: 'fern', authorName: 'Fern', createdAt, updatedAt: createdAt,
  parentId: null, body: 'I saw the moon too!', likeCount: 0, liked: false,
};
const canonical = 'https://spellful.com/community/post/17';
const preview = { title: 'Rowan on Spellful', description: post.title, image: '/uploads/photo.jpg' };
const originalScroll = HTMLElement.prototype.scrollIntoView;
let router: ReturnType<typeof createMemoryRouter>;
let client: QueryClient;

function openThread(data: unknown = { canonical, preview }) {
  HTMLElement.prototype.scrollIntoView = vi.fn();
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  router = createMemoryRouter([
    { path: '/community/post/:id', loader: () => data, element: <PostThreadPage /> },
    { path: '/community', element: <h1>Community</h1> },
  ], { initialEntries: ['/community/post/17?from=share'] });
  render(<HelmetProvider><QueryClientProvider client={client}><RouterProvider router={router} /></QueryClientProvider></HelmetProvider>);
}
afterEach(() => {
  cleanup();
  router.dispose();
  client.clear();
  auth.session = null;
  sessionStorage.clear();
  HTMLElement.prototype.scrollIntoView = originalScroll;
  vi.unstubAllGlobals();
});

it('shows the public snapshot to guests while loading and discards it on denied access', async () => {
  let deny!: (response: Response) => void;
  const pending = new Promise<Response>(done => { deny = done; });
  vi.stubGlobal('fetch', vi.fn((url: string) => url.includes('/replies') ? Promise.resolve(Response.json([reply])) : pending));
  openThread({ canonical, preview, post, replies: [reply] });
  expect(await screen.findByText(post.title)).toBeVisible();
  expect(screen.getByText('Spellful Social')).toBeVisible();
  expect(document.querySelector('[data-post-variant=detail]')).toHaveClass('unified-post-row');
  expect(screen.getByText(reply.body)).toBeVisible();
  expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login?redirect=%2Fcommunity%2Fpost%2F17');
  expect(screen.getByRole('link', { name: 'Join the conversation' })).toHaveAttribute('href', '/signup?redirect=%2Fcommunity%2Fpost%2F17');
  expect(screen.getByRole('textbox', { name: 'Your answer' })).toBeVisible();
  expect(screen.queryByRole('group', { name: 'Quick answers' })).toBeNull();
  expect(screen.getByText('#MoonMagic')).toHaveAttribute('href', '/explore/topics/moon-magic');
  expect(screen.getByText(getMoonPhase(new Date(createdAt)).phase, { exact: false })).toBeVisible();
  deny(new Response(null, { status: 403 }));
  await waitFor(() => expect(screen.queryByText(post.title)).toBeNull());
  expect(screen.queryByText(reply.body)).toBeNull();
  expect(screen.queryByRole('textbox')).toBeNull();
});

it('focuses one inline composer for top-level and nested replies and keeps separate drafts', async () => {
  auth.session = { user: { id: 'reader' } };
  const request = vi.fn(async (url: string, init?: RequestInit) => {
    if (url.includes('/follows')) return Response.json({ following: false });
    if (url.endsWith('/like')) return Response.json({ liked: true, likeCount: 7 });
    if (url.endsWith('/bookmark')) return Response.json({ bookmarked: true });
    if (url.endsWith('/replies') && init?.method === 'POST') return Response.json({ id: 23 });
    return Response.json(url.includes('/replies?') ? [reply] : post);
  });
  vi.stubGlobal('fetch', request);
  openThread();
  const bar = within(await screen.findByRole('group', { name: 'Post actions' }));
  expect(bar.getByRole('button', { name: 'Reshare options, 3 total' })).toBeVisible();
  fireEvent.click(bar.getByRole('button', { name: 'Reply, 1 total' }));
  const field = () => screen.getByPlaceholderText('Post your reply...');
  expect(field()).toHaveFocus();
  fireEvent.change(field(), { target: { value: 'Top-level draft' } });
  fireEvent.click(within(screen.getByRole('region', { name: 'Replies' })).getByRole('button', { name: 'Reply' }));
  expect(field()).toHaveFocus();
  expect(field()).toHaveValue('');
  fireEvent.change(field(), { target: { value: 'Nested reply' } });
  fireEvent.click(within(screen.getByRole('region', { name: 'Inline reply' })).getByRole('button', { name: 'Reply' }));
  await waitFor(() => expect(field()).toHaveValue('Top-level draft'));
  const submission = request.mock.calls.find(([url, init]) => url.endsWith('/replies') && init?.method === 'POST');
  expect(JSON.parse(String(submission?.[1]?.body))).toMatchObject({ parentId: 22, body: 'Nested reply' });
  fireEvent.click(bar.getByRole('button', { name: 'Like, 6 total' }));
  expect(await bar.findByRole('button', { name: 'Unlike, 7 total' })).toHaveAttribute('aria-pressed', 'true');
  fireEvent.click(bar.getByRole('button', { name: 'Save post to Grimoire' }));
  expect(await bar.findByRole('button', { name: 'Remove from Grimoire' })).toHaveAttribute('aria-pressed', 'true');
});

it('omits unsupported reshares, shares a clean permalink and navigates back to Community', async () => {
  vi.stubGlobal('fetch', vi.fn(async (url: string) => Response.json(url.includes('/replies') ? [] :
    { ...post, type: 'question', isLocked: true, canReply: false, body: '<p>Which deck?</p>' })));
  const writeText = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal('navigator', { clipboard: { writeText } });
  openThread();
  const bar = within(await screen.findByRole('group', { name: 'Post actions' }));
  expect(bar.queryByRole('button', { name: /reshare/i })).toBeNull();
  expect(bar.getByRole('button', { name: /Reply,/ })).toBeDisabled();
  fireEvent.click(bar.getByRole('button', { name: 'Share post' }));
  expect(await screen.findByText('Link copied')).toBeVisible();
  expect(writeText).toHaveBeenCalledWith(window.location.origin + '/community/post/17');
  fireEvent.click(screen.getByRole('link', { name: 'Back to Community' }));
  expect(await screen.findByRole('heading', { name: 'Community' })).toBeVisible();
});
