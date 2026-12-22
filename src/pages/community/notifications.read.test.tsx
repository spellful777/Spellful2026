import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { HelmetProvider } from '@dr.pogodin/react-helmet';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import NotificationsPage from './notifications';
import MobileBottomNav from '@/components/MobileBottomNav';
import { notificationCountsKey } from '@/lib/notification-state';
import { useCommunityNotifications } from '@/hooks/useCommunity';

const auth = vi.hoisted(() => ({ session: { user: { id: 'reader' } }, isPending: false }));
const friendship = vi.hoisted(() => ({ pendingRequests: 0 }));
vi.mock('@/lib/auth/auth-client', () => ({ useSession: () => auth }));
vi.mock('@/hooks/useSocialSummary', () => ({ useSocialSummary: () => friendship }));
vi.mock('@/components/MyCoven', () => ({ default: () => null }));

const clients: QueryClient[] = [];
const summary = (community: number) => ({ community, messages: 0, requests: 0, newPosts: 0, total: community });
const notification = (id: number) => ({
  id, type: 'mention', postId: null, replyId: null, message: `Test activity ${id}`,
  isRead: false, createdAt: '2026-11-30T20:00:00.000Z', actorName: null,
  actorImage: null, actorUsername: null,
});

function CommunityIndicator() {
  const unread = useCommunityNotifications();
  return <span aria-label="Shared unread community notifications">{unread}</span>;
}

function mount(unread = 1) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  clients.push(client);
  client.setQueryData(notificationCountsKey('reader'), summary(unread));
  render(<QueryClientProvider client={client}><HelmetProvider><MemoryRouter initialEntries={['/community/notifications']}>
    <NotificationsPage /><MobileBottomNav /><CommunityIndicator />
  </MemoryRouter></HelmetProvider></QueryClientProvider>);
  return client;
}

beforeEach(() => {
  window.history.replaceState({}, '', '/community/notifications');
  friendship.pendingRequests = 0;
});
afterEach(() => {
  cleanup();
  for (const client of clients.splice(0)) client.clear();
  vi.unstubAllGlobals();
});

it('confirms mark-all after the server saves it, clearing shared alerts while preserving Coven invitations', async () => {
  friendship.pendingRequests = 2;
  let finish!: (response: Response) => void;
  const saved = new Promise<Response>((resolve) => { finish = resolve; });
  let unread = 1;
  const request = vi.fn((url: string) => {
    if (url === '/api/community/notifications/read') return saved;
    return Promise.resolve(Response.json(url === '/api/notifications/summary'
      ? summary(unread) : { unread, notifications: [notification(21)] }));
  });
  vi.stubGlobal('fetch', request);
  mount();
  const markAll = await screen.findByRole('button', { name: 'Mark all as read' });
  expect(screen.getByText('Unread activity')).toBeInTheDocument();
  fireEvent.click(markAll);
  expect(markAll).toBeDisabled();
  expect(screen.getByText('Unread activity')).toBeInTheDocument();
  expect(screen.getByLabelText('Shared unread community notifications')).toHaveTextContent('1');
  expect(screen.getByRole('link', { name: '2 pending Coven requests' })).toBeInTheDocument();

  unread = 0;
  await act(async () => { finish(Response.json({ ok: true, unread: 0 })); });
  await waitFor(() => expect(screen.queryByText('Unread activity')).toBeNull());
  expect(screen.getByRole('status')).toHaveTextContent('All notifications marked as read.');
  expect(screen.getByLabelText('Shared unread community notifications')).toHaveTextContent('0');
  expect(screen.getByRole('link', { name: 'Coven' })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: '2 pending Coven requests' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Mark all as read' })).toBeNull();
});

it.each(['http', 'network'])('keeps unread activity and enables retry after a %s failure', async (failure) => {
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    if (url === '/api/community/notifications/read') {
      if (failure === 'network') throw new TypeError('Network unavailable');
      return Response.json({ error: 'Save failed' }, { status: 500 });
    }
    return Response.json(url === '/api/notifications/summary'
      ? summary(1) : { unread: 1, notifications: [notification(21)] });
  }));
  const client = mount();
  const markAll = await screen.findByRole('button', { name: 'Mark all as read' });
  fireEvent.click(markAll);

  expect(await screen.findByRole('alert')).toHaveTextContent('Your notifications could not be marked as read. Please try again.');
  expect(markAll).toBeEnabled();
  expect(screen.getByText('Unread activity')).toBeInTheDocument();
  expect(screen.getByLabelText('Shared unread community notifications')).toHaveTextContent('1');
  expect(client.getQueryData(notificationCountsKey('reader'))).toEqual(summary(1));
  expect(screen.queryByRole('status')).toBeNull();
});

it('updates the shared count when a single notification is marked read', async () => {
  let unread = 2;
  const posted: unknown[] = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string, options?: RequestInit) => {
    if (url === '/api/community/notifications/read') {
      posted.push(JSON.parse(String(options?.body)));
      unread = 1;
      return Response.json({ ok: true, unread });
    }
    return Response.json(url === '/api/notifications/summary'
      ? summary(unread) : { unread, notifications: [notification(21), notification(22)] });
  }));
  mount(2);
  const buttons = await screen.findAllByRole('button', { name: 'Mark read' });
  fireEvent.click(buttons[0]);
  await waitFor(() => expect(screen.getAllByText('Unread activity')).toHaveLength(1));
  expect(screen.getByLabelText('Shared unread community notifications')).toHaveTextContent('1');
  expect(posted).toEqual([{ ids: [21] }]);
});

it('retries page two after mark-all discards an in-flight page-two response', async () => {
  let finishStale!: (response: Response) => void;
  const stalePage = new Promise<Response>((resolve) => { finishStale = resolve; });
  const requestedPages: number[] = [];
  let unread = 31;
  vi.stubGlobal('fetch', vi.fn((url: string) => {
    if (url === '/api/community/notifications/read') {
      unread = 0;
      return Promise.resolve(Response.json({ ok: true, unread }));
    }
    if (url === '/api/notifications/summary') return Promise.resolve(Response.json(summary(unread)));
    const page = Number(new URL(url, 'https://spellful.test').searchParams.get('page'));
    requestedPages.push(page);
    if (page === 1) return Promise.resolve(Response.json({
      unread, notifications: Array.from({ length: 30 }, (_, index) => notification(index + 1)),
    }));
    if (requestedPages.length === 2) return stalePage;
    return Promise.resolve(Response.json({ unread, notifications: [{ ...notification(31), isRead: true }] }));
  }));
  mount(31);
  fireEvent.click(await screen.findByRole('button', { name: 'Load more' }));
  expect(screen.getByRole('button', { name: 'Loading…' })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Mark all as read' }));
  expect(await screen.findByRole('status')).toHaveTextContent('All notifications marked as read.');

  await act(async () => { finishStale(Response.json({ unread: 31, notifications: [notification(31)] })); });
  expect(screen.queryByText('Test activity 31')).toBeNull();
  expect(screen.queryByText('Unread activity')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Load more' }));
  expect(await screen.findByText('Test activity 31')).toBeInTheDocument();
  expect(requestedPages).toEqual([1, 2, 2]);
  expect(screen.queryByText('Unread activity')).toBeNull();
  expect(screen.getByLabelText('Shared unread community notifications')).toHaveTextContent('0');
});
