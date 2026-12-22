import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { HelmetProvider } from '@dr.pogodin/react-helmet';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import NotificationsPage from './notifications';

vi.mock('@/lib/auth/auth-client', () => ({ useSession: () => ({ session: { user: { id: 'reader' } }, isPending: false }) }));
vi.mock('@/hooks/useSocialSummary', () => ({ useSocialSummary: () => ({ pendingRequests: 0 }) }));
vi.mock('@/components/MyCoven', () => ({ default: () => null }));

const base = {
  id: 21, type: 'owl', postId: null, replyId: null, message: 'Your private reply is ready.',
  href: '/messages?conversation=81&message=906', isRead: false,
  createdAt: '2026-11-30T20:00:00.000Z', actorName: 'Hexley',
  actorImage: '/assets/hexley.png', actorUsername: 'hexley',
};

const clients: QueryClient[] = [];
let readRequests: RequestInit[];

function Destination() {
  const location = useLocation();
  return <div data-testid="destination">{location.pathname + location.search + location.hash}|{location.state?.fromActivity ? 'from Activity' : 'no return context'}</div>;
}

function mount(overrides: Record<string, unknown> = {}) {
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    if (url === '/api/community/notifications/read') {
      readRequests.push(init!);
      return Response.json({ ok: true, unread: 0 });
    }
    if (url === '/api/community/mute') return Response.json({ muted: true });
    return Response.json({ unread: 1, notifications: [{ ...base, ...overrides }] });
  }));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  clients.push(client);
  render(<QueryClientProvider client={client}><HelmetProvider><MemoryRouter initialEntries={['/community/notifications']}>
    <Routes><Route path="/community/notifications" element={<NotificationsPage />} /><Route path="*" element={<Destination />} /></Routes>
  </MemoryRouter></HelmetProvider></QueryClientProvider>);
}

beforeEach(() => {
  window.history.replaceState({ existingState: 'preserved' }, '', '/community/notifications');
  readRequests = [];
});
afterEach(() => {
  cleanup();
  clients.splice(0).forEach(client => client.clear());
  vi.unstubAllGlobals();
});

describe('opening Activity', () => {
  it.each([
    ['private mail', {}, 'Open message', '/messages?conversation=81&message=906'],
    ['a specific reply', { type: 'direct_reply', postId: 9, replyId: 62, href: '/community/post/9#reply-62' }, 'View reply', '/community/post/9#reply-62'],
    ['a post', { type: 'like', postId: 9, href: '/community/post/9' }, 'View post', '/community/post/9'],
    ['a profile', { type: 'follow', href: '/u/hexley' }, 'View profile', '/u/hexley'],
    ['Coven requests', { type: 'system', href: '/community?view=coven&tab=requests' }, 'View Coven requests', '/community?view=coven&tab=requests'],
    ['account updates', { type: 'mod_notice', href: '/account/applications' }, 'View update', '/account/applications'],
    ['a stored private update', { type: 'owl', href: '/community/notifications/21' }, 'View update', '/community/notifications/21'],
  ])('opens %s at the exact destination and marks the activity read', async (_kind, overrides, label, href) => {
    mount(overrides as Record<string, unknown>);
    const link = await screen.findByRole('link', { name: new RegExp(`^${label}:`) });
    expect(link).toHaveAttribute('href', href);
    fireEvent.click(link);
    expect(await screen.findByTestId('destination')).toHaveTextContent(`${href}|from Activity`);
    expect(readRequests).toHaveLength(1);
    expect(JSON.parse(String(readRequests[0].body))).toEqual({ ids: [21] });
    expect(readRequests[0].keepalive).toBe(true);
    expect(window.history.state).toMatchObject({ existingState: 'preserved', activityPages: 1 });
  });

  it('opens the message when the actor name is tapped instead of detouring to their profile', async () => {
    mount();
    fireEvent.click(await screen.findByText('Hexley'));
    expect(await screen.findByTestId('destination')).toHaveTextContent('/messages?conversation=81&message=906');
  });

  it('keeps Mark read and Mute thread independent from opening a notification', async () => {
    mount({ type: 'direct_reply', postId: 9, replyId: 62, href: '/community/post/9#reply-62' });
    fireEvent.click(await screen.findByRole('button', { name: 'Mute thread' }));
    expect(await screen.findByRole('button', { name: 'Unmute thread' })).toBeInTheDocument();
    expect(screen.queryByTestId('destination')).toBeNull();
    expect(readRequests).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: 'Mark read' }));
    await waitFor(() => expect(screen.queryByText('Unread activity')).toBeNull());
    expect(screen.queryByTestId('destination')).toBeNull();
  });

  it('does not create a link for an unavailable event, even when stale target data exists', async () => {
    mount({ type: 'unavailable', message: 'This activity is unavailable.', postId: 9, replyId: 62, href: '/community/post/9#reply-62', actorName: null });
    expect(await screen.findByText('This activity is unavailable.')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /^View reply/ })).toBeNull();
    expect(screen.queryByRole('link', { name: /^Open message/ })).toBeNull();
  });
});

it('keeps Coven requests compact and filters activity without losing the full inbox', async () => {
  mount({ isRead: true });
  expect(await screen.findByRole('link', { name: 'View Coven requests' })).toBeInTheDocument();
  expect(screen.getByText('No pending invitations')).toBeVisible();
  expect(screen.queryByText(/Pending Coven requests/)).toBeNull();
  const notification = await screen.findByText('Your private reply is ready.');
  expect(notification).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: /Unread/ }));
  expect(screen.getByText('No unread activity here')).toBeVisible();
  expect(screen.queryByText('Your private reply is ready.')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'All' }));
  expect(screen.getByText('Your private reply is ready.')).toBeVisible();
});
