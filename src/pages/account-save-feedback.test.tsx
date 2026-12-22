import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const auth = vi.hoisted(() => ({
  session: { user: { id: 'member', name: 'Luna', email: 'luna@example.test', username: 'luna', bio: 'Saved bio' } },
  updateUser: vi.fn(),
  refetch: vi.fn(),
}));
vi.mock('@/lib/auth/auth-client', () => ({
  useSession: () => ({ session: auth.session, isPending: false, refetch: auth.refetch }),
  signOut: vi.fn(), authClient: { updateUser: auth.updateUser },
}));
vi.mock('@/lib/use-plus-entitlement', () => ({
  useEntitlement: () => ({ data: { isPlus: false }, canExplorePlus: true }),
}));
vi.mock('@/lib/native-api', () => ({ uploadedMediaUrl: (url: string) => url }));
vi.mock('@dr.pogodin/react-helmet', () => ({ Helmet: ({ children }: { children: ReactNode }) => children }));

import AccountPage from './account';

beforeEach(() => {
  auth.updateUser.mockReset();
  auth.updateUser.mockResolvedValue({ data: { status: true }, error: null });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

function mount(savePublic = vi.fn(async () => Response.json({ ok: true }))) {
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    if (url === '/api/profile' && init?.method === 'PATCH') return savePublic();
    return Response.json({ applications: [], categories: [], badges: [], accountType: 'community_member' });
  }));
  render(<MemoryRouter><AccountPage /></MemoryRouter>);
  return savePublic;
}

it('saves the display name on Save Profile and confirms only after the request succeeds', async () => {
  let finish!: (result: { data: { status: boolean }; error: null }) => void;
  auth.updateUser.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
  mount();
  const name = await screen.findByLabelText('Name');
  fireEvent.change(name, { target: { value: 'New name' } });
  fireEvent.blur(name);
  expect(auth.updateUser).not.toHaveBeenCalled();

  fireEvent.click(screen.getByRole('button', { name: 'Save Profile' }));
  expect(auth.updateUser).toHaveBeenCalledWith({ name: 'New name' });
  expect(screen.getByRole('button', { name: 'Saving…' })).toBeDisabled();
  expect(name).toBeDisabled();
  expect(screen.queryByText('Profile changes saved.')).not.toBeInTheDocument();

  await act(async () => finish({ data: { status: true }, error: null }));
  expect(await screen.findByText('Profile changes saved.')).toBeInTheDocument();
  expect(name).toBeEnabled();
  fireEvent.change(name, { target: { value: 'Another edit' } });
  expect(screen.queryByText('Profile changes saved.')).not.toBeInTheDocument();
});

it.each(['rejected response', 'network failure'])('shows an error and allows retry after a name save %s', async failure => {
  if (failure === 'rejected response') auth.updateUser.mockResolvedValueOnce({ data: null, error: { message: 'Please try again.' } });
  else auth.updateUser.mockRejectedValueOnce(new Error('offline'));
  mount();
  fireEvent.change(await screen.findByLabelText('Name'), { target: { value: 'New name' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save Profile' }));
  expect(await screen.findByRole('alert')).toHaveTextContent(/try again/i);
  expect(screen.queryByText('Profile changes saved.')).not.toBeInTheDocument();
  expect(screen.getByLabelText('Name')).toHaveValue('New name');

  fireEvent.click(screen.getByRole('button', { name: 'Save Profile' }));
  expect(await screen.findByText('Profile changes saved.')).toBeInTheDocument();
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

it.each([
  { status: 503, body: { ok: true } },
  { status: 200, body: {} },
])('requires HTTP and application success for public profile saves ($status, $body)', async ({ status, body }) => {
  const savePublic = vi.fn(async () => Response.json({ ok: true }))
    .mockResolvedValueOnce(Response.json(body, { status }));
  mount(savePublic);
  const bio = await screen.findByDisplayValue('Saved bio');
  fireEvent.change(bio, { target: { value: 'Updated bio' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save Public Profile' }));
  expect(await screen.findByRole('alert')).toHaveTextContent(/try again/i);
  expect(screen.queryByText('Profile changes saved.')).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Save Public Profile' }));
  expect(await screen.findByText('Profile changes saved.')).toBeInTheDocument();
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  fireEvent.change(bio, { target: { value: 'Another bio edit' } });
  expect(screen.queryByText('Profile changes saved.')).not.toBeInTheDocument();
});

it('keeps birth-detail confirmation separate from the display-name save', async () => {
  mount();
  await userEvent.click(screen.getByRole('tab', { name: 'Astrology' }));
  const birthplace = await screen.findByLabelText('Birth Location');
  fireEvent.change(birthplace, { target: { value: 'Phoenix, Arizona' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save Astrology Profile' }));
  expect(await screen.findByText('Birth details saved.')).toBeInTheDocument();
  await waitFor(() => expect(auth.updateUser).toHaveBeenCalledWith(expect.objectContaining({ birthLocation: 'Phoenix, Arizona' })));
  expect(auth.updateUser.mock.calls[0][0]).not.toHaveProperty('name');
  fireEvent.change(birthplace, { target: { value: 'Tucson, Arizona' } });
  expect(screen.queryByText('Birth details saved.')).not.toBeInTheDocument();

  await userEvent.click(screen.getByRole('tab', { name: 'Profile' }));
  expect(await screen.findByRole('button', { name: 'Save Profile' })).toBeInTheDocument();
  expect(screen.queryByText('Profile changes saved.')).not.toBeInTheDocument();
});
