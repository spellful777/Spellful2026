/**
 * /account/security — Password, sessions, account deletion
 */
import { useState, useEffect } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router';
import { Helmet } from '@dr.pogodin/react-helmet';
import { SessionCheckRetry, useSession } from '@/lib/auth/auth-client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import {
  ChevronLeft, Eye, EyeOff, Monitor, Trash2, AlertTriangle, ChevronDown, ChevronUp,
} from 'lucide-react';
import { account as pg } from 'virtual:content';

interface SessionRow {
  id: string;
  userAgent?: string | null;
  ipAddress?: string | null;
  createdAt?: string | null;
  expiresAt?: string | null;
  isCurrent?: boolean;
}

interface PasswordForm { current: string; next: string; confirm: string; }

export default function SecurityPage() {
  const { data: session, isPending, sessionCheckFailed } = useSession();
  const location = useLocation();
  const dedicated = new URLSearchParams(location.search).get('manage') === 'deletion';
  const navigate = useNavigate();

  // Password
  const [showPasswordForm, setShowPasswordForm] = useState(false);
  const [pwForm, setPwForm] = useState<PasswordForm>({ current: '', next: '', confirm: '' });
  const [showPw, setShowPw] = useState(false);
  const [pwStatus, setPwStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [pwError, setPwError] = useState('');

  // Sessions
  const [sessions, setSessions] = useState<SessionRow[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(true);
  const [revoking, setRevoking] = useState<string | null>(null);

  const [sessionError, setSessionError] = useState('');
  useEffect(() => {
    if (dedicated || !session?.user) return;
    const controller = new AbortController();
    setSessionsLoading(true);
    setSessionError('');
    fetch('/api/account/sessions', { credentials: 'include', signal: controller.signal })
      .then(async r => {
        if (!r.ok) throw Error();
        const data = await r.json();
        if (!Array.isArray(data.sessions)) throw Error();
        if (!controller.signal.aborted) setSessions(data.sessions);
      })
      .catch(() => { if (!controller.signal.aborted) setSessionError('Couldn’t load sessions. Reload to try again.'); })
      .finally(() => { if (!controller.signal.aborted) setSessionsLoading(false); });
    return () => controller.abort();
  }, [dedicated, session?.user.id]);

  async function handlePasswordChange(e: React.FormEvent) {
    e.preventDefault();
    setPwError('');
    if (pwForm.next !== pwForm.confirm) { setPwError('New passwords do not match.'); return; }
    if (pwForm.next.length < 12) { setPwError('Password must be at least 12 characters.'); return; }
    setPwStatus('saving');
    try {
      const res = await fetch('/api/account/password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword: pwForm.current, newPassword: pwForm.next }),
      });
      if (res.ok) {
        setPwStatus('saved');
        setPwForm({ current: '', next: '', confirm: '' });
        setTimeout(() => { setPwStatus('idle'); setShowPasswordForm(false); }, 2000);
      } else {
        const d = await res.json().catch(() => ({})) as { message?: string; error?: string };
        setPwError(d.message ?? d.error ?? 'Failed to update password.');
        setPwStatus('error');
      }
    } catch {
      setPwError('Network error. Please try again.');
      setPwStatus('error');
    }
  }

  async function revokeSession(id: string) {
    setSessionError('');
    setRevoking(id);
    try {
      const result = await fetch(`/api/account/sessions/${encodeURIComponent(id)}`, { method: 'DELETE', credentials: 'include' });
      if (!result.ok || (await result.json()).ok !== true) throw Error();
      setSessions((s) => s.filter((x) => x.id !== id));
    } catch { setSessionError('Couldn’t confirm session removal. Please try again.'); }
    finally { setRevoking(null); }
  }

  if (sessionCheckFailed) return <SessionCheckRetry />;
  if (!isPending && !session?.user) return <Navigate replace to={'/login?redirect=' + encodeURIComponent(location.pathname + location.search)} />;

  if (!session?.user) {
    return <main className="min-h-screen flex items-center justify-center"><p className="text-muted-foreground">Loading…</p></main>;
  }

  return (
    <>
      <Helmet>
        <title>{dedicated ? 'Delete account — Spellful' : 'Security — Spellful'}</title>
        <meta name="description" content="Manage your Spellful account password, active sessions, and account deletion." />
        <meta name="robots" content="noindex" />
      </Helmet>

      <main className="container mx-auto px-4 pt-4 pb-28 max-w-lg">
        {/* Back nav */}
        <button
          onClick={() => navigate('/account')}
          className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors mb-5"
        >
          <ChevronLeft className="w-4 h-4" />
          Account
        </button>

        <h1 className="font-serif text-2xl font-semibold text-foreground mb-6">{dedicated ? 'Delete account' : 'Security'}</h1>

        {!dedicated && <>

        {/* ── Password ──────────────────────────────────────────────────────── */}
        <section className="mb-5">
          <button
            type="button"
            onClick={() => setShowPasswordForm((v) => !v)}
            className="w-full flex items-center justify-between px-4 py-3.5 rounded-2xl border transition-colors hover:border-primary/40"
            style={{ background: 'hsl(var(--card))', borderColor: 'hsl(var(--border))' }}
          >
            <div className="text-left">
              <p className="text-sm font-medium text-foreground">{pg.securityTab.passwordSectionTitle}</p>
              <p className="text-xs text-muted-foreground">Update your account password</p>
            </div>
            {showPasswordForm ? (
              <ChevronUp className="w-4 h-4 text-muted-foreground flex-shrink-0" />
            ) : (
              <ChevronDown className="w-4 h-4 text-muted-foreground flex-shrink-0" />
            )}
          </button>

          {showPasswordForm && (
            <form
              onSubmit={(e) => { void handlePasswordChange(e); }}
              className="mt-2 rounded-2xl border px-4 py-4 space-y-4"
              style={{ background: 'hsl(var(--card))', borderColor: 'hsl(var(--border))' }}
            >
              <div className="space-y-1.5">
                <Label htmlFor="current-pw">{pg.securityTab.currentPasswordLabel}</Label>
                <div className="relative">
                  <Input
                    id="current-pw"
                    type={showPw ? 'text' : 'password'}
                    value={pwForm.current}
                    onChange={(e) => setPwForm((f) => ({ ...f, current: e.target.value }))}
                    className="bg-muted border-border pr-10"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  >
                    {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="new-pw">{pg.securityTab.newPasswordLabel}</Label>
                <Input
                  id="new-pw"
                  type={showPw ? 'text' : 'password'}
                  value={pwForm.next}
                  onChange={(e) => setPwForm((f) => ({ ...f, next: e.target.value }))}
                  className="bg-muted border-border"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="confirm-pw">{pg.securityTab.confirmPasswordLabel}</Label>
                <Input
                  id="confirm-pw"
                  type={showPw ? 'text' : 'password'}
                  value={pwForm.confirm}
                  onChange={(e) => setPwForm((f) => ({ ...f, confirm: e.target.value }))}
                  className="bg-muted border-border"
                  required
                />
              </div>
              {pwError && <p className="text-sm text-destructive">{pwError}</p>}
              <Button type="submit" disabled={pwStatus === 'saving'} className="bg-primary text-primary-foreground">
                {pwStatus === 'saving' ? 'Updating…' : pwStatus === 'saved' ? 'Updated ✓' : 'Update Password'}
              </Button>
            </form>
          )}
        </section>

        {/* ── Active sessions ───────────────────────────────────────────────── */}
        <section className="mb-5">
          <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider px-1 mb-2">
            {pg.securityTab.sessionsSectionTitle}
          </h2>
          <div
            className="rounded-2xl border overflow-hidden divide-y"
            style={{ background: 'hsl(var(--card))', borderColor: 'hsl(var(--border))' }}
          >
            {sessionError && <p role="alert" className="px-4 py-3 text-sm text-destructive">{sessionError}</p>}
            {sessionsLoading ? (
              <p className="px-4 py-3 text-sm text-muted-foreground">Loading sessions…</p>
            ) : sessionError && !sessions.length ? null : sessions.length === 0 ? (
              <p className="px-4 py-3 text-sm text-muted-foreground">No active sessions found.</p>
            ) : (
              sessions.map((s) => (
                <div key={s.id} className="flex items-center gap-3 px-4 py-3">
                  <Monitor className="w-4 h-4 flex-shrink-0 text-muted-foreground" />
                  <div className="flex-1 min-w-0">
                    <p className="text-xs text-foreground truncate">
                      {s.userAgent ? s.userAgent.slice(0, 60) : 'Unknown device'}
                      {s.isCurrent && (
                        <span
                          className="ml-2 text-xs px-1.5 py-0.5 rounded-full"
                          style={{ background: 'hsl(var(--success)/0.15)', color: 'hsl(var(--success))' }}
                        >
                          Current
                        </span>
                      )}
                    </p>
                    {s.createdAt && (
                      <p className="text-xs text-muted-foreground">
                        Started {new Date(s.createdAt).toLocaleDateString()}
                      </p>
                    )}
                  </div>
                  {!s.isCurrent && (
                    <button
                      onClick={() => { void revokeSession(s.id); }}
                      disabled={revoking === s.id}
                      className="text-xs text-destructive hover:opacity-80 flex-shrink-0"
                    >
                      {revoking === s.id ? 'Revoking…' : 'Revoke'}
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </section>

        <Separator className="bg-border my-6" />

        <h2 className="mb-3 text-base font-semibold">Delete account</h2>
        </>}
        <AccountDeletion key={session.user.id} />
      </main>
    </>
  );
}

const endpoint = '/api/account/delete';
function validDate(value: unknown): value is string {
  return typeof value === 'string' && Number.isFinite(Date.parse(value));
}

export function AccountDeletion() {
  const [schedule, setSchedule] = useState<string | null>();
  const [revision, setRevision] = useState(0);
  const [confirm, setConfirm] = useState(false);
  const [password, setPassword] = useState('');
  const [byCode, setByCode] = useState(false);
  const [codeSent, setCodeSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [cancelled, setCancelled] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetch(endpoint, { credentials: 'include', cache: 'no-store', signal: controller.signal })
      .then(async response => {
        if (!response.ok) throw Error();
        const { scheduledDeletionAt, method } = await response.json();
        if (scheduledDeletionAt !== null && !validDate(scheduledDeletionAt)) throw Error();
        if (!controller.signal.aborted) { setSchedule(scheduledDeletionAt); setByCode(method === 'code'); }
      })
      .catch(() => { if (!controller.signal.aborted) setError('Couldn’t check your deletion status.'); });
    return () => controller.abort();
  }, [revision]);

  function reload() {
    setSchedule(undefined);
    setError('');
    setConfirm(false);
    setPassword('');
    setCodeSent(false);
    setCancelled(false);
    setRevision(value => value + 1);
  }

  async function sendCode() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const response = await fetch(endpoint, {
        method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sendCode: true }),
      });
      const data = await response.json().catch(() => null);
      if (response.status === 409) { reload(); return; }
      if (!response.ok || data?.codeSent !== true) { setError(typeof data?.error === 'string' ? data.error : 'We couldn’t send your code. Try again.'); return; }
      setPassword('');
      setCodeSent(true);
    } catch {
      setError('We couldn’t send your code. Try again.');
    } finally { setBusy(false); }
  }

  async function changeSchedule(method: 'POST' | 'DELETE') {
    if (busy || schedule === undefined || (method === 'POST' && (!confirm || !password))) return;
    setBusy(true);
    setCancelled(false);
    setError('');
    try {
      const response = await fetch(endpoint, {
        method, credentials: 'include',
        ...(method === 'POST' && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(byCode ? { code: password } : { password }) }),
      });
      if (method === 'POST' && response.status === 409) { reload(); return; }
      if (!response.ok) {
        const data = await response.json().catch(() => null);
        setError(typeof data?.error === 'string' ? data.error : 'Couldn’t confirm the change. Check your deletion status.');
        return;
      }
      const data = await response.json();
      if (data?.ok !== true || (method === 'POST' && !validDate(data.scheduledDeletionAt))) throw Error();
      setSchedule(method === 'POST' ? data.scheduledDeletionAt : null);
      setCancelled(method === 'DELETE');
      setConfirm(false);
      setCodeSent(false);
      setPassword('');
    } catch {
      setError('Couldn’t confirm the change. Check your deletion status before trying again.');
    } finally { setBusy(false); }
  }

  return <section aria-label="Account deletion" className="rounded-2xl border bg-card p-4 space-y-3 text-sm">
    {error && <div>
      <p className="text-destructive" role="alert">{error}</p>
      <button className="min-h-11 underline" type="button" onClick={reload}>Check deletion status</button>
    </div>}
    {schedule === undefined ? (!error && <p role="status">Checking deletion status…</p>) : schedule ? <>
      <h3 className="flex items-center gap-2 font-medium"><AlertTriangle size={18} aria-hidden />Deletion scheduled</h3>
      <p role="status">Your account is scheduled for permanent deletion after <time dateTime={schedule}>{new Date(schedule).toLocaleString()}</time>. You can cancel before then.</p>
      <Button type="button" variant="outline" className="min-h-11" disabled={busy} onClick={() => void changeSchedule('DELETE')}>
        {busy ? 'Cancelling…' : 'Cancel deletion'}
      </Button>
    </> : <>
      {cancelled && <p role="status">Deletion cancelled. Your account will stay active.</p>}
      <p>After 30 days your account will be permanently deleted. You can cancel here during that time.</p>
      {confirm ? <form className="space-y-3" onSubmit={event => { event.preventDefault(); void changeSchedule('POST'); }}>
        {!byCode ? <>
          <Label htmlFor="delete-password">Current Spellful password</Label>
          <Input id="delete-password" type="password" autoComplete="current-password" required disabled={busy}
            value={password} onChange={event => setPassword(event.target.value)} />
          <Link to="/forgot-password" className="inline-flex min-h-11 items-center text-primary underline">Reset your password by email</Link>
        </> : <>
          <p role="status">{codeSent ? 'We emailed you an 8-digit code. It works for 10 minutes.' : 'We’ll email you a code to confirm it’s you.'}</p>
          {codeSent && <>
            <Label htmlFor="delete-code">8-digit code</Label>
            <Input id="delete-code" inputMode="numeric" autoComplete="one-time-code" maxLength={8} required disabled={busy}
              value={password} onChange={event => setPassword(event.target.value.replace(/\D/g, ''))} />
          </>}
          <Button type="button" variant="outline" className="min-h-11" disabled={busy} onClick={() => void sendCode()}>{codeSent ? 'Send a new code' : 'Email me a code'}</Button>
        </>}
        <div className="flex flex-wrap gap-2">
          {(!byCode || codeSent) && <Button type="submit" className="min-h-11" variant="destructive" disabled={(byCode ? password.length !== 8 : !password) || busy}>{busy ? 'Requesting…' : 'Confirm deletion'}</Button>}
          <Button type="button" className="min-h-11" variant="ghost" disabled={busy}
            onClick={() => { setConfirm(false); setCodeSent(false); setPassword(''); setError(''); }}>Cancel</Button>
        </div>
      </form> : <Button type="button" variant="outline" className="min-h-11 text-destructive"
        onClick={() => { setConfirm(true); setCancelled(false); }}><Trash2 size={16} aria-hidden />Request account deletion</Button>}
    </>}
  </section>;
}
