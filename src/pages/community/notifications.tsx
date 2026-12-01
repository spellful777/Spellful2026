import { uploadedMediaUrl } from '@/lib/native-api';
import MyCoven from '@/components/MyCoven';
import { COMMUNITY_REQUESTS } from '@/lib/community-navigation';
import { useSocialSummary } from '@/hooks/useSocialSummary';
import { useState, useEffect, useCallback, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { markCommunityNotificationsRead } from '@/lib/notification-state';
import { Link, useNavigate } from 'react-router';
import { Helmet } from '@dr.pogodin/react-helmet';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowLeft, Bell, BellOff, CheckCheck, Heart,
  MessageSquare, AtSign, CheckCircle2, UserPlus, Sparkles,
} from 'lucide-react';
import { useSession } from '@/lib/auth/auth-client';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { formatDistanceToNow } from 'date-fns';
import { community_notifications } from 'virtual:content';

// ── Types ─────────────────────────────────────────────────────────────────────

interface CommunityNotification {
  id: number;
  type: 'owl' | 'owl_staff' | 'unavailable' | 'conversation' | 'direct_reply' | 'reply' | 'like' | 'mention' | 'follow_up' | 'answer' | 'follow' | 'system';
  postId: number | null;
  replyId: number | null;
  message: string | null;
  isRead: boolean;
  muted?: boolean;
  createdAt: string;
  actorName: string | null;
  actorImage: string | null;
  actorUsername: string | null;
}

interface NotifResponse {
  notifications: CommunityNotification[];
  unread: number;
}

// ── Icon map ──────────────────────────────────────────────────────────────────

function NotifIcon({ type }: { type: CommunityNotification['type'] }) {
  const cls = 'w-4 h-4 shrink-0';
  switch (type) {
    case 'conversation':
    case 'direct_reply':
    case 'follow_up':
    case 'reply':   return <MessageSquare className={`${cls} text-accent`} />;
    case 'like':    return <Heart className={`${cls} text-destructive`} />;
    case 'mention': return <AtSign className={`${cls} text-primary`} />;
    case 'answer':  return <CheckCircle2 className={`${cls} text-[hsl(var(--success))]`} />;
    case 'follow':  return <UserPlus className={`${cls} text-secondary`} />;
    default:        return <Bell className={`${cls} text-muted-foreground`} />;
  }
}

// ── Notification row ──────────────────────────────────────────────────────────

