import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, useLocation } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';
import { peekIntent } from '@/lib/guest-intent';
import { CovenConversation } from './CovenConversation';

const session = vi.hoisted(() => ({ viewer: 'reader' }));
vi.mock('@/lib/auth/auth-client', () => ({ useSession: () => ({ session: session.viewer ? { user: { id: session.viewer } } : null }) }));
vi.mock('./CommunityReplyComposer', () => ({ ReplyComposer: ({ postId }: { postId: number }) => <textarea aria-label={'Reply to thread ' + postId} /> }));
vi.mock('./InlineReplyList', () => ({ default: () => <h3>Replies</h3> }));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); session.viewer = 'reader'; });

function Location() { const { pathname, search } = useLocation(); return <output>{pathname + search}</output>; }

function mount(source = 'daily') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<MemoryRouter><QueryClientProvider client={client}><CovenConversation source={source} inline /><Location /></QueryClientProvider></MemoryRouter>);
}
const question = { id: 21, title: 'Which detail caught your eye?', author: 'Spellful Team', canReply: true,
  preview: { id: 51, name: 'Robin', body: '<p>The lantern.</p>' } };

it('opens an inline reply to the same thread as the visible member preview', async () => {
  const request = vi.fn(async (url: string) => Response.json(url.includes('/replies') ? [] : question));
  vi.stubGlobal('fetch', request);
  mount();
  expect(await screen.findByText('The lantern.')).toBeVisible();
  expect(screen.getByRole('link', { name: 'View thread' })).toHaveAttribute('href', '/community/post/21');
  fireEvent.click(screen.getByRole('button', { name: 'Reply' }));
  expect(await screen.findByRole('textbox', { name: 'Reply to thread 21' })).toBeVisible();
  expect(request.mock.calls.some(([url]) => url.startsWith('/api/community/posts/21/replies'))).toBe(true);
});

it('lets guests read, holds their answer and sends them to join before anything is posted', async () => {
  session.viewer = '';
  const request = vi.fn(async (_url: string, _init?: RequestInit) => Response.json(question));
  vi.stubGlobal('fetch', request);
  mount();
  expect(await screen.findByRole('link', { name: 'Read discussion' })).toHaveAttribute('href', '/community/post/21');
  fireEvent.change(screen.getByRole('textbox', { name: 'Your answer' }), { target: { value: 'The lantern' } });
  fireEvent.click(screen.getByRole('button', { name: 'Post my answer' }));
  expect(await screen.findByText('/signup?from=answer&redirect=%2Fcommunity%2Fpost%2F21')).toBeInTheDocument();
  expect(peekIntent('reply')).toMatchObject({ postId: 21, body: 'The lantern' });
  expect(request.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(false);
});

it('offers forums when a moderator has removed the prompt', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 404 })));
  mount();
  expect(await screen.findByRole('link', { name: 'Browse forums' })).toHaveAttribute('href', '/community?view=forums');
  expect(screen.queryByRole('button', { name: 'Reply' })).toBeNull();
});
