import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { HelmetProvider } from '@dr.pogodin/react-helmet';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';
import CommunityPage from '../../pages/community/index';
import HomePage from '../../pages/index';

const { lookup } = vi.hoisted(() => ({ lookup: vi.fn() }));
vi.mock('better-auth/react', () => ({ createAuthClient: () => ({ useSession: lookup }) }));

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

function CurrentLocation() {
  const { pathname, search } = useLocation();
  return <output>{pathname}{search}</output>;
}

function openPage(path: string) {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><HelmetProvider><MemoryRouter initialEntries={[path]}>
      <CurrentLocation />
      <Routes>
        <Route path="/command-center" element={<HomePage />} />
        <Route path="/" element={<HomePage />} />
        <Route path="/community" element={<CommunityPage />} />
        <Route path="/login" element={<p>Sign in</p>} />
        <Route path="/community/post/:id" element={<p>Post thread</p>} />
      </Routes>
    </MemoryRouter></HelmetProvider></QueryClientProvider>,
  );
}

const memberRoutes = ['/?feed=following', '/community?view=coven', '/?compose=1'];

it.each(memberRoutes)('keeps %s open when the session service is unavailable', (path) => {
  lookup.mockReturnValue({ data: null, isPending: false, error: { status: 503 } });
  openPage(path);
  expect(screen.getByRole('button', { name: 'Retry' })).toBeTruthy();
  expect(screen.getByText(path)).toBeTruthy();
});

it.each(memberRoutes)('retains %s as the return destination for a signed-out visitor', (path) => {
  lookup.mockReturnValue({ data: null, isPending: false, error: null });
  openPage(path);
  expect(screen.getByText('Sign in')).toBeTruthy();
  expect(screen.getByText('/login?redirect=' + encodeURIComponent(path))).toBeTruthy();
});

it.each([
  { member: true, startingPath: '/?view=public' },
  { member: false, startingPath: '/community' },
  { member: false, startingPath: '/?feed=explore' },
  { member: true, startingPath: '/community' },
])('opens the Community feed from $startingPath for member=$member', async ({ member, startingPath }) => {
  lookup.mockReturnValue({ data: member ? { user: { id: 'reader', username: 'reader' } } : null, isPending: false });
  vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} unobserve() {} });
  const fetch = vi.fn(async (path: string) => Response.json(path.startsWith('/api/community/posts?') ? {
    posts: [{ id: 4, type: 'spark', title: 'A new moon reading', audience: 'public', replyCount: 0,
      authorName: 'Juniper', authorUsername: 'juniper', createdAt: '2026-11-25T13:00:00Z' }], pages: 1,
  } : { pendingRequests: 0 }));
  vi.stubGlobal('fetch', fetch);
  openPage(startingPath);

  const tabs = within(await screen.findByRole('navigation', { name: 'Community' }));
  const forYou = member && startingPath === '/community';
  expect(tabs.getByRole('link', { name: forYou ? 'For You' : 'Public feed' })).toHaveAttribute('aria-current', 'page');
  expect(tabs.getByRole('link', { name: 'Forums' })).toHaveAttribute('href', '/community?view=forums');
  if (member) expect(tabs.getByRole('link', { name: 'Following' })).toHaveAttribute('href', '/community?view=following');
  expect(screen.getByRole('link', { name: 'My Altar' })).toHaveAttribute('href', '/command-center');
  expect(screen.queryByRole('heading', { name: 'Your Inner Universe' })).toBeNull();
  if (member) expect(screen.getByRole('button', { name: 'New post' })).toBeEnabled();
  else expect(screen.queryByRole('button', { name: 'New post' })).toBeNull();
  expect(await screen.findByText('A new moon reading')).toBeVisible();
  expect(fetch).toHaveBeenCalledWith(`/api/community/posts?filter=${forYou ? 'for-you' : 'public&kind=social'}&limit=20`, expect.anything());
  if (!member) {
    expect(tabs.getByRole('link', { name: 'Public feed' })).toHaveAttribute('href', '/community');
    expect(screen.getByRole('link', { name: 'Spellful Social — home' })).toHaveAttribute('href', '/');
    expect(screen.getByRole('link', { name: 'Search public posts' })).toHaveAttribute('href', '/community/search');
    expect(screen.getByRole('link', { name: 'A new moon reading' })).toHaveAttribute('href', '/community/post/4');
    expect(screen.getByRole('link', { name: /Juniper/i })).toHaveAttribute('href', '/u/juniper');
    expect(screen.getByRole('button', { name: 'More actions for Juniper’s Post' })).toBeEnabled();
    // The unified post card now opens the permalink rather than a clipped reply sheet.
    fireEvent.click(screen.getByRole('button', { name: 'Comments, 0 total' }));
    expect(await screen.findByText('Post thread')).toBeVisible();
    expect(screen.getByRole('status')).toHaveTextContent('/community/post/4');
    expect(fetch.mock.calls.some(([path]) => path.startsWith('/api/account/'))).toBe(false);
  }
});

