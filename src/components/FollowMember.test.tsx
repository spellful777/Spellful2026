import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import FollowMember from './FollowMember';

const session = vi.hoisted(() => ({ viewer: '' }));
vi.mock('@/lib/auth/auth-client', () => ({
  useSession: () => ({ session: session.viewer ? {user: {id: session.viewer}} : null, isPending: false }),
}));

function buttons() {
  const client = new QueryClient({defaultOptions:{queries:{retry:false}}});
  return render(<QueryClientProvider client={client}><MemoryRouter initialEntries={['/community']}>
    <FollowMember author="author" name="Test author" initial={false} />
    <FollowMember author="author" name="Test author" initial={false} />
  </MemoryRouter></QueryClientProvider>);
}
beforeEach(() => { session.viewer = ''; sessionStorage.clear(); window.history.replaceState({}, '', '/community'); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it('keeps a guest on the same item when they dismiss the follow prompt', () => {
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  buttons();
  const trigger = screen.getAllByRole('button', {name:'Follow'})[0];
  fireEvent.click(trigger);
  expect(screen.getByRole('dialog', {name:'Join free to follow Test author.'})).toBeVisible();
  fireEvent.click(screen.getByRole('button', {name:'Keep browsing'}));
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(screen.getAllByRole('button', {name:'Follow'})[0]).toBe(trigger);
  expect(sessionStorage.length).toBe(0);
  expect(fetch).not.toHaveBeenCalled();
});

it('completes a returned follow once across cards, then explicitly unfollows', async () => {
  session.viewer = 'test-reader';
  sessionStorage.setItem('spellful:follow-intent', JSON.stringify({
    author:'author',token:'test-token',path:'/community',y:925,pages:2,created:Date.now(),
  }));
  window.history.replaceState({}, '', '/community?followIntent=test-token');
  const posts: boolean[] = [];
  const fetch = vi.fn(async (path: string, options: RequestInit) => {
    expect(path).toBe('/api/community/follows');
    expect(options.method).toBe('POST');
    const body = JSON.parse(String(options.body));
    expect(body.targetUserId).toBe('author');
    posts.push(body.following);
    return Response.json({following:body.following, followersCount:body.following ? 1 : 0});
  });
  vi.stubGlobal('fetch',fetch);
  buttons();
  await waitFor(() => expect(screen.getAllByRole('button', {name:'Following'})).toHaveLength(2));
  expect(posts).toEqual([true]);
  expect(sessionStorage.getItem('spellful:follow-intent')).toBeNull();
  fireEvent.click(screen.getAllByRole('button', {name:'Following'})[1]);
  fireEvent.click(screen.getByRole('button', {name:'Unfollow'}));
  await waitFor(() => expect(screen.getAllByRole('button', {name:'Follow'})).toHaveLength(2));
  expect(posts).toEqual([true,false]);
});

it('hides the action on the viewer’s own posts', () => {
  session.viewer = 'author';
  buttons();
  expect(screen.queryByRole('button')).toBeNull();
});
