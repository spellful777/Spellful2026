import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigationType } from 'react-router';
import { Helmet } from '@dr.pogodin/react-helmet';
import { returningFollow } from './FollowMember';
import HomeSocialMenu from './HomeSocialMenu';
import SparkCard from './SparkCard';
import SparkItLink from './SparkItLink';
import { ForumDirectory } from './ForumDirectory';
import type { CommunityPost } from '@/hooks/useCommunity';

const positions = new Map<string, { pages: number; y: number }>();
type Batch = { posts: CommunityPost[]; total: number; newestId: number };

export default function CommunitySocial({ viewer, username, forums }: { viewer?: string; username?: string | null; forums: boolean }) {
  const location = useLocation();
  const key = (viewer ?? 'visitor') + ':' + location.key;
  const back = useNavigationType() === 'POP';
  const [restore] = useState(() => returningFollow() ?? (back ? positions.get(key) : undefined));
  const params = new URLSearchParams(location.search);
  const following = params.get('view') === 'following' || params.get('filter') === 'following';
  const guestFollowing = following && !viewer;
  const filter = following ? 'following' : 'public';
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [more, setMore] = useState(true);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState(false);
  const [fresh, setFresh] = useState(false);
  const [epoch, setEpoch] = useState(0);
  const [newest, setNewest] = useState(0);
  const marker = useRef<HTMLDivElement>(null);
  const header = useRef<HTMLAnchorElement>(null);
  const [hidden, setHidden] = useState(false);
  const [moving, setMoving] = useState(false);
  const [keyboard, setKeyboard] = useState(false);
  const pages = useRef(0);
  const cursor = useRef<CommunityPost | undefined>(undefined);
  const request = useRef<AbortController | null>(null);
  const restoreY = useRef(restore?.y);
  const load = useCallback(async (count = 1) => {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setError(false);
    setBusy(true);
    try {
      for (let i = 0; i < count; i++) {
        const params = new URLSearchParams({ filter, limit: '20' });
        if (cursor.current) {
          params.set('beforeId', String(cursor.current.id));
          params.set('beforeTime', cursor.current.createdAt);
        }
        const response = await fetch('/api/community/posts?' + params, { signal: controller.signal, cache: 'no-store' });
        if (!response.ok) throw Error();
        const batch: Batch = await response.json();
        if (controller.signal.aborted) return;
        if (!pages.current) setNewest(batch.newestId);
        pages.current++;
        cursor.current = batch.posts.at(-1);
        setPosts(old => {
          const ids = new Set(old.map(p => p.id));
          return [...old, ...batch.posts.filter(p => !ids.has(p.id))];
        });
        const hasMore = batch.posts.length > 0 && batch.total > batch.posts.length;
        setMore(hasMore);
        if (!hasMore) break;
      }
    } catch { if (!controller.signal.aborted) setError(true); }
    finally { if (request.current === controller) { request.current = null; setBusy(false); } }
  }, [filter]);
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
    if (guestFollowing || forums || error || busy || !more || !marker.current) return;
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) void load();
    }, { rootMargin: '280px' });
    observer.observe(marker.current);
    return () => observer.disconnect();
  }, [guestFollowing, forums, error, busy, more, load]);

  useEffect(() => {
    if (forums || !pages.current) return;
    const controller = new AbortController();
    const poll = setInterval(async () => {
      if (document.hidden) return;
      try {
        const r = await fetch('/api/community/posts?' + new URLSearchParams({filter, afterId: String(newest)}), { signal: controller.signal, cache: 'no-store' });
        if (r.ok && (await r.json()).hasNewPosts && !controller.signal.aborted) setFresh(true);
      } catch { /* Keep already loaded posts readable. */ }
    }, 45000);
    return () => { controller.abort(); clearInterval(poll); };
  }, [filter, newest, forums, busy]);

  useEffect(() => {
    const button = header.current;
    const observer = button ? new IntersectionObserver(() => setHidden(button.getBoundingClientRect().bottom <= 0)) : null;
    if (button) observer?.observe(button);
    let timer: ReturnType<typeof setTimeout>;
    const remember = () => {
      if (restoreY.current !== undefined) return;
      if (positions.size > 48) positions.delete(positions.keys().next().value!);
      positions.set(key, { y: window.scrollY, pages: pages.current });
    };
    const scroll = () => { remember(); setMoving(true); clearTimeout(timer); timer = setTimeout(() => setMoving(false), 200); };
    const viewport = window.visualViewport;
    const resize = () => setKeyboard(!!viewport && window.innerHeight - viewport.height > 100);
    window.addEventListener('scroll', scroll, { passive: true });
    document.addEventListener('click', remember, true);
    viewport?.addEventListener('resize', resize);
    return () => { observer?.disconnect(); window.removeEventListener('scroll', scroll); document.removeEventListener('click', remember, true);
      viewport?.removeEventListener('resize', resize); clearTimeout(timer); };
  }, [key]);

  useEffect(() => {
    if (!following || !viewer) return;
    const refresh = () => setEpoch(value => value + 1);
    window.addEventListener('spellful:following-changed', refresh);
    return () => window.removeEventListener('spellful:following-changed', refresh);
  }, [following, viewer]);

  return <main data-feed-pages={pages.current} className="home-feed community-social mx-auto min-h-screen max-w-2xl space-y-2 px-3 pt-2">
    <Helmet><title>Community | Spellful</title></Helmet>
    <HomeSocialMenu community visitor={!viewer} username={username} sparkRef={header} floatingSpark={hidden} />
    <nav aria-label="Community" className="home-feed-tabs sticky top-0 z-30 grid grid-cols-3 md:top-20">
      <Link className="home-feed-link" aria-current={!forums && !following ? 'page' : undefined} to="/community">Public feed</Link>
      <Link className="home-feed-link" aria-current={following ? 'page' : undefined} to="/community?view=following">Following</Link>
      <Link className="home-feed-link" aria-current={forums ? 'page' : undefined} to="/community?view=forums">Forums</Link>
    </nav>
    {forums ? <ForumDirectory viewer={viewer} /> : guestFollowing ? <section className="feed-status">
      <Link className="social-primary" to={'/login?redirect=' + encodeURIComponent('/community?view=following')}>Sign in to see your following feed</Link>
      <p><Link to="/community">Back to Public feed</Link></p>
    </section> : <>
      {fresh && <button className="new-posts" onClick={() => { window.scrollTo(0,0); setEpoch(e => e + 1); }}>New posts</button>}
      {posts.map(post => <SparkCard key={post.id} compact post={post} canInteract={!!viewer} />)}
      <div ref={marker} aria-live="polite" className="feed-status">{error ? <button onClick={() => void load()}>Couldn’t load posts. Retry</button>
        : busy ? 'Loading posts…' : !more ? posts.length ? 'You’re all caught up.' : following
          ? <><p>No posts in Following yet.</p><Link className="social-primary" to="/community/discover">Find people</Link></>
          : 'No public posts yet.' : <button onClick={() => void load()}>Load more posts</button>}</div>
    </>}
    {viewer && hidden && !keyboard && <div className="home-floating-spark community-compose fixed right-4 z-[45] md:hidden" data-scrolling={moving || undefined}>
      <SparkItLink label="New post" iconOnly inactive={moving} />
    </div>}
  </main>;
}
