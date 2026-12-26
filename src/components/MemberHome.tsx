import { Link } from 'react-router';
import { Helmet } from '@dr.pogodin/react-helmet';
import { useQuery } from '@tanstack/react-query';
import { COMMUNITY_FEED } from '@/lib/community-navigation';
import { safeActivityHref } from '@/lib/activity-destination';
import type { CommunityPost } from '@/hooks/useCommunity';
import { voiceLine } from '@/lib/voice-line';
import { firstName } from '@/lib/first-name';
import NewMemberWelcome from './NewMemberWelcome';
import DailyCheckIn from './DailyCheckIn';
import { ComingUp, TodaysPractice } from './HomeExtras';
import { PlusLink, PlusNote } from './PlusNote';
import TodayStrip from './TodayStrip';
import { bridgePrimary, bridgeSecondary } from './ToolBridge';

interface Activity { id: number; type: string; isRead: boolean; message: string | null; preview?: string | null; href?: string | null }
type Member = { id: string; name?: string | null; username?: string | null };

async function read<T>(url: string, signal: AbortSignal): Promise<T> {
  const response = await fetch(url, { signal, cache: 'no-store' });
  if (!response.ok) throw Error('Unavailable');
  return response.json();
}

function RepliesToYou({ viewer }: { viewer: string }) {
  const { data } = useQuery({
    queryKey: ['home-replies', viewer], staleTime: 0, retry: 1,
    queryFn: ({ signal }) => read<{ notifications: Activity[] }>('/api/community/notifications?page=1', signal),
  });
  const waiting = (data?.notifications ?? []).filter(item => !item.isRead && item.preview && safeActivityHref(item.href));
  if (!waiting.length) return null;
  return <section aria-label="Replies to you" className="rounded-2xl border border-primary/40 bg-card p-4">
    <h2 className="font-heading text-xl text-foreground">Replies to you</h2>
    <ul className="divide-y divide-border">{waiting.slice(0, 2).map(item => <li key={item.id} className="py-3">
      <p className="text-sm text-muted-foreground">{item.message}</p>
      <p className="my-2 border-l-2 border-primary/50 pl-3 leading-relaxed text-foreground [overflow-wrap:anywhere]">{item.preview}</p>
      <Link className={bridgePrimary} to={safeActivityHref(item.href)!}>Answer</Link>
    </li>)}</ul>
    <Link className={bridgeSecondary + ' !px-0'} to="/community/notifications">See all activity</Link>
  </section>;
}

function FromTheCoven({ viewer }: { viewer: string }) {
  const { data } = useQuery({
    queryKey: ['home-coven', viewer], staleTime: 30_000, retry: 1,
    queryFn: ({ signal }) => read<{ posts: CommunityPost[] }>('/api/community/posts?filter=for-you&limit=6', signal),
  });
  const posts = (data?.posts ?? []).filter(post => post.userId !== viewer && voiceLine(post.title || post.preview || '')).slice(0, 3);
  return <section aria-label="From the Coven" className="rounded-2xl border border-border bg-card p-4">
    <h2 className="font-heading text-xl text-foreground">From the Coven</h2>
    <ul className="divide-y divide-border">{posts.map(post => <li key={post.id}>
      <Link className="block py-3" to={'/community/post/' + post.id}>
        <span className="line-clamp-2 text-sm leading-relaxed text-foreground [overflow-wrap:anywhere]">{voiceLine(post.title || post.preview || '')}</span>
        <span className="mt-1 block text-xs text-muted-foreground">{post.authorUsername ? '@' + post.authorUsername : post.authorName || 'A member'}</span>
      </Link></li>)}</ul>
    <Link className={bridgeSecondary + ' !px-0'} to={COMMUNITY_FEED}>Open the Coven feed</Link>
  </section>;
}

/** A member’s own page for today. The feed itself lives under Coven. */
export default function MemberHome({ member }: { member: Member }) {
  const greeting = firstName(member.name);
  return <main className="mx-auto min-h-screen w-full max-w-2xl space-y-4 px-4 pb-8 pt-2">
    <Helmet><title>Home | Spellful</title><meta name="robots" content="noindex" /></Helmet>
    <h1 className="font-heading text-2xl text-foreground [overflow-wrap:anywhere]">Today{greeting ? ', ' + greeting : ''}</h1>
    <RepliesToYou viewer={member.id} />
    <NewMemberWelcome />
    <TodayStrip member={member.id}><DailyCheckIn member={member.id} /></TodayStrip>
    <FromTheCoven viewer={member.id} />
    <TodaysPractice />
    <ComingUp />
    <PlusNote className="px-2 text-center">A membership in <PlusLink /> helps keep Spellful’s tarot readings and Academy lessons free.</PlusNote>
  </main>;
}
