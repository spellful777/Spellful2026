import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { HelmetProvider } from '@dr.pogodin/react-helmet';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createMemoryRouter, MemoryRouter, Route, RouterProvider, Routes, useLocation } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';
import PageError from '@/components/PageError';
import { dailyTarotId } from '@/lib/daily-tarot';
import { getDailyData } from '@/lib/daily-dashboard-data';
import YouPage from './you';

const { lookup } = vi.hoisted(() => ({ lookup: vi.fn() }));
vi.mock('@/lib/auth/auth-client', () => ({ useSession: lookup, SessionCheckRetry: () => null }));

vi.mock('@/lib/use-plus-entitlement', () => ({ useEntitlement: () => ({ canExplorePlus: true }) }));

afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const reply = (body: unknown, ok = true) => Promise.resolve({ ok, json: async () => body } as Response);
function open({ items = [] as unknown[], savedOk = true, member = true, role = 'member' } = {}) {
  lookup.mockReturnValue({ session: member ? { user: { id: 'm1', name: 'Luna', username: 'lunavale', image: null, platformRole: role } } : null, isPending: false });
  const request = vi.fn((url: string, init?: RequestInit) => {
    if (url.startsWith('/api/grimoire/saved')) return reply({ items }, savedOk);
    if (url === '/api/account/email-consent') return reply(init?.method === 'POST' ? { ok: true } : { categories: [{ id: 'moon_seasonal', consented: false }] });
    return reply({ profile: { sunSign: 'Scorpio', moonSign: 'Pisces' } });
  });
  vi.stubGlobal('fetch', request);
  const Where = () => <output>{useLocation().pathname + useLocation().search}</output>;
  render(<HelmetProvider><QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={['/you']}><Routes><Route path="/you" element={<YouPage />} /><Route path="*" element={<Where />} /></Routes></MemoryRouter>
  </QueryClientProvider></HelmetProvider>);
  return request;
}

it('puts what a member kept ahead of settings', async () => {
  open({ items: [{ kind: 'entry', id: 7, title: 'Full moon notes', savedAt: '2026-12-24T10:00:00Z', destination: 'journal', detail: null, starred: false, ownEntry: true }] });
  expect(await screen.findByRole('link', { name: /Full moon notes/ })).toHaveAttribute('href', '/grimoire?entry=7');
  expect(screen.getByRole('link', { name: 'Open my Grimoire' })).toHaveAttribute('href', '/grimoire');
  expect(screen.getByRole('link', { name: 'Account settings' })).toHaveAttribute('href', '/account');
  expect(await screen.findByText('☉ Scorpio · ☽ Pisces')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Spellful Plus' })).toHaveAttribute('href', '/plus');
});

it('offers a first page when nothing is saved, and never calls a failed load empty', async () => {
  open();
  expect(await screen.findByText(/Nothing kept yet/)).toBeInTheDocument();
  cleanup();
  open({ savedOk: false });
  expect(await screen.findByRole('alert', {}, { timeout: 4000 })).toHaveTextContent('Couldn’t load');
  expect(screen.queryByText(/Nothing kept yet/)).toBeNull();
});

it('turns on moon emails only when the member asks', async () => {
  const request = open();
  const toggle = await screen.findByRole('switch');
  expect(request.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(false);
  fireEvent.click(toggle);
  await waitFor(() => expect(toggle).toHaveAttribute('aria-checked', 'true'));
  const post = request.mock.calls.find(([, init]) => init?.method === 'POST');
  expect(JSON.parse(String(post?.[1]?.body))).toEqual({ categories: { moon_seasonal: true } });
});

it('sends guests to sign in and back again', () => {
  open({ member: false });
  expect(screen.getByText('/login?redirect=%2Fyou')).toBeInTheDocument();
});

it('shows the same card of the day everywhere', () => {
  for (let day = 1; day <= 90; day++) {
    const date = new Date(2026, 11, day, 9);
    const { card, reversed } = getDailyData(date).card;
    expect([card.id, reversed]).toEqual([dailyTarotId(date), false]);
  }
});

it('replaces a crashed page with a way back', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const Broken = () => { throw new Error('boom'); };
  render(<RouterProvider router={createMemoryRouter([{ errorElement: <PageError />, children: [{ path: '/broken', element: <Broken /> }] }], { initialEntries: ['/broken'] })} />);
  expect(await screen.findByRole('heading', { name: 'This page didn’t load' })).toBeInTheDocument();
  expect(screen.queryByText(/boom/)).toBeNull();
});

it('links to each settings area, and to site tools only for staff', async () => {
  open();
  const settings = await screen.findByRole('region', { name: 'Settings' });
  const links = () => within(settings).getAllByRole('link').map(link => link.getAttribute('href'));
  expect(links()).toEqual(['/account#notifications', '/account#security', '/account/privacy', '/account/account-type', '/account']);
  cleanup();
  open({ role: 'owner' });
  expect(await screen.findByRole('link', { name: /Owner tools/ })).toHaveAttribute('href', '/admin/command-center');
});
