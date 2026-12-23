import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { feel } from '@/lib/sensory';
import FeedRefresh from './FeedRefresh';
import { usePostReactions } from './PostReactions';
import SparkHeartButton from './SparkHeartButton';
import { MemoryRouter } from 'react-router';
import { ReshareMenu } from './ReshareMenu';

vi.mock('@/lib/sensory', () => ({ feel: vi.fn(), useSensory: () => ({ animations: false }) }));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

it('only gives a heartbeat for a confirmed positive like', async () => {
  const request = vi.fn()
    .mockResolvedValueOnce({ ok: false })
    .mockResolvedValueOnce({ ok: true, json: async () => ({ liked: true, likeCount: 1 }) })
    .mockResolvedValueOnce({ ok: true, json: async () => ({ liked: false, likeCount: 0 }) });
  vi.stubGlobal('fetch', request);
  render(<SparkHeartButton regularLike postId={4} liked={false} likeCount={0} />);
  const heart = screen.getByRole('button');
  fireEvent.click(heart);
  await screen.findByRole('status');
  expect(feel).not.toHaveBeenCalled();
  expect(heart.getAttribute('aria-pressed')).toBe('false');
  fireEvent.click(heart);
  await waitFor(() => expect(feel).toHaveBeenCalledWith('like'));
  fireEvent.click(heart);
  await waitFor(() => expect(heart.getAttribute('aria-disabled')).toBe('false'));
  expect(heart.getAttribute('aria-pressed')).toBe('false');
  expect(feel).toHaveBeenCalledTimes(1);
});

it('only refreshes on release after crossing the threshold at the top', () => {
  const refresh = vi.fn();
  render(<main><FeedRefresh onRefresh={refresh} disabled={false} /></main>);
  const feed = screen.getByRole('main');
  function drag(dx: number, dy: number) {
    fireEvent.touchStart(feed, { touches: [{ clientX: 0, clientY: 0 }] });
    fireEvent.touchMove(feed, { cancelable: true, touches: [{ clientX: dx, clientY: dy }] });
  }
  drag(140, 90);
  fireEvent.touchEnd(feed);
  drag(0, 90);
  fireEvent.touchCancel(feed);
  drag(0, 40);
  fireEvent.touchEnd(feed);
  drag(0, 90);
  expect(refresh).not.toHaveBeenCalled();
  fireEvent.touchEnd(feed);
  expect(refresh).toHaveBeenCalledTimes(1);
  expect(feel).toHaveBeenCalledWith('refresh');
});

function Card() {
  const reactions = usePostReactions(true);
  return <article {...reactions.events}>{reactions.open ? 'Open' : 'Closed'}<button>Share</button></article>;
}

it('ignores nested controls, scrolling and canceled presses', () => {
  vi.useFakeTimers();
  render(<Card />);
  const post = screen.getByRole('article');
  const down = { pointerId: 1, button: 0, isPrimary: true, clientX: 0, clientY: 0 };
  fireEvent.pointerDown(screen.getByRole('button'), down);
  act(() => { vi.advanceTimersByTime(500); });
  fireEvent.pointerDown(post, down);
  fireEvent.pointerMove(post, { ...down, clientY: 22 });
  act(() => { vi.advanceTimersByTime(500); });
  fireEvent.pointerDown(post, down);
  fireEvent.pointerCancel(post);
  act(() => { vi.advanceTimersByTime(500); });
  expect(feel).not.toHaveBeenCalled();
  fireEvent.pointerDown(post, down);
  act(() => { vi.advanceTimersByTime(500); });
  expect(screen.getByText('Open')).toBeTruthy();
  expect(feel).toHaveBeenCalledTimes(1);
  expect(feel).toHaveBeenCalledWith('select');
});


it('hides only the visual zero repost count while retaining the accessible count', () => {
  const props = { postId: 4, allowed: true, active: false, busy: false, signedIn: true, onToggle: vi.fn() };
  const { rerender } = render(<MemoryRouter><ReshareMenu {...props} count={0} hideZeroCount /></MemoryRouter>);
  expect(screen.getByRole('button', { name: 'Reshare options, 0 total' })).not.toHaveTextContent('0');
  rerender(<MemoryRouter><ReshareMenu {...props} count={3} hideZeroCount /></MemoryRouter>);
  expect(screen.getByRole('button', { name: 'Reshare options, 3 total' })).toHaveTextContent('3');
  rerender(<MemoryRouter><ReshareMenu {...props} count={0} /></MemoryRouter>);
  expect(screen.getByRole('button', { name: 'Reshare options, 0 total' })).toHaveTextContent('0');
});
