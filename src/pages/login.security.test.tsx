import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HelmetProvider } from '@dr.pogodin/react-helmet';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import LoginPage from './login';
import type { AccountSecurityStatus } from '@/lib/account-security-client';

const auth = vi.hoisted(() => ({
  session: null as { user: { id: string } } | null,
  email: vi.fn(), social: vi.fn(), verifyTotp: vi.fn(), verifyBackupCode: vi.fn(), refetch: vi.fn(),
}));
vi.mock('@/lib/auth/auth-client', () => ({
  authClient: { signIn: { email: auth.email, social: auth.social }, twoFactor: { verifyTotp: auth.verifyTotp, verifyBackupCode: auth.verifyBackupCode } },
  useSession: () => ({ session: auth.session, isPending: false, refetch: auth.refetch }),
}));

let status: AccountSecurityStatus;
let fetcher: ReturnType<typeof vi.fn>;
beforeEach(() => {
  vi.resetAllMocks();
  auth.session = null;
  status = { hasPassword: true, twoFactorEnabled: false, privileged: false, requiresTwoFactor: false, requiresMfaVerification: false, mfaVerified: false, passwordResetRequired: false };
  fetcher = vi.fn(async () => Response.json(status));
  vi.stubGlobal('fetch', fetcher);
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

function CurrentLocation() {
  const location = useLocation();
  return <output aria-label="Current route">{location.pathname}{location.search}</output>;
}
function openLogin(path = '/login?redirect=%2Fcommunity%3Fview%3Dfollowing', onSignedIn?: () => void) {
  render(<HelmetProvider><MemoryRouter initialEntries={[path]}>
    <CurrentLocation />
    <Routes>
      <Route path="/login" element={<LoginPage onSignedIn={onSignedIn} />} />
      <Route path="/account/security" element={<h1>Account security</h1>} />
      <Route path="/community" element={<h1>Your community</h1>} />
      <Route path="/" element={<h1>Home</h1>} />
    </Routes>
  </MemoryRouter></HelmetProvider>);
}

describe('sign-in security completion', () => {
  it('shows only configured social providers and returns their callback through account security', async () => {
    fetcher.mockResolvedValueOnce(Response.json({ google: true, apple: false }));
    auth.social.mockResolvedValue({ data: { url: 'https://accounts.google.com/' } });
    const user = userEvent.setup();
    openLogin();
    await user.click(await screen.findByRole('button', { name: 'Continue with Google' }));
    expect(screen.queryByRole('button', { name: 'Continue with Apple' })).not.toBeInTheDocument();
    expect(auth.social).toHaveBeenCalledWith({ provider: 'google', callbackURL: window.location.origin + '/account/security?redirect=%2Fcommunity%3Fview%3Dfollowing' });
  });

  it('keeps password sign-in available when provider discovery fails', async () => {
    fetcher.mockRejectedValueOnce(new Error('offline'));
    openLogin();
    expect(screen.getByRole('button', { name: 'Sign In' })).toBeEnabled();
    expect(screen.queryByRole('button', { name: /Continue with Google|Continue with Apple/ })).not.toBeInTheDocument();
  });

  it.each(['requiresTwoFactor', 'requiresMfaVerification', 'passwordResetRequired'] as const)(
    'routes a signed-in member with %s to account security before returning', async (flag) => {
      auth.session = { user: { id: 'member' } };
      status = { ...status, [flag]: true };
      const onSignedIn = vi.fn();
      openLogin(undefined, onSignedIn);
      expect(await screen.findByRole('heading', { name: 'Account security' })).toBeInTheDocument();
      expect(screen.getByLabelText('Current route')).toHaveTextContent('/account/security?redirect=%2Fcommunity%3Fview%3Dfollowing');
      expect(onSignedIn).not.toHaveBeenCalled();
    },
  );

  it('holds the return redirect on a failed security read and supports retry', async () => {
    auth.session = { user: { id: 'member' } };
    fetcher.mockResolvedValueOnce(new Response(null, { status: 503 }));
    const user = userEvent.setup();
    openLogin();
    expect(await screen.findByRole('alert')).toHaveTextContent('couldn’t confirm your account security');
    expect(screen.queryByRole('heading', { name: 'Your community' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Retry security check' }));
    expect(await screen.findByRole('heading', { name: 'Your community' })).toBeInTheDocument();
  });

  it('signs in using a backup code, confirms the session and then returns to the requested page', async () => {
    auth.email.mockResolvedValue({ data: { twoFactorRedirect: true } });
    auth.verifyBackupCode.mockResolvedValue({ data: { status: true } });
    auth.refetch.mockImplementation(async () => {
      auth.session = { user: { id: 'member' } };
      status = { ...status, twoFactorEnabled: true, mfaVerified: true };
    });
    const user = userEvent.setup();
    openLogin();
    await user.type(screen.getByLabelText('Email'), 'member@example.test');
    await user.type(screen.getByLabelText('Password'), 'existing password');
    await user.click(screen.getByRole('button', { name: 'Sign In' }));
    await user.click(await screen.findByRole('button', { name: 'Use a backup code instead' }));
    await user.type(screen.getByLabelText('Backup code'), 'private-backup-code');
    await user.click(screen.getByRole('button', { name: 'Verify' }));
    expect(await screen.findByRole('heading', { name: 'Your community' })).toBeInTheDocument();
    expect(auth.verifyBackupCode).toHaveBeenCalledWith({ code: 'private-backup-code' });
    expect(auth.verifyTotp).not.toHaveBeenCalled();
    expect(auth.refetch).toHaveBeenCalledOnce();
    await waitFor(() => expect(fetcher).toHaveBeenCalled());
  });
});
