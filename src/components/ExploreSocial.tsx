import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useLocation, useSearchParams } from 'react-router';
import { ArrowRight, ChevronDown, Mail, Search, SquarePen } from 'lucide-react';
import { dismissPerson, guestDismissed, PersonRow, readPeople } from './PeopleDiscovery';
import ExploreConversation from './ExploreConversation';
import SparkComposer from './SparkComposer';
import type { CommunityPost } from '@/hooks/useCommunity';
import { SPARK_TOPICS, topicPath } from '@/lib/spark-topics';
import '@/styles/explore-social.css';

type DiscussionList = {trending: boolean; discussions: {id:number; title:string; topic:string|null; topicHref:string|null; recentReplies:number}[]};
type Tab = 'For you' | 'People' | 'Topics';
const tabs: Tab[] = ['For you','People','Topics'];
async function getData<T>(path: string, signal: AbortSignal): Promise<T> {
  const response = await fetch(path, {signal, cache:'no-store'});
  if (!response.ok) throw Error('Could not load community content.');
  return response.json();
}

function People({viewer}: {viewer?:string}) {
  const [error,setError] = useState('');
  const people = useQuery({queryKey:['explore-people',viewer ?? null], queryFn:({signal}) =>
    readPeople(new URLSearchParams({tab:'suggested',limit:'3',...(viewer ? {member:'1'} : {})}),signal)});
  const rows = people.data?.people.filter(p => viewer || !guestDismissed(p.id));
  return <section className="explore-panel"><h2>People to follow</h2>
    {people.isError ? <button onClick={()=>void people.refetch()}>Retry suggestions</button> :
      people.isPending ? <p role="status">Finding people…</p> : !rows?.length && <p>No new suggestions right now.</p>}
    {rows?.map(person => <PersonRow key={person.id} person={person} onHide={async p => {
      try { await dismissPerson(p.id,viewer); await people.refetch(); setError(''); } catch {setError('Couldn’t hide this suggestion. Try again.');}
    }}/>)}
    {error && <p role="alert">{error}</p>}
    <Link className="explore-more" to="/explore/people">Discover more people <ArrowRight size={16}/></Link>
  </section>;
}

