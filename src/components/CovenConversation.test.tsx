import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';
import { CovenConversation } from './CovenConversation';

const session = vi.hoisted(() => ({ viewer: 'reader' }));
vi.mock('@/lib/auth/auth-client', () => ({ useSession: () => ({ session: session.viewer ? { user: { id: session.viewer } } : null }) }));
vi.mock('./CommunityReplyComposer', () => ({ ReplyComposer: ({ postId }: { postId: number }) => <textarea aria-label={'Reply to thread ' + postId} /> }));
vi.mock('./InlineReplyList', () => ({ default: () => <h3>Replies</h3> }));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); session.viewer = 'reader'; });

function mount(source = 'daily') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<MemoryRouter><QueryClientProvider client={client}><CovenConversation source={source} inline /></QueryClientProvider></MemoryRouter>);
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

it('lets guests read the same public thread and returns them there after signing in', async () => {
  session.viewer = '';
  vi.stubGlobal('fetch', vi.fn(async () => Response.json(question)));
  mount();
  expect(await screen.findByRole('link', { name: 'Read discussion' })).toHaveAttribute('href', '/community/post/21');
  expect(screen.getByRole('link', { name: 'Sign in to reply' })).toHaveAttribute('href', '/login?redirect=%2Fcommunity%2Fpost%2F21');
  expect(screen.queryByRole('textbox')).toBeNull();
});

it('offers forums when a moderator has removed the prompt', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 404 })));
  mount();
  expect(await screen.findByRole('link', { name: 'Browse forums' })).toHaveAttribute('href', '/community?view=forums');
  expect(screen.queryByRole('button', { name: 'Reply' })).toBeNull();
});
