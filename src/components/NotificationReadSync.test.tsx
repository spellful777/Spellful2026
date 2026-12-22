import { act, cleanup, configure, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import MobileBottomNav from './MobileBottomNav';
import CovenAlertToast from './CovenAlertToast';
import MessagingBell from './MessagingBell';
import { useCommunityNotifications } from '@/hooks/useCommunity';
import { useNotificationCounts } from '@/hooks/useNotificationCounts';
import { COMMUNITY_CONNECTIONS, COMMUNITY_REQUESTS } from '@/lib/community-navigation';
import {
  markCommunityNotificationsRead,
  notificationCountsKey,
  type NotificationCounts,
} from '@/lib/notification-state';

// React Query delivers its cache events asynchronously, including on busy CI workers.
configure({ asyncUtilTimeout: 5_000 });

const auth = vi.hoisted(() => ({
  current: { session: { user: { id: 'reader' } } as { user: { id: string } } | null, isPending: false },
}));
const friendship = vi.hoisted(() => ({ pendingRequests: 0 }));
vi.mock('@/lib/auth/auth-client', () => ({ useSession: () => auth.current }));
vi.mock('@/hooks/useSocialSummary', () => ({ useSocialSummary: () => friendship }));

const clients: QueryClient[] = [];
const counts = (community: number, messages = 0, requests = 0, newPosts = 0): NotificationCounts => ({
  community, messages, requests, newPosts, total: community + messages + requests + newPosts,
});

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => { resolve = done; });
  return { promise, resolve };
}

function CommunityIndicator() {
  const unread = useCommunityNotifications();
  const { counts: summary } = useNotificationCounts();
  return <>
    <output aria-label="Unread community notifications">{unread}</output>
    <output aria-label="Unread messages">{summary.messages}</output>
    <output aria-label="Pending message requests">{summary.requests}</output>
  </>;
}

function mount(initial: NotificationCounts) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  clients.push(client);
  client.setQueryData(notificationCountsKey('reader'), initial);
  const tree = () => <QueryClientProvider client={client}><MemoryRouter initialEntries={['/community/notifications']}>
    <MobileBottomNav /><CommunityIndicator />
  </MemoryRouter></QueryClientProvider>;
  const view = render(tree());
  return { client, rerender: () => view.rerender(tree()) };
}

function mountAlerts() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  clients.push(client);
  client.setQueryData(notificationCountsKey('reader'), counts(0));
  render(<QueryClientProvider client={client}><MemoryRouter initialEntries={['/astrology']}>
    <CovenAlertToast />
  </MemoryRouter></QueryClientProvider>);
  return client;
}

beforeEach(() => {
  auth.current = { session: { user: { id: 'reader' } }, isPending: false };
  friendship.pendingRequests = 0;
});

afterEach(() => {
  cleanup();
  for (const client of clients.splice(0)) client.clear();
  vi.unstubAllGlobals();
});

