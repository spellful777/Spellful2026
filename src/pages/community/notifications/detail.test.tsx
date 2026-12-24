import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { HelmetProvider } from '@dr.pogodin/react-helmet';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import ActivityUpdatePage from './[id]';

const auth = vi.hoisted(() => ({
  session: { user: { id: 'reader' } } as { user: { id: string } } | null,
  isPending: false, sessionCheckFailed: false, refetch: vi.fn(),
}));
vi.mock('@/lib/auth/auth-client', () => ({ useSession: () => auth }));
vi.mock('@/lib/native-api', () => ({ uploadedMediaUrl: (value: string) => value }));

const update = {
  id: 58, type: 'owl', actorName: 'Hexley', actorUsername: 'hexley', actorImage: '/hexley.png',
  message: 'That one’s beyond my bookshelf. I’ve passed your question to the Spellful team.\nWatch your activity for their reply.',
  createdAt: '2026-11-30T21:00:00.000Z', isRead: true, href: '/community/notifications/58',
};
const routers: ReturnType<typeof createMemoryRouter>[] = [];

function mount(path = '/community/notifications/58', fromActivity = true) {
  const router = createMemoryRouter([
    { path: '/community/notifications', element: <h1>Your Activity</h1> },
    { path: '/community/notifications/:id', element: <ActivityUpdatePage /> },
    { path: '/login', element: <h1>Sign in</h1> },
  ], {
    initialEntries: [
      { pathname: '/community/notifications', key: 'saved-activity-entry' },
      { pathname: path.split(/[?#]/)[0], search: path.includes('?') ? '?' + path.split('?')[1].split('#')[0] : '',
        hash: path.includes('#') ? '#' + path.split('#')[1] : '', state: { fromActivity } },
    ],
    initialIndex: 1,
  });
  routers.push(router);
  render(<HelmetProvider><RouterProvider router={router} /></HelmetProvider>);
  return router;
}

beforeEach(() => {
  window.history.replaceState({ idx: 1 }, '', '/community/notifications');
  auth.session = { user: { id: 'reader' } };
  auth.isPending = false;
  auth.sessionCheckFailed = false;
  auth.refetch.mockClear();
});
afterEach(() => {
  cleanup();
  for (const router of routers.splice(0)) router.dispose();
  vi.unstubAllGlobals();
});

it('opens the stored Hexley update without claiming or creating a delivered private message', async () => {
  const request = vi.fn(async () => Response.json({ notification: update }));
  vi.stubGlobal('fetch', request);
  const router = mount();
  const heading = await screen.findByRole('heading', { name: 'Hexley update' });
  await waitFor(() => expect(heading).toHaveFocus());
  expect(screen.getByRole('article', { name: 'Hexley update' })).toHaveTextContent(update.message.replace('\n', ' '));
  expect(screen.queryByText(/sent you a private message/i)).toBeNull();
  expect(request).toHaveBeenCalledOnce();
  expect(request).toHaveBeenCalledWith('/api/community/notifications/58', expect.objectContaining({ cache: 'no-store', credentials: 'include' }));
  fireEvent.click(screen.getByRole('button', { name: 'Back to Activity' }));
  expect(await screen.findByRole('heading', { name: 'Your Activity' })).toBeVisible();
  expect(router.state.location.key).toBe('saved-activity-entry');
  expect(request).toHaveBeenCalledOnce();
});

it('preserves a direct update URL through sign-in without fetching private content', async () => {
  auth.session = null;
  const request = vi.fn();
  vi.stubGlobal('fetch', request);
  const path = '/community/notifications/58?source=activity#update';
  const router = mount(path, false);
  expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeVisible();
  expect(router.state.location.search).toBe('?redirect=' + encodeURIComponent(path));
  expect(request).not.toHaveBeenCalled();
});

it('offers session retry without discarding the requested update', async () => {
  auth.session = null;
  auth.sessionCheckFailed = true;
  const request = vi.fn();
  vi.stubGlobal('fetch', request);
  const router = mount();
  expect(await screen.findByRole('status')).toHaveTextContent('We couldn’t check your session');
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
  expect(auth.refetch).toHaveBeenCalledOnce();
  expect(router.state.location.pathname).toBe('/community/notifications/58');
  expect(request).not.toHaveBeenCalled();
});

it('clears the previous update while loading a different inaccessible update', async () => {
  let finish!: (value: Response) => void;
  const denied = new Promise<Response>(resolve => { finish = resolve; });
  vi.stubGlobal('fetch', vi.fn(async (url: string) => url.endsWith('/58') ? Response.json({ notification: update }) : denied));
  const router = mount();
  expect(await screen.findByRole('article')).toHaveTextContent('beyond my bookshelf');
  await act(async () => router.navigate('/community/notifications/59'));
  expect(screen.queryByRole('article')).toBeNull();
  expect(screen.getByRole('status')).toHaveAttribute('aria-label', 'Loading activity update');
  await act(async () => finish(Response.json({ error: 'Not found' }, { status: 404 })));
  expect(await screen.findByRole('status')).toHaveTextContent('This update is no longer available');
  expect(screen.queryByText('Hexley')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Return to Activity' }));
  expect(await screen.findByRole('heading', { name: 'Your Activity' })).toBeVisible();
});

it('retries a temporary lookup failure and displays the exact stored text safely', async () => {
  const request = vi.fn(async () => Response.json({ notification: { ...update, type: 'system', actorName: null, actorUsername: null,
    message: 'Your update includes <script>do not execute</script>.',
  } })).mockResolvedValueOnce(Response.json({ error: 'Temporary failure' }, { status: 503 }));
  vi.stubGlobal('fetch', request);
  mount();
  expect(await screen.findByRole('status')).toHaveTextContent('Couldn’t load this update');
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
  const article = await screen.findByRole('article', { name: 'Activity update' });
  expect(article).toHaveTextContent('Your update includes <script>do not execute</script>.');
  expect(article.querySelector('script')).toBeNull();
  expect(request).toHaveBeenCalledTimes(2);
});

it('returns to sign-in when the update API rejects an expired session', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ error: 'Unauthenticated' }, { status: 401 })));
  const router = mount();
  await waitFor(() => expect(router.state.location.pathname).toBe('/login'));
  expect(router.state.location.search).toBe('?redirect=%2Fcommunity%2Fnotifications%2F58');
  expect(screen.queryByRole('article')).toBeNull();
});
