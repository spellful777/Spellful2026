import { OfficialAccountBadge } from '@/components/OfficialAccountBadge';
import { uploadedMediaUrl } from '@/lib/native-api';
import { getTrendingTopics } from '@/lib/community-trending-topics';
import { useState, useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { notificationCountsKey } from '@/lib/notification-state';
import { Link, Navigate, useLocation, useNavigate } from 'react-router';
import { Helmet } from '@dr.pogodin/react-helmet';
import { community } from 'virtual:content';
import { motion } from 'motion/react';
import {
  Wand2, Layers, Moon, Leaf, Heart, BookOpen, Sparkles, Globe,
  Bell, Bookmark, TrendingUp, MessageSquare, HelpCircle,
  Pin, Lock, Eye, ChevronRight, Search, Users, Star, Building2,
} from 'lucide-react';
import { SessionCheckRetry, useSession } from '@/lib/auth/auth-client';
import SparkCard from '@/components/SparkCard';
import PublicCommunityIntro from '@/components/PublicCommunityIntro';
import CommunitySocial from '@/components/CommunitySocial';
import { SocialWordmark } from '@/components/HomeSocialMenu';
import { SPARK_COMPOSE, COMMUNITY_FAVORITES } from '@/lib/community-navigation';
import SparkHeartButton from '@/components/SparkHeartButton';
import SparkIcon from '@/components/SparkIcon';
import SparkItLink from '@/components/SparkItLink';
import MyCoven from '@/components/MyCoven';
import { UsernameSetupModal } from '@/components/UsernameSetupModal';
import { useCommunityCategories, useCommunityPosts, useCommunityNotifications, type PostFilter } from '@/hooks/useCommunity';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { formatDistanceToNow } from 'date-fns';
import FriendUpdatesFeed from '@/components/FriendUpdatesFeed';
import SinceYouWereAwayBanner from '@/components/SinceYouWereAwayBanner';
import CovenHearth from '@/components/CovenHearth';
import { COMMUNITY_FEED, COMMUNITY_GROUPS, COMMUNITY_UPDATES } from '@/lib/community-navigation';
import CosmicPulse from "@/components/CosmicPulse";

// ── Community stats strip ─────────────────────────────────────────────────────
interface CommunityStats { onlineCount: number; registeredCount: number; }

function CommunityStatsStrip({ compact = false }: { compact?: boolean }) {
  const [stats, setStats] = useState<CommunityStats | null>(null);
  const [error, setError] = useState(false);
  const [showOnlineList, setShowOnlineList] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const res = await fetch('/api/community/stats');
        if (!res.ok) throw new Error('failed');
        const data: CommunityStats = await res.json();
        if (!cancelled) { setStats(data); setError(false); }
      } catch {
        if (!cancelled) setError(true);
      }
    }
    load();
    const interval = setInterval(load, 60_000);
    return () => { cancelled = true; clearInterval(interval); };
  }, []);

  const onlineLabel = stats
    ? stats.onlineCount === 1
      ? '1 witch online'
      : `${stats.onlineCount.toLocaleString()} witches online`
    : null;

  const memberLabel = stats
    ? stats.registeredCount === 1
      ? '1 member'
      : `${stats.registeredCount.toLocaleString()} members`
    : null;

  return (
    <div
      className={compact ? '' : 'border-b border-border'}
      style={compact ? {} : { background: 'hsl(var(--card-deep))' }}
      aria-label="Community statistics"
    >
      <div className={compact ? 'flex items-center gap-3' : 'max-w-6xl mx-auto px-5 md:px-8 py-2.5 flex items-center gap-4'}>

        {/* Witches Online — tappable */}
        <button
          type="button"
          onClick={() => setShowOnlineList((v) => !v)}
          className="flex items-center gap-1.5 group focus:outline-none"
          aria-label="See who is online"
        >
          <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full opacity-75" style={{ background: 'hsl(var(--presence-live))' }} />
            <span className="relative inline-flex rounded-full h-2 w-2" style={{ background: 'hsl(var(--presence-live))' }} />
          </span>
          {stats === null && !error ? (
            <span className="h-3 w-24 rounded animate-pulse inline-block bg-muted" aria-label="Loading online count" />
          ) : error ? (
            <span className="text-xs text-muted-foreground">— online</span>
          ) : (
            <span className="text-xs group-hover:text-primary transition-colors" style={{ fontFamily: 'var(--font-sans)', color: 'hsl(var(--muted-foreground))' }}>
              {onlineLabel}
            </span>
          )}
        </button>

        <span className="w-px h-3.5 shrink-0 bg-border" aria-hidden="true" />

        {/* Registered members */}
        <div className="flex items-center gap-1.5">
          <Users className="w-3 h-3 shrink-0" style={{ color: 'hsl(var(--accent))' }} aria-hidden="true" />
          {stats === null && !error ? (
            <span className="h-3 w-20 rounded animate-pulse inline-block bg-muted" aria-label="Loading registered count" />
          ) : error ? (
            <span className="text-xs text-muted-foreground">— members</span>
          ) : (
            <span className="text-xs" style={{ fontFamily: 'var(--font-sans)', color: 'hsl(var(--muted-foreground))' }}>
              {memberLabel}
            </span>
          )}
        </div>

      </div>

      {/* Online list popover — simple inline expand */}
      {showOnlineList && (
        <div className="max-w-6xl mx-auto px-5 md:px-8 pb-2">
          <p className="text-xs text-muted-foreground italic">
            Detailed online list coming soon — check back later.
          </p>
        </div>
      )}
    </div>
  );
}

// ── Icon map for category icons (Lucide names from seed) ──────────────────────
const ICON_MAP: Record<string, React.ComponentType<{ className?: string; style?: React.CSSProperties }>> = {
  Wand2, Layers, Moon, Leaf, Heart, BookOpen, Sparkles, Globe,
};

function CategoryIcon({ name, className, style }: { name: string; className?: string; style?: React.CSSProperties }) {
  // eslint-disable-next-line security/detect-object-injection
  const Icon = ICON_MAP[name] ?? Sparkles;
  return <Icon className={className} style={style} />;
}

