import { useState, type ComponentProps } from 'react';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { SparkCommentActions } from './SparkCommentActions';
import FeedReplies from './FeedReplies';
import SparkComposer from './SparkComposer';
import { FeedQuoteContext, type FeedQuote } from '@/lib/feed-composer';
import type { CommunityReply } from '@/hooks/useCommunityPost';
import type { CommunityPost } from '@/hooks/useCommunity';

vi.mock('@/lib/auth/auth-client', () => ({
  useSession: () => ({ session: { user: { id: 'viewer', name: 'Brianna', username: 'seven' } }, isPending: false }),
}));
vi.mock('@/lib/native-api', () => ({ uploadedMediaUrl: (url: string) => url }));
vi.mock('@/lib/share-studio', () => ({ publicShareUrl: (url: string) => url, shareContent: vi.fn() }));
vi.mock('./ReportModal', () => ({ ReportModal: () => null }));
// The lower reply-writing field is unrelated to quoting; preserve the real
// reply sheet, nested rows, sharing menu, quote composer, and fetching hooks.
vi.mock('./CommunityReplyComposer', () => ({
  ReplyComposer: () => <textarea aria-label="Write a conversation reply" />,
}));

const reply: CommunityReply = {
  id: 202, postId: 41, parentId: 201, body: '<p>This is Rowan’s nested reply.</p>',
  likeCount: 2, depth: 1, createdAt: '2026-11-30T12:00:00Z', updatedAt: '2026-11-30T12:00:00Z',
  userId: 'rowan', authorName: 'Rowan', authorUsername: 'rowan', authorImage: null,
  authorLocation: null, liked: false, favorited: false, reshared: false,
};
const parent: CommunityReply = {
  ...reply, id: 201, parentId: null, depth: 0, userId: 'luna', authorName: 'Luna', authorUsername: 'luna',
  body: '<p>Luna’s first reply.</p>',
};
const post: CommunityPost = {
  id: 41, userId: 'original-author', type: 'spark', title: 'The original conversation',
  tags: null, audience: 'public', allowReshares: true, canReply: true, isPinned: false, isLocked: false,
  likeCount: 0, replyCount: 2, viewCount: 1, acceptedReplyId: null, createdAt: '2026-11-30T11:00:00Z',
  categoryId: 1, categoryName: 'Tarot', categorySlug: 'tarot', authorName: 'Aurora', authorUsername: 'aurora',
  authorImage: null, liked: false, bookmarked: false,
};

