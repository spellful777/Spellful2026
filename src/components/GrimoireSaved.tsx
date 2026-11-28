import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Helmet } from '@dr.pogodin/react-helmet';
import { BookmarkMinus, LockKeyhole } from 'lucide-react';
import { CommunityPostBody } from './CommunityPostBody';
import { getCardById } from '@/lib/tarot-data';
import { getLesson } from '@/lib/academy-data';
import { sparkReplyPath } from '@/lib/spark-comments';

const filters = {all:'Everything',posts:'Posts & replies',spells:'Spells',lessons:'Academy lessons',readings:'Readings & rituals',entries:'Grimoire entries',dreams:'Dream journal'};
type Detail = {
  content?: string; notes?: string; intention?: string; summary?: string; moonPhase?: string;
  cards?: {position:string; cardId:number; reversed:boolean}[]; scores?:Record<string,number>;
  steps?:string[]; herbs?:string[]; crystals?:string[]; affirmations?:string[]; journalPrompts?:string[];
};
type Item = {kind:'post'|'reply'|'spell'|'lesson'|'dream'|'entry'|'tarot'|'chart'|'ritual'; id:number; title:string; savedAt:string; destination:string|null; detail:Detail|null};
const types = {post:'Post',reply:'Reply',spell:'Spell',lesson:'Academy lesson',dream:'Dream',entry:'Grimoire entry',tarot:'Tarot reading',chart:'Compatibility reading',ritual:'Moon ritual'};

function SavedRow({item, remove}: {item:Item; remove:()=>void}) {
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState(false);
  const detail = item.detail;
  const dest = item.destination || '';
  let url = '';
  let title = item.title;
  switch (item.kind) {
    case 'post': url='/community/post/'+item.id; break;
    case 'reply': url=sparkReplyPath(Number(dest),item.id); break;
    case 'spell': url='/spells/'+encodeURIComponent(dest); break;
    case 'lesson': url='/learn/'+encodeURIComponent(dest)+'/'+encodeURIComponent(item.title); title=getLesson(dest,item.title)?.title ?? item.title; break;
    case 'dream': url='/dream-journal#dream-'+item.id; break;
  }
  async function unsave() {
    setBusy(true); setError(false);
    const isPost = item.kind === 'post';
    const isReply = item.kind === 'reply';
    const path = isPost ? '/api/community/posts/'+item.id+'/bookmark' : isReply ? '/api/community/replies/'+item.id+'/like' :
      item.kind === 'spell' ? '/api/spells/'+encodeURIComponent(dest)+'/save' : '/api/academy/bookmarks';
    const body = isPost ? {bookmarked:false} : isReply ? {favorited:false} : item.kind === 'spell' ? {saved:false} : {topicSlug:dest,lessonSlug:item.title,action:'remove'};
    try {
      const r=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
      if (!r.ok) throw Error();
      remove();
    } catch {setError(true);} finally {setBusy(false);}
  }
  return <li className="grimoire-saved-row">
    <small>{types[item.kind]} · {new Date(item.savedAt).toLocaleDateString()}</small>
    {url ? <>{item.kind === 'reply' && <div className="line-clamp-2"><CommunityPostBody html={title || 'GIF reply'}/></div>}
      <Link to={url}>{item.kind === 'reply' ? 'Open reply' : title || 'Open post'}</Link></>
      : <details><summary>{title || types[item.kind]}</summary>
        {detail && <div className="saved-detail">
          {[detail.content, detail.intention, detail.moonPhase, detail.summary].filter(Boolean).map((value,i) => <p key={i}>{value}</p>)}
          {detail.cards?.map((card,i) => <p key={i}>{card.position} · {getCardById(card.cardId)?.name ?? 'Card '+card.cardId}{card.reversed ? ' (reversed)' : ''}</p>)}
          {detail.scores && Object.entries(detail.scores).map(([key,value]) => <p key={key}>{key} · {value}%</p>)}
          {([['Herbs',detail.herbs],['Crystals',detail.crystals],['Steps',detail.steps],['Affirmations',detail.affirmations],['Journal prompts',detail.journalPrompts]] as const)
            .map(([label,values]) => values?.length ? <section key={label}><strong>{label}</strong><ul>{values.map((value,i) => <li key={i}>{value}</li>)}</ul></section> : null)}
          {detail.notes && <p>{detail.notes}</p>}
        </div>}</details>}
    {['post','reply','lesson','spell'].includes(item.kind) && <button disabled={busy} onClick={unsave} aria-label={'Remove '+types[item.kind]+' from Grimoire'}><BookmarkMinus size={18}/></button>}
    {error && <p role="alert">Couldn’t remove this save. Try again.</p>}
  </li>;
}

export default function GrimoireSaved() {
  const [params,setParams] = useSearchParams();
  const requested = params.get('saved') || (params.get('sparks') === 'saved' ? 'posts' : 'all');
  const filter = Object.hasOwn(filters,requested) ? requested : 'all';
  const page = Math.max(1,Number(params.get('page')) || 1);
  const [batch,setBatch] = useState<{items:Item[];hasMore:boolean}|null>(null);
  const [error,setError] = useState(false);
  const [attempt,setAttempt] = useState(0);
  useEffect(() => {
    const stop = new AbortController();
    setBatch(null); setError(false);
    fetch('/api/grimoire/saved?' + new URLSearchParams({filter,page:String(page)}),{signal:stop.signal,cache:'no-store'})
      .then(async r => { if (!r.ok) throw Error(); const data=await r.json(); if (!stop.signal.aborted) setBatch(data); })
      .catch(() => { if (!stop.signal.aborted) setError(true); });
    return () => stop.abort();
  },[filter,page,attempt]);
  function show(key:string,n=1) { setParams(n === 1 ? {saved:key} : {saved:key,page:String(n)}); }
  return <main className="mx-auto min-h-screen max-w-2xl px-4 pb-24 pt-5">
    <Helmet><title>Saved content · My Grimoire</title><meta name="robots" content="noindex"/></Helmet>
    <Link to="/grimoire" className="text-sm text-muted-foreground">← My Grimoire</Link>
    <h1 className="mt-4 font-heading text-3xl">Saved content</h1>
    <p className="my-2 flex items-center gap-2 text-sm text-muted-foreground"><LockKeyhole size={15}/> Only you can see your saves.</p>
    <select className="my-2 min-h-11 rounded-lg border border-border bg-card px-3" aria-label="Filter saved content" value={filter} onChange={e=>show(e.target.value)}>
      {Object.entries(filters).map(([value,label]) => <option key={value} value={value}>{label}</option>)}
    </select>
    {error ? <button onClick={()=>setAttempt(x=>x+1)}>Couldn’t load your saves. Retry</button> : !batch ? <p role="status">Loading saved content…</p> : <>
      {!batch.items.length && <p>You haven’t saved anything here yet.</p>}
      <ul>{batch.items.map(item=><SavedRow key={item.kind+'-'+item.id} item={item} remove={()=>{
        if (batch.items.length === 1 && page > 1) show(filter,page-1); else setAttempt(n=>n+1);
      }}/>)}</ul>
      <nav aria-label="Saved content pages" className="mt-3 flex gap-6">
        {page>1 && <button onClick={()=>show(filter,page-1)}>Previous</button>}
        {batch.hasMore && <button onClick={()=>show(filter,page+1)}>Next</button>}
      </nav>
    </>}
  </main>;
}
