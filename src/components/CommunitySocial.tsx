import { joinPath } from '@/lib/join-path';
import FeedRefresh, { tabFeedback } from './FeedRefresh';
import * as Dialog from '@radix-ui/react-dialog';
import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useNavigationType } from 'react-router';
import PublicCommunityIntro from './PublicCommunityIntro';
import { Helmet } from '@dr.pogodin/react-helmet';
import { returningFollow, type FollowPosition } from './FollowMember';
import CommunityShell from './CommunityShell';
import { CovenConversation } from './CovenConversation';
import PostCard from './PostCard';
import SparkComposer from './SparkComposer';
import NewMemberWelcome from './NewMemberWelcome';
import PostPublishedNotice from './PostPublishedNotice';
import FeedDiscovery from './FeedDiscovery';
import { Globe2, Heart, MessagesSquare, SquarePen, UserRoundCheck, UsersRound } from 'lucide-react';
import { FeedQuoteContext, type FeedQuote } from '@/lib/feed-composer';
import { ForumDirectory } from './ForumDirectory';
import { useFriendActivity } from '@/hooks/useFriendActivity';
import { usePostDetail } from '@/hooks/useCommunityPost';
import type { CommunityPost } from '@/hooks/useCommunity';
import { COMMUNITY_FEED, FOLLOWING_FEED, PUBLIC_FEED, PUBLIC_COMPOSE, publishedFeed, type PublishedAudience } from '@/lib/community-navigation';

type Start = Pick<CommunityPost, 'id' | 'createdAt' | 'feedRank'> | null;
type Position = FollowPosition & { fromFollow?: boolean };
type WindowPage = { before: Start; ids: number[]; tail: Start; more: boolean };
const positions = new Map<string, Position>();
const pageCount = 3;
const cursorOf = (row?: CommunityPost): Start =>
  row ? { id: row.id, createdAt: row.createdAt, feedRank: row.feedRank } : null;

function visibleCard(event?: Event) {
  const cards = Array.from(document.querySelectorAll<HTMLElement>('.community-social [data-feed-post-id]'));
  const target = event?.target instanceof Element ? event.target.closest<HTMLElement>('[data-feed-post-id]') : null;
  return target || cards.find(card => card.getBoundingClientRect().bottom > 120);
}

type Batch = { posts: CommunityPost[]; total: number; newestId: number };

