import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, Navigate, useSearchParams } from 'react-router';
import { ChevronDown, Hash, Mail, Search, TrendingUp, UsersRound, X } from 'lucide-react';
import { readPeople } from './PeopleDiscovery';
import { AvatarBubble, type ActiveUser } from './ActiveNowStrip';
import type { CommunityPost } from '@/hooks/useCommunity';
import { SPARK_TOPICS, topicPath } from '@/lib/spark-topics';
import '@/styles/explore-social.css';

interface Friend extends ActiveUser { online: boolean }
interface Topic { label: string; href: string; posts: number }
async function getData<T>(path: string, signal: AbortSignal): Promise<T> {
  const response = await fetch(path, {signal, cache:'no-store'});
  if (!response.ok) throw Error('Could not load community content.');
  return response.json();
}

function SocialSearch({term,viewer}:{term:string;viewer?:string}) {
  const matches = useQuery({queryKey:['explore-search',viewer ?? null,term],queryFn:async({signal})=>{
    const params = new URLSearchParams({q:term,limit:'4'});
    const [members, conversations] = await Promise.all([readPeople(params,signal),
      getData<{posts:Pick<CommunityPost,'id'|'title'>[]}>('/api/community/search?'+params,signal)]);
    return {members:members.people, posts:conversations.posts};
  }});
  const topics = SPARK_TOPICS.filter(t=>t.toLowerCase().includes(term.toLowerCase()));
  return <section className="explore-results" aria-label="Social search results">
    {matches.isPending && <p role="status">Searching the community…</p>}
    {matches.isError && <button onClick={()=>void matches.refetch()}>Retry social search</button>}
    {!!matches.data?.members.length && <><h2>People</h2>{matches.data.members.map(p=><Link key={p.id} to={'/u/'+encodeURIComponent(p.username || '~'+p.id)}>{p.name} <small>{p.username && '@'+p.username}</small></Link>)}</>}
    {!!matches.data?.posts.length && <><h2>Conversations</h2>{matches.data.posts.map(p=><Link key={p.id} to={'/community/post/'+p.id}>{p.title || 'Shared post'}</Link>)}</>}
    {!!topics.length && <><h2>Topics</h2>{topics.map(t=><Link to={topicPath(t)} key={t}>{t}</Link>)}</>}
    {matches.isSuccess && !matches.data.members.length && !matches.data.posts.length && !topics.length && <p>No matches for “{term}”.</p>}
  </section>;
}


function Friends({ viewer }: { viewer: string }) {
  const friends = useQuery({
    queryKey: ['explore-friends', viewer],
    queryFn: ({ signal }) => getData<{ friends: Friend[] }>('/api/coven?view=explore', signal),
    refetchInterval: 30_000,
    retry: false,
  });

  if (friends.isError) return <button className="social-text-link" onClick={() => void friends.refetch()}>Retry loading friends</button>;
  if (friends.isPending) return <p className="social-message" role="status">Loading your Coven…</p>;
  if (!friends.data.friends.length) return null;

  return <nav className="social-friends" aria-label="Coven friends">
    {friends.data.friends.map(friend => <AvatarBubble key={friend.id} user={friend} online={friend.online}/>)}
  </nav>;
}

export default function ExploreSocial({ viewer }: { viewer?: string }) {
  const [params, setParams] = useSearchParams();
  const showTopics = params.get('tab') === 'topics' || params.has('allTopics');
  const [searchOpen, setSearchOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [term, setTerm] = useState('');
  const searchInput = useRef<HTMLInputElement>(null);
  const searchButton = useRef<HTMLButtonElement>(null);
  const trends = useQuery({
    queryKey: ['explore-trending-topic', viewer ?? null],
    queryFn: ({ signal }) => getData<{ topics: Topic[] }>('/api/community/trending-topics', signal),
    staleTime: 60_000,
  });
  const leading = trends.data?.topics[0];

  useEffect(() => {
    const timer = setTimeout(() => setTerm(search.trim()), 180);
    return () => clearTimeout(timer);
  }, [search]);
  useEffect(() => {
    if (searchOpen) searchInput.current?.focus({ preventScroll: true });
  }, [searchOpen]);
  function closeSearch() {
    setSearchOpen(false);
    setSearch('');
    searchButton.current?.focus({ preventScroll: true });
  }
  function toggleTopics() {
    const next = new URLSearchParams(params);
    next.delete('allTopics');
    if (showTopics) next.delete('tab');
    else next.set('tab', 'topics');
    setParams(next, { replace: true, preventScrollReset: true });
  }

  if (params.get('tab') === 'people') return <Navigate replace to="/explore/people"/>;
  return <section className="explore-social" aria-labelledby="explore-social-title">
    <header className="explore-social-header">
      <h2 id="explore-social-title" className="explore-community-title">Discover your Coven</h2>
      <div className="social-utilities">
        <button ref={searchButton} aria-expanded={searchOpen} aria-controls="explore-social-search" aria-label="Search the community"
          onClick={() => searchOpen ? closeSearch() : setSearchOpen(true)}>{searchOpen ? <X size={19}/> : <Search size={19}/>}</button>
        <Link aria-label="Messages" to={viewer ? '/messages' : '/login?redirect=%2Fmessages'}><Mail size={20}/></Link>
      </div>
    </header>

    {searchOpen && <div id="explore-social-search" onKeyDown={event => { if (event.key === 'Escape') closeSearch(); }}>
      <label className="explore-search"><Search size={17} aria-hidden="true"/>
        <input ref={searchInput} type="search" aria-label="Search people, posts, or topics" placeholder="Search people, posts, or topics"
          value={search} onChange={event => setSearch(event.target.value)}/>
      </label>
      {search.trim() ? (term === search.trim() ? <SocialSearch term={term} viewer={viewer}/> : <p role="status">Searching…</p>) :
        <Link className="social-text-link" to="/explore/people">Discover people</Link>}
    </div>}

    <div className="explore-community-grid">
      <Link className="explore-community-card" to="/explore/people">
        <UsersRound size={23} aria-hidden="true" />
        <span className="explore-community-name">Discover People</span>
        <span className="explore-community-caption">Grow your Coven</span>
      </Link>
      {leading ? (
        <Link className="explore-community-card" to={leading.href}>
          <TrendingUp size={23} aria-hidden="true" />
          <span className="explore-community-name">Cosmic Pulse</span>
          <span className="explore-community-caption">{leading.label}</span>
        </Link>
      ) : (
        <button type="button" className="explore-community-card"
          aria-expanded={trends.isError ? undefined : showTopics}
          onClick={() => trends.isError ? void trends.refetch() : toggleTopics()}>
          <TrendingUp size={23} aria-hidden="true" />
          <span className="explore-community-name">Cosmic Pulse</span>
          <span className="explore-community-caption">{trends.isError ? 'Retry trending topics' : trends.isPending ? 'Browse community topics' : 'Explore conversations'}</span>
        </button>
      )}
    </div>
    {viewer && <Friends viewer={viewer}/>}
    <button type="button" className="social-topics-toggle explore-browse-topics" aria-expanded={showTopics}
      onClick={toggleTopics}>Browse topics <ChevronDown size={14} aria-hidden="true" /></button>
    {showTopics && <nav aria-label="All community topics" className="explore-topic-list">
      {SPARK_TOPICS.map(topic => <Link key={topic} to={topicPath(topic)}><Hash size={14}/>{topic}</Link>)}
    </nav>}
  </section>;
}
