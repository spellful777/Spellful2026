import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AccountTwoFactorSettings from './AccountTwoFactorSettings';
import type { AccountSecurityStatus } from '@/lib/account-security-client';

const mocks = vi.hoisted(() => ({ enable: vi.fn(), disable: vi.fn(), verifyTotp: vi.fn(), verifyBackupCode: vi.fn(), generateBackupCodes: vi.fn(), qr: vi.fn(), signOut: vi.fn() }));
vi.mock('@/lib/auth/auth-client', () => ({ authClient: { twoFactor: { enable: mocks.enable, disable: mocks.disable, verifyTotp: mocks.verifyTotp, verifyBackupCode: mocks.verifyBackupCode, generateBackupCodes: mocks.generateBackupCodes }, signOut: mocks.signOut } }));
vi.mock('qrcode', () => ({ default: { toDataURL: mocks.qr } }));

let status: AccountSecurityStatus;
let fetcher: ReturnType<typeof vi.fn>;
const uri = 'otpauth://totp/Spellful:member?secret=TESTSETUPSECRET&issuer=Spellful';
beforeEach(() => {
  vi.resetAllMocks();
  status = { hasPassword: true, twoFactorEnabled: false, privileged: false, requiresTwoFactor: false, requiresMfaVerification: false, mfaVerified: false, passwordResetRequired: false };
  fetcher = vi.fn(async () => Response.json(status));
  vi.stubGlobal('fetch', fetcher);
  mocks.qr.mockResolvedValue('data:image/png;base64,local-qr');
  mocks.enable.mockResolvedValue({ data: { method: 'totp', totpURI: uri, backupCodes: ['backup-one', 'backup-two'] } });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('authenticator settings', () => {
  it('confirms a password, creates a local QR and requires a valid code before showing saved backup codes', async () => {
    mocks.verifyTotp.mockResolvedValueOnce({ error: { message: 'Invalid code.' } }).mockImplementationOnce(async () => {
      status.twoFactorEnabled = true;
      status.mfaVerified = true;
      return { data: { status: true } };
    });
    const onReady = vi.fn();
    const user = userEvent.setup();
    render(<AccountTwoFactorSettings onReady={onReady} />);
    await user.click(await screen.findByRole('button', { name: 'Set up authenticator' }));
    await user.type(screen.getByLabelText('Current password'), 'private current password');
    await user.click(screen.getByRole('button', { name: 'Start authenticator setup' }));
    const qr = await screen.findByRole('img');
    expect(qr).toHaveAttribute('src', 'data:image/png;base64,local-qr');
    expect(mocks.qr).toHaveBeenCalledWith(uri, expect.any(Object));
    expect(mocks.enable).toHaveBeenCalledWith({ password: 'private current password', method: 'totp', issuer: 'Spellful' });
    expect(screen.queryByText('backup-one')).not.toBeInTheDocument();
    await user.type(screen.getByLabelText('Authenticator code'), '111111');
    await user.click(screen.getByRole('button', { name: 'Verify and enable' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid code');
    expect(screen.queryByText('backup-one')).not.toBeInTheDocument();
    await user.clear(screen.getByLabelText('Authenticator code'));
    await user.type(screen.getByLabelText('Authenticator code'), '222222');
    await user.click(screen.getByRole('button', { name: 'Verify and enable' }));
    expect(await screen.findByText('backup-one')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Done' })).toBeDisabled();
    await user.click(screen.getByRole('checkbox', { name: 'I saved my backup codes somewhere private.' }));
    await user.click(screen.getByRole('button', { name: 'Done' }));
    expect(onReady).toHaveBeenCalledOnce();
    expect(screen.queryByText('backup-one')).not.toBeInTheDocument();
  });

  it('keeps MFA enabled when the real disable request fails', async () => {
    status.twoFactorEnabled = true;
    status.mfaVerified = true;
    mocks.disable.mockResolvedValue({ error: { message: 'Incorrect password.' } });
    const onChanged = vi.fn();
    const user = userEvent.setup();
    render(<AccountTwoFactorSettings onChanged={onChanged} />);
    await user.click(await screen.findByRole('button', { name: 'Disable two-factor authentication' }));
    await user.type(screen.getByLabelText('Current password'), 'wrong password');
    await user.click(screen.getByRole('button', { name: 'Confirm disable' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Incorrect password');
    expect(screen.getByText(/Enabled — an authenticator/)).toBeInTheDocument();
    expect(onChanged).not.toHaveBeenCalled();
  });

  it('allows staff enrollment and never offers staff a disable action', async () => {
    status.privileged = true;
    status.requiresTwoFactor = true;
    const user = userEvent.setup();
    render(<AccountTwoFactorSettings />);
    await user.click(await screen.findByRole('button', { name: 'Set up authenticator' }));
    expect(screen.getByLabelText('Current password')).toBeInTheDocument();
    cleanup();
    status.twoFactorEnabled = true;
    status.requiresTwoFactor = false;
    status.mfaVerified = true;
    render(<AccountTwoFactorSettings />);
    expect(await screen.findByRole('button', { name: 'New backup codes' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Disable two-factor authentication' })).not.toBeInTheDocument();
  });

  it('verifies an existing session with a backup code before allowing Continue', async () => {
    status.twoFactorEnabled = true;
    status.requiresMfaVerification = true;
    mocks.verifyBackupCode.mockImplementation(async () => {
      status.requiresMfaVerification = false;
      status.mfaVerified = true;
      return { data: { status: true } };
    });
    const onReady = vi.fn();
    const user = userEvent.setup();
    render(<AccountTwoFactorSettings onReady={onReady} />);
    await user.click(await screen.findByRole('button', { name: 'Use a backup code instead' }));
    expect(screen.queryByRole('button', { name: 'Continue' })).not.toBeInTheDocument();
    await user.type(screen.getByLabelText('Backup code'), 'saved-backup');
    await user.click(screen.getByRole('button', { name: 'Verify identity' }));
    await user.click(await screen.findByRole('button', { name: 'Continue' }));
    expect(mocks.verifyBackupCode).toHaveBeenCalledWith({ code: 'saved-backup' });
    expect(onReady).toHaveBeenCalledOnce();
  });

  it('treats incomplete security responses as an error and supports retry', async () => {
    fetcher.mockResolvedValueOnce(Response.json({ twoFactorEnabled: false }));
    const user = userEvent.setup();
    render(<AccountTwoFactorSettings />);
    expect(await screen.findByRole('alert')).toHaveTextContent('couldn’t confirm your account security');
    expect(screen.queryByRole('button', { name: 'Set up authenticator' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Retry security check' }));
    expect(await screen.findByRole('button', { name: 'Set up authenticator' })).toBeInTheDocument();
  });

  it('requires email recovery before changing MFA or continuing with a compromised password', async () => {
    status.passwordResetRequired = true;
    render(<AccountTwoFactorSettings onReady={vi.fn()} />);
    expect(await screen.findByText('Reset your password by email before changing your authenticator or backup codes.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Set up authenticator' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Continue' })).not.toBeInTheDocument();
  });
});
