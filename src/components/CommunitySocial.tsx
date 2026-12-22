import FeedRefresh, { tabFeedback } from './FeedRefresh';
import * as Dialog from '@radix-ui/react-dialog';
import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useNavigationType } from 'react-router';
import PublicCommunityIntro from './PublicCommunityIntro';
import { Helmet } from '@dr.pogodin/react-helmet';
import { returningFollow } from './FollowMember';
import HomeSocialMenu from './HomeSocialMenu';
import { CovenConversation } from './CovenConversation';
import SparkCard from './SparkCard';
import SparkComposer from './SparkComposer';
import PostPublishedNotice from './PostPublishedNotice';
import FeedDiscovery from './FeedDiscovery';
import { Globe2, Heart, MessagesSquare, SquarePen, UserRoundCheck, UsersRound } from 'lucide-react';
import { FeedQuoteContext, type FeedQuote } from '@/lib/feed-composer';
import { ForumDirectory } from './ForumDirectory';
import { useFriendActivity } from '@/hooks/useFriendActivity';
import { usePostDetail } from '@/hooks/useCommunityPost';
import type { CommunityPost } from '@/hooks/useCommunity';
import { COMMUNITY_FEED, FOLLOWING_FEED, PUBLIC_FEED, PUBLIC_COMPOSE, publishedFeed, type PublishedAudience } from '@/lib/community-navigation';

const positions = new Map<string, { pages: number; y: number }>();
type Batch = { posts: CommunityPost[]; total: number; newestId: number };

