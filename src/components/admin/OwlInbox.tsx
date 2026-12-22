import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { OWL_AVATAR, OWL_NAME, OWL_TAG } from '@/lib/owl-identity';

interface OwlItem {
  id:number; kind:string; status:string; member:string|null; memberName:string|null; question:string|null; answer:string;
  path:string|null; postId:number|null; replyId:number|null; staffNote:string|null; createdAt:string;
  targetType:string|null; reason:string|null; target:string|null;
}
const labels: Record<string,string>={report:'Private report',handoff:'Support question',welcome:'First-post welcome',answer:'Site answer',recommendation:'Learning suggestion'};
const views = [['attention','Needs attention'],['all','All activity'],['closed','Closed cases']] as const;
const endpoint='/api/admin/command-center/owl';

export function OwlInbox() {
  const [view,setView]=useState('attention');
  const [pages,setPages]=useState<number[]>([]);
  const [refresh,setRefresh]=useState(0);
  const [data,setData]=useState<{items:OwlItem[];next:number|null}|null>(null);
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [notes,setNotes]=useState<Record<number,string>>({});
  const cursor=pages.at(-1);
  useEffect(()=>{
    const controller=new AbortController();
    setData(null);setError('');
    fetch(endpoint+'?view='+view+(cursor?'&before='+cursor:''),{signal:controller.signal,cache:'no-store'})
      .then(async r=>{if (!r.ok) throw Error(`Couldn’t load ${OWL_NAME}’s activity.`); return r.json();})
      .then(result=>{if (!controller.signal.aborted) setData(result);})
      .catch(e=>{if (!controller.signal.aborted) setError(e.message);});
    return ()=>controller.abort();
  },[view,cursor,refresh]);
  async function act(id:number,action:'claim'|'resolve') {
    setBusy(true);setError('');
    try {
      const r=await fetch(endpoint,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,action,message:action==='resolve'?notes[id]:undefined})});
      if (!r.ok) throw Error((await r.json()).error || 'Couldn’t update this case.');
      setRefresh(v=>v+1);
    } catch(e) {setError(e instanceof Error?e.message:'Couldn’t update this case.');}
    finally {setBusy(false);}
  }
  return <section className="space-y-4">
    <header className="flex items-center gap-3"><img alt="" src={OWL_AVATAR} className="size-12 rounded-full"/>
      <div><h2 className="text-xl font-bold">{OWL_NAME} support</h2><p className="text-sm text-muted-foreground">Review reports, answer questions and see replies from {OWL_TAG}.</p></div></header>
    <div className="flex flex-wrap gap-2">{views.map(([key,name])=><Button key={key} size="sm" aria-pressed={key===view} variant={key===view?'default':'outline'} onClick={()=>{setPages([]);setView(key);}}>{name}</Button>)}
      <Button size="sm" variant="ghost" onClick={()=>setRefresh(v=>v+1)}>Refresh</Button></div>
    {error && <p role="alert">{error}</p>}
    {!data && !error && <p role="status">Loading activity…</p>}
    {data?.items.length===0 && <p className="text-muted-foreground">{view==='attention'?'No cases need your attention.':'No activity in this view yet.'}</p>}
    {data?.items.map(row=><article key={row.id} className="space-y-3 rounded-xl border border-border bg-card p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2"><h3 className="font-semibold">{labels[row.kind] || row.kind} · #{row.id}</h3><span className="text-sm text-muted-foreground">{row.status==='done'?'Answered':row.status==='reviewing'?'In review':row.status==='closed'?'Closed':'Needs attention'}</span></div>
      <p className="text-sm text-muted-foreground">{row.member?'@'+row.member:row.memberName || 'Member'} · {new Date(row.createdAt).toLocaleString()}</p>
      {row.question && <p className="whitespace-pre-wrap break-words">{row.question}</p>}
      {row.targetType && <div className="rounded-lg border border-border p-3"><strong>Reported {row.targetType} · {row.reason}</strong><p className="break-words text-sm">{row.target?.replace(/<[^>]+>/g,' ') || 'Content unavailable'}</p></div>}
      <p className="text-sm"><strong>{OWL_NAME}’s reply</strong> · {row.answer} {row.path && <Link className="text-primary underline" to={row.path}>Open resource</Link>}</p>
      {row.postId && <Link className="inline-block text-sm text-primary underline" to={'/community/post/'+row.postId+(row.replyId?'#reply-'+row.replyId:'')}>View conversation</Link>}
      {(row.status==='open' || row.status==='reviewing') && <div className="space-y-2">
        <label className="block text-sm">Private reply to member (optional)<textarea maxLength={1000} className="mt-1 block w-full rounded-lg border bg-background p-2" value={notes[row.id]??''} onChange={e=>setNotes({...notes,[row.id]:e.target.value})}/></label>
        <div className="flex flex-wrap gap-2">{row.status==='open' && <Button disabled={busy} variant="outline" onClick={()=>act(row.id,'claim')}>Take case</Button>}<Button disabled={busy} onClick={()=>act(row.id,'resolve')}>{notes[row.id]?.trim()?'Send reply & close':'Close case'}</Button></div></div>}
      {row.status==='done' && <Button variant="outline" disabled={busy} onClick={()=>act(row.id,'claim')}>Follow up privately</Button>}
      {row.staffNote && <p className="text-sm"><strong>Staff reply</strong> · {row.staffNote}</p>}
    </article>)}
    <div className="flex gap-2">{pages.length>0 && <Button variant="outline" onClick={()=>setPages(p=>p.slice(0,-1))}>Newer activity</Button>}
      {data?.next && <Button variant="outline" onClick={()=>setPages(p=>[...p,data.next!])}>Older activity</Button>}</div>
  </section>;
}
