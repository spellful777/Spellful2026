import { useState, type FormEvent } from 'react';
import QRCode from 'qrcode';
import { authClient } from '@/lib/auth/auth-client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';

type SetupProps = { onClose: () => void; onEnabled: () => void };

/** The authenticator secret stays in component memory and is rendered locally. */
export function TwoFactorSetup({ onClose, onEnabled }: SetupProps) {
  const [step, setStep] = useState<'password' | 'verify' | 'done'>('password');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [qrImage, setQrImage] = useState('');
  const [setupKey, setSetupKey] = useState('');
  const [backupCodes, setBackupCodes] = useState<string[]>([]);
  const [savedCodes, setSavedCodes] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function begin(event: FormEvent) {
    event.preventDefault();
    if (!password || loading) return;
    setError('');
    setLoading(true);
    try {
      const result = await authClient.twoFactor.enable({ password, method: 'totp' });
      if (result.error || !result.data || !('totpURI' in result.data)) {
        setError(result.error?.message ?? 'Could not begin authenticator setup. Please try again.');
        return;
      }
      const uri = new URL(result.data.totpURI);
      const secret = uri.searchParams.get('secret');
      if (uri.protocol !== 'otpauth:' || uri.hostname !== 'totp' || !secret || !result.data.backupCodes?.length) {
        setError('Authenticator setup was incomplete. Please try again.');
        return;
      }
      setSetupKey(secret);
      setBackupCodes(result.data.backupCodes);
      setPassword('');
      setStep('verify');
      try {
        setQrImage(await QRCode.toDataURL(result.data.totpURI, { width: 240, margin: 2, errorCorrectionLevel: 'M' }));
      } catch {
        // The setup key supports enrollment if this browser cannot use canvas.
        setError('The QR image could not be displayed. Enter the setup key in your authenticator app instead.');
      }
    } catch {
      setError('Could not begin authenticator setup. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  async function verify(event: FormEvent) {
    event.preventDefault();
    if (!/^\d{6}$/.test(code) || loading) return;
    setLoading(true);
    setError('');
    try {
      const result = await authClient.twoFactor.verifyTotp({ code });
      // BetterAuth's installed runtime returns a token/user pair after TOTP
      // verification (its OpenAPI example still describes a status boolean).
      const data = result.data;
      if (result.error || !data || typeof data.token !== 'string' || !data.token || !data.user?.id || ('status' in data && data.status !== true)) {
        setError(result.error?.message ?? 'Invalid code. Please try again.');
        return;
      }
      setCode('');
      setSetupKey('');
      setQrImage('');
      setStep('done');
      onEnabled();
    } catch {
      setError('Could not verify your code. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  function close() {
    if (loading || (step === 'done' && !savedCodes)) return;
    setPassword('');
    setCode('');
    setSetupKey('');
    setQrImage('');
    setBackupCodes([]);
    onClose();
  }

  return (
    <Dialog open onOpenChange={open => { if (!open) close(); }}>
      <DialogContent className="max-h-[90dvh] max-w-md overflow-y-auto rounded-2xl bg-card">
        <DialogHeader>
          <DialogTitle className="font-serif text-xl">Two-factor authentication</DialogTitle>
          <DialogDescription>
            {step === 'done' ? 'Your authenticator is connected. Save your recovery codes before closing.' : 'Protect your account with a code from your authenticator app.'}
          </DialogDescription>
        </DialogHeader>
        {step === 'password' && (
          <form onSubmit={begin} className="space-y-4">
            <p className="text-sm text-muted-foreground">Confirm your current password to begin setup.</p>
            <div className="space-y-2">
              <Label htmlFor="twofa-password">Current password</Label>
              <Input id="twofa-password" type="password" autoComplete="current-password" value={password}
                onChange={event => setPassword(event.target.value)} required disabled={loading} />
            </div>
            <Button type="submit" className="w-full" disabled={loading || !password}>
              {loading ? 'Preparing…' : 'Set up authenticator'}
            </Button>
          </form>
        )}
        {step === 'verify' && (
          <form onSubmit={verify} className="space-y-4">
            <p className="text-sm text-muted-foreground">Scan this QR code with your authenticator app, then enter its 6-digit code.</p>
            {qrImage && <div className="mx-auto w-fit rounded-xl bg-white p-3"><img src={qrImage} width={240} height={240} alt="Authenticator setup QR code" /></div>}
            <details open={!qrImage} className="rounded-xl bg-muted p-3 text-sm">
              <summary className="cursor-pointer">Enter a setup key instead</summary>
              <p className="mt-2 text-muted-foreground">Choose a time-based account in your authenticator app. Keep this key private.</p>
              <code className="mt-2 block break-all select-all">{setupKey}</code>
            </details>
            <div className="space-y-2">
              <Label htmlFor="twofa-code">Authenticator code</Label>
              <Input id="twofa-code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6}
                value={code} onChange={event => setCode(event.target.value.replace(/\D/g, ''))} required disabled={loading} />
            </div>
            <Button type="submit" className="w-full" disabled={loading || !/^\d{6}$/.test(code)}>
              {loading ? 'Verifying…' : 'Enable 2FA'}
            </Button>
          </form>
        )}
        {step === 'done' && (
          <div className="space-y-4">
            <p role="status" className="text-sm text-success">Two-factor authentication enabled.</p>
            <p className="text-sm text-muted-foreground">Store these backup codes somewhere private, such as your password manager. Each code can be used once if you lose access to your authenticator.</p>
            <div className="grid grid-cols-2 gap-2 rounded-xl bg-muted p-3" aria-label="Backup codes">
              {backupCodes.map(backupCode => <code key={backupCode} className="break-all text-center text-xs select-all">{backupCode}</code>)}
            </div>
            <label className="flex min-h-11 items-center gap-3 text-sm">
              <input type="checkbox" checked={savedCodes} onChange={event => setSavedCodes(event.target.checked)} />
              I saved my backup codes
            </label>
            <Button type="button" className="w-full" disabled={!savedCodes} onClick={close}>Done</Button>
          </div>
        )}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      </DialogContent>
    </Dialog>
  );
}

export function TwoFactorDisable({ onClose, onDisabled }: { onClose: () => void; onDisabled: () => void }) {
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function disable(event: FormEvent) {
    event.preventDefault();
    if (!password || loading) return;
    setLoading(true);
    setError('');
    try {
      const result = await authClient.twoFactor.disable({ password });
      if (result.error || !result.data?.status) {
        setError(result.error?.message ?? 'Two-factor authentication could not be disabled. Please try again.');
        return;
      }
      setPassword('');
      onDisabled();
      onClose();
    } catch {
      setError('Two-factor authentication could not be disabled. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <Dialog open onOpenChange={open => { if (!open && !loading) { setPassword(''); onClose(); } }}>
      <DialogContent className="max-w-md rounded-2xl bg-card">
        <DialogHeader>
          <DialogTitle className="font-serif text-xl">Disable two-factor authentication</DialogTitle>
          <DialogDescription>Confirm your current password to remove the authenticator requirement from your account.</DialogDescription>
        </DialogHeader>
        <form onSubmit={disable} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="disable-twofa-password">Current password</Label>
            <Input id="disable-twofa-password" type="password" autoComplete="current-password" value={password}
              onChange={event => setPassword(event.target.value)} required disabled={loading} />
          </div>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <Button type="submit" variant="destructive" className="w-full" disabled={loading || !password}>
            {loading ? 'Disabling…' : 'Disable 2FA'}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