function Topics({viewer}: {viewer?:string}) {
  const topics = useQuery({queryKey:['explore-discussions',viewer ?? null],queryFn:({signal}) =>
    getData<DiscussionList>('/api/community/trending-topics?view=discussions',signal)});
  const [params, setParams] = useSearchParams();
  return <section className="explore-panel"><h2>{topics.data?.trending ? 'Trending discussions' : 'Recent discussions'}</h2>
    {topics.isError ? <button onClick={()=>void topics.refetch()}>Retry discussions</button> :
      topics.isPending ? <p role="status">Loading discussions…</p> : !topics.data?.discussions.length && <p>No public discussions yet.</p>}
    {topics.data?.discussions.map(row => <div key={row.id} className="explore-discussion">
      <Link className="explore-discussion-title" to={'/community/post/'+row.id}>{row.title}</Link>
      {row.topicHref && <Link className="explore-topic" to={row.topicHref}>{row.topic}</Link>}
    </div>)}
    <button className="explore-more" aria-expanded={params.has('allTopics')} onClick={()=>{
      const next = new URLSearchParams(params); if(next.has('allTopics')) next.delete('allTopics'); else next.set('allTopics','1');
      setParams(next,{replace:true,preventScrollReset:true});
    }}>Browse all topics <ChevronDown size={17}/></button>
    {params.has('allTopics') && <nav aria-label="All community topics" className="explore-topic-list">
      {SPARK_TOPICS.map(t=><Link key={t} to={topicPath(t)}>{t}</Link>)}</nav>}
  </section>;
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

export default function ExploreSocial({viewer}: {viewer?:string}) {
  const [params,setParams] = useSearchParams();
  const location = useLocation();
  const tab = tabs.find(t=>t.toLowerCase() === params.get('tab')) || 'For you';
  const [search,setSearch] = useState(() => typeof window !== 'undefined' && window.history.state?.exploreSearch?.viewer === (viewer ?? null) ? window.history.state.exploreSearch.text as string : '');
  const [term,setTerm] = useState(search.trim());
  const [composing,setComposing] = useState(false);
  const [published,setPublished] = useState<number|null>(null);
  const [onScreen,setOnScreen] = useState(true);
  const [replying,setReplying] = useState(false);
  const area = useRef<HTMLElement>(null);
  const editor = useRef<HTMLDivElement>(null);
  useEffect(()=>{
    const timer=setTimeout(()=>setTerm(search.trim()),180);
    return ()=>clearTimeout(timer);
  },[search]);
  useEffect(()=>{
    if (!area.current) return;
    const observer=new IntersectionObserver(entries=>setOnScreen(entries[0].isIntersecting));
    observer.observe(area.current); return ()=>observer.disconnect();
  },[]);
  useLayoutEffect(()=>{
    if (!composing) return;
    editor.current?.querySelector('textarea')?.focus({preventScroll:true});
    editor.current?.scrollIntoView({block:'nearest'});
  },[composing]);

  const preview = useQuery({queryKey:['explore-preview',viewer ?? null,published],queryFn:async({signal})=>{
    if (published) return getData<CommunityPost>('/api/community/posts/'+published,signal);
    const batch=await getData<{posts:CommunityPost[]}>('/api/community/posts?filter=public&preview=1&limit=1',signal);
    return batch.posts[0] ?? null;
  }, enabled: tab==='For you' && !term});
  function changeSearch(text:string) {
    setSearch(text);
    window.history.replaceState({...window.history.state,exploreSearch:{viewer:viewer ?? null,text}},'');
  }
  const returnUrl=location.pathname+location.search;
  return <section ref={area} className="explore-social" aria-labelledby="explore-social-title">
    <header className="explore-social-header"><h1 id="explore-social-title">Spellful Social</h1>
      <Link className="explore-inbox" aria-label="Messages" to={viewer ? '/messages' : '/login?redirect=%2Fmessages'}><Mail size={21}/></Link></header>
    <label className="explore-search"><Search size={17} aria-hidden="true"/><input type="search" aria-label="Search people, posts, or topics" placeholder="Search people, posts, or topics" value={search} onChange={e=>changeSearch(e.target.value)}/></label>
    <nav className="explore-tabs" aria-label="Social views">{tabs.map(t=><button key={t} aria-pressed={t===tab && !search} onClick={()=>{
      changeSearch('');setTerm('');setComposing(false);setReplying(false);
      const next=new URLSearchParams(params); next.delete('allTopics');
      if(t==='For you') next.delete('tab'); else next.set('tab',t.toLowerCase());
      setParams(next,{replace:true,preventScrollReset:true});
    }}><span>{t}</span></button>)}</nav>
    {search.trim() ? term===search.trim() ? <SocialSearch term={term} viewer={viewer}/> : <p role="status">Searching the community…</p> :
      tab==='People' ? <People viewer={viewer}/> : tab==='Topics' ? <Topics viewer={viewer}/> : <>
      {composing && <div ref={editor} className="feed-editor-slot"><SparkComposer inline onClose={()=>setComposing(false)} onPublished={id=>{setComposing(false);setPublished(id);}}/></div>}
      {preview.isError ? <button className="explore-more" onClick={()=>void preview.refetch()}>Couldn’t load the conversation. Retry</button> :
        preview.isPending ? <p className="explore-status" role="status">Loading conversation…</p> :
        preview.data ? <ExploreConversation key={preview.data.id} post={preview.data} viewer={viewer} onThread={setReplying}/> :
        <p className="explore-status">No public conversations yet.</p>}
      <div className="explore-footer"><Link className="explore-more" to="/community">View more conversations <ArrowRight size={17}/></Link>
      {onScreen && !composing && !replying && (viewer ? <button className="feed-compose-button explore-pencil" aria-label="New post" onClick={()=>setComposing(true)}><SquarePen size={21}/></button> :
        <Link className="feed-compose-button explore-pencil" aria-label="Sign in to post" to={'/login?redirect='+encodeURIComponent(returnUrl)}><SquarePen size={21}/></Link>)}</div>
    </>}
  </section>;
}
