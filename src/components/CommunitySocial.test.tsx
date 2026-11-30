import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter, useLocation } from 'react-router';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

vi.mock('@dr.pogodin/react-helmet', () => ({
  Helmet: ({ children }: { children: ReactNode }) => children,
}));
vi.mock('./FollowMember', () => ({ returningFollow: () => undefined }));
vi.mock('./HomeSocialMenu', () => ({ default: () => null }));
vi.mock('./CovenConversation', () => ({ CovenConversation: () => null }));
vi.mock('./FeedDiscovery', () => ({ default: () => null }));
vi.mock('./ForumDirectory', () => ({ ForumDirectory: () => null }));
vi.mock('./SparkCard', () => ({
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

function mount() {
  const existing = { id: 7, title: 'Existing community post', createdAt: '2026-11-30T10:00:00Z' };
  const publicPost = { id: 42, title: 'New public post', createdAt: '2026-11-30T11:00:00Z' };
  const covenPost = { id: 52, title: 'New Coven post', createdAt: '2026-11-30T12:00:00Z' };
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url === '/api/community/posts/42') return Response.json(publicPost);
    if (url === '/api/community/posts/52') return Response.json(covenPost);
    if (url.startsWith('/api/community/posts?')) {
      const following = new URL(url, 'https://spellful.test').searchParams.get('filter') === 'following';
      return Response.json({ posts: following ? [covenPost] : [existing], total: 1, newestId: following ? 52 : 7 });
    }
    throw new Error('Unexpected feed request: ' + url);
  }));
  render(<MemoryRouter initialEntries={['/community']}>
    <CommunitySocial viewer="member" forums={false} />
    <RouteLocation />
  </MemoryRouter>);
}

it('shows a confirmed receipt with the correct post link and dismisses only the receipt', async () => {
  mount();
  await screen.findByRole('heading', { name: 'Existing community post' });
  expect(screen.queryByRole('region', { name: 'Post confirmation' })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'New post' }));
  expect(screen.queryByRole('region', { name: 'Post confirmation' })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Confirm public post' }));

  const receipt = await screen.findByRole('region', { name: 'Post confirmation' });
  expect(within(receipt).getByRole('status')).toHaveTextContent('Posted successfully');
  expect(within(receipt).getByRole('status')).toHaveAttribute('aria-atomic', 'true');
  expect(within(receipt).getByRole('link', { name: 'View post' })).toHaveAttribute('href', '/community/post/42');
  expect(screen.queryByRole('region', { name: 'Test composer' })).not.toBeInTheDocument();
  await screen.findByRole('heading', { name: 'New public post' });

  fireEvent.click(within(receipt).getByRole('button', { name: 'Dismiss post confirmation' }));
  expect(screen.queryByRole('region', { name: 'Post confirmation' })).not.toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'New public post' })).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Existing community post' })).toBeInTheDocument();
});

it('retains the confirmation while a Coven post switches the mounted feed to Following', async () => {
  mount();
  await screen.findByRole('heading', { name: 'Existing community post' });
  fireEvent.click(screen.getByRole('button', { name: 'New post' }));
  fireEvent.click(screen.getByRole('button', { name: 'Confirm Coven post' }));

  expect(screen.getByLabelText('Current route')).toHaveTextContent('/community?view=following');
  const receipt = await screen.findByRole('region', { name: 'Post confirmation' });
  expect(within(receipt).getByRole('status')).toHaveTextContent('Posted successfully');
  expect(within(receipt).getByRole('link', { name: 'View post' })).toHaveAttribute('href', '/community/post/52');
  expect(await screen.findByRole('heading', { name: 'New Coven post' })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Following' })).toHaveAttribute('aria-current', 'page');
  await waitFor(() => expect(window.scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'instant' }));
});
