import { suggestPublicTopic } from '@/lib/spark-topics';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Navigate, useLocation, useNavigationType, useSearchParams } from 'react-router';
import { Helmet } from '@dr.pogodin/react-helmet';
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { Search, X } from 'lucide-react';
import peopleWordmark from '@/assets/people-wordmark.png';
import { useSession } from '@/lib/auth/auth-client';
import { interests, isArea, type Person, type PeopleResult } from '@/lib/people-discovery';
import { AreaHelp, AreaSelect, dismissPerson, guestDismissed, MemberSignIn, PeopleSettings, PersonRow, readPeople, SettingsButton } from '@/components/PeopleDiscovery';
import { returningFollow } from '@/components/FollowMember';

const positions=new Map<string,number>();

function Directory({viewer}:{viewer?:string}) {
  const [params,setParams]=useSearchParams();
  const location=useLocation();
  const back=useNavigationType()==='POP';
  const identity=viewer||'guest';
  const positionKey=identity+':'+location.key;
  const restoreY=useRef(back ? positions.get(positionKey) : undefined);
  const q=params.get('q')||'';
  const suggestion = suggestPublicTopic(q);
  const area=params.get('area')||'';
  const topic=params.get('topic')||'';
  const tab=params.get('tab')==='area'?'area':params.get('tab')==='interests'?'interests':'suggested';
  const [input,setInput]=useState(q);
  const [editing,setEditing]=useState<'interests'|'area'|null>(viewer && params.get('settings')==='interests'?'interests':null);
  const [notice,setNotice]=useState('');
  const [lastHidden,setLastHidden]=useState<Person|null>(null);
  const [intent]=useState(returningFollow);
  const client=useQueryClient();
  function update(values:Record<string,string>) {
    setParams(old=>{const p=new URLSearchParams(old);for(const [k,v] of Object.entries(values)){if(v)p.set(k,v);else p.delete(k);}return p;},{replace:true,preventScrollReset:true});
  }
  useEffect(()=>{setInput(q);},[q]);
  useEffect(()=>{
    if(input===q) return;
    const timer=window.setTimeout(()=>update({q:input}),220);
    return ()=>window.clearTimeout(timer);
  },[input,q]);
  const query=useInfiniteQuery({
    queryKey:['people',identity,'directory',tab,q,topic,area,intent?.author??''],
    initialPageParam:[] as string[],
    queryFn:({pageParam,signal})=>{
      const values=new URLSearchParams({tab,q,topic,area});
      if(viewer) values.set('member','1');
      if(intent?.author) values.set('resume',intent.author);
      if(pageParam.length) values.set('after',pageParam.join(','));
      return readPeople(values,signal);
    },
    getNextPageParam:(last:PeopleResult)=>last.hasMore ? last.people.map(p=>p.id) : undefined,
    staleTime:15000,
  });
  useLayoutEffect(()=>{
    if(!query.isPending && restoreY.current!==undefined){window.scrollTo(0,restoreY.current);restoreY.current=undefined;}
  },[query.isPending]);
  useEffect(()=>{
    const remember=()=>positions.set(positionKey,window.scrollY);
    window.addEventListener('scroll',remember,{passive:true});
    return ()=>window.removeEventListener('scroll',remember);
  },[positionKey]);
  useEffect(()=>{
    const refresh=()=>{ if(document.visibilityState==='visible') void query.refetch();};
    document.addEventListener('visibilitychange',refresh);
    return ()=>document.removeEventListener('visibilitychange',refresh);
  },[query.refetch]);
  async function hide(p:Person,undo=false) {
    try {
      await dismissPerson(p.id,viewer,undo); setLastHidden(undo?null:p);setNotice(undo?'Suggestion restored.':'Suggestion hidden.');
      await client.invalidateQueries({queryKey:['people',identity]});
    } catch {setNotice('Could not update this suggestion. Please try again.');}
  }
  const settings=query.data?.pages[0]?.settings;
  const unique=new Map(query.data?.pages.flatMap(batch=>batch.people).map(p=>[p.id,p]));
  const people=[...unique.values()].filter(p=>q || viewer || !guestDismissed(p.id));
  return <main className="people-page">
    <Helmet><title>People · Explore Spellful</title></Helmet>
    <header className="people-title">
      <h1>
        <img src={peopleWordmark} alt="People" width={640} height={201} className="block h-auto w-36 max-w-full" />
      </h1>
      {viewer && <SettingsButton open={() => setEditing('interests')} />}
    </header>
    <div className="people-search"><Search size={18}/><input aria-label="Search people" placeholder="Search names, @handles, or interests" type="search" maxLength={70}
      value={input} onChange={e=>setInput(e.target.value)}/>{input&&<button aria-label="Clear search" onClick={()=>{setInput('');update({q:''});}}><X size={17}/></button>}</div>
    <nav className="people-tabs" aria-label="People discovery filters">{(['suggested','interests','area'] as const).map((key,i)=>
      <button type="button" key={key} aria-pressed={tab===key} onClick={()=>update({tab:key,topic:'',area:''})}>{['Suggested','Interests','By area'][i]}</button>)}</nav>
    {tab==='suggested' && <div className="people-toolbar">{viewer ? <button className="people-link" onClick={()=>setEditing('interests')}>{settings?.topics.length?'Edit interests':'Choose interests'}</button> : <MemberSignIn/>}</div>}
    {tab==='interests'&&<div className="people-chips" aria-label="Topics">{interests.map(t=><button aria-pressed={topic===t} key={t} onClick={()=>update({topic:topic===t?'':t})}>{t}</button>)}</div>}
    {tab==='area'&&<section className="people-filters"><AreaSelect label="Browse an area" value={area} onChange={value=>update({area:value})}/><AreaHelp/>
      <div className="people-toolbar">{area&&<button className="people-link" onClick={()=>update({area:''})}>Clear area</button>}
      {viewer&&<button className="people-link" onClick={()=>setEditing('area')}>My area listing</button>}</div></section>}
    {topic&&<div className="people-toolbar"><button className="people-link" onClick={()=>update({topic:''})}>Clear {topic} filter</button></div>}
    {query.isPending ? <p role="status">Finding people…</p> : query.isError ? <p role="alert">Couldn’t load people. <button className="people-link" onClick={()=>void query.refetch()}>Retry</button></p> : <>
      {query.data?.pages[0]?.showingExisting && !q && tab==='suggested' && <p className="people-help" role="status">You’re caught up with new suggestions. Here are discoverable members you already follow.</p>}
      {people.map(p=><PersonRow person={p} key={p.id} onHide={member=>void hide(member)} onEdit={viewer?()=>setEditing('interests'):undefined}/>)}
      {!people.length&&<div className="people-empty"><p>{q?'No matches for “'+q+'”.':tab==='area' ? area?'No discoverable members are listed in this area yet.':'Choose a broad area to browse.':tab==='interests'&&!topic?'Choose an interest to find people.':'No public, discoverable members match yet.'}</p>
        {suggestion && <button className="people-link" onClick={() => { setInput(suggestion); update({q:suggestion}); }}>Try {suggestion}</button>}
        {q?<button className="people-link" onClick={()=>{setInput('');update({q:''});}}>Clear search</button>:tab!=='interests'&&<button className="people-link" onClick={()=>update({tab:'interests',area:''})}>Browse all interests</button>}
        {!q&&tab==='suggested'&&<button className="people-link" onClick={()=>void query.refetch()}>Refresh suggestions</button>}</div>}
      {query.hasNextPage&&<button className="people-link" disabled={query.isFetchingNextPage} onClick={()=>void query.fetchNextPage()}>{query.isFetchingNextPage?'Loading…':'Show more people'}</button>}
    </>}
    <div role="status" className="people-notice">{notice} {lastHidden&&<button className="people-link" onClick={()=>void hide(lastHidden,true)}>Undo</button>}</div>
    {viewer&&editing&&settings&&<PeopleSettings settings={settings} initial={editing} onClose={()=>setEditing(null)}
      onSaved={()=>{setNotice('Discovery settings saved.');setLastHidden(null);void client.invalidateQueries({queryKey:['people',identity]});}}/>}
    {tab==='area'&&!isArea(area)&&area&&<p>Choose an area from the list.</p>}
  </main>;
}

export default function DiscoverPage(){
  const {session,isPending}=useSession();
  const location=useLocation();
  if(isPending) return <main className="people-page"><p role="status">Loading People…</p></main>;
  if (!session?.user.id) return <Navigate replace to={'/login?redirect=' + encodeURIComponent('/community/discover' + location.search)} />;
  return <Directory key={session.user.id} viewer={session.user.id}/>;
}
