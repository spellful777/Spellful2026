import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TwoFactorDisable, TwoFactorSetup } from './TwoFactorSettings';

const { enable, verifyTotp, disable, localQr } = vi.hoisted(() => ({
  enable: vi.fn(), verifyTotp: vi.fn(), disable: vi.fn(), localQr: vi.fn(),
}));
vi.mock('@/lib/auth/auth-client', () => ({ authClient: { twoFactor: { enable, verifyTotp, disable } } }));
vi.mock('qrcode', () => ({ default: { toDataURL: localQr } }));

const otpUri = 'otpauth://totp/Spellful:fixture?secret=JBSWY3DPEHPK3PXP&issuer=Spellful';
const backupCodes = ['fixture-code-1', 'fixture-code-2'];

beforeEach(() => {
  vi.resetAllMocks();
  enable.mockResolvedValue({ data: { method: 'totp', totpURI: otpUri, backupCodes }, error: null });
  localQr.mockResolvedValue('data:image/png;base64,local-rendered-qr');
  verifyTotp.mockResolvedValue({ data: { token: 'fixture-session', user: { id: 'fixture' } }, error: null });
  disable.mockResolvedValue({ data: { status: true }, error: null });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

async function beginSetup() {
  fireEvent.change(screen.getByLabelText('Current password'), { target: { value: 'fixture-password' } });
  fireEvent.click(screen.getByRole('button', { name: 'Set up authenticator' }));
  await screen.findByLabelText('Authenticator code');
  await waitFor(() => expect(screen.getByRole('button', { name: 'Enable 2FA' })).toBeInTheDocument());
}

describe('authenticator enrollment', () => {
  it('requires a password, renders the QR locally and enables only after a valid code', async () => {
    const enabled = vi.fn();
    const close = vi.fn();
    const network = vi.fn();
    vi.stubGlobal('fetch', network);
    render(<TwoFactorSetup onClose={close} onEnabled={enabled} />);
    expect(screen.getByRole('button', { name: 'Set up authenticator' })).toBeDisabled();
    await beginSetup();
    expect(enable).toHaveBeenCalledWith({ password: 'fixture-password', method: 'totp' });
    expect(localQr).toHaveBeenCalledWith(otpUri, expect.objectContaining({ width: 240 }));
    expect(screen.getByAltText('Authenticator setup QR code')).toHaveAttribute('src', 'data:image/png;base64,local-rendered-qr');
    expect(network).not.toHaveBeenCalled();
    expect(enabled).not.toHaveBeenCalled();
    expect(screen.queryByText(backupCodes[0])).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Authenticator code'), { target: { value: '123456' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enable 2FA' }));
    await screen.findByText('Two-factor authentication enabled.');
    expect(verifyTotp).toHaveBeenCalledWith({ code: '123456' });
    expect(enabled).toHaveBeenCalledTimes(1);
    expect(screen.queryByAltText('Authenticator setup QR code')).not.toBeInTheDocument();
    expect(screen.getByText(backupCodes[0])).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Done' })).toBeDisabled();
    fireEvent.click(screen.getByLabelText('I saved my backup codes'));
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('keeps enrollment inactive after a rejected password', async () => {
    enable.mockResolvedValue({ data: null, error: { message: 'Invalid password' } });
    const enabled = vi.fn();
    render(<TwoFactorSetup onClose={vi.fn()} onEnabled={enabled} />);
    fireEvent.change(screen.getByLabelText('Current password'), { target: { value: 'wrong-password' } });
    fireEvent.click(screen.getByRole('button', { name: 'Set up authenticator' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid password');
    expect(localQr).not.toHaveBeenCalled();
    expect(verifyTotp).not.toHaveBeenCalled();
    expect(enabled).not.toHaveBeenCalled();
  });

  it('keeps the setup screen and error visible when verification fails', async () => {
    verifyTotp.mockResolvedValue({ data: null, error: { message: 'Invalid code' } });
    const enabled = vi.fn();
    render(<TwoFactorSetup onClose={vi.fn()} onEnabled={enabled} />);
    await beginSetup();
    fireEvent.change(screen.getByLabelText('Authenticator code'), { target: { value: '000000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enable 2FA' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid code');
    expect(enabled).not.toHaveBeenCalled();
    expect(screen.queryByText(backupCodes[0])).not.toBeInTheDocument();
    expect(screen.getByAltText('Authenticator setup QR code')).toBeInTheDocument();
  });

  it('provides a manual setup key when local image rendering fails', async () => {
    localQr.mockRejectedValue(new Error('Canvas unavailable'));
    render(<TwoFactorSetup onClose={vi.fn()} onEnabled={vi.fn()} />);
    await beginSetup();
    expect(await screen.findByRole('alert')).toHaveTextContent('Enter the setup key');
    expect(screen.getByText('JBSWY3DPEHPK3PXP')).toBeInTheDocument();
    expect(screen.queryByAltText('Authenticator setup QR code')).not.toBeInTheDocument();
  });

  it.each([{ status: false }, {}])('does not mark malformed verification data as enabled: %j', async data => {
    verifyTotp.mockResolvedValue({ data, error: null });
    const enabled = vi.fn();
    render(<TwoFactorSetup onClose={vi.fn()} onEnabled={enabled} />);
    await beginSetup();
    fireEvent.change(screen.getByLabelText('Authenticator code'), { target: { value: '123456' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enable 2FA' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid code');
    expect(enabled).not.toHaveBeenCalled();
    expect(screen.queryByText(backupCodes[0])).not.toBeInTheDocument();
  });
});

describe('disabling two-factor authentication', () => {
  it('does not report disabled or close after a rejected password', async () => {
    disable.mockResolvedValue({ data: null, error: { message: 'Invalid password' } });
    const disabled = vi.fn();
    const close = vi.fn();
    render(<TwoFactorDisable onClose={close} onDisabled={disabled} />);
    expect(screen.getByRole('button', { name: 'Disable 2FA' })).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Current password'), { target: { value: 'wrong-password' } });
    fireEvent.click(screen.getByRole('button', { name: 'Disable 2FA' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid password');
    expect(disable).toHaveBeenCalledWith({ password: 'wrong-password' });
    expect(disabled).not.toHaveBeenCalled();
    expect(close).not.toHaveBeenCalled();
  });

  it('updates the account only after the server confirms disabling', async () => {
    const disabled = vi.fn();
    const close = vi.fn();
    render(<TwoFactorDisable onClose={close} onDisabled={disabled} />);
    fireEvent.change(screen.getByLabelText('Current password'), { target: { value: 'fixture-password' } });
    fireEvent.click(screen.getByRole('button', { name: 'Disable 2FA' }));
    await waitFor(() => expect(disabled).toHaveBeenCalledTimes(1));
    expect(disable).toHaveBeenCalledWith({ password: 'fixture-password' });
    expect(close).toHaveBeenCalledTimes(1);
  });
});