// ── Filter tabs ───────────────────────────────────────────────────────────────
const FILTERS: { value: PostFilter; label: string }[] = [
  { value: 'personalized', label: 'For you' },
  { value: 'chronological', label: 'Newest first' },
  { value: 'latest', label: 'Pinned first' },
  { value: 'trending',   label: 'Trending' },
  { value: 'popular',    label: 'Popular' },
  { value: 'unanswered', label: 'Unanswered' },
  { value: 'following',  label: 'Following' },
  { value: 'mine',       label: 'My Posts' },
];

// ── Post card ─────────────────────────────────────────────────────────────────
export function PostCard({ post }: { post: ReturnType<typeof useCommunityPosts>['posts'][number] }) {
  if (post.type === 'spark') return <SparkCard post={post} />;
  const tags = post.tags ? post.tags.split(',').map((t) => t.trim()).filter(Boolean) : [];
  const ago = formatDistanceToNow(new Date(post.createdAt), { addSuffix: true });

  return (
    <article
      data-feed-post-id={post.id}
      className="group relative rounded-xl border border-border bg-card p-4 transition-colors hover:border-primary/40 focus-within:border-primary"
    >
      {/* Top row */}
      <div className="flex items-start gap-3">
        <div aria-hidden="true" className="shrink-0 mt-0.5">
          {post.authorImage ? (
            <img loading="lazy" src={uploadedMediaUrl(post.authorImage)} alt="" className="w-8 h-8 rounded-full object-cover hover:ring-2 hover:ring-primary/50 transition-all" />
          ) : (
            <div className="w-8 h-8 rounded-full bg-muted flex items-center justify-center text-xs font-semibold text-muted-foreground hover:ring-2 hover:ring-primary/50 transition-all">
              {(post.authorName ?? '?')[0].toUpperCase()}
            </div>
          )}
        </div>

        <div className="flex-1 min-w-0">
          {/* Meta row */}
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground mb-1">
            {post.authorUsername ? (
              <Link
                to={`/u/${post.authorUsername}`}
                className="relative z-10 rounded font-medium text-foreground/70 hover:text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
              >
                {post.authorName ?? post.authorUsername}
              </Link>
            ) : <span>{post.authorName ?? 'Unknown'}</span>}
            <OfficialAccountBadge official={post.authorOfficial} />
            <span>·</span>
            <span>{ago}</span>
            {post.categoryName && (
              <>
                <span>·</span>
                <span className="text-accent">{post.categoryName}</span>
              </>
            )}
            {post.isPinned && <Pin className="w-3 h-3 text-primary" />}
            {post.isLocked && <Lock className="w-3 h-3 text-muted-foreground" />}
          </div>

          {/* Title */}
          <div className="flex items-start gap-2">
            {post.type === 'question' && (
              <HelpCircle className="w-4 h-4 text-accent shrink-0 mt-0.5" />
            )}
            <h3 className="text-sm font-semibold text-foreground group-hover:text-primary transition-colors leading-snug line-clamp-2">
              <Link
                to={`/community/post/${post.id}`}
                className="after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-primary"
              >
                {post.title}
              </Link>
            </h3>
            {post.acceptedReplyId && (
              <Badge variant="outline" className="shrink-0 text-[10px] border-[hsl(var(--success))] text-[hsl(var(--success))] px-1.5 py-0">
                Solved
              </Badge>
            )}
          </div>

          {post.preview && (
            <p className="mt-1 line-clamp-3 break-words text-sm text-muted-foreground">{post.preview}</p>
          )}

          {/* Tags */}
          {tags.length > 0 && (
            <div className="flex flex-wrap gap-1 mt-1.5">
              {tags.slice(0, 4).map((tag) => (
                <Link key={tag} to={`/community/search?tag=${encodeURIComponent(tag)}`} className="relative z-10 rounded-full bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground hover:underline">
                  #{tag}
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>

      {post.imageUrl && /^https:\/\//i.test(post.imageUrl) && (
        <img
          src={post.imageUrl}
          alt="Image attached to the post"
          loading="lazy"
          referrerPolicy="no-referrer"
          className="mt-3 aspect-video w-full rounded-lg bg-muted object-contain"
        />
      )}

      {/* Stats row */}
      <div className="flex items-center gap-4 mt-2.5 pl-11 text-xs text-muted-foreground">
        <SparkHeartButton regularLike postId={post.id} liked={post.liked} likeCount={post.likeCount} />
        {!!post.likedBy?.length && <span className="text-xs text-muted-foreground">
          Liked by {post.likedBy.join(', ')}{post.likeCount > post.likedBy.length ? ` and ${post.likeCount - post.likedBy.length} others` : ''}
        </span>}
        <span className="flex items-center gap-1">
          <MessageSquare className="w-3 h-3" /> {post.replyCount}
        </span>
        <span className="flex items-center gap-1">
          <Eye className="w-3 h-3" /> {post.viewCount}
        </span>
      </div>
    </article>
  );
}

// ── Trending sidebar ──────────────────────────────────────────────────────────
function TrendingSidebar({ onSelectTrending }: { onSelectTrending: () => void }) {
  const { posts, loading, error, reload } = useCommunityPosts('trending', undefined, 1, undefined, true, 'discussion');
  const top = posts.slice(0, 5);
  const topics = getTrendingTopics(posts);

  return (
    <aside className="space-y-4">
      <div className="rounded-xl border border-border bg-card p-4">
        <h3 className="text-sm font-semibold text-foreground flex items-center gap-2 mb-3">
          <TrendingUp className="w-4 h-4 text-primary" /> {community.sidebar.trendingTitle}
        </h3>
        <p className="mb-3 text-xs text-muted-foreground">Active discussions started in the past week.</p>
        {loading ? (
          <div className="space-y-2">
            {[...Array(5)].map((_, i) => <Skeleton key={i} className="h-8 w-full" />)}
          </div>
        ) : error ? (
          <Button size="sm" variant="outline" onClick={reload}>Retry trending discussions</Button>
        ) : top.length === 0 ? (
          <p className="text-xs text-muted-foreground">{community.sidebar.trendingEmpty}</p>
        ) : (
          <ol className="space-y-2">
            {top.map((p) => (
              <li key={p.id}>
                <Link to={`/community/post/${p.id}`} className="block rounded p-1 hover:bg-muted focus-visible:outline focus-visible:outline-primary">
                  <span className="text-xs text-foreground/80 group-hover:text-primary transition-colors line-clamp-2 leading-snug">
                    {p.title}
                  </span>
                  <span className="block text-xs text-muted-foreground">{p.replyCount ?? 0} replies · {p.likeCount ?? 0} likes</span>
                </Link>
              </li>
            ))}
          </ol>
        )}
        {top.length > 0 && <Button size="sm" variant="ghost" onClick={onSelectTrending}>See trending discussions</Button>}
      </div>

      {!loading && !error && topics.length > 0 && (
        <section className="rounded-xl border border-border bg-card p-4">
          <h3 className="mb-2 text-sm font-semibold">Trending topics</h3>
          <p className="mb-3 text-xs text-muted-foreground">Tags appearing in active discussions this week.</p>
          <ul className="flex flex-wrap gap-2">
            {topics.map(({ tag, count }) => (
              <li key={tag}>
                <Link
                  to={`/community/search?tag=${encodeURIComponent(tag)}`}
                  className="inline-flex items-center gap-1 rounded-full border border-border px-2 py-1 text-xs hover:border-primary focus-visible:outline focus-visible:outline-primary"
                >
                  <span>#{tag}</span>
                  <span className="sr-only">{count} {count === 1 ? 'trending discussion' : 'trending discussions'}</span>
                  <span aria-hidden="true" className="text-muted-foreground">{count}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Quick links */}
      <div className="rounded-xl border border-border bg-card p-5">
        <h3 className="text-sm font-semibold text-foreground mb-4 flex items-center gap-2">
          <Lock className="w-3.5 h-3.5" style={{ color: 'hsl(var(--primary))' }} />
          {community.sidebar.quickLinksTitle}
        </h3>
        <nav className="space-y-1.5">
          {[
            { to: COMMUNITY_FAVORITES, icon: Bookmark, label: 'Favorites', desc: 'Your saved Posts and discussions' },
            { to: '/community/notifications', icon: Bell, label: 'Notifications', desc: 'Replies & mentions' },
            { to: SPARK_COMPOSE, icon: SparkIcon, label: 'Post it', desc: 'Start a conversation' },
            { to: '/creators', icon: Star, label: 'Creators', desc: 'Browse verified creators' },
            { to: '/organizations', icon: Building2, label: 'Organizations', desc: 'Shops, studios & collectives' },
          ].map(({ to, icon: Icon, label, desc }) => (
            <Link
              key={to}
              to={to}
              className="flex items-center gap-3 rounded-lg px-3 py-3 transition-colors hover:bg-muted group"
              style={{ border: '1px solid transparent' }}
              onMouseEnter={(e) => (e.currentTarget.style.borderColor = 'hsl(var(--border))')}
              onMouseLeave={(e) => (e.currentTarget.style.borderColor = 'transparent')}
            >
              <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                style={{ background: 'hsl(var(--muted))' }}>
                <Icon className="w-4 h-4" style={{ color: 'hsl(var(--primary))' }} />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold text-foreground group-hover:text-primary transition-colors">{label}</p>
                <p className="text-[10px] text-muted-foreground leading-tight">{desc}</p>
              </div>
              <ChevronRight className="w-3.5 h-3.5 text-muted-foreground/50 shrink-0" />
            </Link>
          ))}
        </nav>
      </div>
    </aside>
  );
}

const COMMUNITY_VIEWS = [
  { view: 'feed', label: 'Feed', to: COMMUNITY_FEED, icon: Heart },
  { view: 'updates', label: 'Updates', to: COMMUNITY_UPDATES, icon: Bell },
  { view: 'groups', label: 'Groups', to: COMMUNITY_GROUPS, icon: MessageSquare },
  { view: 'coven', label: 'Coven', to: '/community?view=coven', icon: Users },
  { view: 'hearth', label: 'Hearth', to: '/community?view=hearth', icon: Sparkles },
] as const;

// ── Main page ─────────────────────────────────────────────────────────────────
export default function CommunityPage() {
  const { session, isPending, sessionCheckFailed } = useSession();
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  const view = params.get('view');
  const publicFeed = (!view || view === 'feed') && !['following', 'friends'].includes(params.get('filter') ?? '');
  if (isPending) return <main className="community-social mx-auto min-h-screen max-w-2xl space-y-2 px-3 pt-2">
    <SocialWordmark />
    {publicFeed && <PublicCommunityIntro />}
    <p role="status" className="text-sm text-muted-foreground">Loading Coven…</p>
  </main>;
  if (params.get('compose') === '1' && !session) {
    if (sessionCheckFailed) return <SessionCheckRetry />;
    return <Navigate replace to={'/login?redirect=' + encodeURIComponent(location.pathname + location.search)} />;
  }
  if (!view || ['feed', 'forums', 'groups', 'following', 'friends'].includes(view)) {
    if (!session && sessionCheckFailed && ([view, new URLSearchParams(location.search).get('filter')].some(value => value === 'following' || value === 'friends'))) return <SessionCheckRetry />;
    return <CommunitySocial key={(session?.user.id ?? 'guest') + location.key}
      viewer={session?.user.id} image={session?.user.image} username={(session?.user as {username?: string})?.username}
      forums={view === 'groups' || view === 'forums'} />;
  }
  if (!session) {
    if (sessionCheckFailed) return <SessionCheckRetry />;
    const destination = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/login?redirect=${destination}`} replace />;
  }
  if (view === 'coven') return <main key={session.user.id} className="mx-auto min-h-screen max-w-2xl px-4 pb-20 pt-3">
    <Helmet><title>My Coven | Spellful</title><meta name="robots" content="noindex" /></Helmet>
    {!(session.user as { username?: string }).username && <UsernameSetupModal onComplete={() => window.location.reload()} />}
    <div className="flex items-center justify-between">
      <h1 className="font-heading text-3xl">My Coven</h1>
      <Link to="/messages" className="social-primary">Messages</Link>
    </div>
    <nav aria-label="Coven activities" className="my-3 grid grid-cols-2 gap-2">
      {[
        ['/circles', 'Coven Circles', 'Join a gathering or host one'],
        ['/community/discover', 'Find people', 'Explore shared interests'],
        ['/community?view=forums', 'Forums', 'Browse discussions'],
        ['/community/notifications', 'Activity', 'Replies and mentions'],
      ].map(([path, title, detail]) =>
        <Link key={path} to={path} className="rounded-xl border border-primary/25 bg-card p-3">
          <span className="font-heading text-lg text-primary">{title}</span>
          <span className="block text-xs leading-relaxed text-muted-foreground">{detail}</span>
        </Link>)}
    </nav>
    <MyCoven currentUserId={session.user.id} />
    <div className="flex flex-wrap items-center justify-center gap-x-4 text-sm text-primary">
      <Link className="inline-flex min-h-11 items-center" to="/community?view=hearth">Hearth</Link>
      <Link className="inline-flex min-h-11 items-center" to="/community?view=updates">Friend updates</Link>
      <Link className="inline-flex min-h-11 items-center" to="/community/help/safety">Safety</Link>
      <Link className="inline-flex min-h-11 items-center" to="/about#support">Contact support</Link>
    </div>
  </main>;
  return <MemberCommunity key={session.user.id} session={session} />;
}

function MemberCommunity({ session }: { session: NonNullable<ReturnType<typeof useSession>['session']> }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();
  const [filter, setFilter] = useState<PostFilter>('latest');
  const [activeCategory, setActiveCategory] = useState<string | undefined>(undefined);
  const [groupPage, setGroupPage] = useState(1);
  const [feedPage, setFeedPage] = useState(1);
  const [search, setSearch] = useState('');
  const [hasNewFeedPosts, setHasNewFeedPosts] = useState(false);
  const [catExpanded, setCatExpanded] = useState(false);
  const requestedView = new URLSearchParams(location.search).get('view');
  const view = COMMUNITY_VIEWS.find((item) => item.view === requestedView)?.view ?? 'feed';

  const isFeed = view === 'feed';
  const showPosts = isFeed || view === 'groups';
  const postFilter = isFeed ? 'following' : filter;
  const page = isFeed ? feedPage : groupPage;
  const setPage = isFeed ? setFeedPage : setGroupPage;
  const { categories, loading: catsLoading } = useCommunityCategories();
  const { posts, total, pages, loading: postsLoading, error: postsError, reload: reloadPosts, newestId } =
    useCommunityPosts(postFilter, isFeed ? undefined : activeCategory, page, isFeed ? 'newest' : undefined, showPosts && !!session, isFeed ? 'spark' : 'discussion');
  const unread = useCommunityNotifications();

  useEffect(() => {
    setHasNewFeedPosts(false);
    if (!isFeed || !session?.user?.id || feedPage !== 1 || newestId === undefined || postsLoading || postsError) return;
    const controller = new AbortController();
    async function checkForPosts() {
      if (document.hidden) return;
      try {
        const response = await fetch(`/api/community/posts?filter=following&kind=spark&afterId=${newestId}`, {
          signal: controller.signal,
          cache: 'no-store',
        });
        if (!response.ok) return;
        const result = await response.json() as { hasNewPosts?: boolean };
        if (result.hasNewPosts && !controller.signal.aborted) setHasNewFeedPosts(true);
      } catch {
        // Leave the current feed available if the background check fails.
      }
    }
    const timer = setInterval(() => { void checkForPosts(); }, 45_000);
    return () => { controller.abort(); clearInterval(timer); };
  }, [isFeed, session?.user?.id, feedPage, newestId, postsLoading, postsError]);

  // Advance community feed cursor — marks current posts as seen in the feed banner.
  // Called on mount AND when the user dismisses the since-you-were-away banner.
  const advanceCursor = () => {
    void fetch('/api/notifications/community-cursor', { method: 'POST', credentials: 'include' })
      .then(response => {
        if (response.ok) return queryClient.invalidateQueries({ queryKey: notificationCountsKey(session.user.id), exact: true });
      }).catch(() => undefined);
  };

  useEffect(() => {
    if (!session?.user?.id) return;
    // Delay cursor advance by 3 s so the banner has time to appear and be read
    const timer = setTimeout(advanceCursor, 3_000);
    return () => clearTimeout(timer);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.user?.id]);

  const needsUsername = !(session.user as { username?: string }).username;

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (search.trim()) navigate(`/community/search?q=${encodeURIComponent(search.trim())}`);
  };

  const handleFilterChange = (f: PostFilter) => {
    setFilter(f);
    setGroupPage(1);
  };

  const handleCategoryChange = (slug: string | undefined) => {
    setActiveCategory(slug);
    setGroupPage(1);
  };

  return (
    <>
      {/* Username setup gate */}
      {needsUsername && (
        <UsernameSetupModal onComplete={() => { /* session will refresh on next render */ window.location.reload(); }} />
      )}

      <Helmet>
        <title>Spellful Community — Connect with Fellow Witches</title>
        <meta name="description" content="Join the Spellful community — discuss witchcraft, tarot, astrology, and moon magic. Share spells, ask questions, post polls, and connect with fellow practitioners in a welcoming, moderated space." />
        <meta name="robots" content="noindex" />
        <meta property="og:title" content="Spellful Community — Connect with Fellow Witches" />
        <meta property="og:description" content="Join the Spellful community — discuss witchcraft, tarot, astrology, and moon magic with fellow practitioners." />
        <meta property="og:type" content="website" />
        <meta property="og:url" content="https://spellful.com/community" />
        <meta property="og:image" content="https://spellful.com/airo-assets/images/pages/community/og-image" />
        <meta property="og:image:secure_url" content="https://spellful.com/airo-assets/images/pages/community/og-image" />
        <meta property="og:image:width" content="1200" />
        <meta property="og:image:height" content="630" />
        <meta property="og:image:type" content="image/png" />
        <meta property="og:image:alt" content="Spellful Community — Connect with Fellow Witches" />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content="Spellful Community — Connect with Fellow Witches" />
        <meta name="twitter:description" content="Discuss witchcraft, tarot, astrology, and moon magic with fellow practitioners." />
        <meta name="twitter:image" content="https://spellful.com/airo-assets/images/pages/community/og-image" />
      </Helmet>

      <main className="coven-community min-h-screen">
        {/* ── Magical Hero header ── */}
        <section
          className="coven-hero relative overflow-hidden border-b border-border"
        >
          {/* Radial glow behind logo */}
          <div
            className="absolute inset-0 pointer-events-none"
            aria-hidden="true"
            style={{ background: `radial-gradient(ellipse 60% 50% at 50% 36%, hsl(var(--hero-lavender) / 0.2) 0%, transparent 70%)` }}
          />

          {/* Animated SVG — energy trails + twinkling stars */}
          <svg
            className="absolute inset-0 w-full h-full pointer-events-none"
            aria-hidden="true"
            preserveAspectRatio="xMidYMid slice"
          >
            <defs>
              <linearGradient id="tgL" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%"   stopColor="hsl(270 52% 64%)" stopOpacity="0" />
                <stop offset="45%"  stopColor="hsl(270 52% 64%)" stopOpacity="0.6" />
                <stop offset="75%"  stopColor="hsl(44 54% 54%)"  stopOpacity="0.4" />
                <stop offset="100%" stopColor="hsl(44 54% 54%)"  stopOpacity="0" />
              </linearGradient>
              <linearGradient id="tgR" x1="100%" y1="0%" x2="0%" y2="0%">
                <stop offset="0%"   stopColor="hsl(270 52% 64%)" stopOpacity="0" />
                <stop offset="45%"  stopColor="hsl(270 52% 64%)" stopOpacity="0.6" />
                <stop offset="75%"  stopColor="hsl(44 54% 54%)"  stopOpacity="0.4" />
                <stop offset="100%" stopColor="hsl(44 54% 54%)"  stopOpacity="0" />
              </linearGradient>
              <style>{`
                @media (prefers-reduced-motion: reduce) { .sa { animation: none !important; } }
                .tl { stroke:url(#tgL); stroke-width:1.5; fill:none; stroke-dasharray:300; stroke-dashoffset:300;
                      animation: tDraw 9s ease-in-out infinite; }
                .tr { stroke:url(#tgR); stroke-width:1.5; fill:none; stroke-dasharray:300; stroke-dashoffset:300;
                      animation: tDraw 11s ease-in-out 1.8s infinite; }
                @keyframes tDraw {
                  0%  { stroke-dashoffset:300; opacity:0; }
                  12% { opacity:1; }
                  55% { stroke-dashoffset:0; opacity:0.85; }
                  78% { stroke-dashoffset:-300; opacity:0; }
                  100%{ stroke-dashoffset:-300; opacity:0; }
                }
                .tw  { animation: twk 3.5s ease-in-out infinite; }
                .tw2 { animation: twk 4.2s ease-in-out 0.8s infinite; }
                .tw3 { animation: twk 2.9s ease-in-out 1.5s infinite; }
                .tw4 { animation: twk 5.1s ease-in-out 0.4s infinite; }
                .tw5 { animation: twk 3.8s ease-in-out 2.1s infinite; }
                .tw6 { animation: twk 4.6s ease-in-out 1.0s infinite; }
                .tw7 { animation: twk 3.1s ease-in-out 2.7s infinite; }
                .tw8 { animation: twk 6.0s ease-in-out 1.2s infinite; }
                .tw9 { animation: twk 2.7s ease-in-out 3.3s infinite; }
                .tw10{ animation: twk 4.9s ease-in-out 0.6s infinite; }
                .tw11{ animation: twk 3.6s ease-in-out 2.2s infinite; }
                .tw12{ animation: twk 5.3s ease-in-out 1.7s infinite; }
                @keyframes twk {
                  0%,100%{ opacity:0.12; transform:scale(0.65); }
                  50%    { opacity:1;    transform:scale(1.2);  }
                }
                .mglow { animation: mp 6s ease-in-out infinite; }
                @keyframes mp {
                  0%,100%{ opacity:0.2; }
                  50%    { opacity:0.55; }
                }
                .shimmer { animation: shim 12s ease-in-out 5s infinite; }
                @keyframes shim {
                  0%,100%{ opacity:0; transform:translateX(-130%); }
                  8%     { opacity:0.2; }
                  22%    { opacity:0;  transform:translateX(130%); }
                  23%,99%{ opacity:0;  transform:translateX(-130%); }
                }
              `}</style>
            </defs>

            {/* Left energy trail */}
            <path className="tl sa" d="M -40,155 C 80,115 150,195 240,145 C 300,108 340,158 400,118" />
            {/* Right energy trail — mirrored */}
            <g style={{ transform: 'scaleX(-1)', transformOrigin: '50% 0' }}>
              <path className="tr sa" d="M -40,155 C 80,115 150,195 240,145 C 300,108 340,158 400,118" />
            </g>

            {/* Twinkling four-pointed stars */}
            {([
              [18,22,3.5,'hsl(270 60% 97%)','tw'],   [28,55,2.5,'hsl(270 45% 79%)','tw2'],
              [12,68,2,  'hsl(44 54% 54%)', 'tw3'],  [35,15,2,  'hsl(270 60% 97%)','tw4'],
              [42,72,3,  'hsl(270 45% 79%)','tw5'],  [58,18,2.5,'hsl(44 54% 54%)', 'tw6'],
              [65,70,2,  'hsl(270 60% 97%)','tw7'],  [72,30,3,  'hsl(270 45% 79%)','tw8'],
              [80,58,2,  'hsl(44 54% 54%)', 'tw9'],  [88,20,3.5,'hsl(270 60% 97%)','tw10'],
              [22,40,2,  'hsl(270 45% 79%)','tw11'], [78,75,2.5,'hsl(270 60% 97%)','tw12'],
            ] as [number,number,number,string,string][]).map(([cx,cy,r,fill,cls], i) => (
              <g key={i} className={`sa ${cls}`} fill={fill} style={{ transformOrigin: `${cx}% ${cy}%` }}>
                <rect x={`${cx}%`} y={`${cy}%`} width={r*0.44} height={r*2} rx={r*0.15}
                  transform={`translate(-${r*0.22},-${r})`} />
                <rect x={`${cx}%`} y={`${cy}%`} width={r*2} height={r*0.44} rx={r*0.15}
                  transform={`translate(-${r},-${r*0.22})`} />
              </g>
            ))}
          </svg>

          {/* ── Visible content ── */}
          <div className="relative max-w-5xl mx-auto px-5 md:px-8 pt-10 pb-0 md:pt-14 flex flex-col items-center text-center">

            {/* Logo + shimmer + moon glow */}
            <div className="relative mb-5 md:mb-6" style={{ maxWidth: 'min(320px, 70vw)', width: '100%' }}>
              {/* Moon glow — sits behind the logo, outside overflow-hidden so no rect clip */}
              <div
                className="absolute pointer-events-none mglow sa"
                aria-hidden="true"
                style={{
                  top: '-8%', left: '50%',
                  transform: 'translateX(-50%)',
                  width: '30%', height: '30%',
                  borderRadius: '50%',
                  background: 'transparent',
                  boxShadow: `0 0 32px 16px hsl(var(--hero-lavender-soft) / 0.35)`,
                  zIndex: 0,
                }}
              />
              {/* Official Spellful logo — overflow-hidden on this wrapper clips only the shimmer */}
              <div className="relative overflow-hidden" style={{ zIndex: 1 }}>
                <img
                  src="/airo-assets/images/logo/horizontal"
                  alt="Spellful"
                  className="block w-full h-auto object-contain"
                  style={{
                    filter: `drop-shadow(0 0 20px hsl(var(--hero-lavender) / 0.5)) drop-shadow(0 0 8px hsl(var(--hero-gold) / 0.3))`,
                  }}
                  loading="eager"
                  fetchPriority="high"
                />
                {/* Shimmer sweep — clipped to logo bounds only */}
                <div
                  className="absolute inset-0 pointer-events-none shimmer sa"
                  aria-hidden="true"
                  style={{ background: `linear-gradient(105deg, transparent 30%, hsl(var(--hero-moonlight) / 0.25) 50%, transparent 70%)` }}
                />
              </div>
            </div>

            {/* Heading + subtitle */}
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.15, ease: 'easeOut' as const }}
              className="mb-7 md:mb-8"
            >
              <h1 className="font-heading text-2xl md:text-3xl lg:text-4xl mb-2.5" style={{ color: `hsl(var(--hero-moonlight))` }}>
                The Spellful Community
              </h1>
              <p className="text-sm md:text-base max-w-md mx-auto leading-relaxed" style={{ color: `hsl(var(--hero-lavender-soft))` }}>
                Catch up with people you follow and join group discussions about your practice.
              </p>
            </motion.div>

            {/* Action toolbar */}
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.28, ease: 'easeOut' as const }}
              className="flex flex-col sm:flex-row items-center justify-center gap-3 w-full max-w-2xl pb-8 md:pb-10"
            >
              <SparkItLink />

              {/* Search */}
              <form onSubmit={handleSearch} className="relative flex-1 w-full sm:max-w-xs">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 pointer-events-none" style={{ color: `hsl(var(--hero-lavender))` }} />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={community.hero.searchPlaceholder}
                  className="w-full pl-9 pr-3 py-2 text-sm rounded-lg focus:outline-none focus:ring-1 focus:ring-primary"
                  style={{
                    background: `hsl(var(--hero-surface) / 0.85)`,
                    border: `1px solid hsl(var(--hero-lavender) / 0.35)`,
                    color: `hsl(var(--hero-moonlight))`,
                  }}
                />
              </form>

              {/* Secondary controls */}
              <div className="flex items-center gap-2 shrink-0">
                <Link
                  to="/"
                  className="inline-flex items-center gap-1.5 text-xs px-3 py-2 rounded-lg transition-colors duration-200 whitespace-nowrap"
                  style={{
                    background: `hsl(var(--hero-surface) / 0.9)`,
                    border: `1px solid hsl(var(--hero-lavender) / 0.3)`,
                    color: `hsl(var(--hero-lavender-soft))`,
                  }}
                  onMouseEnter={(e) => { (e.currentTarget as HTMLAnchorElement).style.borderColor = `hsl(var(--hero-lavender) / 0.7)`; (e.currentTarget as HTMLAnchorElement).style.color = `hsl(var(--hero-moonlight))`; }}
                  onMouseLeave={(e) => { (e.currentTarget as HTMLAnchorElement).style.borderColor = `hsl(var(--hero-lavender) / 0.3)`; (e.currentTarget as HTMLAnchorElement).style.color = `hsl(var(--hero-lavender-soft))`; }}
                >
                  ✦ Spellful Home
                </Link>
                <Link
                  to="/community/help/getting-started"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors"
                  style={{
                    background: `hsl(var(--hero-surface) / 0.9)`,
                    borderColor: `hsl(var(--hero-lavender) / 0.3)`,
                    color: `hsl(var(--hero-lavender-soft))`,
                  }}
                  onMouseEnter={(e) => { (e.currentTarget as HTMLAnchorElement).style.borderColor = `hsl(var(--hero-lavender) / 0.7)`; (e.currentTarget as HTMLAnchorElement).style.color = `hsl(var(--hero-moonlight))`; }}
                  onMouseLeave={(e) => { (e.currentTarget as HTMLAnchorElement).style.borderColor = `hsl(var(--hero-lavender) / 0.3)`; (e.currentTarget as HTMLAnchorElement).style.color = `hsl(var(--hero-lavender-soft))`; }}
                >
                  ✦ Help & Resources
                </Link>
                <Link to="/community/notifications" className="relative">
                  <Button
                    variant="outline" size="sm" className="gap-2"
                    style={{
                      background: `hsl(var(--hero-surface) / 0.9)`,
                      borderColor: `hsl(var(--hero-lavender) / 0.3)`,
                      color: `hsl(var(--hero-lavender-soft))`,
                    }}
                  >
                    <Bell className="w-4 h-4" />
                    {unread > 0 && (
                      <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-primary text-primary-foreground text-[10px] flex items-center justify-center font-bold">
                        {unread > 9 ? '9+' : unread}
                      </span>
                    )}
                  </Button>
                </Link>
              </div>
            </motion.div>
          </div>

          {/* Stats strip sits inside the hero section */}
          <CommunityStatsStrip />
        </section>

        {/* ── Since-you-were-away banner ── */}
        {session && (
          <div className="max-w-6xl mx-auto">
            <SinceYouWereAwayBanner onDismiss={advanceCursor} />
          </div>
        )}

        <div className="max-w-6xl mx-auto px-5 md:px-8 py-8 md:py-10">
          <nav aria-label="Community navigation" className="mb-6 flex flex-wrap items-center gap-2 rounded-2xl border border-border bg-card p-2.5 shadow-md">
            {COMMUNITY_VIEWS.map(({ view: itemView, label, to, icon: Icon }) => (
              <Link
                key={itemView}
                to={to}
                preventScrollReset
                aria-current={view === itemView ? 'page' : undefined}
                className="coven-nav-link inline-flex min-h-10 items-center gap-2 rounded-lg px-3 text-sm font-medium transition-colors"
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                {label}
              </Link>
            ))}
            <Link
              to="/community/discover"
              className="coven-nav-link inline-flex min-h-10 items-center gap-2 rounded-lg px-3 text-sm font-medium transition-colors"
            >
              <Search className="h-4 w-4" aria-hidden="true" />
              Discover
            </Link>
          </nav>

          {/* ── Magical Category Navigation ── */}
          {view === 'groups' && <section className="mb-8" aria-label="Browse discussion groups">
            {/* Section header */}
            <div className="text-center mb-5">
              <p className="text-[10px] tracking-widest uppercase mb-1.5" style={{ color: 'hsl(var(--primary))', fontFamily: 'var(--font-sans)' }}>
                {community.categorySection.eyebrow}
              </p>
              <h2 className="text-2xl md:text-3xl mb-1" style={{ fontFamily: 'var(--font-heading)', color: 'hsl(var(--foreground))' }}>
                Discussion groups
              </h2>
              <p className="text-xs" style={{ color: 'hsl(var(--muted-foreground))', fontFamily: 'var(--font-sans)' }}>
                Choose a group to browse its conversations.
              </p>
              <Button asChild variant="outline" className="mt-3"><Link to="/community/new?kind=discussion">Start a discussion</Link></Button>
            </div>

            {(() => {
              const allTiles = [
                { id: '__all__', slug: undefined as string | undefined, name: community.categorySection.allLabel, icon: 'Globe', postCount: 0 },
                ...categories,
              ];
              const MOBILE_INITIAL = 4;
              const isActiveHidden = activeCategory !== undefined &&
                !allTiles.slice(0, MOBILE_INITIAL).some((t) => t.slug === activeCategory);
              const shouldExpand = catExpanded || isActiveHidden;
              return catsLoading ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {[...Array(6)].map((_, i) => <Skeleton key={i} className="h-20 rounded-2xl" />)}
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {allTiles.map((cat, idx) => {
                      const isActive = cat.slug === undefined ? activeCategory === undefined : activeCategory === cat.slug;
                      // On mobile, hide tiles beyond MOBILE_INITIAL unless expanded or active
                      const hiddenOnMobile = idx >= MOBILE_INITIAL && !shouldExpand;
                      return (
                        <button
                          key={cat.id}
                          onClick={() => handleCategoryChange(cat.slug)}
                          aria-pressed={isActive}
                          className={hiddenOnMobile ? 'sm:flex hidden' : 'flex'}
                          style={{
                            flexDirection: 'column',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '6px',
                            minHeight: '80px',
                            padding: '10px 8px',
                            borderRadius: '16px',
                            border: isActive
                              ? '1.5px solid hsl(var(--primary))'
                              : '1px solid hsl(var(--border))',
                            background: isActive
                              ? 'linear-gradient(135deg, hsl(var(--primary) / 0.15) 0%, hsl(var(--primary) / 0.06) 100%)'
                              : 'linear-gradient(135deg, hsl(var(--card)) 0%, hsl(var(--muted) / 0.6) 100%)',
                            boxShadow: isActive
                              ? '0 0 0 1px hsl(var(--primary) / 0.3), 0 2px 12px hsl(var(--primary) / 0.15)'
                              : 'none',
                            transition: 'border-color 0.18s, background 0.18s, box-shadow 0.18s, transform 0.15s',
                            cursor: 'pointer',
                            textAlign: 'center',
                            position: 'relative',
                            overflow: 'hidden',
                          }}
                          onMouseEnter={(e) => {
                            if (!isActive) {
                              (e.currentTarget as HTMLButtonElement).style.transform = 'translateY(-2px)';
                              (e.currentTarget as HTMLButtonElement).style.boxShadow = '0 4px 16px hsl(var(--accent) / 0.18)';
                            }
                          }}
                          onMouseLeave={(e) => {
                            (e.currentTarget as HTMLButtonElement).style.transform = '';
                            (e.currentTarget as HTMLButtonElement).style.boxShadow = isActive
                              ? '0 0 0 1px hsl(var(--primary) / 0.3), 0 2px 12px hsl(var(--primary) / 0.15)'
                              : 'none';
                          }}
                        >
                          {/* Icon */}
                          <CategoryIcon
                            name={cat.icon}
                            className="w-5 h-5 shrink-0"
                            style={{ color: isActive ? 'hsl(var(--primary))' : 'hsl(var(--accent))' }}
                          />
                          {/* Label — wraps, never truncates */}
                          <span
                            className="text-xs font-medium leading-snug"
                            style={{
                              color: isActive ? 'hsl(var(--primary))' : 'hsl(var(--foreground) / 0.85)',
                              fontFamily: 'var(--font-sans)',
                              wordBreak: 'break-word',
                              hyphens: 'auto',
                            }}
                          >
                            {cat.name}
                          </span>
                          {/* Post count */}
                          {cat.postCount > 0 && (
                            <span
                              className="text-[10px] leading-none"
                              style={{ color: isActive ? 'hsl(var(--primary) / 0.75)' : 'hsl(var(--muted-foreground))' }}
                            >
                              {cat.postCount}
                            </span>
                          )}
                          {/* Active sparkle — tiny star near icon */}
                          {isActive && (
                            <span
                              aria-hidden="true"
                              className="absolute top-2 right-2.5 text-[8px] leading-none pointer-events-none"
                              style={{ color: 'hsl(var(--primary))', opacity: 0.9 }}
                            >
                              ✦
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {/* Expand / collapse — mobile only, hidden on sm+ */}
                  {allTiles.length > MOBILE_INITIAL && (
                    <div className="flex justify-center mt-3 sm:hidden">
                      <button
                        onClick={() => setCatExpanded((v) => !v)}
                        className="flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-medium transition-all"
                        style={{
                          background: 'hsl(var(--muted))',
                          border: '1px solid hsl(var(--border))',
                          color: 'hsl(var(--accent))',
                          fontFamily: 'var(--font-sans)',
                        }}
                        aria-expanded={shouldExpand}
                      >
                        <span style={{ color: 'hsl(var(--primary))' }}>✦</span>
                        {shouldExpand ? community.categorySection.collapseLabel : community.categorySection.revealLabel}
                      </button>
                    </div>
                  )}
                </>
              );
            })()}
          </section>}

          <CosmicPulse />
          {/* ── Feed + sidebar ── */}
          <div className="flex flex-col lg:flex-row gap-6">
            {/* Feed */}
            <div className="flex-1 min-w-0">
              {/* Coven view */}
              {view === 'coven' && session?.user?.id && (
                <MyCoven currentUserId={session.user.id} />
              )}

              {/* Coven Hearth view */}
              {view === 'hearth' && <CovenHearth />}

              {view === 'updates' && session && <FriendUpdatesFeed />}

              {showPosts && session && (<>
              {isFeed ? (
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-heading text-xl">Posts from people you follow</h2>
                  {hasNewFeedPosts && <Button size="sm" onClick={reloadPosts}>Show new posts</Button>}
                </div>
              ) : (
              <div className="flex items-center gap-1 mb-4 overflow-x-auto pb-1 scrollbar-none">
                {FILTERS.map(({ value, label }) => (
                  <button
                    key={value}
                    aria-pressed={filter === value}
                    onClick={() => handleFilterChange(value)}
                    className={`shrink-0 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                      filter === value
                        ? 'bg-primary text-primary-foreground'
                        : 'bg-muted text-muted-foreground hover:text-foreground hover:bg-muted/80'
                    }`}
                  >
                    {label}
                  </button>
                ))}
                {activeCategory && (
                  <span className="shrink-0 ml-auto flex items-center gap-1 text-xs text-accent">
                    <ChevronRight className="w-3 h-3" />
                    {categories.find((c) => c.slug === activeCategory)?.name}
                    <button
                      onClick={() => handleCategoryChange(undefined)}
                      className="ml-1 text-muted-foreground hover:text-foreground"
                      aria-label="Clear category filter"
                    >
                      ×
                    </button>
                  </span>
                )}
              </div>
              )}

              {/* Post list */}
              {postsLoading ? (
                <div className="space-y-3">
                  {[...Array(6)].map((_, i) => <Skeleton key={i} className="h-24 rounded-xl" />)}
                </div>
              ) : postsError ? (
                <div className="rounded-xl border border-border bg-card p-6 text-center">
                  <p role="status" className="text-sm text-muted-foreground">Coven posts couldn’t load.</p>
                  <Button className="mt-3" size="sm" variant="outline" onClick={reloadPosts}>Try again</Button>
                </div>
              ) : posts.length === 0 ? (
                <div className="rounded-xl border border-border bg-card p-10 text-center">
                  <Sparkles className="w-8 h-8 text-primary/40 mx-auto mb-3" />
                  <p className="text-sm text-muted-foreground">
                    {postFilter === 'trending'
                      ? 'No active discussions started in the past week.'
                      : postFilter === 'following'
                      ? community.emptyStates.following
                      : postFilter === 'mine'
                      ? community.emptyStates.mine
                      : community.emptyStates.default}
                  </p>
                  {postFilter === 'following' ? (
                    <Link to="/community/discover" className="mt-4 inline-block">
                      <Button size="sm" variant="outline" className="gap-2 mt-3">
                        <Users className="w-3.5 h-3.5" /> Discover Members
                      </Button>
                    </Link>
                  ) : (
                    <Link to="/community/new?kind=discussion" className="mt-4 inline-block">
                      <Button size="sm" variant="outline" className="gap-2 mt-3">
                        Start a discussion
                      </Button>
                    </Link>
                  )}
                </div>
              ) : (
                <div className="space-y-2">
                  {posts.map((post) => <PostCard key={post.id} post={post} />)}
                </div>
              )}

              {/* Pagination */}
              {pages > 1 && (
                <div className="flex items-center justify-center gap-2 mt-6">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => p - 1)}
                  >
                    Previous
                  </Button>
                  <span className="text-xs text-muted-foreground">
                    Page {page} of {pages} · {total} posts
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page >= pages}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Next
                  </Button>
                </div>
              )}
            </>)}
            </div>

            {/* Sidebar */}
            <div className="lg:w-64 shrink-0">
              <TrendingSidebar onSelectTrending={() => {
                navigate(COMMUNITY_GROUPS, { preventScrollReset: true });
                handleCategoryChange(undefined);
                handleFilterChange('trending');
              }} />
            </div>
          </div>
        </div>
      </main>
    </>
  );
}
