import { useEffect, useState, type ReactNode } from 'react';
import { Link, Navigate, useLocation } from 'react-router';
import { useSession } from '@/lib/auth/auth-client';
import { getAccountSecurity, type AccountSecurityStatus } from '@/lib/account-security-client';
import { Button } from '@/components/ui/button';

const PRIVATE_PATH = /^\/(?:account|admin|messages|grimoire|dream-journal|shadow-work|sanctuary|dashboard|timeline|reminders|groups)(?:\/|$)/;
const PRIVATE_COMMUNITY_PATH = /^\/community\/(?:new|notifications|bookmarks|discover)(?:\/|$)/;
const RECOVERY_PATH = /^\/(?:login|signup|forgot-password|account\/security)(?:\/|$)/;

/** The server enforces access; this gate keeps affected members out of broken private screens. */
export default function AccountSecurityGate({ children }: { children: ReactNode }) {
  const { session, isPending } = useSession();
  const { pathname, search, hash } = useLocation();
  const userId = session?.user.id;
  const excluded = RECOVERY_PATH.test(pathname);
  const pageKey = `${userId ?? ''}:${pathname}${search}`;
  const [check, setCheck] = useState<{ key: string; status?: AccountSecurityStatus; failed?: boolean } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const params = new URLSearchParams(search);
  const privatePage = PRIVATE_PATH.test(pathname) || PRIVATE_COMMUNITY_PATH.test(pathname)
    || (pathname === '/community' && ['following', 'coven', 'groups'].includes(params.get('view') ?? ''))
    || (pathname === '/' && params.get('feed') === 'following');

  useEffect(() => {
    if (!userId || excluded) { setCheck(null); return; }
    const controller = new AbortController();
    setCheck(null);
    void getAccountSecurity(controller.signal)
      .then(status => { if (!controller.signal.aborted) setCheck({ key: pageKey, status }); })
      .catch(() => { if (!controller.signal.aborted) setCheck({ key: pageKey, failed: true }); });
    return () => controller.abort();
  }, [userId, excluded, pageKey, attempt]);

  useEffect(() => {
    if (!userId || excluded) return;
    const recheck = () => { if (document.visibilityState === 'visible') setAttempt(value => value + 1); };
    document.addEventListener('visibilitychange', recheck);
    return () => document.removeEventListener('visibilitychange', recheck);
  }, [userId, excluded]);

  if (isPending || !userId || excluded) return <>{children}</>;
  const current = check?.key === pageKey ? check : null;
  if (privatePage && !current) return <p role="status" className="px-5 py-12 text-center text-muted-foreground">Checking your account security…</p>;
  if (current?.failed) {
    const retry = <div role="alert" className="mx-auto my-4 max-w-xl rounded-xl border border-border bg-card p-4 text-sm space-y-3">
      <p>We couldn’t check your account security. Please try again.</p>
      <Button variant="outline" onClick={() => setAttempt(value => value + 1)} className="min-h-11">Retry security check</Button>
    </div>;
    return <>{retry}{!privatePage && children}</>;
  }

  const status = current?.status;
  const restricted = status?.requiresMfaVerification || status?.passwordResetRequired;
  const staffRestricted = status?.requiresTwoFactor && /^\/admin(?:\/|$)/.test(pathname);
  const returnPath = pathname + search + hash;
  const securityPath = '/account/security?redirect=' + encodeURIComponent(returnPath);
  if ((privatePage && restricted) || staffRestricted) return <Navigate to={securityPath} replace />;
  const needsAttention = restricted || status?.requiresTwoFactor;
  return <>
    {needsAttention && <div role="status" className="mx-auto my-4 max-w-xl rounded-xl border border-primary/30 bg-card p-4 text-sm">
      <p className="text-foreground">{status?.passwordResetRequired
        ? 'Reset your password by email to restore access to your private account.'
        : status?.requiresMfaVerification ? 'Verify your authenticator to use your private account on this device.'
          : 'Set up two-factor authentication before using staff tools.'}</p>
      <Link to={securityPath} className="mt-2 inline-flex min-h-11 items-center text-primary underline underline-offset-4">Open account security</Link>
    </div>}
    {children}
  </>;
}
