import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router';
import LoginPage from './login';

const { signIn, verifyTotp, verifyBackupCode, refetch } = vi.hoisted(() => ({
  signIn: vi.fn(), verifyTotp: vi.fn(), verifyBackupCode: vi.fn(), refetch: vi.fn(),
}));
vi.mock('@/lib/auth/auth-client', () => ({
  authClient: { signIn: { email: signIn }, twoFactor: { verifyTotp, verifyBackupCode } },
  useSession: () => ({ session: null, isPending: false, refetch }),
}));
vi.mock('@dr.pogodin/react-helmet', () => ({ Helmet: () => null }));
vi.mock('motion/react', async () => {
  const React = await import('react');
  return {
    AnimatePresence: ({ children }: { children: React.ReactNode }) => children,
    motion: new Proxy({}, { get: (_target, tag: string) => React.forwardRef(({ children, initial, animate, exit, transition, whileHover, whileTap, ...props }: Record<string, unknown>, ref) =>
      React.createElement(tag, { ...props, ref }, children as React.ReactNode)) }),
  };
});

beforeEach(() => {
  vi.resetAllMocks();
  signIn.mockResolvedValue({ data: { twoFactorRedirect: true }, error: null });
  verifyTotp.mockResolvedValue({ data: { user: { id: 'fixture' }, token: 'fixture-session' }, error: null });
  verifyBackupCode.mockResolvedValue({ data: { user: { id: 'fixture' }, token: 'fixture-session' }, error: null });
  refetch.mockResolvedValue(undefined);
});
afterEach(async () => {
  // The OTP field schedules focus and selection updates up to 50 ms after input.
  // Let them settle inside the test DOM before Vitest tears it down.
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 60)); });
  cleanup();
});

async function challenge() {
  render(<MemoryRouter><LoginPage /></MemoryRouter>);
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'fixture@example.test' } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'fixture-password' } });
  fireEvent.click(screen.getByRole('button', { name: /Sign In/ }));
  await screen.findByRole('heading', { name: 'Two-Factor Authentication' });
  expect(refetch).not.toHaveBeenCalled();
}

it('keeps the login challenge until an authenticator code succeeds', async () => {
  verifyTotp.mockResolvedValueOnce({ data: null, error: { message: 'Invalid authenticator code' } });
  await challenge();
  fireEvent.change(screen.getByLabelText('Authentication code'), { target: { value: '123456' } });
  fireEvent.click(screen.getByRole('button', { name: 'Verify' }));
  await screen.findByText('Invalid authenticator code');
  expect(refetch).not.toHaveBeenCalled();
  expect(verifyTotp).toHaveBeenCalledWith({ code: '123456' });
  expect(verifyBackupCode).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Verify' }));
  await waitFor(() => expect(refetch).toHaveBeenCalledTimes(1));
});

it('allows a full backup code without truncating it to six characters', async () => {
  await challenge();
  fireEvent.click(screen.getByRole('button', { name: 'Use a backup code' }));
  fireEvent.change(screen.getByLabelText('Backup code'), { target: { value: 'saved-backup-code' } });
  fireEvent.click(screen.getByRole('button', { name: 'Verify' }));
  await waitFor(() => expect(verifyBackupCode).toHaveBeenCalledWith({ code: 'saved-backup-code' }));
  expect(verifyTotp).not.toHaveBeenCalled();
  expect(refetch).toHaveBeenCalledTimes(1);
});

it('keeps a rejected backup code on the challenge without signing in', async () => {
  verifyBackupCode.mockResolvedValue({ data: null, error: { message: 'Backup code is invalid or already used' } });
  await challenge();
  fireEvent.click(screen.getByRole('button', { name: 'Use a backup code' }));
  fireEvent.change(screen.getByLabelText('Backup code'), { target: { value: 'used-backup-code' } });
  fireEvent.click(screen.getByRole('button', { name: 'Verify' }));
  await screen.findByText('Backup code is invalid or already used');
  expect(refetch).not.toHaveBeenCalled();
  expect(screen.getByRole('heading', { name: 'Two-Factor Authentication' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Use my authenticator app' }));
  expect(screen.getByLabelText('Authentication code')).toHaveValue('');
});

it('does not accept a false status response as a successful challenge', async () => {
  verifyTotp.mockResolvedValue({ data: { status: false }, error: null });
  await challenge();
  fireEvent.change(screen.getByLabelText('Authentication code'), { target: { value: '123456' } });
  fireEvent.click(screen.getByRole('button', { name: 'Verify' }));
  await screen.findByText('Invalid code. Please try again.');
  expect(refetch).not.toHaveBeenCalled();
});
