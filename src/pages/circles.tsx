import { joinPath } from '@/lib/join-path';
import { useEffect, useState, useRef, useLayoutEffect, type FormEvent } from 'react';
import { Helmet } from '@dr.pogodin/react-helmet';
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarDays, ChevronRight, Lock, MessageCircle, MoonStar, Users } from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { useSession } from '@/lib/auth/auth-client';
import { useCommunitySubmission } from '@/lib/use-community-submission';
import { CommunityPostBody } from '@/components/CommunityPostBody';
import WeeklyRitual from '@/components/WeeklyRitual';
import SpellIcon from '@/components/SpellIcon';

interface Circle {
  id: number;
  slug: string;
  name: string;
  description: string;
  post_id?: number | null;
  starts_at?: string | null;
  member_count: number;
  my_status: string | null;
}

const forums = new Map([
  ['herbalists-circle', 'herbs-crystals-nature'], ['tarot-study-circle', 'tarot-divination'],
  ['lunar-practice-circle', 'moon-magic-rituals'], ['beginners-coven', 'beginner-witchcraft'],
]);
/** Spellful's own circles. Circles that members host share one icon. */
const icons = new Map([['herbalists-circle', 'healing'], ['tarot-study-circle', 'tarot'], ['lunar-practice-circle', 'moon-magic'], ['beginners-coven', 'witchcraft']]);
const action = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground disabled:opacity-60';
const field = 'mt-1 block min-h-12 w-full min-w-0 rounded-xl border border-border bg-background px-3 py-2 text-base';

let returnPoint: { viewer?: string; origin: string; id: string; scroll: number } | undefined;

async function directory(signal: AbortSignal, q: string, before: number | null): Promise<{ circles: Circle[]; next?: number }> {
  const params = new URLSearchParams();
  if (before) params.set('before', String(before));
  if (q) params.set('q', q);
  const response = await fetch('/api/circles' + (params.size ? '?' + params : ''), { signal, credentials: 'include', cache: 'no-store' });
  if (!response.ok) throw Error();
  const data = await response.json();
  if (!Array.isArray(data.circles)) throw Error();
  return data;
}

function CreateCircle() {
  const navigate = useNavigate();
  const client = useQueryClient();
  const { submitBody, markSubmitted } = useCommunitySubmission();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const fields = new FormData(event.currentTarget);
    const start = fields.get('start');
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/circles', {
        method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' },
        body: submitBody({ name: fields.get('name'), description: fields.get('description'),
          startsAt: start ? new Date(String(start)).toISOString() : null }),
      });
      const result = await response.json();
      if (!response.ok || !Number.isSafeInteger(result.postId)) {
        setError(result.error || 'Couldn’t open your circle. Please try again.');
        return;
      }
      markSubmitted();
      void client.invalidateQueries({ queryKey: ['circles'] });
      navigate('/community/post/' + result.postId, { replace: true, state: {fromCircles:'/circles'} });
    } catch { setError('Couldn’t open your circle. Please try again.'); }
    finally { setBusy(false); }
  }
  return <section className="space-y-4">
    <Link className="flex min-h-16 items-center gap-3 rounded-2xl border border-primary/30 bg-card p-4" to="/messages?circle=new">
      <Lock size={19} className="shrink-0 text-primary" />
      <div className="flex-1"><strong>Start a private group</strong>
        <p className="text-sm text-muted-foreground">Choose who to include in Messages. Private groups stay out of the public directory.</p>
      </div><ChevronRight size={16} />
    </Link>
    <form onSubmit={create} className="space-y-4 rounded-2xl border border-border bg-card p-5">
      <h2 className="font-heading text-2xl">Host a public circle</h2>
      <p className="text-sm text-muted-foreground">Your invitation opens a public forum thread. Anyone can read it, and members can join the conversation. Hosting requires a public profile.</p>
      <label className="block">Circle name<input className={field} name="name" maxLength={72} required placeholder="Sunday morning grounding" /></label>
      <label className="block">Invitation<textarea className={field} name="description" maxLength={500} rows={4} required placeholder="What will you do together? Leave out private addresses and contact details." /></label>
      <label className="block">Gathering time (optional)<input className={field} type="datetime-local" name="start" />
        <span className="text-xs text-muted-foreground">Use your local time to add an RSVP poll. It closes when the gathering starts.</span>
      </label>
      {error && <p role="alert">{error}</p>}
      <button className={action} disabled={busy}>{busy ? 'Publishing…' : 'Publish public circle'}</button>
    </form>
  </section>;
}

