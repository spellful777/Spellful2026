import { useCallback, useEffect, useId, useState, type FormEvent } from 'react';
import QRCode from 'qrcode';
import { CheckCircle2, Copy, Download, ShieldCheck, ShieldOff } from 'lucide-react';
import { authClient } from '@/lib/auth/auth-client';
import { getAccountSecurity, type AccountSecurityStatus } from '@/lib/account-security-client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

type Action = 'idle' | 'enable' | 'enroll' | 'backup' | 'disable' | 'regenerate' | 'verify';

export default function AccountTwoFactorSettings({ onChanged, onReady, onStatusChange, refreshKey }: {
  onChanged?: () => unknown | Promise<unknown>;
  onReady?: () => void;
  onStatusChange?: (status: AccountSecurityStatus) => void;
  refreshKey?: number;
}) {
  const id = useId();
  const [status, setStatus] = useState<AccountSecurityStatus | null>(null);
  const [checking, setChecking] = useState(true);
  const [action, setAction] = useState<Action>('idle');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [useBackupCode, setUseBackupCode] = useState(false);
  const [qrImage, setQrImage] = useState('');
  const [setupKey, setSetupKey] = useState('');
  const [backupCodes, setBackupCodes] = useState<string[]>([]);
  const [savedCodes, setSavedCodes] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const refreshStatus = useCallback(async (signal?: AbortSignal) => {
    const next = await getAccountSecurity(signal);
    setStatus(next);
    onStatusChange?.(next);
    return next;
  }, [onStatusChange]);

  useEffect(() => {
    const controller = new AbortController();
    refreshStatus(controller.signal)
      .catch(err => { if (!controller.signal.aborted) setError(err.message); })
      .finally(() => { if (!controller.signal.aborted) setChecking(false); });
    return () => controller.abort();
  }, [refreshStatus, refreshKey]);

  async function retryStatus() {
    setChecking(true);
    setError('');
    try { await refreshStatus(); }
    catch (err) { setError(err instanceof Error ? err.message : 'Could not check security settings.'); }
    finally { setChecking(false); }
  }

  function choose(next: Action) {
    setPassword('');
    setCode('');
    setUseBackupCode(false);
    setError('');
    setNotice('');
    setAction(next);
  }

  function closeSetup() {
    choose('idle');
    setQrImage('');
    setSetupKey('');
    setBackupCodes([]);
    setSavedCodes(false);
  }

  async function submitPassword(event: FormEvent) {
    event.preventDefault();
    if (!status || busy) return;
    if (status.passwordResetRequired) { setError('Reset your password by email before changing your security settings.'); return; }
    if (status.hasPassword && !password) { setError('Enter your current password.'); return; }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      if (action === 'enable') {
        const result = await authClient.twoFactor.enable({ password, method: 'totp', issuer: 'Spellful' });
        if (result.error) throw new Error(result.error.message ?? 'Could not start authenticator setup.');
        const data = result.data;
        if (!data || !('totpURI' in data) || !data.totpURI || !('backupCodes' in data) || !data.backupCodes?.length) {
          throw new Error('Could not start authenticator setup. Please try again.');
        }
        const uri = new URL(data.totpURI);
        if (uri.protocol !== 'otpauth:' || !uri.searchParams.get('secret')) {
          throw new Error('Could not read the authenticator setup key. Please try again.');
        }
        // The secret stays in this browser and the auth service. Never use an external QR service.
        setSetupKey(uri.searchParams.get('secret')!);
        setBackupCodes(data.backupCodes);
        setSavedCodes(false);
        setQrImage(await QRCode.toDataURL(data.totpURI, { width: 224, margin: 2, errorCorrectionLevel: 'M' }));
        setPassword('');
        setAction('enroll');
      } else if (action === 'disable') {
        if (status.privileged) throw new Error('Two-factor authentication is required for staff accounts.');
        const result = await authClient.twoFactor.disable({ password });
        if (result.error) throw new Error(result.error.message ?? 'Could not disable two-factor authentication.');
        const next = await refreshStatus();
        if (next.twoFactorEnabled) throw new Error('Two-factor authentication is still enabled. Please try again.');
        closeSetup();
        setNotice('Two-factor authentication disabled. You can enable it again here at any time.');
        await onChanged?.();
      } else if (action === 'regenerate') {
        const result = await authClient.twoFactor.generateBackupCodes({ password });
        if (result.error) throw new Error(result.error.message ?? 'Could not generate new backup codes.');
        if (!result.data?.backupCodes?.length) throw new Error('No backup codes were returned. Please try again.');
        setBackupCodes(result.data.backupCodes);
        setSavedCodes(false);
        setPassword('');
        setAction('backup');
        setNotice('New backup codes are ready. Your previous backup codes no longer work.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    } finally { setBusy(false); }
  }

  async function verify(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const value = code.trim();
    if (useBackupCode ? !value : !/^\d{6}$/.test(value)) {
      setError(useBackupCode ? 'Enter one of your saved backup codes.' : 'Enter the 6-digit code from your authenticator app.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const result = useBackupCode
        ? await authClient.twoFactor.verifyBackupCode({ code: value })
        : await authClient.twoFactor.verifyTotp({ code: value });
      if (result.error) throw new Error(result.error.message ?? 'That code was not accepted. Please try again.');
      const next = await refreshStatus();
      if (!next.twoFactorEnabled || next.requiresMfaVerification) {
        throw new Error('We couldn’t confirm verification. Please try a fresh authenticator code.');
      }
      setCode('');
      setQrImage('');
      setSetupKey('');
      if (action === 'enroll') {
        setAction('backup');
        setNotice('Two-factor authentication is enabled. Save your backup codes before you continue.');
      } else {
        setAction('idle');
        setNotice('Your identity is verified for this session.');
      }
      await onChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not verify that code. Please try again.');
    } finally { setBusy(false); }
  }

  async function copyCodes() {
    try {
      await navigator.clipboard.writeText(backupCodes.join('\n'));
      setNotice('Backup codes copied. Save them in a private place, such as your password manager.');
    } catch { setError('Copy was unavailable. Download the codes or save them manually.'); }
  }

  async function signInAgain() {
    setBusy(true);
    try {
      const result = await authClient.signOut();
      if (result.error) throw new Error('Could not sign out. Please try again.');
      window.location.assign('/login?redirect=%2Faccount%2Fsecurity');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not sign out. Please try again.');
      setBusy(false);
    }
  }

  function downloadCodes() {
    const text = 'Spellful backup codes\nKeep these private. Each code works once.\n\n' + backupCodes.join('\n') + '\n';
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'spellful-backup-codes.txt';
    link.click();
    URL.revokeObjectURL(url);
  }

  const needsVerification = status?.requiresMfaVerification && action === 'idle';
  const verifying = action === 'verify' || needsVerification;
  const needsPassword = ['enable', 'disable', 'regenerate'].includes(action);
  const needsSignIn = /sign in again|session.*not.*fresh/i.test(error);

  return (
    <section aria-labelledby={`${id}-title`} className="rounded-2xl border border-border bg-card p-5 sm:p-6 space-y-4">
      <div className="flex items-start gap-3">
        {status?.twoFactorEnabled ? <ShieldCheck aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-primary" /> : <ShieldOff aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" />}
        <div>
          <h2 id={`${id}-title`} className="font-serif text-lg text-foreground">Two-factor authentication</h2>
          <p className="mt-1 text-sm text-muted-foreground" role="status">
            {checking ? 'Checking your security settings…' : status
              ? status.twoFactorEnabled ? 'Enabled — an authenticator adds another layer of protection.' : 'Protect your account with an authenticator app.'
              : 'Security status unavailable.'}
          </p>
        </div>
      </div>

      {error && <p role="alert" className="text-sm text-destructive">{needsSignIn ? 'Please sign in again before changing your security settings.' : error}</p>}
      {needsSignIn && <Button variant="outline" onClick={() => void signInAgain()} disabled={busy} className="min-h-11">Sign in again</Button>}
      {notice && <p role="status" className="text-sm text-foreground">{notice}</p>}
      {!checking && !status && <Button variant="outline" onClick={() => void retryStatus()} className="min-h-11">Retry security check</Button>}

      {status && !checking && <>
        {status.privileged && <p className="text-sm text-muted-foreground">Two-factor authentication is required before using staff tools. Keep your backup codes somewhere private so you can recover access.</p>}
        {status.passwordResetRequired && <p className="text-sm text-muted-foreground">Reset your password by email before changing your authenticator or backup codes.</p>}

        {action === 'idle' && !needsVerification && !status.passwordResetRequired && <div className="flex flex-wrap gap-2">
          {!status.twoFactorEnabled ? <Button onClick={() => choose('enable')} className="min-h-11">Set up authenticator</Button> : <>
            <Button variant="outline" onClick={() => choose('regenerate')} className="min-h-11">New backup codes</Button>
            {!status.privileged && <Button variant="outline" onClick={() => choose('disable')} className="min-h-11">Disable two-factor authentication</Button>}
          </>}
          {onReady && !status.requiresTwoFactor && !status.requiresMfaVerification && !status.passwordResetRequired && <Button onClick={onReady} className="min-h-11">Continue</Button>}
        </div>}

        {needsPassword && <form onSubmit={submitPassword} className="space-y-4 border-t border-border pt-4">
          <p className="text-sm text-muted-foreground">{action === 'enable'
            ? 'Use an authenticator app to generate sign-in codes. Setup is complete only after you verify a code.'
            : action === 'disable' ? 'Confirm this change. Future password sign-ins will no longer require an authenticator code.'
            : 'Creating new backup codes immediately replaces your previous codes.'}</p>
          {status.hasPassword ? <div className="space-y-2">
            <Label htmlFor={`${id}-password`}>Current password</Label>
            <Input id={`${id}-password`} type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} required className="text-base" />
          </div> : <p className="text-sm text-muted-foreground">Your recent social sign-in confirms your identity. If it has expired, sign in again before continuing.</p>}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={busy} className="min-h-11">{busy ? 'Please wait…' : action === 'enable' ? 'Start authenticator setup' : action === 'disable' ? 'Confirm disable' : 'Generate new backup codes'}</Button>
            <Button type="button" variant="outline" onClick={closeSetup} disabled={busy} className="min-h-11">Cancel</Button>
          </div>
        </form>}

        {(action === 'enroll' || verifying) && <form onSubmit={verify} className="space-y-4 border-t border-border pt-4">
          {action === 'enroll' ? <>
            <p className="text-sm text-muted-foreground">Scan this code with your authenticator app, then enter its 6-digit code below.</p>
            <div className="mx-auto w-fit rounded-xl bg-white p-2">
              <img src={qrImage} alt="Scan this QR code in your authenticator app" width={224} height={224} className="h-56 w-56 max-w-full" />
            </div>
            <details className="text-sm">
              <summary className="min-h-11 cursor-pointer py-3 text-primary">Can’t scan? Enter a setup key</summary>
              <p className="text-muted-foreground">Choose a time-based code and enter this key in your authenticator:</p>
              <code className="mt-2 block select-all break-all rounded-lg bg-muted p-3 text-foreground">{setupKey}</code>
            </details>
          </> : <p className="text-sm text-muted-foreground">Verify your identity with your authenticator or a saved backup code to continue.</p>}
          <div className="space-y-2">
            <Label htmlFor={`${id}-code`}>{useBackupCode ? 'Backup code' : 'Authenticator code'}</Label>
            <Input id={`${id}-code`} type="text" value={code} onChange={e => setCode(e.target.value)} autoComplete="one-time-code" inputMode={useBackupCode ? 'text' : 'numeric'} pattern={useBackupCode ? undefined : '[0-9]{6}'} maxLength={useBackupCode ? 128 : 6} required spellCheck={false} autoCapitalize="none" className="text-base font-mono" />
          </div>
          {action !== 'enroll' && <button type="button" onClick={() => { setUseBackupCode(v => !v); setCode(''); setError(''); }} className="min-h-11 text-sm text-primary underline underline-offset-4">{useBackupCode ? 'Use an authenticator code' : 'Use a backup code instead'}</button>}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={busy} className="min-h-11">{busy ? 'Verifying…' : action === 'enroll' ? 'Verify and enable' : 'Verify identity'}</Button>
            {action === 'enroll' && <Button type="button" variant="outline" disabled={busy} onClick={closeSetup} className="min-h-11">Cancel setup</Button>}
          </div>
        </form>}

        {action === 'backup' && <div className="space-y-4 border-t border-border pt-4">
          <div className="flex items-center gap-2 text-primary"><CheckCircle2 className="h-5 w-5" aria-hidden="true" /><h3 className="font-medium">Save your backup codes</h3></div>
          <p className="text-sm text-muted-foreground">Use a backup code if you lose access to your authenticator. Each code works once. Store them privately; they will disappear when you leave this screen.</p>
          <div className="grid grid-cols-1 gap-2 rounded-xl bg-muted p-3 min-[360px]:grid-cols-2" aria-label="Your backup codes">
            {backupCodes.map(value => <code key={value} className="select-all break-all py-1 text-center text-sm text-foreground">{value}</code>)}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => void copyCodes()} className="min-h-11"><Copy className="mr-2 h-4 w-4" aria-hidden="true" />Copy codes</Button>
            <Button variant="outline" onClick={downloadCodes} className="min-h-11"><Download className="mr-2 h-4 w-4" aria-hidden="true" />Download codes</Button>
          </div>
          <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm"><input type="checkbox" checked={savedCodes} onChange={e => setSavedCodes(e.target.checked)} className="h-5 w-5 accent-primary" />I saved my backup codes somewhere private.</label>
          <Button disabled={!savedCodes} onClick={() => { closeSetup(); if (onReady && status.twoFactorEnabled && !status.requiresMfaVerification && !status.passwordResetRequired) onReady(); }} className="min-h-11">Done</Button>
        </div>}
      </>}
    </section>
  );
}
