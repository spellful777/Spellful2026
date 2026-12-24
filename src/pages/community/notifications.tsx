import { uploadedMediaUrl } from '@/lib/native-api';
import { COMMUNITY_REQUESTS } from '@/lib/community-navigation';
import { useSocialSummary } from '@/hooks/useSocialSummary';
import { useState, useEffect, useCallback, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { markCommunityNotificationsRead } from '@/lib/notification-state';
import { activityDestination, activityDestinationLabel, activityMessage } from '@/lib/activity-destination';
import { Link, useNavigate } from 'react-router';
import { Helmet } from '@dr.pogodin/react-helmet';
import {
  ArrowLeft, Bell, BellOff, CheckCheck, Heart,
  MessageSquare, AtSign, CheckCircle2, Sparkles, UserPlus, ChevronRight, UsersRound,
} from 'lucide-react';
import { useSession } from '@/lib/auth/auth-client';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { formatDistanceToNow, isToday, isYesterday, isThisWeek } from 'date-fns';
import { community_notifications } from 'virtual:content';

// ── Types ─────────────────────────────────────────────────────────────────────

interface CommunityNotification {
  id: number;
  type: 'first_post' | 'owl' | 'owl_staff' | 'unavailable' | 'conversation' | 'direct_reply' | 'reply' | 'like' | 'mention' | 'follow_up' | 'answer' | 'follow' | 'system' | 'accepted' | 'mod_notice';
  href?: string | null;
  postId: number | null;
  replyId: number | null;
  message: string | null;
  preview?: string | null;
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

type ActivityFilter = 'all' | 'unread';

function activityGroup(createdAt: string) {
  const date = new Date(createdAt);
  if (isToday(date)) return 'Today';
  if (isYesterday(date)) return 'Yesterday';
  if (isThisWeek(date)) return 'This week';
  return 'Earlier';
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
    case 'first_post': return <Sparkles className={`${cls} text-primary`} />;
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
  page,
  filter,
}: {
  notif: CommunityNotification;
  mutedPostIds: Set<number>;
  onRead: (notification: CommunityNotification) => void;
  onToggleMute: (postId: number) => void;
  page: number;
  filter: ActivityFilter;
}) {
  const isConversation = ['unavailable', 'direct_reply', 'reply', 'like'].includes(notif.type);
  const created = new Date(notif.createdAt);
  const ago = Number.isFinite(created.getTime()) ? formatDistanceToNow(created, { addSuffix: true }) : '';
  const isMuted = notif.postId ? mutedPostIds.has(notif.postId) : false;
  const destination = activityDestination(notif);
  const message = activityMessage(notif);
  const typeLabel = notif.type === 'owl_staff' ? 'sent a staff follow-up' : notif.type === 'owl'
    ? destination?.startsWith('/messages') ? 'sent you a private message' : 'sent you an update'
    : notif.type === 'unavailable' ? 'Unavailable'
    : notif.type === 'first_post' ? 'shared their first post'
    : notif.type === 'conversation' ? 'New replies'
    : notif.type === 'direct_reply' ? 'replied directly to you'
    : notif.type === 'follow_up' ? 'Follow-up'
    : notif.type === 'accepted' ? 'accepted your answer'
    : notif.type === 'mod_notice' ? 'sent an account update'
    : community_notifications.types[notif.type] ?? community_notifications.types.system;

  const handleClick = () => {
    window.history.replaceState({
      ...window.history.state,
      activityY: window.scrollY,
      activityPages: page,
      activityFilter: filter,
    }, '');
    if (!notif.isRead) onRead(notif);
  };

  const content = <>
    {!isConversation && <span className="block text-sm text-foreground leading-snug break-words">
      {notif.actorName && <span className="font-semibold">{notif.actorName}</span>}{' '}
      <span className="text-muted-foreground">{typeLabel}</span>
    </span>}
    {message && <span className={`mt-0.5 block whitespace-pre-wrap break-words text-sm leading-relaxed ${notif.type === 'unavailable' ? 'text-muted-foreground' : 'text-foreground'}`}>{message}</span>}
    {notif.preview && <span className="mt-1 block border-l-2 border-primary/50 pl-2 text-sm leading-relaxed text-foreground line-clamp-3 break-words">{notif.preview}</span>}
  </>;

  return (
    <article data-activity-row={notif.id} data-unread={!notif.isRead || undefined}
      className="activity-item group relative flex items-start gap-3 px-3 py-3 sm:px-4">
      {!notif.isRead && <span className="sr-only">Unread activity</span>}
      <div className="relative shrink-0" aria-hidden="true">
        {notif.actorImage ? <img src={uploadedMediaUrl(notif.actorImage)} alt="" loading="lazy"
          className="size-10 rounded-full object-cover sm:size-11" />
          : <div className="grid size-10 place-items-center rounded-full bg-muted sm:size-11"><NotifIcon type={notif.type} /></div>}
        {notif.actorImage && <span className="activity-type-icon"><NotifIcon type={notif.type} /></span>}
      </div>

      <div className="flex-1 min-w-0">
        {destination ? <Link
          to={destination}
          state={{ fromActivity: true }}
          onClick={handleClick}
          className="block after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-primary"
        >
          <span className="sr-only">{activityDestinationLabel(destination, notif.replyId)}: </span>
          {content}
        </Link> : <div>{content}</div>}

        <div className="activity-item-meta flex flex-wrap items-center gap-x-3">
          {ago && <time dateTime={notif.createdAt} className="text-xs text-muted-foreground">{ago}</time>}
          {!notif.isRead && <button
            onClick={() => onRead(notif)}
            className="relative z-10 min-h-11 min-w-11 text-xs font-medium text-primary hover:underline focus-visible:outline-primary"
          >Mark read</button>}
          {notif.postId && <button
            onClick={() => onToggleMute(notif.postId!)}
            className="relative z-10 min-h-11 text-xs text-muted-foreground hover:text-foreground flex items-center gap-1 focus-visible:outline-primary"
          >
            {isMuted
              ? <><Bell className="w-3 h-3" /> {community_notifications.unmuteThreadLabel}</>
              : <><BellOff className="w-3 h-3" /> {community_notifications.muteThreadLabel}</>}
          </button>}
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-1 pt-1" aria-hidden="true">
        {!notif.isRead && <span className="size-2 rounded-full bg-primary" />}
        {destination && <ChevronRight className="size-4 text-muted-foreground group-hover:text-primary" />}
      </div>
    </article>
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
  const [filter, setFilter] = useState<ActivityFilter>(() => typeof window !== 'undefined' && window.history.state?.activityFilter === 'unread' ? 'unread' : 'all');
  const [loadError, setLoadError] = useState(false);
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
    setLoadError(false);
    try {
      const res = await fetch(`/api/community/notifications?page=${p}`, { cache: 'no-store' });
      if (!res.ok) throw new Error('Unable to load activity');
      const data = await res.json() as NotifResponse;
      if (version !== loadVersion.current) return false;
      setNotifications((prev) => append ? [...prev, ...data.notifications] : data.notifications);
      setUnread(data.unread);
      setMutedPostIds(previous => new Set([...(append ? previous : []), ...data.notifications.flatMap(row => row.muted && row.postId ? [row.postId] : [])]));
      setHasMore(data.notifications.length === 30);
      setPage(p);
      return true;
    } catch {
      if (version === loadVersion.current) setLoadError(true);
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
    try {
      const res = await fetch('/api/community/mute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ postId, muted: !mutedPostIds.has(postId) }),
      });
      if (!res.ok) throw new Error('Could not update thread');
      const data = await res.json() as { muted: boolean };
      setMutedPostIds((prev) => {
        const next = new Set(prev);
        if (data.muted) next.add(postId); else next.delete(postId);
        return next;
      });
    } catch {
      setReadFeedback({ error: true, message: 'Could not update this thread. Please try again.' });
    }
  };

  const loadMore = () => {
    if (!loading) void load(page + 1, true);
  };
  const visible = filter === 'unread' ? notifications.filter(notification => !notification.isRead) : notifications;
  const groups = new Map<string, CommunityNotification[]>();
  for (const notification of visible) {
    const group = activityGroup(notification.createdAt);
    const rows = groups.get(group) ?? [];
    rows.push(notification);
    groups.set(group, rows);
  }

  return (
    <>
      <Helmet>
        <title>{community_notifications.pageTitle} — Spellful Community</title>
        <meta name="description" content="Your Spellful Community notifications — replies, likes, and mentions." />
        <meta name="robots" content="noindex" />
      </Helmet>

      <main className="activity-inbox mx-auto min-h-[70vh] max-w-2xl px-3 pb-8 pt-3 sm:px-5 md:pt-6">
        <header className="activity-topbar">
          <Link to="/community" aria-label={community_notifications.backLabel}
            className="activity-back grid size-11 shrink-0 place-items-center rounded-full border border-border bg-card text-muted-foreground hover:text-primary">
            <ArrowLeft className="size-5" aria-hidden="true" />
          </Link>
          <div className="min-w-0 flex-1">
            <h1 className="activity-title font-heading text-2xl leading-tight text-foreground">{community_notifications.pageTitle}</h1>
            <p className="text-xs text-muted-foreground">{unread > 0 ? `${unread} unread` : 'Notifications'}</p>
          </div>
          {unread > 0 && <Button variant="ghost" size="sm" onClick={markAllRead} disabled={markingAll}
            className="min-h-11 shrink-0 gap-1.5 px-2 text-xs text-primary" aria-label={community_notifications.markAllRead}>
            <CheckCheck className="size-4" aria-hidden="true" /> <span>Mark all read</span>
          </Button>}
        </header>

        <Link to={COMMUNITY_REQUESTS} aria-label="View Coven requests" className="activity-requests group flex min-h-16 items-center gap-3 rounded-xl border border-border bg-card px-3 py-2 sm:px-4">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-primary/10 text-primary"><UsersRound className="size-5" aria-hidden="true" /></span>
          <span className="min-w-0 flex-1">
            <strong className="block text-sm font-medium text-foreground">Coven requests</strong>
            <span className="block text-xs text-muted-foreground">{pendingRequests ? `${pendingRequests} pending ${pendingRequests === 1 ? 'invitation' : 'invitations'}` : 'No pending invitations'}</span>
          </span>
          {pendingRequests > 0 && <span className="rounded-full bg-primary px-2 py-0.5 text-xs font-semibold text-primary-foreground">{pendingRequests > 99 ? '99+' : pendingRequests}</span>}
          <ChevronRight className="size-4 shrink-0 text-muted-foreground group-hover:text-primary" aria-hidden="true" />
        </Link>

        <div className="activity-filter mt-3 grid grid-cols-2 gap-1 rounded-full border border-border bg-card/70 p-1" role="group" aria-label="Filter activity">
          <button type="button" aria-pressed={filter === 'all'} onClick={() => setFilter('all')} className="min-h-11 rounded-full text-sm font-medium">All</button>
          <button type="button" aria-pressed={filter === 'unread'} onClick={() => setFilter('unread')} className="min-h-11 rounded-full text-sm font-medium">Unread {unread > 0 && <span className="ml-1 text-xs">({unread})</span>}</button>
        </div>

        {readFeedback && <p role={readFeedback.error ? 'alert' : 'status'}
          className={`mt-3 rounded-lg border px-3 py-2 text-sm ${readFeedback.error ? 'border-destructive/30 bg-destructive/5 text-destructive' : 'border-primary/30 bg-primary/5 text-foreground'}`}>
          {readFeedback.message}
        </p>}

        <div className="mt-3 space-y-4">
          {loading && notifications.length === 0 ? <div className="space-y-1 rounded-xl border border-border bg-card p-3" aria-label="Loading activity">
            {Array.from({ length: 4 }, (_, index) => <Skeleton key={index} className="h-16 rounded-lg" />)}
          </div> : loadError && !notifications.length ? <div role="alert" className="rounded-xl border border-border bg-card p-4 text-center">
            <p className="text-sm">Couldn't load your activity.</p>
            <Button variant="ghost" onClick={() => void load(1)} className="mt-1 min-h-11 text-primary">Try again</Button>
          </div> : visible.length === 0 ? <div className="flex flex-col items-center rounded-xl border border-border bg-card px-4 py-6 text-center">
            <span className="mb-2 grid size-11 place-items-center rounded-full bg-primary/10 text-primary"><Bell className="size-5" aria-hidden="true" /></span>
            <h2 className="text-base font-semibold">{filter === 'unread' ? 'No unread activity here' : community_notifications.emptyTitle}</h2>
            <p className="mt-1 max-w-xs text-xs leading-relaxed text-muted-foreground">{filter === 'unread'
              ? (hasMore && unread > 0 ? 'Load more activity to find earlier unread notifications.' : 'You have no unread notifications in this list.')
              : community_notifications.emptyText}</p>
          </div> : Array.from(groups, ([name, rows]) => <section key={name} aria-label={name}>
            <h2 className="mb-1.5 px-1 text-xs font-semibold text-muted-foreground">{name}</h2>
            <div className="activity-list overflow-hidden rounded-xl border border-border bg-card">
              {rows.map(n => <NotifRow key={n.id} notif={n} mutedPostIds={mutedPostIds}
                onRead={markRead} onToggleMute={toggleMute} page={page} filter={filter} />)}
            </div>
          </section>)}
          {hasMore && <div className="text-center">
            <Button variant="outline" onClick={loadMore} disabled={loading} className="min-h-11 rounded-full border-border text-sm">
              {loading ? 'Loading…' : loadError ? 'Retry loading activity' : 'Load more'}
            </Button>
          </div>}
        </div>
      </main>
    </>
  );
}
