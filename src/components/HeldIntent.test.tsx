import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import HeldIntent from './HeldIntent';
import { holdIntent, peekIntent } from '@/lib/guest-intent';

beforeEach(() => { localStorage.clear(); sessionStorage.clear(); holdIntent({ kind: 'reply', postId: 7, body: 'The lantern', token: 'a' }); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
function mount(visibility: string, privacyOk = true) {
  const calls: string[] = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    if (init?.method) calls.push(init.method + ' ' + url);
    if (url === '/api/account/profile') return Response.json({ profile: { visibility } });
    return Response.json({}, { status: url.includes('privacy') && !privacyOk ? 500 : 200 });
  }));
  render(<QueryClientProvider client={new QueryClient()}><MemoryRouter><HeldIntent viewerId="me" /></MemoryRouter></QueryClientProvider>);
  return calls;
}

it('posts a held answer only when asked, without touching a public profile', async () => {
  const calls = mount('public');
  const post = await screen.findByRole('button', { name: 'Post it publicly' });
  await waitFor(() => expect(post).toBeEnabled());
  expect(calls).toEqual([]);
  fireEvent.click(post);
  await waitFor(() => expect(peekIntent('reply')).toBeNull());
  expect(calls).toEqual(['POST /api/community/posts/7/replies']);
});

it('explains and asks before a private member goes public', async () => {
  const calls = mount('private');
  fireEvent.click(await screen.findByRole('button', { name: 'Go public and post' }));
  expect(screen.getByText(/makes your profile and posts public/)).toBeVisible();
  await waitFor(() => expect(calls).toEqual(['PATCH /api/account/privacy-settings', 'POST /api/community/posts/7/replies']));
});

it('posts nothing when the profile change fails, and keeps the answer', async () => {
  const calls = mount('private', false);
  fireEvent.click(await screen.findByRole('button', { name: 'Go public and post' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Nothing was posted');
  expect(calls).toEqual(['PATCH /api/account/privacy-settings']);
  expect(peekIntent('reply')).not.toBeNull();
});