function NotifRow({
  notif,
  mutedPostIds,
  onRead,
  onToggleMute,
}: {
  notif: CommunityNotification;
  mutedPostIds: Set<number>;
  onRead: (notification: CommunityNotification) => void;
  onToggleMute: (postId: number) => void;
}) {
  const isConversation = ['unavailable','direct_reply','reply','like'].includes(notif.type);
  const ago = formatDistanceToNow(new Date(notif.createdAt), { addSuffix: true });
  const isMuted = notif.postId ? mutedPostIds.has(notif.postId) : false;
  const typeLabel = notif.type === 'owl_staff' ? 'Staff follow-up' : notif.type === 'owl' ? 'sent you an update' : notif.type === 'unavailable' ? 'Unavailable' : notif.type === 'conversation' ? 'New replies' : notif.type === 'direct_reply' ? 'replied directly to you' : notif.type === 'follow_up'
    ? 'Follow-up'
    : community_notifications.types[notif.type] ?? community_notifications.types.system;

  const destination = notif.postId ? `/community/post/${notif.postId}${notif.replyId ? `#reply-${notif.replyId}` : ''}` : null;
  const handleClick = () => {
    window.history.replaceState({...window.history.state, activityY:window.scrollY, activityPages:Math.max(1,Math.ceil(document.querySelectorAll('[data-activity-row]').length/30))},'');
    if (!notif.isRead) onRead(notif);
  };

  return (
    <motion.div
      data-activity-row={notif.id}
      layout
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18, ease: 'easeOut' as const }}
      className={`rounded-xl border p-4 flex items-start gap-3 transition-colors ${
        notif.isRead
          ? 'border-border bg-card'
          : 'border-primary/30 bg-primary/5'
      }`}
    >
      {!notif.isRead && <span className="sr-only">Unread activity</span>}
      {/* Unread dot */}
      <div className="mt-1 shrink-0">
        {notif.isRead
          ? <div className="w-2 h-2 rounded-full bg-transparent" />
          : <div className="w-2 h-2 rounded-full bg-primary" />}
      </div>

      {/* Actor avatar */}
      {notif.actorImage ? (
        <img
          src={uploadedMediaUrl(notif.actorImage)}
          alt={notif.actorName ?? ''}
          className="w-8 h-8 rounded-full object-cover shrink-0"
        />
      ) : (
        <div className="w-8 h-8 rounded-full bg-muted flex items-center justify-center shrink-0">
          <NotifIcon type={notif.type} />
        </div>
      )}

      {/* Body */}
      <div className="flex-1 min-w-0">
        {!isConversation && <p className="text-sm text-foreground leading-snug">
          {notif.actorName && (
            <Link
              to={notif.actorUsername ? `/u/${notif.actorUsername}` : '#'}
              className="font-semibold hover:text-primary transition-colors"
              onClick={handleClick}
            >
              {notif.actorName}
            </Link>
          )}{' '}
          <span className="text-muted-foreground">{typeLabel}</span>
        </p>

        }
        {notif.type==='owl' && notif.message?.includes('\n/') ? <p className="text-sm">{notif.message.split('\n/')[0]}{' '}
          <Link className="text-primary underline" onClick={handleClick} to={'/'+notif.message.split('\n/')[1]}>Open resource</Link></p> : notif.message && (destination
          ? <Link className="mt-0.5 block text-sm text-foreground hover:underline" to={destination} onClick={handleClick}>{notif.message}</Link>
          : <p className="mt-0.5 text-xs text-muted-foreground">{notif.message}</p>
        )}

        <div className="flex items-center gap-3 mt-1.5">
          <span className="text-[10px] text-muted-foreground">{ago}</span>

          {!notif.isRead && (
            <button
              onClick={() => onRead(notif)}
              className="text-[10px] text-primary hover:underline"
            >
              Mark read
            </button>
          )}

          {notif.postId && (
            <button
              onClick={() => onToggleMute(notif.postId!)}
              className="text-[10px] text-muted-foreground hover:text-foreground transition-colors flex items-center gap-0.5"
            >
              {isMuted
                ? <><Bell className="w-2.5 h-2.5" /> {community_notifications.unmuteThreadLabel}</>
                : <><BellOff className="w-2.5 h-2.5" /> {community_notifications.muteThreadLabel}</>}
            </button>
          )}
        </div>
      </div>

      {/* Link to post */}
      {notif.postId && (
        <Link
          to={`/community/post/${notif.postId}${notif.replyId ? `#reply-${notif.replyId}` : ''}`}
          onClick={handleClick}
          className="shrink-0 p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
          aria-label={notif.replyId ? 'View reply' : 'View post'}
        >
          <MessageSquare className="w-3.5 h-3.5" />
        </Link>
      )}
    </motion.div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────

export default function NotificationsPage() {
  const { session, isPending } = useSession();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const pendingRequests = useSocialSummary()?.pendingRequests ?? 0;
  const [notifications, setNotifications] = useState<CommunityNotification[]>([]);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [mutedPostIds, setMutedPostIds] = useState<Set<number>>(new Set());
  const [markingAll, setMarkingAll] = useState(false);
  const readingRef = useRef(false);
  const loadVersion = useRef(0);
  const [readFeedback, setReadFeedback] = useState<{ error: boolean; message: string } | null>(null);

  const load = useCallback(async (p: number, append = false) => {
    const version = loadVersion.current;
    setLoading(true);
    try {
      const res = await fetch(`/api/community/notifications?page=${p}`, { cache: 'no-store' });
      if (!res.ok) return false;
      const data = await res.json() as NotifResponse;
      if (version !== loadVersion.current) return false;
      setNotifications((prev) => append ? [...prev, ...data.notifications] : data.notifications);
      setUnread(data.unread);
      setMutedPostIds(previous => new Set([...(append ? previous : []), ...data.notifications.flatMap(row => row.muted && row.postId ? [row.postId] : [])]));
      setHasMore(data.notifications.length === 30);
      setPage(p);
      return true;
    } catch {
      return false;
    } finally {
      if (version === loadVersion.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isPending) return;
    if (!session) { navigate('/login?redirect=/community/notifications'); return; }
    let mounted=true;
    const initial=window.history.state;
    async function restore() {
      const pages=initial?.activityPages ?? 1;
      for(let p=1;mounted && p<=pages;p++) {
        if (!await load(p,p>1)) break;
      }
      if(mounted && initial?.activityY) requestAnimationFrame(()=>window.scrollTo(0,initial.activityY));
    }
    void restore();
    return ()=>{mounted=false;};
  }, [isPending, session, navigate, load]);

  const markRead = async (notif: CommunityNotification) => {
    if (!session?.user?.id || readingRef.current || notif.isRead) return;
    readingRef.current = true;
    setReadFeedback(null);
    try {
      const remaining = await markCommunityNotificationsRead(queryClient, session.user.id,
        notif.type === 'conversation' ? { conversationPostId: notif.postId, throughId: notif.id } : { ids: [notif.id] });
      loadVersion.current += 1;
      setLoading(false);
      setNotifications((prev) => prev.map((n) => n.id === notif.id ? { ...n, isRead: true } : n));
      setUnread(remaining);
    } catch {
      setReadFeedback({ error: true, message: 'Your notifications could not be marked as read. Please try again.' });
    } finally {
      readingRef.current = false;
    }
  };

  const markAllRead = async () => {
    if (!session?.user?.id || readingRef.current) return;
    readingRef.current = true;
    setMarkingAll(true);
    setReadFeedback(null);
    try {
      const remaining = await markCommunityNotificationsRead(queryClient, session.user.id);
      loadVersion.current += 1;
      setLoading(false);
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnread(remaining);
      setReadFeedback({ error: false, message: remaining === 0
        ? 'All notifications marked as read.'
        : 'Notifications marked as read. New activity has arrived.' });
    } catch {
      setReadFeedback({ error: true, message: 'Your notifications could not be marked as read. Please try again.' });
    } finally {
      readingRef.current = false;
      setMarkingAll(false);
    }
  };

  const toggleMute = async (postId: number) => {
    const res = await fetch('/api/community/mute', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ postId, muted: !mutedPostIds.has(postId) }),
    });
    if (res.ok) {
      const data = await res.json() as { muted: boolean };
      setMutedPostIds((prev) => {
        const next = new Set(prev);
        if (data.muted) next.add(postId); else next.delete(postId);
        return next;
      });
    }
  };

  const loadMore = () => {
    if (!loading) void load(page + 1, true);
  };

  return (
    <>
      <Helmet>
        <title>{community_notifications.pageTitle} — Spellful Community</title>
        <meta name="description" content="Your Spellful Community notifications — replies, likes, and mentions." />
        <meta name="robots" content="noindex" />
      </Helmet>

      <main className="min-h-screen">
        {/* Header */}
        <div className="border-b border-border bg-[hsl(var(--card-deep))]">
          <div className="max-w-2xl mx-auto px-4 py-6">
            <Link to={COMMUNITY_REQUESTS} className="mb-3 flex min-h-11 items-center justify-between rounded-lg border border-border px-3 text-sm">
              Coven requests {pendingRequests > 0 && <span className="text-primary">{pendingRequests} pending</span>}
            </Link>
            <Link
              to="/community"
              className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors mb-4"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> {community_notifications.backLabel}
            </Link>
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="relative">
                  <Bell className="w-6 h-6 text-primary" />
                  {unread > 0 && (
                    <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-destructive text-[9px] font-bold text-white flex items-center justify-center">
                      {unread > 9 ? '9+' : unread}
                    </span>
                  )}
                </div>
                <div>
                  <h1 className="font-heading text-2xl text-foreground">{community_notifications.pageTitle}</h1>
                  {unread > 0 && (
                    <p className="text-xs text-muted-foreground mt-0.5">{unread} unread</p>
                  )}
                </div>
              </div>

              {unread > 0 && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={markAllRead}
                  disabled={markingAll}
                  className="gap-1.5 text-xs border-border"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  {community_notifications.markAllRead}
                </Button>
              )}
            </div>
          </div>
        </div>

        <div className="max-w-2xl mx-auto px-4 py-8">
          {readFeedback && (
            <p role={readFeedback.error ? 'alert' : 'status'}
              className={`mb-4 rounded-lg border px-3 py-2 text-sm ${readFeedback.error
                ? 'border-destructive/30 bg-destructive/5 text-destructive'
                : 'border-primary/30 bg-primary/5 text-foreground'}`}>
              {readFeedback.message}
            </p>
          )}
          {session?.user?.id && <MyCoven key={session.user.id} currentUserId={session.user.id} requestsOnly />}
          {loading && notifications.length === 0 ? (
            <div className="space-y-3">
              {[...Array(5)].map((_, i) => (
                <Skeleton key={i} className="h-20 rounded-xl" />
              ))}
            </div>
          ) : notifications.length === 0 ? (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="rounded-xl border border-border bg-card p-12 text-center"
            >
              <Sparkles className="w-8 h-8 text-primary/40 mx-auto mb-3" />
              <h2 className="font-heading text-lg text-foreground mb-1">{community_notifications.emptyTitle}</h2>
              <p className="text-sm text-muted-foreground">{community_notifications.emptyText}</p>
            </motion.div>
          ) : (
            <>
              <AnimatePresence mode="popLayout">
                <div className="space-y-2">
                  {notifications.map((n) => (
                    <NotifRow
                      key={n.id}
                      notif={n}
                      mutedPostIds={mutedPostIds}
                      onRead={markRead}
                      onToggleMute={toggleMute}
                    />
                  ))}
                </div>
              </AnimatePresence>

              {hasMore && (
                <div className="mt-6 text-center">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={loadMore}
                    disabled={loading}
                    className="border-border text-muted-foreground"
                  >
                    {loading ? 'Loading…' : 'Load more'}
                  </Button>
                </div>
              )}
            </>
          )}
        </div>
      </main>
    </>
  );
}