function CircleCard({ circle, viewer, origin }: { circle: Circle; viewer?: string; origin: string }) {
  const discussionLink = (part: string) => {
    const id = 'circle-' + circle.id + '-' + part;
    return { id, state: { fromCircles: origin }, onClick: () => { returnPoint = { viewer, origin, id, scroll: window.scrollY }; } };
  };
  const client = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const joined = circle.my_status === 'active';
  const target = circle.post_id ? '/community/post/' + circle.post_id
    : forums.has(circle.slug) ? '/community/' + forums.get(circle.slug) : '/community?view=forums';
  async function join() {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    try {
      const response = await fetch('/api/circles/' + circle.id + '/join', {
        method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ joined: !joined }),
      });
      if (!response.ok || (await response.json()).joined !== !joined) throw Error();
      await client.invalidateQueries({ queryKey: ['circles', viewer] });
    } catch { setFailed(true); }
    finally { setBusy(false); }
  }
  return <article className="min-w-0 space-y-2 rounded-2xl border border-primary/20 bg-card p-4 [overflow-wrap:anywhere]">
    <div className="flex items-center gap-3">
      <SpellIcon name={icons.get(circle.slug) ?? 'circle'} className="size-10 shrink-0" />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2 text-xs text-primary">
          <Users size={15} aria-hidden="true" />{Number(circle.member_count) >= 5 ? circle.member_count + ' members' : 'New circle'}
          {joined && <span className="ml-auto">Joined</span>}
        </div>
        <h3 className="font-heading text-xl"><Link {...discussionLink('title')} to={target}>{circle.name}</Link></h3>
      </div>
    </div>
    {circle.starts_at && <p className="flex items-center gap-2 text-sm text-primary">
      <CalendarDays size={16}/><time dateTime={circle.starts_at}>{new Date(circle.starts_at).toLocaleString(undefined, { dateStyle:'medium', timeStyle:'short' })}</time>
    </p>}
    <div className="line-clamp-4 text-sm leading-relaxed text-muted-foreground">
      {circle.post_id ? <CommunityPostBody html={circle.description}/> : circle.description}
    </div>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <Link {...discussionLink('discussion')} className="inline-flex min-h-11 items-center gap-1 text-sm text-primary" to={target}>
        <MessageCircle size={15} aria-hidden="true"/>{circle.starts_at && new Date(circle.starts_at) > new Date() ? 'Discuss & RSVP' : 'Open discussion'}
      </Link>
      {viewer ? <button className={joined ? 'min-h-11 px-3 text-sm text-muted-foreground underline' : action}
        aria-label={(joined ? 'Leave ' : 'Join ') + circle.name} disabled={busy} onClick={join}>
        {busy ? 'Saving…' : joined ? 'Leave' : 'Join'}
      </button> : <Link className={action} to={joinPath(origin)}>Join free</Link>}
    </div>
    {failed && <p role="alert" className="text-sm">Couldn’t save this change. Please try again.</p>}
  </article>;
}

