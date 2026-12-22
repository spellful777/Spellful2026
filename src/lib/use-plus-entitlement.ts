/**
 * useEntitlement — React hook for Spellful Plus entitlement state.
 *
 * Fetches from /api/plus/entitlement on mount (when authenticated).
 * Never trusts a client-supplied flag — always reads from the server.
 *
 * Usage:
 *   const { isPlus, isLoading, settings } = useEntitlement();
 */
import { useState, useEffect } from 'react';
import { useSession } from '@/lib/auth/auth-client';

export interface EntitlementData {
  isPlus: boolean;
  isGracePeriod: boolean;
  status: string | null;
  expiresAt: string | null;
  gracePeriodUntil: string | null;
  environment: string | null;
  settings: {
    showSupporterBadge: boolean;
    activeTheme: string;
    activeLayout: string;
    practiceWidgetOrder: string[] | null;
  };
}

const DEFAULT: EntitlementData = {
  isPlus: false,
  isGracePeriod: false,
  status: null,
  expiresAt: null,
  gracePeriodUntil: null,
  environment: null,
  settings: {
    showSupporterBadge: false,
    activeTheme: '',
    activeLayout: '',
    practiceWidgetOrder: null,
  },
};

export function useEntitlement() {
  const { session, isPending, error } = useSession();
  const userId = session?.user?.id;
  const [tick, setTick] = useState(0);
  const [result, setResult] = useState<{
    userId: string;
    tick: number;
    data: EntitlementData | null;
  } | null>(null);

  useEffect(() => {
    if (!userId) {
      setResult(null);
      return;
    }
    const controller = new AbortController();
    async function load(id: string) {
      let data: EntitlementData | null = null;
      try {
        const response = await fetch('/api/plus/entitlement', { credentials: 'include', signal: controller.signal });
        if (response.ok) {
          const body: EntitlementData = await response.json();
          if (typeof body?.isPlus === 'boolean') data = body;
        }
      } catch {
        // An unavailable membership check should never trigger an upgrade invitation.
      }
      if (!controller.signal.aborted) setResult({ userId: id, tick, data });
    }
    void load(userId);
    return () => controller.abort();
  }, [userId, tick]);

  const current = result && result.userId === userId ? result : null;
  const isLoading = isPending || (!!userId && current?.tick !== tick);
  const canExplorePlus = !isLoading && (!error || (!userId && error.status === 401))
    && (!userId || current?.data?.isPlus === false);
  return {
    data: current?.data ?? DEFAULT,
    isLoading,
    canExplorePlus,
    refetch: () => setTick((t) => t + 1),
  };
}

/**
 * Update Plus settings and refetch entitlement.
 * Throws if the server returns PLUS_REQUIRED.
 */
export async function updatePlusSettings(
  patch: Partial<EntitlementData['settings']>,
): Promise<void> {
  const r = await fetch('/api/plus/settings', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(patch),
  });
  if (!r.ok) {
    const d = await r.json() as { error?: string; message?: string };
    throw new Error(d.message ?? d.error ?? `${r.status}`);
  }
}
