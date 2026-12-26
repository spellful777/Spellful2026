import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { HelmetProvider } from '@dr.pogodin/react-helmet';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, MemoryRouter, Route, RouterProvider, Routes, useLocation } from 'react-router';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { checkinDay, localDay, previousDay } from '@/lib/local-day';
import { peekIntent } from '@/lib/guest-intent';
import CompatibilityPage from '@/pages/compatibility';
import YouPage from '@/pages/you';
import { routes } from '@/routes';
import DailyCheckIn from './DailyCheckIn';
import { ReadingBridge } from './ReadingBridge';

const { lookup } = vi.hoisted(() => ({ lookup: vi.fn() }));
vi.mock('@/lib/auth/auth-client', () => ({ useSession: lookup, SessionCheckRetry: () => null }));
vi.mock('@/lib/use-plus-entitlement', () => ({ useEntitlement: () => ({ canExplorePlus: false }) }));
beforeEach(() => { localStorage.clear(); sessionStorage.clear(); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const signIn = (member: boolean) => lookup.mockReturnValue({ isAuthenticated: member, isPending: false, session: member ? { user: { id: 'm1', username: 'wren' } } : null });
const Where = () => { const { pathname, search } = useLocation(); return <output>{pathname + search}</output>; };
function show(node: React.ReactNode, at = '/start') {
  render(<HelmetProvider><QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter initialEntries={[at]}>
    <Routes><Route path="/start" element={node} /><Route path="/you" element={<YouPage />} /><Route path="*" element={<Where />} /></Routes>
  </MemoryRouter></QueryClientProvider></HelmetProvider>);
}
const entry = { type: 'rune', title: 'Daily Rune Reading', content: 'Algiz' };

it('saves a finished reading once and says so', async () => {
  signIn(true);
  const send = vi.fn(async (_url: string, _init?: RequestInit) => Response.json({ id: 1 }));
  vi.stubGlobal('fetch', send);
  show(<ReadingBridge title="You drew Algiz." entry={() => entry} />);
  fireEvent.click(screen.getByRole('button', { name: 'Save to Grimoire' }));
  expect(await screen.findByRole('button', { name: 'Saved to your Grimoire' })).toBeDisabled();
  expect(send).toHaveBeenCalledOnce();
  expect(JSON.parse(String(send.mock.calls[0][1]?.body))).toEqual(entry);
});

it('keeps a guest’s reading through joining, then saves it once', async () => {
  signIn(false);
  show(<ReadingBridge title="You drew Algiz." entry={() => entry} />);
  fireEvent.click(screen.getByRole('button', { name: 'Save to Grimoire' }));
  expect(screen.getByText('/signup?from=reading&redirect=%2Fyou%3Fkeep%3D1')).toBeInTheDocument();
  expect(peekIntent('reading')?.entry).toEqual(entry);
  cleanup();

  signIn(true);
  const send = vi.fn(async (_url: string, init?: RequestInit) => Response.json(init?.method === 'POST' ? { id: 1 } : { items: [], categories: [] }));
  vi.stubGlobal('fetch', send);
  show(null, '/you?keep=1');
  expect(await screen.findByText('Your Daily Rune Reading is in your Grimoire.')).toBeInTheDocument();
  expect(send.mock.calls.filter(([, init]) => init?.method === 'POST')).toHaveLength(1);
  expect(peekIntent('reading')).toBeNull();
});

it('holds on to the reading when saving fails', async () => {
  signIn(false);
  show(<ReadingBridge title="You drew Algiz." entry={() => entry} />);
  fireEvent.click(screen.getByRole('button', { name: 'Save to Grimoire' }));
  cleanup();
  signIn(true);
  vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 503 })));
  show(null, '/you?keep=1');
  expect(await screen.findByText(/still on this device/)).toBeInTheDocument();
  expect(peekIntent('reading')?.entry).toEqual(entry);
});

it('gives compatibility an ending', async () => {
  signIn(true);
  show(<CompatibilityPage />);
  fireEvent.click(screen.getAllByRole('button', { name: /Aries/, hidden: true })[0]);
  fireEvent.click(screen.getAllByRole('button', { name: /Leo/, hidden: true })[1]);
  fireEvent.click(screen.getByRole('button', { name: /Check Compatibility/, hidden: true }));
  expect(await screen.findByRole('button', { name: 'Save to Grimoire', hidden: true })).toBeInTheDocument();
});

it('checks in with the member’s own day and shows the streak before and after', async () => {
  const send = vi.fn(async (_url: string, init?: RequestInit) => Response.json(init?.method === 'POST'
    ? { checkin: { mood: 'hopeful', intention: 'growth', streakCount: 4 }, streak: 4 }
    : { completed: false, checkin: null, streak: 3, moonPhase: 'Full Moon' }));
  vi.stubGlobal('fetch', send);
  show(<DailyCheckIn member="m1" />);
  expect(await screen.findByText('3-day streak')).toBeInTheDocument();
  expect(screen.queryByText('Set your intention')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: /Hopeful/ }));
  fireEvent.click(screen.getByRole('button', { name: /Growth/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Check in' }));
  expect(await screen.findByText('Hopeful, calling in growth')).toBeInTheDocument();
  expect(screen.getByText('4-day streak')).toBeInTheDocument();
  expect(send.mock.calls[0][0]).toBe('/api/checkin/today?date=' + localDay());
  expect(JSON.parse(String(send.mock.calls.at(-1)?.[1]?.body)).date).toBe(localDay());
});

it('accepts a day only while it is today somewhere', () => {
  const now = new Date('2026-12-27T01:00:00Z'); // 6 pm on the 26th in Phoenix
  expect(checkinDay('2026-12-26', now)).toBe('2026-12-26');
  expect(checkinDay('2026-12-27', now)).toBe('2026-12-27');
  for (const bad of ['2026-12-25', '2026-12-28', '2026-02-31', 'today', undefined, ['2026-12-26']]) expect(checkinDay(bad, now)).toBe('2026-12-27');
  expect(previousDay('2027-01-01')).toBe('2026-12-31');
});

it.each([['/dashboard', '/'], ['/command-center', '/'], ['/sanctuary', '/you'], ['/reminders', '/you']])('forwards %s to %s', async (from, to) => {
  const forward = routes.filter(route => route.path === from);
  expect(forward).toHaveLength(1);
  const router = createMemoryRouter([...forward, { path: '*', element: <p>Arrived</p> }], { initialEntries: [from] });
  render(<RouterProvider router={router} />);
  await waitFor(() => expect(router.state.location.pathname).toBe(to));
});
