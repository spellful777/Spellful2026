import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';
import BirthDateForm from './BirthDateForm';
import NewMemberWelcome from './NewMemberWelcome';

const auth = vi.hoisted(() => ({ user: null as unknown }));
vi.mock('@/lib/auth/auth-client', () => ({ useSession: () => ({ session: auth.user ? { user: auth.user } : null }) }));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const show = (compose = vi.fn()) => { render(<MemoryRouter><NewMemberWelcome onCompose={compose} /></MemoryRouter>); return compose; };

it('greets a new member once, opens the composer and remembers', () => {
  auth.user = { id: 'a', username: 'DawnHare', memberTourPending: true };
  const save = vi.fn().mockResolvedValue({ ok: true });
  vi.stubGlobal('fetch', save);
  const compose = show();
  expect(screen.getByRole('heading', { name: 'Welcome, DawnHare' })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Take the tour' })).toHaveAttribute('href', '/account?tour=welcome');
  fireEvent.click(screen.getByRole('button', { name: 'Say hello' }));
  expect(compose).toHaveBeenCalledOnce();
  expect(JSON.parse(save.mock.calls[0][1].body)).toEqual({ memberId: 'a' });
  cleanup(); show();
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
