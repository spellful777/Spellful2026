/**
 * BetterAuth Client + Components
 *
 * BetterAuth handles session context internally via cookies and the useSession hook.
 * No explicit React context provider is needed - the authClient manages session state.
 */

import { retireBrowserPush } from '../pwa';
import { apiOrigin } from '../native-api';
import { createAuthClient } from 'better-auth/react';
import { emailOTPClient } from 'better-auth/client/plugins';
import { twoFactorClient } from 'better-auth/client/plugins';
import { ReactNode, useEffect, useState } from 'react';
import { Navigate, useLocation } from 'react-router';

import {
  SESSION_RECOVERY_URL,
  claimSessionRecovery,
  clearSessionRecovery,
} from './session-recovery';

// Auth client - baseURL must be the full origin for BetterAuth's URL construction.
// window.location.origin works in all environments (local dev, iframe preview, published).
const _authClient = createAuthClient({
  baseURL: apiOrigin,
  fetchOptions: { credentials: 'include' },
  plugins: [
    emailOTPClient(),
    twoFactorClient(),
  ],
});

/**
 * Clear the stale HttpOnly session cookie server-side, then reload into a clean
 * unauthenticated state. One-shot per tab (see `claimSessionRecovery`) so an
 * unfixable session can't reload-loop.
 */
function recoverFromStaleSession(): void {
  if (typeof window === 'undefined') return;
  if (!claimSessionRecovery(window.sessionStorage)) return;

  void fetch(SESSION_RECOVERY_URL, { cache: 'no-store', credentials: 'include' })
    .catch(() => undefined)
    .finally(() => {
      // Logged so a future "preview keeps reloading" report is diagnosable —
      // more than one of these per tab points at a clear that isn't sticking.
      console.info(JSON.stringify({ event: 'auth.session.recovery.reloading' }));
      window.location.reload();
    });
}

// A cold start or temporary server error can leave a valid cookie in place.
// Clear it only after the session endpoint explicitly rejects authentication.
function useStaleSessionRecovery(status: number | undefined, isAuthenticated: boolean): void {
  useEffect(() => {
    if (isAuthenticated) {
      clearSessionRecovery(window.sessionStorage);
    } else if (status === 401) {
      recoverFromStaleSession();
    }
  }, [status, isAuthenticated]);
}

export const authClient = _authClient;
export const { signIn, signUp } = _authClient;
export async function signOut() {
  window.dispatchEvent(new Event('spellful:sign-out'));
  await Promise.race([retireBrowserPush().catch(() => {}), new Promise(resolve => setTimeout(resolve, 1200))]);
  return _authClient.signOut();
}

/**
 * useSession — null-safe session hook.
 *
 * Returns `user` as a top-level nullable field and `isAuthenticated` as a
 * boolean so components naturally handle the unauthenticated state:
 *
 *   const { user, isAuthenticated, isPending } = useSession();
 *   if (isPending) return <Spinner />;
 *   return isAuthenticated ? <span>{user.name}</span> : <a href="/login">Sign In</a>;
 */
export function useSession() {
  const { data: session, isPending, error, refetch } = _authClient.useSession();
  const isAuthenticated = !isPending && !!session?.user;

  useStaleSessionRecovery(error?.status, isAuthenticated);

  return {
    data: session,
    session,
    user: session?.user ?? null,
    isPending,
    error,
    isAuthenticated,
    sessionCheckFailed: !isAuthenticated && !!error && error.status !== 401,
    refetch,
  };
}

// Alias for useSession (common naming convention)
export const useAuth = useSession;

/**
 * SessionProvider - Wrapper for compatibility with common auth patterns.
 *
 * BetterAuth manages session state internally through cookies and the useSession hook,
 * so no React context is needed. This component is provided for API compatibility
 * with apps that expect a provider wrapper pattern (e.g., migrating from NextAuth).
 *
 * You can safely wrap your app with this, but it's optional.
 */
export function SessionProvider({ children }: { children: ReactNode }) {
  return <>{children}</>;
}

// Alias for SessionProvider (common naming convention in auth libraries)
export const AuthProvider = SessionProvider;

// Session timeout for loading state (30 seconds)
const SESSION_TIMEOUT_MS = 30000;

export function SessionCheckRetry() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-4">
      <p className="text-gray-600">We couldn’t check your session. Please try again.</p>
      <button
        onClick={() => window.location.reload()}
        className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700"
      >
        Retry
      </button>
    </div>
  );
}

// ProtectedRoute component with timeout handling
export function ProtectedRoute({ children }: { children: ReactNode }) {
  const { isAuthenticated, isPending, sessionCheckFailed } = useSession();
  const location = useLocation();
  const [timedOut, setTimedOut] = useState(false);

  useEffect(() => {
    if (!isPending) {
      setTimedOut(false);
      return;
    }

    const timeout = setTimeout(() => setTimedOut(true), SESSION_TIMEOUT_MS);
    return () => clearTimeout(timeout);
  }, [isPending]);

  if ((isPending && timedOut) || sessionCheckFailed) {
    return <SessionCheckRetry />;
  }

  if (isPending) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
      </div>
    );
  }

  if (!isAuthenticated) {
    // Preserve intended destination so AuthPage can redirect back after login
    const destination = location.pathname + location.search + location.hash;
    return <Navigate to={`/login?redirect=${encodeURIComponent(destination)}`} replace />;
  }

  return <>{children}</>;
}

/**
 * LogoutButton - Button to sign out the user
 *
 * Handles the sign-out process and redirects to login page.
 * Can be customized with className prop.
 */
export function LogoutButton({
  className = '',
  children = 'Logout',
}: {
  className?: string;
  children?: ReactNode;
}) {
  const [isLoading, setIsLoading] = useState(false);

  async function handleLogout() {
    setIsLoading(true);
    try {
      await signOut();
      window.location.href = '/login';
    } catch (error) {
      console.error('Logout failed:', error);
      setIsLoading(false);
    }
  }

  return (
    <button
      onClick={handleLogout}
      disabled={isLoading}
      className={className || 'px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 rounded-md disabled:opacity-50'}
    >
      {isLoading ? 'Logging out...' : children}
    </button>
  );
}