beforeEach(() => {
  window.sessionStorage.clear();
  vi.stubGlobal('CSS', { ...globalThis.CSS, supports: () => false });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

type ActionProps = ComponentProps<typeof SparkCommentActions>;
function ActionHarness({ overrides = {}, onUpdate = vi.fn() }: {
  overrides?: Partial<ActionProps>; onUpdate?: ActionProps['onUpdate'];
}) {
  const [current, setReply] = useState(reply);
  return <SparkCommentActions reply={current} onReply={vi.fn()} locked={false}
    compact canInteract audience="public" allowReshares
    {...overrides} onUpdate={update => { onUpdate(update); setReply(value => ({ ...value, ...update })); }} />;
}

function mountActions(overrides: Partial<ActionProps> = {}, onUpdate = vi.fn()) {
  render(<MemoryRouter initialEntries={['/community?view=following']}>
    <ActionHarness overrides={overrides} onUpdate={onUpdate} />
    <CurrentRoute />
  </MemoryRouter>);
  return onUpdate;
}

async function openReshareMenu(scope: Pick<typeof screen, 'getByRole'> = screen) {
  const trigger = scope.getByRole('button', { name: /reshare.*options/i });
  fireEvent.keyDown(trigger, { key: 'Enter' });
  return screen.findByRole('menu');
}

function CurrentRoute() {
  const location = useLocation();
  return <span aria-label="Current route">{location.pathname + location.search}</span>;
}

it('exposes reshare and quote directly on a compact reply without opening More options', async () => {
  mountActions();
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  const menu = await openReshareMenu();
  expect(within(menu).getByRole('menuitem', { name: 'Reshare' })).toBeVisible();
  expect(within(menu).getByRole('menuitem', { name: 'Quote with a comment' })).toBeVisible();
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  fireEvent.click(within(menu).getByRole('menuitem', { name: 'Quote with a comment' }));
  await waitFor(() => expect(screen.getByLabelText('Current route')).toHaveTextContent('/community/new?kind=spark&quote=41&quoteReply=202'));
});

it('keeps the original reply id after the reshare response identifies the new feed post', async () => {
  const request = vi.fn(async (_url: string, init?: RequestInit) => Response.json(
    JSON.parse(String(init?.body)).reshared ? { id: 999, resharePostId: 999, reshared: true } : { reshared: false }));
  vi.stubGlobal('fetch', request);
  const updated = mountActions();
  await openReshareMenu();
  fireEvent.click(screen.getByRole('menuitem', { name: 'Reshare' }));
  await waitFor(() => expect(updated).toHaveBeenCalledWith(expect.objectContaining({ id: 202, postId: 41, reshared: true })));
  await openReshareMenu();
  fireEvent.click(screen.getByRole('menuitem', { name: 'Undo reshare' }));
  await waitFor(() => expect(updated).toHaveBeenLastCalledWith(expect.objectContaining({ id: 202, postId: 41, reshared: false })));
  expect(request.mock.calls.map(([url]) => url)).toEqual([
    '/api/community/replies/202/reshare', '/api/community/replies/202/reshare',
  ]);
});

it('retains the source and allows retry after a failed reshare', async () => {
  const request = vi.fn(async () => Response.json({ id: 999, resharePostId: 999, reshared: true }))
    .mockResolvedValueOnce(Response.json({ error: 'Service unavailable' }, { status: 503 }));
  vi.stubGlobal('fetch', request);
  const updated = mountActions();
  await openReshareMenu();
  fireEvent.click(screen.getByRole('menuitem', { name: 'Reshare' }));
  expect(await screen.findByRole('status')).toHaveTextContent(/couldn’t|unavailable|try again/i);
  expect(updated).not.toHaveBeenCalled();
  expect(screen.getByRole('button', { name: /reshare.*options/i })).toBeEnabled();
  await openReshareMenu();
  fireEvent.click(screen.getByRole('menuitem', { name: 'Reshare' }));
  await waitFor(() => expect(updated).toHaveBeenCalledWith(expect.objectContaining({ id: 202, reshared: true })));
});

it('does not offer redistribution when the conversation disallows it', async () => {
  const request = vi.fn();
  vi.stubGlobal('fetch', request);
  mountActions({ allowReshares: false, audience: 'coven' });
  await openReshareMenu();
  expect(screen.getByText(/quotes and reshares are unavailable/i)).toBeVisible();
  expect(screen.queryByRole('menuitem', { name: 'Reshare' })).not.toBeInTheDocument();
  expect(screen.queryByRole('menuitem', { name: 'Quote with a comment' })).not.toBeInTheDocument();
  expect(request).not.toHaveBeenCalled();
});

it('offers signed-out readers a sign-in link without sending a reshare request', async () => {
  const request = vi.fn();
  vi.stubGlobal('fetch', request);
  mountActions({ canInteract: false });
  await openReshareMenu();
  expect(screen.getByRole('menuitem', { name: 'Sign in to reshare' })).toHaveAttribute(
    'href', '/login?redirect=%2Fcommunity%3Fview%3Dfollowing');
  expect(screen.queryByRole('menuitem', { name: 'Quote with a comment' })).not.toBeInTheDocument();
  expect(request).not.toHaveBeenCalled();
});

function QuoteFromReplies({ onPublished }: { onPublished: (id: number) => void }) {
  const [open, setOpen] = useState(true);
  const [quote, setQuote] = useState<FeedQuote | undefined>();
  const [target, setTarget] = useState<CommunityReply | null>(null);
  return <FeedQuoteContext.Provider value={setQuote}>
    {quote && <SparkComposer inline feedQuote={quote} onPublished={onPublished} />}
    {open && <FeedReplies post={post} viewer="viewer" target={target} setTarget={next => setTarget(next as CommunityReply | null)}
      close={() => setOpen(false)} focusInput={false} onPosted={vi.fn()} />}
  </FeedQuoteContext.Provider>;
}

it.each(['directly', 'through More reply options'])('quotes a reply between users %s, closes the sheets, and publishes custom text', async entry => {
  const published = vi.fn();
  const request = vi.fn(async (url: string, init?: RequestInit) => {
    if (url === '/api/community/posts' && init?.method === 'POST') return Response.json({ id: 1001 }, { status: 201 });
    if (url.startsWith('/api/community/posts/41/replies')) return Response.json([parent, reply]);
    if (url === '/api/community/posts/41') return Response.json(post);
    if (url === '/api/community/categories') return Response.json([]);
    throw new Error('Unexpected request: ' + url);
  });
  vi.stubGlobal('fetch', request);
  render(<MemoryRouter initialEntries={['/community']}><QuoteFromReplies onPublished={published} /></MemoryRouter>);
  expect(await screen.findByRole('dialog', { name: 'Replies' })).toBeVisible();
  await userEvent.click(await screen.findByRole('button', { name: 'View 1 more reply' }));
  const nested = screen.getByText('This is Rowan’s nested reply.').closest('li')!;
  if (entry === 'through More reply options') {
    await userEvent.click(within(nested).getByRole('button', { name: 'More reply options' }));
    await openReshareMenu(within(await screen.findByRole('dialog', { name: 'Reply options' })));
  } else await openReshareMenu(within(nested));
  fireEvent.click(screen.getByRole('menuitem', { name: 'Quote with a comment' }));

  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  const comment = await screen.findByRole('textbox', { name: 'Your Post' });
  expect(screen.getByText('This is Rowan’s nested reply.')).toBeVisible();
  expect(screen.getByText('Replying to @luna')).toBeVisible();
  expect(screen.getByRole('link', { name: 'View original reply' })).toHaveAttribute('href', '/community/post/41#reply-202');
  await userEvent.click(comment);
  await userEvent.type(comment, 'I love this perspective.');
  expect(comment).toHaveFocus();
  fireEvent.click(screen.getByRole('button', { name: 'Post' }));
  await waitFor(() => expect(published).toHaveBeenCalledWith(1001, 'public'));
  const submission = request.mock.calls.find(([url, init]) => url === '/api/community/posts' && init?.method === 'POST');
  expect(JSON.parse(String(submission?.[1]?.body))).toMatchObject({
    type: 'spark', body: 'I love this perspective.', audience: 'public', quotedPostId: 41, quotedReplyId: 202,
  });
});

it('preserves custom quote text and blocks publication until a failed source lookup is retried', async () => {
  let lookups = 0;
  const published = vi.fn();
  const request = vi.fn(async (url: string, init?: RequestInit) => {
    if (url === '/api/community/posts' && init?.method === 'POST') return Response.json({ id: 1002 }, { status: 201 });
    if (url.startsWith('/api/community/posts/41/replies')) return Response.json([parent, reply]);
    if (url === '/api/community/posts/41') return ++lookups === 1
      ? Response.json({ error: 'Unavailable' }, { status: 503 }) : Response.json(post);
    if (url === '/api/community/categories') return Response.json([]);
    throw new Error('Unexpected request: ' + url);
  });
  vi.stubGlobal('fetch', request);
  render(<MemoryRouter><SparkComposer inline feedQuote={{ post: 41, reply: 202 }} onPublished={published} /></MemoryRouter>);
  const retry = await screen.findByRole('button', { name: 'Retry' });
  const comment = screen.getByRole('textbox', { name: 'Your Post' });
  await userEvent.type(comment, 'Keep my comment while the source loads.');
  expect(screen.getByRole('button', { name: 'Post' })).toBeDisabled();
  expect(request.mock.calls.some(([url, init]) => url === '/api/community/posts' && init?.method === 'POST')).toBe(false);
  fireEvent.click(retry);
  expect(await screen.findByText('This is Rowan’s nested reply.')).toBeVisible();
  expect(comment).toHaveValue('Keep my comment while the source loads.');
  expect(screen.getByRole('button', { name: 'Post' })).toBeEnabled();
  fireEvent.click(screen.getByRole('button', { name: 'Post' }));
  await waitFor(() => expect(published).toHaveBeenCalledWith(1002, 'public'));
});
