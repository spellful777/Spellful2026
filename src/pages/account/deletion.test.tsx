import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { AccountDeletion } from './security';

vi.mock('@/lib/auth/auth-client', () => ({ useSession: vi.fn(), SessionCheckRetry: vi.fn() }));
vi.mock('virtual:content', () => ({ account: {} }));

const scheduledDeletionAt = '2040-05-01T08:00:00.000Z';
const reply = (data: unknown, status = 200) => ({ ok: status < 400, status, json: async () => data });
function show() {
  return render(<MemoryRouter><AccountDeletion /></MemoryRouter>);
}
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it('restores a pending request and keeps cancellation available until success', async () => {
  const request = vi.fn()
    .mockResolvedValueOnce(reply({ scheduledDeletionAt }))
    .mockResolvedValueOnce(reply({ error: 'Try again.' }, 503))
    .mockResolvedValueOnce(reply({ ok: true }));
  vi.stubGlobal('fetch', request);
  show();
  fireEvent.click(await screen.findByRole('button', { name: 'Cancel deletion' }));
  expect((await screen.findByRole('alert')).textContent).toBe('Try again.');
  fireEvent.click(screen.getByRole('button', { name: 'Cancel deletion' }));
  await screen.findByText(/Deletion cancelled/);
  expect(request).toHaveBeenLastCalledWith('/api/account/delete', expect.objectContaining({ method: 'DELETE', credentials: 'include' }));
});

it('requires a password and checks the server again on an already scheduled request', async () => {
  const request = vi.fn()
    .mockResolvedValueOnce(reply({ scheduledDeletionAt: null }))
    .mockResolvedValueOnce(reply({ error: 'Already scheduled' }, 409))
    .mockResolvedValueOnce(reply({ scheduledDeletionAt }));
  vi.stubGlobal('fetch', request);
  show();
  fireEvent.click(await screen.findByRole('button', { name: /Request account deletion/ }));
  expect(request).toHaveBeenCalledTimes(1);
  fireEvent.change(screen.getByLabelText('Current Spellful password'), { target: { value: 'test-only' } });
  fireEvent.click(screen.getByRole('button', { name: 'Confirm deletion' }));
  await screen.findByRole('button', { name: 'Cancel deletion' });
  expect(request).toHaveBeenNthCalledWith(2, '/api/account/delete', expect.objectContaining({
    method: 'POST', body: JSON.stringify({ password: 'test-only' }),
  }));
});

it('does not present an unreadable deletion status as an active account', async () => {
  vi.stubGlobal('fetch', vi.fn()
    .mockResolvedValueOnce(reply({}))
    .mockResolvedValueOnce(reply({ scheduledDeletionAt: null })));
  show();
  await screen.findByRole('alert');
  expect(screen.queryByText(/Request account deletion/)).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Check deletion status' }));
  await screen.findByRole('button', { name: /Request account deletion/ });
});

it('lets a member without a password confirm with an emailed code', async () => {
  const request = vi.fn()
    .mockResolvedValueOnce(reply({ scheduledDeletionAt: null, method: 'code' }))
    .mockResolvedValueOnce(reply({ ok: true, codeSent: true }))
    .mockResolvedValueOnce(reply({ ok: true, scheduledDeletionAt }));
  vi.stubGlobal('fetch', request);
  show();
  fireEvent.click(await screen.findByRole('button', { name: /Request account deletion/ }));
  expect(screen.queryByLabelText('Current Spellful password')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Confirm deletion' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Email me a code' }));
  fireEvent.change(await screen.findByLabelText('8-digit code'), { target: { value: '12345678' } });
  fireEvent.click(screen.getByRole('button', { name: 'Confirm deletion' }));
  await screen.findByRole('button', { name: 'Cancel deletion' });
  expect(request).toHaveBeenNthCalledWith(2, '/api/account/delete', expect.objectContaining({ method: 'POST', body: JSON.stringify({ sendCode: true }) }));
  expect(request).toHaveBeenNthCalledWith(3, '/api/account/delete', expect.objectContaining({ method: 'POST', body: JSON.stringify({ code: '12345678' }) }));
});