export default function CommunitySocial({ viewer, username, image, forums }: { viewer?: string; username?: string | null; image?: string | null; forums: boolean }) {
  const location = useLocation();
  const navigate = useNavigate();
  const key = (viewer ?? 'visitor') + ':' + location.key;
  const back = useNavigationType() === 'POP';
  const [restore] = useState(() => returningFollow() ?? (back ? positions.get(key) : undefined));
  const params = new URLSearchParams(location.search);
  const following = params.get('view') === 'following' || params.get('filter') === 'following';
  const friends = params.get('view') === 'friends' || params.get('filter') === 'friends';
  const personal = following || friends;
  const guestFollowing = personal && !viewer;
  const forYou = !!viewer && location.pathname === COMMUNITY_FEED && !personal && !forums;
  const filter = friends ? 'friends' : following ? 'following' : forYou ? 'for-you' : 'public';
  const timeline = 'filter=' + filter + (forYou ? '' : '&kind=social');
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [more, setMore] = useState(true);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState(false);
  const [refreshFailed, setRefreshFailed] = useState(false);
  const [fresh, setFresh] = useState(false);
  const [epoch, setEpoch] = useState(0);
  const [newest, setNewest] = useState<number | null>(null);
  const newFromFriends = useFriendActivity(viewer, friends, newest);
  const marker = useRef<HTMLDivElement>(null);
  const postButton = useRef<HTMLButtonElement>(null);
  const prompt = useRef<HTMLButtonElement>(null);
  const editor = useRef<HTMLDivElement>(null);
  const previousY = useRef(0);
  const linkedComposer = location.pathname === PUBLIC_FEED && params.get('compose') === '1';
  type Draft = { quote?: FeedQuote };
  const [draft, setDraft] = useState<Draft | null>(() => viewer && linkedComposer ? {} : back && viewer && typeof window !== 'undefined' && window.history.state?.feedEditor?.viewer === viewer
    ? window.history.state.feedEditor.draft : null);
  // A receipt belongs to the navigation immediately after publishing. Back,
  // refresh and restored tabs should show the live chronological order.
  const [published, setPublished] = useState<number | null>(() =>
    viewer && !forums && !back ? location.state?.publishedPost ?? null : null);
  const [dismissedReceipt, setDismissedReceipt] = useState<number | null>(null);
  const listed = published ? posts.find(post => post.id === published) : undefined;
  const receipt = usePostDetail(!busy && !listed ? published : null, viewer);
  const fallback = receipt.post;
  const first = listed ?? (fallback && fallback.id === published && fallback.userId === viewer &&
    !fallback.forumPost && fallback.type === 'spark' && (following || fallback.audience === 'public') ? fallback : null);
  const displayed = first ? [first, ...posts.filter(post => post.id !== first.id)] : posts;
  useLayoutEffect(() => {
    if (published) window.scrollTo({ top: 0, behavior: 'instant' });
  }, [published]);
  const [keyboard, setKeyboard] = useState(false);
  const pages = useRef(0);
  const cursor = useRef<CommunityPost | undefined>(undefined);
  const request = useRef<AbortController | null>(null);
  const restoreY = useRef(restore?.y);
  const load = useCallback(async (count = 1, replace = false) => {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setRefreshFailed(false);
    setError(false);
    setBusy(true);
    try {
      for (let i = 0; i < count; i++) {
        const params = new URLSearchParams(timeline);
        params.set('limit', '20');
        if (!replace && cursor.current) {
          params.set('beforeId', String(cursor.current.id));
          params.set('beforeTime', cursor.current.createdAt);
          if (cursor.current.feedRank != null) params.set('beforeRank', String(cursor.current.feedRank));
        }
        const response = await fetch('/api/community/posts?' + params, { signal: controller.signal, cache: 'no-store' });
        if (!response.ok) throw Error();
        const batch: Batch = await response.json();
        if (controller.signal.aborted) return;
        if (replace) {
          pages.current = 0;
          setPublished(null);
          setFresh(false);
        }
        if (!pages.current) setNewest(batch.newestId);
        pages.current++;
        cursor.current = batch.posts.at(-1);
        setPosts(old => {
          if (replace) return batch.posts;
          const ids = new Set(old.map(p => p.id));
          return [...old, ...batch.posts.filter(p => !ids.has(p.id))];
        });
        const hasMore = batch.posts.length > 0 && batch.total > batch.posts.length;
        setMore(hasMore);
        if (!hasMore) break;
      }
    } catch {
      if (!controller.signal.aborted) {
        if (replace) setRefreshFailed(true);
        else setError(true);
      }
    }
    finally { if (request.current === controller) { request.current = null; setBusy(false); } }
  }, [timeline]);
  const refreshFeed = useCallback(() => { void load(1, true); }, [load]);
  useEffect(() => {
    if (forums || guestFollowing) return;
    pages.current = 0;
    cursor.current = undefined;
    setPosts([]); setMore(true); setFresh(false);
    void load(epoch === 0 ? restore?.pages || 1 : 1);
    return () => { request.current?.abort(); request.current = null; };
  }, [load, forums, guestFollowing, restore, epoch]);

  useLayoutEffect(() => {
    if (!busy && restoreY.current !== undefined) {
      window.scrollTo(0, restoreY.current); restoreY.current = undefined;
    }
  }, [busy]);

  useEffect(() => {
    if (guestFollowing || forums || error || refreshFailed || busy || !more || !marker.current) return;
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) void load();
    }, { rootMargin: '280px' });
    observer.observe(marker.current);
    return () => observer.disconnect();
  }, [guestFollowing, forums, error, refreshFailed, busy, more, load]);

  useEffect(() => {
    if (forums || !pages.current || newest === null) return;
    const controller = new AbortController();
    const refresh = async () => {
      if (document.hidden) return;
      try {
        const r = await fetch('/api/community/posts?' + timeline + '&afterId=' + newest, { signal: controller.signal, cache: 'no-store' });
        if (r.ok && (await r.json()).hasNewPosts && !controller.signal.aborted) setFresh(true);
      } catch { /* Keep already loaded posts readable. */ }
    };
    const poll = setInterval(refresh, 45000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      controller.abort();
      clearInterval(poll);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [timeline, newest, forums, busy]);

  useEffect(() => {
    const remember = () => {
      if (restoreY.current !== undefined) return;
      if (positions.size > 48) positions.delete(positions.keys().next().value!);
      positions.set(key, { y: window.scrollY, pages: pages.current });
    };
    const viewport = window.visualViewport;
    let width = window.innerWidth;
    let fullHeight = window.innerHeight;
    const resize = () => {
      if (width !== window.innerWidth) { width = window.innerWidth; fullHeight = window.innerHeight; }
      fullHeight = Math.max(fullHeight, window.innerHeight);
      setKeyboard(!!viewport && fullHeight - viewport.height > 120);
    };
    window.addEventListener('scroll', remember, { passive: true });
    document.addEventListener('click', remember, true);
    window.addEventListener('resize', resize);
    viewport?.addEventListener('resize', resize);
    return () => { window.removeEventListener('scroll', remember); document.removeEventListener('click', remember, true);
      window.removeEventListener('resize', resize); viewport?.removeEventListener('resize', resize); };
  }, [key]);

  useEffect(() => {
    if (!personal || !viewer) return;
    const refresh = () => setEpoch(value => value + 1);
    window.addEventListener('spellful:following-changed', refresh);
    return () => window.removeEventListener('spellful:following-changed', refresh);
  }, [personal, viewer]);

  function postDeleted(id: number) {
    setPosts(current => current.filter(post => post.id !== id).map(post =>
      post.originalSparkId === id ? { ...post, originalSpark: null } : post));
    setPublished(current => current === id ? null : current);
  }

  function openComposer(quote?: FeedQuote) {
    if (!viewer || (draft && !quote)) return;
    // A new standalone post belongs over the Public feed, no matter which
    // tab the member was browsing. Quotes keep the source conversation context.
    if (!quote && location.pathname !== PUBLIC_FEED) {
      navigate(PUBLIC_COMPOSE);
      return;
    }
    previousY.current = window.scrollY;
    const next = { quote };
    window.history.replaceState({ ...window.history.state, feedEditor: { viewer, draft: next } }, '');
    setPublished(null);
    setDraft(next);
  }

  useEffect(() => {
    if (!draft) return;
    const viewport = window.visualViewport;
    if (!viewport) return;
    const sync = () => {
      editor.current?.style.setProperty('--composer-viewport', Math.round(viewport.height) + 'px');
      editor.current?.style.setProperty('--composer-viewport-offset', Math.round(viewport.offsetTop) + 'px');
    };
    const frame = requestAnimationFrame(sync);
    sync();
    viewport.addEventListener('resize', sync);
    viewport.addEventListener('scroll', sync);
    return () => { cancelAnimationFrame(frame); viewport.removeEventListener('resize', sync); viewport.removeEventListener('scroll', sync); };
  }, [draft]);

  function closeComposer(id?: number, audience: PublishedAudience = 'public') {
    window.history.replaceState({ ...window.history.state, feedEditor: undefined }, '');
    setDraft(null);
    if (id) {
      const to = publishedFeed(audience);
      navigate(to, { replace: linkedComposer || to === location.pathname + location.search, state: { publishedPost: id, audience } });
      return;
    }
    if (linkedComposer) {
      navigate(PUBLIC_FEED, { replace: true, preventScrollReset: true });
      return;
    }
    requestAnimationFrame(() => {
      window.scrollTo({ top: previousY.current, behavior: 'instant' });
      (postButton.current?.offsetWidth ? postButton.current : prompt.current)?.focus({ preventScroll: true });
    });
  }

  const editorCard = <Dialog.Root open={!!draft} onOpenChange={open => {
    if (!open && !editor.current?.querySelector('[aria-busy="true"]')) closeComposer();
  }}>
    {draft && <Dialog.Portal>
      <Dialog.Overlay className="feed-composer-shade" />
      <Dialog.Content ref={editor} className="feed-composer-modal" tabIndex={-1}
        onOpenAutoFocus={event => {
          event.preventDefault();
          if (window.matchMedia?.('(min-width: 768px)').matches) editor.current?.querySelector('textarea')?.focus({ preventScroll: true });
          else editor.current?.focus({ preventScroll: true });
        }}
        onCloseAutoFocus={event => event.preventDefault()}
        onPointerDownOutside={event => event.preventDefault()}
        onEscapeKeyDown={event => { if (editor.current?.querySelector('[aria-busy="true"]')) event.preventDefault(); }}>
        <Dialog.Title className="sr-only">{draft.quote ? 'Quote post' : 'Create a post'}</Dialog.Title>
        <Dialog.Description className="sr-only">Write a post and choose its audience before publishing.</Dialog.Description>
        <SparkComposer inline key={draft.quote ? `quote-${draft.quote.post}-${draft.quote.reply ?? ''}` : 'post'}
          feedQuote={draft.quote} onClose={() => closeComposer()} onPublished={closeComposer} />
      </Dialog.Content>
    </Dialog.Portal>}
  </Dialog.Root>;
  const questionAfter = Math.min(4, displayed.length) - 1;
  const discoverAfter = Math.min(7, displayed.length) - 1;
  return <FeedQuoteContext.Provider value={viewer ? openComposer : null}>
    <main data-keyboard={keyboard || undefined} data-feed-pages={pages.current} className="home-feed community-social mx-auto min-h-screen max-w-2xl space-y-2 px-3 pt-2">
    <Helmet><title>{viewer ? 'Community | Spellful' : 'Spellful Social · Public community'}</title></Helmet>
    <HomeSocialMenu community visitor={!viewer} username={username} memberId={viewer} image={image} />
    {viewer && !draft && !keyboard && <button ref={postButton} type="button" className="feed-compose-button gold-action" aria-label="New post" onClick={() => openComposer()}>
      <SquarePen size={20} aria-hidden="true" />Post
    </button>}
    <nav onClick={tabFeedback} aria-label="Community" className="home-feed-tabs feed-navigation sticky top-0 z-30 md:top-20">
      <Link className="home-feed-link" aria-label="Public feed" aria-current={!forums && filter === 'public' ? 'page' : undefined} to={viewer ? PUBLIC_FEED : COMMUNITY_FEED}>
        <Globe2 aria-hidden="true" />{viewer ? 'Public' : 'Public feed'}
      </Link>
      {viewer && <>
        <Link className="home-feed-link" aria-current={friends && !forums ? 'page' : undefined} to="/community?view=friends"
          aria-description={newFromFriends ? 'New posts from friends' : undefined}>
          <span className="relative"><UsersRound aria-hidden="true" />
            {newFromFriends && <span className="friend-activity-dot" aria-hidden="true" />}
          </span>Friends
        </Link>
        <Link className="home-feed-link" aria-current={following && !forums ? 'page' : undefined} title="Coven friends and accounts you follow, newest first" to={FOLLOWING_FEED}>
          <UserRoundCheck aria-hidden="true" />Following
        </Link>
        <Link className="home-feed-link" aria-current={forYou ? 'page' : undefined} to={COMMUNITY_FEED}>
          <Heart aria-hidden="true" />For You
        </Link>
      </>}
      <Link className="home-feed-link" aria-current={forums ? 'page' : undefined} to="/community?view=forums">
        <MessagesSquare aria-hidden="true" />Forums
      </Link>
    </nav>
    {!viewer && !forums && !personal && <PublicCommunityIntro />}
    {friends && viewer && !draft && <nav className="flex justify-between text-sm text-primary" aria-label="Coven friends">
      <Link className="inline-flex min-h-11 items-center" to="/community?view=coven">My Coven</Link>
      <Link className="inline-flex min-h-11 items-center" to="/community/discover">Find friends</Link>
    </nav>}
    {viewer && !forums && !personal && !draft && (!published || dismissedReceipt === published) && <button ref={prompt} className="feed-compose-prompt" type="button" onClick={() => openComposer()}>
      <SquarePen aria-hidden="true" size={18} />What’s happening?<span>Post</span>
    </button>}
    {editorCard}
    {published && published !== dismissedReceipt && <PostPublishedNotice postId={published}
      audience={location.state?.audience} onDismiss={() => setDismissedReceipt(published)} />}
    {forums ? <ForumDirectory viewer={viewer} /> : guestFollowing ? <section className="feed-status">
      <Link className="social-primary" to={'/login?redirect=' + encodeURIComponent('/community?view=' + (friends ? 'friends' : 'following'))}>Sign in to see your {friends ? 'friends' : 'following'} feed</Link>
      <p><Link to="/community">Browse public posts</Link></p>
    </section> : <>
      <FeedRefresh disabled={busy || !!draft || keyboard} onRefresh={refreshFeed} />
      {refreshFailed && <button type="button" className="new-posts" onClick={refreshFeed}>Couldn’t refresh the feed. Retry</button>}
      {!personal && !displayed.length && !busy && !error && <CovenConversation source="daily" label="Daily question" inline />}
      {fresh && !draft && <button className="new-posts" onClick={() => { window.scrollTo(0,0); refreshFeed(); }}>{friends ? 'New posts from friends' : 'New posts'}</button>}
      {displayed.map((post, index) => <Fragment key={post.id}>
        <SparkCard compact post={post} onDeleted={postDeleted} canInteract={!!viewer} />
        {!personal && index === questionAfter && <CovenConversation source="daily" label="Daily question" inline />}
        {!personal && index === discoverAfter && <FeedDiscovery viewer={viewer} />}
      </Fragment>)}
      <div ref={marker} aria-live="polite" className="feed-status">{error ? <button onClick={() => void load()}>Couldn’t load posts. Retry</button>
        : busy ? 'Loading posts…' : !more ? displayed.length ? 'You’re all caught up.' : personal
          ? <><p>{friends ? 'Posts from your accepted Coven friends appear here.' : 'Follow someone who shares your interests to see their posts here.'}</p><Link className="inline-flex min-h-11 items-center text-primary underline" to="/community/discover?tab=interests">{friends ? 'Find Coven friends' : 'Find people to follow'}</Link></> : null : <button onClick={() => void load()}>Load more posts</button>}</div>
      {!personal && !displayed.length && !busy && !error && <FeedDiscovery viewer={viewer} />}
    </>}
  </main></FeedQuoteContext.Provider>;
}
