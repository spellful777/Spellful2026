import { cleanup, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';
import MemberHome from './MemberHome';

vi.mock('@dr.pogodin/react-helmet', () => ({ Helmet: () => null }));
vi.mock('./TodayStrip', () => ({ default: () => null }));
vi.mock('@/lib/use-plus-entitlement', () => ({ useEntitlement: () => ({ canExplorePlus: true }) }));
vi.mock('./NewMemberWelcome', () => ({ default: () => null }));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const reply = { id: 1, type: 'direct_reply', isRead: false, message: 'Rowan replied to your comment.', preview: 'I burn rosemary too', href: '/community/post/4#reply-9' };
function show(notifications: object[]) {
  vi.stubGlobal('fetch', vi.fn().mockImplementation((url: string) => Promise.resolve({ ok: true, json: async () =>
    url.includes('notifications') ? { notifications } : { posts: [
      { id: 1, userId: 'me', title: 'My own post' }, { id: 2, userId: 'x', title: '<p>What’s on your altar?</p>', authorUsername: 'rowan' }] } })));
  render(<QueryClientProvider client={new QueryClient()}><MemoryRouter><MemberHome member={{ id: 'me', username: 'wren' }} /></MemoryRouter></QueryClientProvider>);
}

it('shows the words of an unread reply with a way to answer', async () => {
  show([reply]);
  expect(await screen.findByText('I burn rosemary too')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Answer' })).toHaveAttribute('href', '/community/post/4#reply-9');
  expect(await screen.findByText('What’s on your altar?')).toBeInTheDocument();
  expect(screen.queryByText('My own post')).toBeNull();
  expect(screen.getByRole('link', { name: 'Spellful Plus' })).toHaveAttribute('href', '/plus');
});
it('leaves out replies that are read, unavailable or point outside Spellful', async () => {
  show([{ ...reply, isRead: true }, { ...reply, id: 2, href: null }, { ...reply, id: 3, href: 'https://example.com' }]);
  await screen.findByText('What’s on your altar?');
  expect(screen.queryByRole('region', { name: 'Replies to you' })).toBeNull();
});
