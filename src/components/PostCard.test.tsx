import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';
import type { CommunityPost } from '@/hooks/useCommunity';
import type { CommunityPostDetail } from '@/hooks/useCommunityPost';
import PostCard from './PostCard';

vi.mock('@/lib/auth/auth-client', () => ({ useSession: () => ({ session: null, isPending: false }) }));
vi.mock('./FollowMember', () => ({ default: () => null }));
vi.mock('./FeedProfilePreview', () => ({ default: ({ children }: {children: ReactNode}) => <span>{children}</span> }));
vi.mock('./AvatarWithFrame', () => ({ default: () => <span data-testid="avatar" /> }));
vi.mock('./SparkActions', () => ({
  SparkPostMenu: () => <button aria-label="More options">…</button>,
  SparkActions: ({ onReply }: {onReply?: () => void}) => <button onClick={onReply}>Comments</button>,
}));

const post: CommunityPost = {
  id: 24, type: 'spark', title: 'A moonlit message', tags: null, isPinned: false, isLocked: false,
  replyCount: 4, likeCount: 2, viewCount: 5, acceptedReplyId: null, createdAt: '2026-12-03T00:00:00Z',
  categoryId: 1, userId: 'author', authorName: 'Brianna', authorUsername: 'Seven', authorImage: null,
  authorOfficial: true, categoryName: null, categorySlug: null, liked: false, bookmarked: false,
  replyPreviews: [{ id: 5, parentId: null, name: 'Brianna', username: 'Seven', image: null,
    createdAt: '2026-12-04T00:00:00Z', body: 'No inline reply here', gifUrl: null }],
};
const detail: CommunityPostDetail = {
  ...post, audience: 'public', body: '', imageUrl: null, updatedAt: post.createdAt,
  authorLocation: null, isHidden: false, poll: null, muted: false,
};
function Thread() {
  const location = useLocation();
  return <><output>{location.pathname}</output><PostCard variant="detail" post={detail} menu={null} onReply={() => {}} onShare={() => {}} /></>;
}
function mount(feedPost = post) {
  return render(<MemoryRouter initialEntries={['/']}>
    <Routes>
      <Route path="/" element={<PostCard variant="feed" post={feedPost} />} />
      <Route path="/community/post/:id" element={<Thread />} />
    </Routes>
  </MemoryRouter>);
}
afterEach(() => { cleanup(); vi.restoreAllMocks(); });
it.each(['A moonlit message', 'View all 4 replies'])('opens the same post row from %s', label => {
  mount();
  expect(screen.queryByText('No inline reply here')).toBeNull();
  expect(screen.getByRole('article')).toHaveAttribute('data-post-variant', 'feed');
  fireEvent.click(screen.getByRole('link', { name: label }));
  expect(screen.getByText('/community/post/24')).toBeVisible();
  expect(screen.getByRole('article')).toHaveClass('unified-post-row');
  expect(screen.getByRole('article')).toHaveAttribute('data-post-variant', 'detail');
  expect(screen.getByText('@Seven')).toBeVisible();
  expect(screen.queryByText('View all 4 replies')).toBeNull();
});
it('navigates from the comment action instead of opening an inline reply sheet', () => {
  mount();
  fireEvent.click(screen.getByRole('button', { name: 'Comments' }));
  expect(screen.getByText('/community/post/24')).toBeVisible();
});
it('only shows more when a feed body is clipped', () => {
  vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockImplementation(function (this: HTMLElement) {
    return this.classList.contains('unified-post-probe') && (this.textContent?.length ?? 0) > 14 ? 150 : 50;
  });
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(50);
  mount();
  const more = screen.getByRole('link', { name: '… more' });
  const preview = document.querySelector('.unified-post-feed-text');
  expect(more.parentElement).toBe(preview);
  expect(more.previousElementSibling).toHaveClass('unified-post-text');
  expect(more.previousElementSibling?.textContent).toBe('A');
  expect(preview?.querySelector('.unified-post-probe')).toBeNull();
  fireEvent.click(more);
  expect(screen.getByText('/community/post/24')).toBeVisible();
  expect(screen.queryByRole('link', { name: '… more' })).toBeNull();
  expect(screen.getByText(post.title)).toBeVisible();
});


it('keeps a single paragraph break in the feed and does not show more for short text', () => {
  mount({ ...post, title: 'Welcome to Spellful!\n\n  \nShare your magic.' });
  expect(document.querySelector('.unified-post-feed-text .unified-post-text')?.textContent)
    .toBe('Welcome to Spellful!\nShare your magic.');
  expect(screen.queryByRole('link', { name: '… more' })).toBeNull();
});

it('keeps complete original text in the post detail', () => {
  const title = 'A moonlit message\n\nWith breathing room.';
  render(<MemoryRouter><PostCard variant="detail" post={{ ...detail, title }} menu={null} onReply={() => {}} onShare={() => {}} /></MemoryRouter>);
  expect(document.querySelector('.unified-post-body')?.textContent).toBe(title);
  expect(screen.queryByRole('link', { name: '… more' })).toBeNull();
});

it('marks a post as edited only when its author edited it', () => {
  const show = (change: Partial<CommunityPostDetail>) => <MemoryRouter>
    <PostCard variant="detail" post={{ ...detail, ...change }} menu={null} onReply={() => {}} onShare={() => {}} />
  </MemoryRouter>;
  // Likes, replies and views also move updatedAt.
  const { rerender } = render(show({ updatedAt: '2026-12-05T00:00:00Z', editedAt: null }));
  expect(screen.queryByText('· Edited')).toBeNull();
  rerender(show({ editedAt: '2026-12-05T00:00:00Z' }));
  expect(screen.getByText('· Edited')).toBeVisible();
});
