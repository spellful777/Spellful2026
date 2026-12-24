import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { createMemoryRouter, MemoryRouter, RouterProvider, useLocation } from 'react-router';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

vi.mock('@dr.pogodin/react-helmet', () => ({
  Helmet: ({ children }: { children: ReactNode }) => children,
}));
vi.mock('./FollowMember', () => ({ returningFollow: () => undefined }));
vi.mock('./HomeSocialMenu', () => ({ default: () => null }));
vi.mock('./CovenConversation', () => ({ CovenConversation: () => null }));
vi.mock('@/lib/auth/auth-client', () => ({ useSession: () => ({ session: null }) }));
vi.mock('./FeedDiscovery', () => ({ default: () => null }));
vi.mock('./ForumDirectory', () => ({ ForumDirectory: () => null }));
vi.mock('./PostCard', () => ({
  default: ({ post }: { post: { id: number; title: string } }) =>
    <article data-feed-post-id={post.id}><h2>{post.title}</h2></article>,
}));
vi.mock('./SparkComposer', () => ({
  default: ({ onPublished }: { onPublished: (id: number, audience: string) => void }) =>
    <section aria-label="Test composer">
      <button type="button" onClick={() => onPublished(42, 'public')}>Confirm public post</button>
      <button type="button" onClick={() => onPublished(52, 'coven')}>Confirm Coven post</button>
    </section>,
}));

import CommunitySocial from './CommunitySocial';

const originalScrollIntoView = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollIntoView');

beforeEach(() => {
  window.history.replaceState({}, '');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', { configurable: true, value: vi.fn() });
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => window.setTimeout(() => callback(0), 0));
  vi.stubGlobal('cancelAnimationFrame', (id: number) => window.clearTimeout(id));
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  if (originalScrollIntoView) Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', originalScrollIntoView);
  else Reflect.deleteProperty(HTMLElement.prototype, 'scrollIntoView');
});

function RouteLocation() {
  const location = useLocation();
  return <output aria-label="Current route">{location.pathname + location.search}</output>;
}

function FeedRoute() {
  const location = useLocation();
  return <CommunitySocial key={location.key} viewer="member" forums={location.search === '?view=forums'} />;
}

function mount(path = '/community', alreadyListed = false) {
  const existing = { id: 7, title: 'Existing community post', createdAt: '2026-11-30T10:00:00Z' };
  const publicPost = { id: 42, userId: 'member', type: 'spark', audience: 'public', title: 'New public post', createdAt: '2026-11-30T11:00:00Z' };
  const covenPost = { id: 52, title: 'New Coven post', createdAt: '2026-11-30T12:00:00Z' };
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url === '/api/community/posts/42') return Response.json(publicPost);
    if (url === '/api/community/posts/52') return Response.json(covenPost);
    if (url.startsWith('/api/community/posts?')) {
      const following = new URL(url, 'https://spellful.test').searchParams.get('filter') === 'following';
      if (url.includes('kind=social') && alreadyListed) {
        return Response.json({ posts: [existing, publicPost], total: 2, newestId: 42 });
      }
      return Response.json({ posts: following ? [covenPost] : [existing], total: 1, newestId: following ? 52 : 7 });
    }
    throw new Error('Unexpected feed request: ' + url);
  }));
  render(<MemoryRouter initialEntries={[path]}>
    <FeedRoute />
    <RouteLocation />
  </MemoryRouter>);
}

it('shows a confirmed receipt with the correct post link and dismisses only the receipt', async () => {
  mount();
  await screen.findByRole('heading', { name: 'Existing community post' });
  expect(screen.queryByRole('region', { name: 'Post confirmation' })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'New post' }));
  expect(screen.queryByRole('region', { name: 'Post confirmation' })).not.toBeInTheDocument();
  fireEvent.click(await screen.findByRole('button', { name: 'Confirm public post' }));

  const receipt = await screen.findByRole('region', { name: 'Post confirmation' });
  expect(within(receipt).getByRole('status')).toHaveTextContent('Posted to the public feed');
  expect(within(receipt).getByRole('status')).toHaveAttribute('aria-atomic', 'true');
  expect(within(receipt).getByRole('link', { name: 'View post' })).toHaveAttribute('href', '/community/post/42');
  expect(screen.queryByRole('region', { name: 'Test composer' })).not.toBeInTheDocument();
  await screen.findByRole('heading', { name: 'New public post' });

  fireEvent.click(within(receipt).getByRole('button', { name: 'Dismiss post confirmation' }));
  expect(screen.queryByRole('region', { name: 'Post confirmation' })).not.toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'New public post' })).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Existing community post' })).toBeInTheDocument();
});