it.each(['/', '/?utm_source=search'])('welcomes a signed-out visitor at %s without fetching the timeline', async (path) => {
  lookup.mockReturnValue({ data: null, isPending: false, error: null });
  const fetch = vi.fn(async (_path: string) => Response.json({ posts: [], pages: 1 }));
  vi.stubGlobal('fetch', fetch);
  vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} unobserve() {} });
  openPage(path);
  expect(screen.getByRole('heading', { level: 1, name: /Find your magic.*Find your people/ })).toBeVisible();
  expect(screen.getByRole('heading', { name: 'Magic is better together.' })).toBeVisible();
  expect(screen.getByRole('link', { name: /Free tarot reading/ })).toHaveAttribute('href', '/tarot');
  expect(screen.getByRole('link', { name: 'Pull a card' })).toHaveAttribute('href', '/tarot#reading');
  expect(screen.getByRole('link', { name: /Join Spellful for free/ })).toHaveAttribute('href', '/signup?from=homepage');
  expect(screen.queryByRole('button', { name: 'New post' })).toBeNull();
  expect(fetch.mock.calls.some(([url]) => url.startsWith('/api/community/posts'))).toBe(false);
  fireEvent.click(screen.getByRole('link', { name: 'Browse the community' }));
  expect(await screen.findByRole('navigation', { name: 'Community' })).toBeVisible();
  expect(screen.getByText('/community', { selector: 'output' })).toBeVisible();
});

it('gives a member their own page at / instead of the feed', async () => {
  lookup.mockReturnValue({ data: { user: { id: 'reader', username: 'reader' } }, isPending: false });
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ posts: [], notifications: [] })));
  openPage('/');
  expect(await screen.findByRole('heading', { level: 1, name: 'Today, reader' })).toBeVisible();
  expect(screen.getByRole('link', { name: 'Open the Coven feed' })).toHaveAttribute('href', '/community');
  expect(screen.queryByRole('navigation', { name: 'Community' })).toBeNull();
});

it('renders the welcome immediately while the session is pending', () => {
  lookup.mockReturnValue({ data: null, isPending: true });
  openPage('/');
  expect(screen.getByRole('heading', { level: 1, name: /Find your magic.*Find your people/ })).toBeVisible();
  expect(screen.queryByRole('navigation', { name: 'Community' })).toBeNull();
});

it('shows the Social wordmark while the session is loading', () => {
  lookup.mockReturnValue({ data: null, isPending: true });
  openPage('/community');
  expect(screen.getByRole('link', { name: 'Spellful Social — home' })).toBeVisible();
  expect(screen.getByText('Loading Coven…')).toBeVisible();
  expect(screen.queryByRole('link', { name: 'Sign in' })).toBeNull();
});