function Directory({ viewer }: { viewer?: string }) {
  const [params, setParams] = useSearchParams();
  const query = (params.get('q') || '').trim().slice(0, 72);
  const [search, setSearch] = useState(query);
  const origin = query ? '/circles?' + new URLSearchParams({q: query}) : '/circles';
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (query === search.trim()) return;
    const timer = setTimeout(() => setParams(search.trim() ? {q:search.trim()} : {}, {replace:true, preventScrollReset:true}), 220);
    return () => clearTimeout(timer);
  }, [query, search, setParams]);
  const { data, isError, isPending, refetch, hasNextPage, isFetchingNextPage, fetchNextPage, isFetchNextPageError } = useInfiniteQuery({
    queryKey: ['circles', viewer ?? null, query], initialPageParam: null as number | null,
    queryFn: ({ signal, pageParam }) => directory(signal, query, pageParam), retry: false,
    getNextPageParam: page => page.next ?? undefined,
  });
  const matches = data?.pages.flatMap(page => page.circles) ?? [];
  useLayoutEffect(() => {
    if (!data || !returnPoint || returnPoint.origin !== origin || returnPoint.viewer !== viewer) return;
    const point = returnPoint;
    returnPoint = undefined;
    const target = document.getElementById(point.id);
    if (target) {
      target.focus({preventScroll:true});
      window.scrollTo(0, point.scroll);
    } else input.current?.focus();
  }, [data, origin, viewer]);
  return <section className="space-y-4">
    <Link to="/circles?view=practice" className="flex min-h-20 items-center gap-3 rounded-2xl border border-primary/25 bg-gradient-to-r from-primary/15 to-card p-4">
      <MoonStar className="shrink-0 text-primary" />
      <div className="flex-1"><h2 className="font-heading text-xl">Join the weekly ritual</h2>
        <p className="text-sm text-muted-foreground">Seven days of practice and one shared conversation.</p>
      </div><ChevronRight size={17} />
    </Link>
    <input ref={input} type="search" maxLength={72} className={field} aria-label="Search circles" placeholder="Search circles by name" value={search} onChange={e => setSearch(e.target.value)} />
    {search && <button type="button" className="min-h-11 text-primary underline" onClick={() => {setSearch(''); input.current?.focus();}}>Clear search</button>}
    {isPending || query !== search.trim() ? <p role="status">Loading circles…</p> : isError && !data ?
      <button className="min-h-11 text-primary" onClick={() => void refetch()}>Couldn’t load circles. Retry</button> :
      !matches.length ? <div><p role="status">{query ? 'No matching circles.' : 'Be the first to host a circle.'}</p>
        <Link className="inline-flex min-h-11 items-center text-primary underline" to="/circles?view=create">Host a circle</Link></div> :
      [true, false].map(joined => {
        const rows = matches.filter(c => (c.my_status === 'active') === joined);
        return rows.length > 0 && <section key={String(joined)} className="space-y-3">
          <h2 className="font-heading text-xl">{joined ? 'My circles' : 'Open circles'}</h2>
          {rows.map(circle => <CircleCard key={circle.id} circle={circle} viewer={viewer} origin={origin} />)}
        </section>;
      })}
    {hasNextPage && query === search.trim() && <button type="button" className="min-h-11 text-primary underline" disabled={isFetchingNextPage}
      onClick={() => void fetchNextPage()}>{isFetchingNextPage ? 'Loading…' : isFetchNextPageError ? 'Could not load more. Retry' : 'Show more circles'}</button>}
  </section>;
}

export default function CirclesPage() {
  const { session, isPending } = useSession();
  const viewer = session?.user?.id;
  const [params] = useSearchParams();
  const view = params.get('view');
  const practice = view === 'practice';
  const create = view === 'create';
  return <main className="mx-auto min-h-screen max-w-2xl space-y-5 px-4 pb-24 pt-5">
    <Helmet><title>Coven Circles | Spellful</title><meta name="description" content="Find a group, meet other practitioners and join this week’s community ritual." /></Helmet>
    <div className="flex items-center justify-between gap-3">
      <h1 className="font-heading text-3xl">Coven Circles</h1>
      <Link to="/" className="inline-flex min-h-11 items-center text-sm text-primary">← Home</Link>
    </div>
    <nav aria-label="Circles" className="grid grid-cols-3 rounded-xl border border-border bg-card p-1">
      {([['Circles', '/circles', !practice && !create], ['Weekly ritual', '/circles?view=practice', practice], ['Host', '/circles?view=create', create]] as const).map(([label, path, active]) =>
        <Link key={path} to={path} aria-current={active ? 'page' : undefined}
          className="inline-flex min-h-11 items-center justify-center rounded-lg text-center text-sm aria-[current]:bg-primary/15 aria-[current]:text-primary">{label}</Link>)}
    </nav>
    {isPending ? <p role="status">Loading circles…</p> : practice ? <WeeklyRitual viewer={viewer} /> :
      create ? viewer ? <CreateCircle key={viewer}/> : <Link className={action} to={joinPath('/circles?view=create')}>Join free to host a circle</Link>
      : <Directory key={viewer ?? 'guest'} viewer={viewer} />}
    <footer className="flex flex-wrap justify-center gap-4 text-sm text-primary">
      <Link className="inline-flex min-h-11 items-center" to="/community/help/safety">Community safety</Link>
      <Link className="inline-flex min-h-11 items-center" to="/about#support">Contact support</Link>
    </footer>
  </main>;
}