it('shows Coven posts in Following with a private confirmation', async () => {
  mount();
  await screen.findByRole('heading', { name: 'Existing community post' });
  fireEvent.click(screen.getByRole('button', { name: 'New post' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Confirm Coven post' }));

  expect(screen.getByLabelText('Current route')).toHaveTextContent('/community?view=following');
  const receipt = await screen.findByRole('region', { name: 'Post confirmation' });
  expect(within(receipt).getByRole('status')).toHaveTextContent('Shared with your Coven');
  expect(within(receipt).getByRole('link', { name: 'View post' })).toHaveAttribute('href', '/community/post/52');
  expect(await screen.findByRole('heading', { name: 'New Coven post' })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Following' })).toHaveAttribute('aria-current', 'page');
  await waitFor(() => expect(window.scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'instant' }));
});

it.each(['/', '/community?view=forums', '/community?view=friends', '/community?view=following'])(
  'returns a new public post from %s to the top of the public feed exactly once', async path => {
    mount(path, true);
    fireEvent.click(screen.getByRole('button', { name: 'New post' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Confirm public post' }));
    await screen.findByRole('heading', { name: 'New public post' });
    expect(screen.getByLabelText('Current route')).toHaveTextContent(/^\/\?view=public$/);
    expect(screen.getByRole('link', { name: 'Public feed' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getAllByRole('article').map(item => item.dataset.feedPostId)).toEqual(['42', '7']);
    expect(screen.queryByRole('region', { name: 'Test composer' })).toBeNull();
  },
);

it('opens the composer over the public timeline from Following and closes back to the public feed', async () => {
  mount('/community?view=following');
  fireEvent.click(screen.getByRole('button', { name: 'New post' }));
  const dialog = await screen.findByRole('dialog', { name: 'Create a post' });
  expect(document.querySelector('main.home-feed')).not.toBeNull();
  expect(screen.getByLabelText('Current route')).toHaveTextContent('/?compose=1');
  await waitFor(() => expect(document.querySelector('[data-feed-post-id="7"]')).not.toBeNull());
  fireEvent.keyDown(dialog, { key: 'Escape' });
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(screen.getByLabelText('Current route')).toHaveTextContent(/^\/\?view=public$/);
  expect(await screen.findByRole('heading', { name: 'Existing community post' })).toBeInTheDocument();
});

it('keeps three feed pages and restores the selected card in one request on Back', async () => {
  vi.spyOn(window,'scrollBy').mockImplementation(() => {});
  const request = vi.fn(async (input: string) => {
    const before = Number(new URL(input, 'https://example.invalid').searchParams.get('beforeId')) || 101;
    const posts = Array.from({length:20}, (_,i) => {
      const id = before-i-1;
      return {id, title:'Post ' + id, createdAt:'2026-01-01T00:00:00Z', feedRank:id};
    });
    return Response.json({ posts,total:before-1,newestId:100 });
  });
  vi.stubGlobal('fetch',request);
  const router = createMemoryRouter([
    {path:'/community',element:<FeedRoute/>},
    {path:'/away',element:<p>Other page</p>},
  ], {initialEntries:['/community?test=window']});
  const view=render(<RouterProvider router={router}/>);
  try {
    for (const id of [80,60,40]) {
      fireEvent.click(await screen.findByText('Load more posts'));
      await screen.findByText('Post '+id);
    }
    expect(document.querySelectorAll('article[data-feed-post-id]')).toHaveLength(60);
    expect(screen.queryByText('Post 100')).toBeNull();
    fireEvent.click(screen.getByText('Post 32'));
    await act(async () => {await router.navigate('/away');});
    request.mockClear();
    await act(async () => {await router.navigate(-1);});
    const selected = await screen.findByText('Post 32');
    await waitFor(() => expect(selected.closest('article')).toHaveFocus());
    // Ignore the independent Friends unread indicator polling afterId.
    const timeline = request.mock.calls.map(([url]) => url).filter(url => !url.includes('afterId='));
    expect(timeline).toHaveLength(1);
    expect(timeline[0]).toContain('beforeId=41');
    expect(timeline[0]).toContain('beforeRank=41');
    fireEvent.click(screen.getByText('Load earlier posts'));
    expect(await screen.findByText('Post 60')).toBeVisible();
  } finally {
    view.unmount();
    router.dispose();
  }
});