it('takes a member from the homepage dashboard to the Community composer', async () => {
  lookup.mockReturnValue({ data: { user: { id: 'test-member', name: 'Test Member' } }, isPending: false });
  vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} unobserve() {} });
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ posts: [], total: 0 })));
  openPage('/command-center');

  expect(screen.getByRole('heading', { name: 'Your Inner Universe' })).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Explore the Craft' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('link', { name: 'Public feed' }));
  expect(screen.getByRole('status')).toHaveTextContent('/?view=public');
  expect(await screen.findByRole('button', { name: 'New post' })).toBeEnabled();
});

it('lets the author cancel, retry and delete their post directly in the feed', async () => {
  lookup.mockReturnValue({ data: { user: { id: 'author' } }, isPending: false });
  vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} unobserve() {} });
  const posts = [
    { id: 4, userId: 'author', authorName: 'Sage', title: 'My post' },
    { id: 5, userId: 'other', authorName: 'Fern', title: 'Another post' },
  ].map(post => ({ ...post, type: 'spark', audience: 'public' }));
  let attempts = 0;
  const fetch = vi.fn(async (path: string, options?: RequestInit) => {
    if (options?.method === 'DELETE' && path === '/api/community/posts/4') {
      return new Response(null, { status: ++attempts === 1 ? 503 : 204 });
    }
    return Response.json(path.startsWith('/api/community/posts?') ? { posts, total: 2 } : {});
  });
  vi.stubGlobal('fetch', fetch);
  openPage('/community');
  async function options(name: string) {
    fireEvent.keyDown(await screen.findByRole('button', { name: 'More actions for ' + name + '’s Post' }), { key: 'Enter' });
    return within(await screen.findByRole('menu'));
  }
  const other = await options('Fern');
  expect(other.queryByText('Delete post')).toBeNull();
  fireEvent.keyDown(other.getByText('Report post'), { key: 'Escape' });
  async function confirm() {
    const menu = await options('Sage');
    fireEvent.click(menu.getByText('Delete post'));
    return within(await screen.findByRole('alertdialog'));
  }
  fireEvent.click((await confirm()).getByText('Cancel'));
  expect(attempts).toBe(0);
  const dialog = await confirm();
  fireEvent.click(dialog.getByRole('button', { name: 'Delete post' }));
  expect(await dialog.findByRole('alert')).toHaveTextContent('Try again');
  fireEvent.click(dialog.getByRole('button', { name: 'Delete post' }));
  await screen.findByRole('link', { name: 'Another post' });
  await waitFor(() => expect(screen.queryByText('My post')).toBeNull());
  expect(attempts).toBe(2);
});

it('carries the homepage moon cycle and illumination into the Coven preview and opens Cosmic Pulse', async () => {
  lookup.mockReturnValue({ data: { user: { id: 'reader' } }, isPending: false });
  vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} unobserve() {} });
  vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 503 })));
  openPage('/command-center');
  const home = screen.getByRole('link', { name: /Tonight.s Moon/ });
  const percent = within(home).getByText(/% illuminated/).textContent!;
  const phase = within(home).getByText(/Moon|Gibbous|Crescent|Quarter/, { selector: '.font-heading' }).textContent!;
  const cycle = document.querySelector('[aria-labelledby="home-sanctuary-title"] header span[aria-hidden="true"]');
  expect(cycle?.children).toHaveLength(8);
  const markers = cycle!.innerHTML;
  fireEvent.click(screen.getByRole('link', { name: 'Public feed' }));
  const preview = await screen.findByRole('button', { name: /Open Cosmic Pulse/ });
  expect(preview).toHaveTextContent(phase);
  expect(preview).toHaveTextContent(percent);
  expect(markers).toBeTruthy();
  fireEvent.click(preview);
  const pulse = await screen.findByRole('dialog', { name: 'Cosmic Pulse' });
  expect(pulse).toBeVisible();
  expect(pulse.innerHTML).toContain(markers);
});
