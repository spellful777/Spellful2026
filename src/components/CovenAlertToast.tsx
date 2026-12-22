/**
 * CovenAlertToast
 *
 * In-app alert toasts for new Coven activity while the user browses elsewhere.
 * Uses the same confirmed unread counts as the navigation.
 * Shows a dismissible toast when:
 *   - A new unread DM arrives (not while on /messages)
 *   - A new community notification arrives (not while on /community)
 *
 * Rules:
 * - Never shows the same event twice (tracks last-seen totals)
 * - Suppresses while already on the relevant page
 * - Read notifications and alerts on the page being viewed disappear immediately
 * - Respects reduced-motion preference
 * - Auto-dismisses after 6 s; user can dismiss early
 */
import { useState, useEffect, useRef, useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { motion } from 'motion/react';
import { X, MessageSquare, Users } from 'lucide-react';
import { usePushSession } from '@/hooks/usePwa';
import { useSession } from '@/lib/auth/auth-client';
import { useQueryClient } from '@tanstack/react-query';
import { notificationCountsKey } from '@/lib/notification-state';
import { useNotificationCounts } from '@/hooks/useNotificationCounts';
import type { NotificationCounts } from '@/lib/notification-state';
import { COMMUNITY_FEED } from '@/lib/community-navigation';

interface ToastItem {
  id: string;
  kind: 'message' | 'request' | 'community' | 'feed';
  label: string;
  href: string;
}

const AUTO_DISMISS_MS = 6_000;

export default function CovenAlertToast() {
  const { session, isPending } = useSession();
  usePushSession(session?.user.id, isPending);
  const { counts, loaded } = useNotificationCounts();
  const userId = session?.user?.id;
  const client = useQueryClient();
  useEffect(() => {
    if (!userId) return;
    let timer: ReturnType<typeof setTimeout>;
    const refresh = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        void client.invalidateQueries({ queryKey: notificationCountsKey(userId), exact: true });
        void client.invalidateQueries({ queryKey: ['inbox-preview', userId], exact: true });
      }, 200);
    };
    window.addEventListener('spellful:inbox-changed', refresh);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('spellful:inbox-changed', refresh);
    };
  }, [client, userId]);
  const location = useLocation();
  const navigate = useNavigate();
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  // Track previous counts to detect increases
  const prevRef = useRef<{ userId: string; counts: NotificationCounts } | null>(null);
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());

  const dismiss = useCallback((id: string) => {
    clearTimeout(timers.current.get(id));
    timers.current.delete(id);
    setToasts((t) => t.filter((x) => x.id !== id));
  }, []);

  const addToast = useCallback((item: Omit<ToastItem, 'id'>) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    setToasts((t) => [...t.slice(-2), { ...item, id }]); // max 3 toasts
    timers.current.set(id, setTimeout(() => dismiss(id), AUTO_DISMISS_MS));
  }, [dismiss]);

  useEffect(() => {
    if (!userId || !loaded) {
      prevRef.current = null;
      setToasts([]);
      return;
    }
    const previous = prevRef.current;
    prevRef.current = { userId, counts };
    // Existing unread activity is a baseline, including after an account switch.
    if (!previous || previous.userId !== userId) {
      setToasts([]);
      return;
    }

    const onMessages = location.pathname.startsWith('/messages');
    const onCommunity = location.pathname.startsWith('/community');
    const messages = counts.alertMessages ?? counts.messages;
    const requests = counts.alertRequests ?? counts.requests;
    setToasts(current => current.filter(item => {
      if (item.kind === 'message') return !onMessages && messages > 0;
      if (item.kind === 'request') return !onMessages && requests > 0;
      return !onCommunity && (item.kind === 'feed' ? counts.newPosts : counts.community) > 0;
    }));

    const newMessages = Math.min(messages - (previous.counts.alertMessages ?? previous.counts.messages),
      counts.messages + (counts.groups ?? 0) - previous.counts.messages - (previous.counts.groups ?? 0));
    const newRequests = Math.min(requests - (previous.counts.alertRequests ?? previous.counts.requests),
      counts.requests - previous.counts.requests);
    if (newRequests > 0 && !onMessages) {
      addToast({ kind: 'request', label: newRequests === 1 ? 'You have a new message request' : `${newRequests} new message requests`, href: '/messages?folder=requests' });
    }
    if (newMessages > 0 && !onMessages) {
      addToast({ kind: 'message', label: newMessages === 1 ? 'You have a new message' : `${newMessages} new messages`, href: '/messages' });
    }
    const newCommunity = counts.community - previous.counts.community;
    if (newCommunity > 0 && !onCommunity) {
      addToast({ kind: 'community', label: newCommunity === 1 ? 'New activity in your Coven' : `${newCommunity} new things in your Coven`, href: '/community/notifications' });
    }
    const newPosts = counts.newPosts - previous.counts.newPosts;
    if (newPosts > 0 && !onCommunity) {
      addToast({ kind: 'feed', label: newPosts === 1 ? 'A new post in your Coven' : `${newPosts} new posts in your Coven`, href: COMMUNITY_FEED });
    }
  }, [userId, loaded, counts, location.pathname, addToast]);

  useEffect(() => {
    const pending = timers.current;
    return () => { pending.forEach(clearTimeout); pending.clear(); };
  }, []);

  if (!session?.user?.id || toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      aria-label="Coven activity alerts"
      className="fixed bottom-20 left-0 right-0 z-[60] flex flex-col items-center gap-2 px-4 pointer-events-none"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
        {toasts.map((toast) => (
          <motion.div
            key={toast.id}
            role="alert"
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.22, ease: 'easeOut' as const }}
            className="pointer-events-auto w-full max-w-sm rounded-xl flex items-center gap-3 px-4 py-3 cursor-pointer"
            style={{
              background: 'hsl(var(--card))',
              border: '1px solid hsl(var(--primary) / 0.35)',
              boxShadow: '0 4px 24px hsl(var(--background) / 0.7)',
            }}
          >
            <span
              className="shrink-0 w-8 h-8 rounded-full flex items-center justify-center"
              style={{ background: 'hsl(var(--primary) / 0.18)', color: 'hsl(var(--primary))' }}
            >
              {toast.kind === 'message' || toast.kind === 'request'
                ? <MessageSquare size={16} strokeWidth={1.8} />
                : <Users size={16} strokeWidth={1.8} />
              }
            </span>
            <button
              type="button"
              onClick={() => { dismiss(toast.id); void navigate(toast.href); }}
              className="flex-1 text-left text-sm leading-snug"
              style={{ fontFamily: 'var(--font-sans)', color: 'hsl(var(--foreground))' }}
            >
              {toast.label}
            </button>
            <button
              aria-label="Dismiss alert"
              onClick={(e) => { e.stopPropagation(); dismiss(toast.id); }}
              className="shrink-0 w-6 h-6 rounded-full flex items-center justify-center transition-colors"
              style={{ color: 'hsl(var(--muted-foreground))' }}
            >
              <X size={14} strokeWidth={2} />
            </button>
          </motion.div>
        ))}
    </div>
  );
}
