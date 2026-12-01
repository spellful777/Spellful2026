import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AccountSecurityGate from './AccountSecurityGate';
import type { AccountSecurityStatus } from '@/lib/account-security-client';

const auth = vi.hoisted(() => ({ session: { user: { id: 'member' } } }));
vi.mock('@/lib/auth/auth-client', () => ({ useSession: () => ({ session: auth.session, isPending: false }) }));

let status: AccountSecurityStatus;
let fetcher: ReturnType<typeof vi.fn>;
beforeEach(() => {
  status = { hasPassword: true, twoFactorEnabled: false, privileged: false, requiresTwoFactor: false, requiresMfaVerification: false, mfaVerified: false, passwordResetRequired: false };
  fetcher = vi.fn(async () => Response.json(status));
  vi.stubGlobal('fetch', fetcher);
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

function VerifyScreen() {
  const navigate = useNavigate();
  return <><h1>Account security</h1><button onClick={() => { status.requiresMfaVerification = false; status.mfaVerified = true; navigate('/messages'); }}>Finish verification</button></>;
}
function openPage(path: string) {
  render(<MemoryRouter initialEntries={[path]}><AccountSecurityGate><Routes>
    <Route path="/" element={<h1>Public reading</h1>} />
    <Route path="/messages" element={<h1>Private messages</h1>} />
    <Route path="/admin" element={<h1>Staff tools</h1>} />
    <Route path="/account/security" element={<VerifyScreen />} />
    <Route path="/forgot-password" element={<h1>Email recovery</h1>} />
  </Routes></AccountSecurityGate></MemoryRouter>);
}

describe('account security gate', () => {
  it('holds private content until verification and returns without a redirect loop', async () => {
    status.twoFactorEnabled = true;
    status.requiresMfaVerification = true;
    const user = userEvent.setup();
    openPage('/messages');
    expect(screen.queryByRole('heading', { name: 'Private messages' })).not.toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Account security' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Finish verification' }));
    expect(await screen.findByRole('heading', { name: 'Private messages' })).toBeInTheDocument();
  });

  it('keeps public browsing available with a visible security action', async () => {
    status.passwordResetRequired = true;
    openPage('/');
    expect(screen.getByRole('heading', { name: 'Public reading' })).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'Open account security' })).toHaveAttribute('href', '/account/security?redirect=%2F');
  });

  it.each(['/account/security', '/forgot-password'])('keeps recovery route %s accessible', async path => {
    status.passwordResetRequired = true;
    status.requiresMfaVerification = true;
    openPage(path);
    expect(await screen.findByRole('heading')).toBeInTheDocument();
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('directs staff to enrollment before rendering staff tools', async () => {
    status.privileged = true;
    status.requiresTwoFactor = true;
    openPage('/admin');
    expect(await screen.findByRole('heading', { name: 'Account security' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Staff tools' })).not.toBeInTheDocument();
  });

  it('blocks private content on a failed security check and supports retry', async () => {
    fetcher.mockResolvedValueOnce(new Response(null, { status: 503 }));
    const user = userEvent.setup();
    openPage('/messages');
    expect(await screen.findByRole('alert')).toHaveTextContent('couldn’t check your account security');
    expect(screen.queryByRole('heading', { name: 'Private messages' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Retry security check' }));
    expect(await screen.findByRole('heading', { name: 'Private messages' })).toBeInTheDocument();
  });
});
