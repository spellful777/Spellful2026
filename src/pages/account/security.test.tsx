import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HelmetProvider } from '@dr.pogodin/react-helmet';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import SecurityPage from './security';
import type { AccountSecurityStatus } from '@/lib/account-security-client';

const auth = vi.hoisted(() => ({ session: { user: { id: 'member' } }, refetch: vi.fn() }));
vi.mock('@/lib/auth/auth-client', () => ({
  authClient: { twoFactor: {} },
  useSession: () => ({ data: auth.session, isPending: false, sessionCheckFailed: false, refetch: auth.refetch }),
}));

let status: AccountSecurityStatus;
let fetcher: ReturnType<typeof vi.fn>;
beforeEach(() => {
  vi.resetAllMocks();
  status = { hasPassword: true, twoFactorEnabled: false, privileged: false, requiresTwoFactor: false, requiresMfaVerification: false, mfaVerified: false, passwordResetRequired: false };
  fetcher = vi.fn(async (input: string, init?: RequestInit) => {
    if (input === '/api/account/security') return Response.json(status);
    if (input === '/api/account/sessions') return Response.json({ sessions: [{ id: 'other', userAgent: 'Other device', isCurrent: false }] });
    if (input === '/api/account/delete' && init?.method === 'POST') return Response.json({ ok: true, scheduledDeletionAt: '2027-01-01T00:00:00Z' });
    return new Response(null, { status: 403 });
  });
  vi.stubGlobal('fetch', fetcher);
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

function openSecurity() {
  render(<HelmetProvider><MemoryRouter initialEntries={['/account/security']}><SecurityPage /></MemoryRouter></HelmetProvider>);
}

describe('account security changes', () => {
  it('keeps a device visible and reports failure when its session cannot be revoked', async () => {
    const user = userEvent.setup();
    openSecurity();
    await user.click(await screen.findByRole('button', { name: 'Revoke' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('That device could not be signed out');
    expect(screen.getByText('Other device')).toBeInTheDocument();
    expect(screen.queryByText('That device was signed out.')).not.toBeInTheDocument();
  });

  it('requires verified-email recovery for a compromised password and hides the ordinary change form', async () => {
    status.passwordResetRequired = true;
    openSecurity();
    expect(await screen.findByRole('link', { name: 'Reset password by email' })).toHaveAttribute('href', '/forgot-password');
    expect(screen.getByRole('button', { name: /Change Password/ })).toBeDisabled();
    expect(screen.queryByLabelText('Current password')).not.toBeInTheDocument();
  });

  it('preserves a pasted password and gives a length error instead of silently shortening it', async () => {
    const user = userEvent.setup();
    openSecurity();
    await screen.findByText('Other device');
    await user.click(screen.getByRole('button', { name: /Change Password/ }));
    const password = 'long private passphrase '.repeat(6);
    const next = screen.getByLabelText('New password');
    fireEvent.change(screen.getByLabelText('Current password'), { target: { value: 'existing password' } });
    fireEvent.change(next, { target: { value: password } });
    fireEvent.change(screen.getByLabelText('Confirm new password'), { target: { value: password } });
    expect(next).toHaveValue(password);
    expect(next).not.toHaveAttribute('maxlength');
    await user.click(screen.getByRole('button', { name: 'Update Password' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Use no more than 128 characters');
    expect(fetcher.mock.calls.some(([url]) => url === '/api/account/password')).toBe(false);
  });

  it('retains the scheduled deletion when cancellation fails', async () => {
    const user = userEvent.setup();
    openSecurity();
    await user.click(screen.getByRole('button', { name: 'Request account deletion' }));
    await user.type(screen.getByPlaceholderText('Your current password'), 'existing password');
    await user.click(screen.getByRole('button', { name: 'Confirm deletion' }));
    expect(await screen.findByText('Deletion scheduled')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Cancel deletion' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not cancel account deletion');
    expect(screen.getByText('Deletion scheduled')).toBeInTheDocument();
  });
});