describe('notification read state shared by navigation', () => {
  it('clears shared community indicators before a delayed summary refresh completes', async () => {
    const refreshed = deferred<Response>();
    const request = vi.fn((url: string) => url === '/api/community/notifications/read'
      ? Promise.resolve(Response.json({ ok: true, unread: 0 }))
      : refreshed.promise);
    vi.stubGlobal('fetch', request);
    const { client } = mount(counts(4));
    expect(screen.getByLabelText('Unread community notifications')).toHaveTextContent('4');
    expect(screen.getByRole('link', { name: 'Coven' })).toHaveAttribute('href', COMMUNITY_CONNECTIONS);
    expect(screen.queryByRole('link', { name: /pending Coven requests/ })).toBeNull();
    let mutation!: Promise<unknown>;
    act(() => { mutation = markCommunityNotificationsRead(client, 'reader'); });

    await waitFor(() => expect(screen.getByLabelText('Unread community notifications')).toHaveTextContent('0'));
    expect(client.getQueryData(notificationCountsKey('reader'))).toEqual(counts(0));
    expect(request.mock.calls.some(([url]) => url === '/api/notifications/summary')).toBe(true);

    await act(async () => {
      refreshed.resolve(Response.json(counts(0)));
      await mutation;
    });
  });

  it('keeps messages, message requests, and the separate friendship request badge after reading notifications', async () => {
    friendship.pendingRequests = 2;
    vi.stubGlobal('fetch', vi.fn(async (url: string) => Response.json(
      url === '/api/community/notifications/read' ? { ok: true, unread: 0 } : counts(0, 2, 1, 7),
    )));
    const { client } = mount(counts(4, 2, 1, 7));
    expect(screen.getByLabelText('Unread community notifications')).toHaveTextContent('4');
    expect(screen.getByRole('link', { name: '2 pending Coven requests' })).toHaveAttribute('href', COMMUNITY_REQUESTS);
    expect(screen.getByRole('link', { name: 'Coven' })).toHaveAttribute('href', COMMUNITY_CONNECTIONS);

    await act(async () => { await markCommunityNotificationsRead(client, 'reader'); });
    await waitFor(() => expect(screen.getByLabelText('Unread community notifications')).toHaveTextContent('0'));
    expect(screen.getByLabelText('Unread messages')).toHaveTextContent('2');
    expect(screen.getByLabelText('Pending message requests')).toHaveTextContent('1');
    expect(screen.getByRole('link', { name: '2 pending Coven requests' })).toHaveAttribute('href', COMMUNITY_REQUESTS);
    expect(client.getQueryData(notificationCountsKey('reader'))).toEqual(counts(0, 2, 1, 7));
  });

  it('does not put notification, message, or unseen-post counts in the Coven friendship badge', () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json(counts(5, 2, 1, 12))));
    mount(counts(5, 2, 1, 12));
    expect(screen.getByRole('link', { name: 'Coven' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /pending Coven requests/ })).toBeNull();
    expect(screen.queryByRole('link', { name: /new activity/ })).toBeNull();
  });

  it('cannot restore a read badge from a summary request started before the read', async () => {
    const stale = deferred<Response>();
    let summaryCalls = 0;
    vi.stubGlobal('fetch', vi.fn((url: string) => {
      if (url === '/api/community/notifications/read') return Promise.resolve(Response.json({ ok: true, unread: 0 }));
      summaryCalls += 1;
      return summaryCalls === 1 ? stale.promise : Promise.resolve(Response.json(counts(0)));
    }));
    const { client } = mount(counts(5));
    let oldRefresh!: Promise<void>;
    act(() => { oldRefresh = client.invalidateQueries({ queryKey: notificationCountsKey('reader') }); });
    await waitFor(() => expect(summaryCalls).toBe(1));

    await act(async () => { await markCommunityNotificationsRead(client, 'reader'); });
    await waitFor(() => expect(screen.getByLabelText('Unread community notifications')).toHaveTextContent('0'));
    await act(async () => {
      stale.resolve(Response.json(counts(5)));
      await oldRefresh;
    });
    expect(screen.getByRole('link', { name: 'Coven' })).toBeInTheDocument();
    expect(screen.getByLabelText('Unread community notifications')).toHaveTextContent('0');
    expect(client.getQueryData(notificationCountsKey('reader'))).toEqual(counts(0));
  });

  it.each([null, 'another-reader'])('does not show the previous account count after switching to %s', async (nextUser) => {
    const next = deferred<Response>();
    vi.stubGlobal('fetch', vi.fn(() => next.promise));
    const { rerender } = mount(counts(6));
    expect(screen.getByLabelText('Unread community notifications')).toHaveTextContent('6');

    auth.current = { session: nextUser ? { user: { id: nextUser } } : null, isPending: false };
    rerender();
    expect(screen.getByRole('link', { name: 'Coven' })).toBeInTheDocument();
    expect(screen.getByLabelText('Unread community notifications')).toHaveTextContent('0');
    await act(async () => { next.resolve(Response.json(counts(0))); });
  });

  it('uses the server unread count so a newly arrived notification remains visible', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => Response.json(
      url === '/api/community/notifications/read' ? { ok: true, unread: 1 } : counts(1),
    )));
    const { client } = mount(counts(3));
    await act(async () => { await markCommunityNotificationsRead(client, 'reader'); });
    await waitFor(() => expect(screen.getByLabelText('Unread community notifications')).toHaveTextContent('1'));
  });

  it('removes an open community alert when its notification has been marked read', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => Response.json(
      url === '/api/community/notifications/read' ? { ok: true, unread: 0 } : counts(0),
    )));
    const client = mountAlerts();
    expect(screen.queryByRole('alert')).toBeNull();
    act(() => { client.setQueryData(notificationCountsKey('reader'), counts(1)); });
    expect(await screen.findByRole('alert')).toHaveTextContent('New activity in your Coven');

    await act(async () => { await markCommunityNotificationsRead(client, 'reader'); });
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
  });

  it('leaves muted badges visible without creating a toast and reports requests only once', async () => {
    const client = mountAlerts();
    act(() => { client.setQueryData(notificationCountsKey('reader'), { ...counts(0, 3), alertMessages: 0, alertRequests: 0 }); });
    await act(() => new Promise(resolve => setTimeout(resolve, 5)));
    expect(screen.queryByRole('alert')).toBeNull();
    act(() => { client.setQueryData(notificationCountsKey('reader'), { ...counts(0, 3, 1), alertMessages: 0, alertRequests: 1 }); });
    expect(await screen.findByRole('alert')).toHaveTextContent('You have a new message request');
    expect(screen.getAllByRole('alert')).toHaveLength(1);
  });

  it('uses the all-page badge and fetches only five previews on open with correct destinations', async () => {
    const request = vi.fn(async () => Response.json({ conversations: [{
      id: 123, otherUser: { name: 'Other' }, unreadCount: 1, updatedAt: new Date().toISOString(),
    }] }));
    vi.stubGlobal('fetch', request);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    clients.push(client);
    client.setQueryData(notificationCountsKey('reader'), { ...counts(0, 42, 1), groups: 2 });
    render(<QueryClientProvider client={client}><MemoryRouter><MessagingBell /></MemoryRouter></QueryClientProvider>);
    expect(request).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Messages, 45 unread' }));
    expect(await screen.findByRole('link', { name: /Other/ })).toHaveAttribute('href', '/messages?conversation=123');
    expect(screen.getByRole('link', { name: /Message requests/ })).toHaveAttribute('href', '/messages?folder=requests');
    expect(request).toHaveBeenCalledWith('/api/conversations?limit=5', expect.any(Object));
  });

  it('keeps an unread message alert while dismissing the read community alert', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => Response.json(
      url === '/api/community/notifications/read' ? { ok: true, unread: 0 } : counts(0, 1),
    )));
    const client = mountAlerts();
    act(() => { client.setQueryData(notificationCountsKey('reader'), counts(1, 1)); });
    await waitFor(() => expect(screen.getAllByRole('alert')).toHaveLength(2));

    await act(async () => { await markCommunityNotificationsRead(client, 'reader'); });
    await waitFor(() => expect(screen.getAllByRole('alert')).toHaveLength(1));
    expect(screen.getByRole('alert')).toHaveTextContent('You have a new message');
  });

  it('keeps a separate new-feed-post alert when community notifications are marked read', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => Response.json(
      url === '/api/community/notifications/read' ? { ok: true, unread: 0 } : counts(0, 0, 0, 2),
    )));
    const client = mountAlerts();
    act(() => { client.setQueryData(notificationCountsKey('reader'), counts(1, 0, 0, 2)); });
    await waitFor(() => expect(screen.getAllByRole('alert')).toHaveLength(2));

    await act(async () => { await markCommunityNotificationsRead(client, 'reader'); });
    await waitFor(() => expect(screen.getAllByRole('alert')).toHaveLength(1));
    expect(screen.getByRole('alert')).toHaveTextContent('2 new posts in your Coven');
  });
});