export default function CommunitySocial({ viewer, username, image, forums }: { viewer?: string; username?: string | null; image?: string | null; forums: boolean }) {
  const location = useLocation();
  const navigate = useNavigate();
  const key = [viewer ?? 'visitor', location.pathname, location.search, location.key].join(':');
  const back = useNavigationType() === 'POP';
  const [restore] = useState<Position | undefined>(() => {
    const intent = returningFollow();
    return intent ? { ...intent, fromFollow: true } : back ? positions.get(key) : undefined;
  });
  const params = new URLSearchParams(location.search);
  const following = params.get('view') === 'following' || params.get('filter') === 'following';
  const friends = params.get('view') === 'friends' || params.get('filter') === 'friends';
  const personal = following || friends;
  const guestFollowing = personal && !viewer;
  const forYou = !!viewer && !restore?.fromFollow && location.pathname === COMMUNITY_FEED && !personal && !forums;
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
  const loaded = useRef<WindowPage[]>([]);
  const prior = useRef<Start[]>([]);
  const request = useRef<AbortController | null>(null);
  const restorePosition = useRef<Position | undefined>(restore);
  const previousError = useRef(false);
  const [previous, setPrevious] = useState(false);
  const [focusAfterSafety, setFocusAfterSafety] = useState(false);

  const load = useCallback(async (direction: 'start' | 'refresh' | 'forward' | 'back' = 'forward') => {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setRefreshFailed(false);
    setError(false);
    setBusy(true);
    previousError.current = direction === 'back';
    const reset = direction === 'start' || direction === 'refresh';
    const resume = direction === 'start' ? restorePosition.current : undefined;
    const starts = resume?.starts || [];
    const before = reset ? starts.at(-1) : direction === 'back' ? prior.current.at(-1) : loaded.current.at(-1)?.tail;
    try {
      const params = new URLSearchParams(timeline);
      params.set('limit', '20');
      if (before) {
        params.set('beforeId', String(before.id));
        params.set('beforeTime', before.createdAt);
        if (before.feedRank != null) params.set('beforeRank', String(before.feedRank));
      }
      const response = await fetch('/api/community/posts?' + params, { signal: controller.signal, cache: 'no-store' });
      if (!response.ok) throw Error();
      const batch: Batch = await response.json();
      if (controller.signal.aborted) return;
      if (!Array.isArray(batch.posts)) throw Error();
      const page: WindowPage = { before: before ?? null, ids: batch.posts.map(post => post.id),
        tail: cursorOf(batch.posts.at(-1)), more: batch.posts.length > 0 && batch.total > batch.posts.length };
      if (reset) {
        if (direction === 'refresh') setPublished(null);
        setFresh(false);
        setNewest(resume?.newest ?? batch.newestId ?? 0);
        prior.current = starts.slice(0, -1);
        loaded.current = [page];
      } else {
        const earlier = direction === 'back';
        const anchor = visibleCard();
        if (earlier || loaded.current.length >= pageCount) {
          restorePosition.current = { y: window.scrollY, id: Number(anchor?.dataset.feedPostId), top: anchor?.getBoundingClientRect().top };
        }
        if (earlier) {
          prior.current.pop();
          loaded.current = [page, ...loaded.current].slice(0, pageCount);
        } else {
          loaded.current.push(page);
          if (loaded.current.length > pageCount) {
            const dropped = loaded.current.shift()!;
            // Record only cursor metadata. Never cache another member’s content in history.
            prior.current = [...prior.current, dropped.before].slice(-100);
            setPublished(null);
          }
        }
      }
      const ids = new Set(loaded.current.flatMap(page => page.ids));
      const rows = batch.posts;
      setPosts(old => {
        const combined = reset ? rows : direction === 'back' ? [...rows, ...old] : [...old, ...rows];
        const byId = new Map(combined.filter(p => ids.has(p.id)).map(p => [p.id, p]));
        return Array.from(byId.values());
      });
      pages.current = prior.current.length + loaded.current.length;
      setPrevious(prior.current.length > 0);
      setMore(loaded.current.at(-1)?.more ?? false);
    } catch {
      if (!controller.signal.aborted) {
        if (direction === 'refresh') setRefreshFailed(true);
        else setError(true);
      }
    } finally {
      if (request.current === controller) { request.current = null; setBusy(false); }
    }
  }, [timeline]);

  const refreshFeed = useCallback(() => { void load('refresh'); }, [load]);
  useEffect(() => {
    if (forums || guestFollowing) return;
    loaded.current = [];
    prior.current = [];
    pages.current = 0;
    setPrevious(false);
    setPosts([]); setMore(true); setFresh(false);
    void load('start');
    return () => { request.current?.abort(); request.current = null; };
  }, [load, forums, guestFollowing, epoch]);

  useLayoutEffect(() => {
    const saved = restorePosition.current;
    if (busy || error) return;
    const first = document.querySelector<HTMLElement>('.community-social [data-feed-post-id]');
    const card = saved?.id ? document.querySelector<HTMLElement>('[data-feed-post-id="' + saved.id + '"]') : null;
    if (saved) {
      if (card && saved.top != null) window.scrollBy(0, card.getBoundingClientRect().top - saved.top);
      else window.scrollTo(0, saved.id ? 0 : saved.y);
      restorePosition.current = undefined;
    }
    if (saved?.focus || focusAfterSafety) {
      const target = card ?? first ?? document.querySelector<HTMLElement>('.community-social nav a[aria-current]');
      if (target) { target.tabIndex = -1; target.focus({ preventScroll: true }); }
      setFocusAfterSafety(false);
    }
  }, [busy, error, focusAfterSafety]);

  useEffect(() => {
    if (guestFollowing || forums || error || refreshFailed || busy || !more || !marker.current || !window.IntersectionObserver) return;
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      const focused = document.activeElement?.closest<HTMLElement>('[data-feed-post-id]');
      if (loaded.current.length >= pageCount && (document.querySelector('[role="dialog"]')
        || (focused && loaded.current[0].ids.includes(Number(focused.dataset.feedPostId))))) return;
      void load();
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

  const positionFor = useCallback((card?: HTMLElement | null): Position => {
    const id = Number(card?.dataset.feedPostId) || undefined;
    const index = id ? loaded.current.findIndex(page => page.ids.includes(id)) : 0;
    const starts = [...prior.current, ...loaded.current.slice(0, Math.max(index, 0) + 1).map(page => page.before)];
    return { y:window.scrollY, id, top:card?.getBoundingClientRect().top, starts,
      focus:!!id, newest:newest ?? undefined, fromFollow:restore?.fromFollow };
  }, [newest, restore?.fromFollow]);

  useEffect(() => {
    let frame = 0;
    const save = (event?: Event) => {
      if (restorePosition.current || !loaded.current.length) return;
      if (positions.size >= 48 && !positions.has(key)) positions.delete(positions.keys().next().value!);
      positions.set(key, positionFor(visibleCard(event)));
    };
    const remember = (event: Event) => {
      if (frame) cancelAnimationFrame(frame);
      if (event.type === 'click') save(event);
      else frame = requestAnimationFrame(() => save());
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
    return () => { if (frame) cancelAnimationFrame(frame); window.removeEventListener('scroll', remember); document.removeEventListener('click', remember, true);
      window.removeEventListener('resize', resize); viewport?.removeEventListener('resize', resize); };
  }, [key, positionFor]);

  useEffect(() => {
    const invalidate = () => {
      positions.clear();
      restorePosition.current = undefined;
      setPosts([]);
      setPublished(null);
      setBusy(true);
      setFocusAfterSafety(true);
      setEpoch(value => value + 1);
    };
    if (!forums && !guestFollowing) window.addEventListener('spellful:peer-safety', invalidate);
    return () => window.removeEventListener('spellful:peer-safety', invalidate);
  }, [forums, guestFollowing]);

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
    <CommunityShell viewer={viewer} username={username} image={image} data-keyboard={keyboard || undefined} data-feed-pages={pages.current}>
    <Helmet><title>{viewer ? 'Community | Spellful' : 'Spellful Social · Public community'}</title></Helmet>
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
    {viewer && !forums && !personal && !draft && !published && <NewMemberWelcome onCompose={() => openComposer()} />}
    {viewer && !forums && !personal && !draft && (!published || dismissedReceipt === published) && <button ref={prompt} className="feed-compose-prompt" type="button" onClick={() => openComposer()}>
      <SquarePen aria-hidden="true" size={18} />What’s happening?<span>Post</span>
    </button>}
    {editorCard}
    {published && published !== dismissedReceipt && <PostPublishedNotice postId={published}
      audience={location.state?.audience} onDismiss={() => setDismissedReceipt(published)} />}
    {forums ? <ForumDirectory viewer={viewer} /> : guestFollowing ? <section className="feed-status">
      <Link className="social-primary" to={joinPath('/community?view=' + (friends ? 'friends' : 'following'))}>Join free to see your {friends ? 'friends' : 'following'} feed</Link>
      <p><Link to="/community">Browse public posts</Link></p>
    </section> : <>
      <FeedRefresh disabled={busy || !!draft || keyboard} onRefresh={refreshFeed} />
      {refreshFailed && <button type="button" className="new-posts" onClick={refreshFeed}>Couldn’t refresh the feed. Retry</button>}
      {!personal && !displayed.length && !busy && !error && <CovenConversation source="daily" label="Daily question" inline />}
      {fresh && !draft && <button className="new-posts" onClick={() => { window.scrollTo(0,0); refreshFeed(); }}>{friends ? 'New posts from friends' : 'New posts'}</button>}
      {previous && <button type="button" className="min-h-11 text-sm text-primary underline"
        disabled={busy} onClick={() => void load('back')}>Load earlier posts</button>}
      {displayed.map((post, index) => <Fragment key={post.id}>
        <PostCard variant="feed" post={post} onDeleted={postDeleted} canInteract={!!viewer}
          feedPosition={viewer ? undefined : () => positionFor(document.querySelector<HTMLElement>('[data-feed-post-id="' + post.id + '"]'))} />
        {!previous && !personal && index === questionAfter && <CovenConversation source="daily" label="Daily question" inline />}
        {!previous && !personal && index === discoverAfter && <FeedDiscovery viewer={viewer} />}
      </Fragment>)}
      <div ref={marker} aria-live="polite" className="feed-status">{error ? <button onClick={() => void load(previousError.current ? 'back' : loaded.current.length ? 'forward' : 'start')}>Couldn’t load posts. Retry</button>
        : busy ? 'Loading posts…' : !more ? displayed.length ? 'You’re all caught up.' : personal
          ? <><p>{friends ? 'Posts from your accepted Coven friends appear here.' : 'Follow someone who shares your interests to see their posts here.'}</p><Link className="inline-flex min-h-11 items-center text-primary underline" to="/community/discover?tab=interests">{friends ? 'Find Coven friends' : 'Find people to follow'}</Link></> : null : <button onClick={() => void load()}>Load more posts</button>}</div>
      {!personal && !displayed.length && !busy && !error && <FeedDiscovery key={epoch} viewer={viewer} />}
    </>}
  </CommunityShell></FeedQuoteContext.Provider>;
}
