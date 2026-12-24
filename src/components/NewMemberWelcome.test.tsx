import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';
import BirthDateForm from './BirthDateForm';
import NewMemberWelcome from './NewMemberWelcome';

const auth = vi.hoisted(() => ({ user: null as unknown }));
vi.mock('@/lib/auth/auth-client', () => ({ useSession: () => ({ session: auth.user ? { user: auth.user } : null }) }));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const show = () => render(<QueryClientProvider client={new QueryClient()}><MemoryRouter><NewMemberWelcome /></MemoryRouter></QueryClientProvider>);
const steps = (done: object) => vi.fn().mockImplementation((_url: string, init?: RequestInit) =>
  Promise.resolve(init?.method === 'PUT' ? { ok: true } : { ok: true, json: async () => done }));

it('greets a new member with one short path, ticks off what is done and remembers a dismissal', async () => {
  auth.user = { id: 'a', username: 'DawnHare', memberTourPending: true };
  const request = steps({ card: false, hello: true, picture: false });
  vi.stubGlobal('fetch', request);
  show();
  expect(screen.getByRole('heading', { name: 'Welcome, DawnHare' })).toBeInTheDocument();
  expect(await screen.findByText('You said hello')).toBeInTheDocument();
  expect(screen.queryByRole('link', { name: /Say hello/ })).toBeNull();
  expect(screen.getByRole('link', { name: 'Pull your first card' })).toHaveAttribute('href', '/tarot#reading');
  fireEvent.click(screen.getByRole('button', { name: 'Dismiss welcome' }));
  const saved = request.mock.calls.find(call => call[1]?.method === 'PUT')!;
  expect(JSON.parse(saved[1].body)).toEqual({ memberId: 'a' });
  cleanup(); show();
  expect(screen.queryByRole('region')).toBeNull();
});
it('leaves by itself once every step is done', async () => {
  auth.user = { id: 'c', memberTourPending: true };
  const request = steps({ card: true, hello: true, picture: true });
  vi.stubGlobal('fetch', request);
  show();
  await waitFor(() => expect(request.mock.calls.some(call => call[1]?.method === 'PUT')).toBe(true));
  expect(screen.queryByRole('region')).toBeNull();
});
it.each([null, { id: 'b', memberTourPending: false }])('stays away from everyone else', user => {
  auth.user = user; show();
  expect(screen.queryByRole('region')).toBeNull();
});
it('saves a birth date without losing the signs already saved', async () => {
  const signs = { birthDate: '', birthTime: '', birthLocation: '', sunSign: 'Leo', moonSign: 'Pisces', risingSign: '' };
  const request = vi.fn().mockResolvedValueOnce({ ok: true, json: async () => ({ astrology: signs }) })
    .mockResolvedValueOnce({ ok: false }).mockResolvedValueOnce({ ok: true, json: async () => ({ astrology: signs }) }).mockResolvedValueOnce({ ok: true });
  vi.stubGlobal('fetch', request);
  const saved = vi.fn();
  render(<BirthDateForm onSaved={saved} />);
  fireEvent.change(screen.getByLabelText('Your birth date'), { target: { value: '1990-08-10' } });
  fireEvent.click(screen.getByRole('button'));
  await screen.findByRole('alert');
  expect(saved).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button'));
  await waitFor(() => expect(saved).toHaveBeenCalledOnce());
  expect(JSON.parse(request.mock.calls[3][1].body)).toEqual({ ...signs, birthDate: '1990-08-10' });
});
