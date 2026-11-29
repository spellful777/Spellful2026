import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { HelmetProvider } from '@dr.pogodin/react-helmet';
import { MemoryRouter, Route, Routes } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import MessagesPage from './messages';
import DiscoverPage from './community/discover';

const { member } = vi.hoisted(() => ({ member: { id: 'recipient', name: 'Test Moon', username: 'testmoon', image: null } }));
vi.mock('@/lib/auth/auth-client', () => ({ useSession: () => ({ session: { user: { id: 'sender' } }, isPending: false }) }));
vi.mock('virtual:content', () => ({ messages: { title: 'Messages' } }));
vi.mock('@/hooks/usePwa', () => ({ usePwa: () => undefined }));
vi.mock('@/lib/dm-crypto', () => ({ getOrCreateKeyPair: async () => ({ publicKeyJwk: 'public' }), decryptMessage: async () => 'Test message' }));
const requests: string[] = [];
beforeEach(() => {
  requests.length = 0;
  HTMLElement.prototype.scrollIntoView = vi.fn();
  vi.stubGlobal('fetch', vi.fn(async (url, init) => {
    const path = String(url);
    requests.push(path);
    if (path.startsWith('/api/users/search')) return Response.json({ users: [member] });
    if (path === '/api/users/recipient') return Response.json(member);
    if (path === '/api/conversations' && init?.method === 'POST') {
      expect(JSON.parse(init.body)).toEqual({ recipientId: member.id });
      return Response.json({ id: 74 }, { status: 201 });
    }
    if (path.startsWith('/api/conversations?')) return Response.json({ conversations: [] });
    if (path === '/api/message-requests') return Response.json({ requests: [] });
    if (path === '/api/groups') return Response.json({ groups: [] });
    if (path === '/api/coven') return Response.json({ connections: [] });
    if (path.includes('/messages')) return Response.json({ messages: [] });
    if (path.includes('/keys')) return Response.json({ publicKey: 'public' });
    return Response.json({ people: [], settings: { topics: [] } });
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

function open(path: string) {
  return render(<HelmetProvider><QueryClientProvider client={new QueryClient()}><MemoryRouter initialEntries={[path]}>
    <Routes><Route path="/messages/:threadId?" element={<MessagesPage />} /><Route path="/community/discover" element={<DiscoverPage />} /></Routes>
  </MemoryRouter></QueryClientProvider></HelmetProvider>);
}

it('opens one addressed composer from the mobile inbox action', async () => {
  open('/messages');
  fireEvent.click(await screen.findByRole('link', { name: 'Start a Conversation' }));
  const recipient = screen.getByRole('searchbox', { name: 'To' });
  expect(recipient).toHaveFocus();
  fireEvent.change(recipient, { target: { value: '@testmoon' } });
  fireEvent.click(await screen.findByRole('button', { name: /Test Moon/ }));
  await waitFor(() => expect(screen.getAllByRole('button', { name: 'Send message' }).length).toBeGreaterThan(0));
  expect(requests).toContain('/api/conversations/74/messages');
});
it('opens the selected member from a profile message link', async () => {
  open('/messages?user=recipient');
  await waitFor(() => expect(requests).toContain('/api/conversations/74/messages'));
  await waitFor(() => expect(screen.queryByRole('searchbox', { name: 'To' })).toBeNull());
});
it('links both discovery actions to the People directory', async () => {
  open('/messages');
  const [link] = await screen.findAllByRole('link', { name: 'Discover Members' });
  fireEvent.click(link);
  expect(await screen.findByRole('searchbox', { name: 'Search people' })).toBeVisible();
  cleanup();
  open('/messages?compose=1');
  const directory = screen.getByRole('link', { name: 'Browse member directory' });
  fireEvent.click(directory);
  expect(await screen.findByRole('searchbox', { name: 'Search people' })).toBeVisible();
});
