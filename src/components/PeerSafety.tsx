import {useState,useEffect} from 'react';
import {Dialog,DialogContent,DialogTitle,DialogDescription,DialogTrigger} from '@/components/ui/dialog';
import {Button} from '@/components/ui/button';
import {notifyPeerSafety} from '@/lib/peer-safety';
type Action='hide'|'block'|'report';
type Props={open?:boolean;onOpenChange?:(open:boolean)=>void;userId:string;targetType?:'group_message'|'guestbook';targetId?:number;onChange?:(action:Action)=>void};
export function PeerSafety({userId,targetType,targetId,onChange,open:controlled,onOpenChange}:Props){
  const [local,setLocal]=useState(false);
  const open=controlled??local;
  function setOpen(next:boolean){if(controlled===undefined)setLocal(next);onOpenChange?.(next)}
  const [action,setAction]=useState<Action>();
  const [notes,setNotes]=useState('');
  const [reason,setReason]=useState('harassment');
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [saved,setSaved]=useState(false);
  function reset(){setAction(undefined);setError('');setSaved(false)}
  useEffect(()=>{setLocal(false);reset();setNotes('')},[userId,targetId,targetType]);
  async function submit(){
    if(!action||busy)return;
    setBusy(true);setError('');
    try{
      const report=action==='report', hide=action==='hide';
      const res=await fetch('/api/community/'+(report?'reports':hide?'hides':'blocks'),{
        method:hide?'PUT':'POST',credentials:'include',headers:{'Content-Type':'application/json'},
        body:JSON.stringify(report?{targetType,targetId,reason,details:notes}:hide?{userId,hidden:true}:{userId})
      });
      if(!res.ok)throw Error();
      const value=await res.json();
      if(report?value.ok!==true||!value.caseId:hide?value.hidden!==true:value.blocked!==true)throw Error();
      if(report){setNotes('');setSaved(true)}
      else{setOpen(false);notifyPeerSafety({userId,action})}
      onChange?.(action);
    }catch{setError('Could not confirm this action. Please retry.')}
    finally{setBusy(false)}
  }
  const label=targetType==='group_message'?'message':targetType==='guestbook'?'entry':'member';
  return <Dialog open={open} onOpenChange={next=>{if(!busy){setOpen(next);reset()}}}>
    {controlled===undefined&&<DialogTrigger asChild><button type="button" className="text-xs underline min-h-10 px-2" aria-label={'Safety options for this '+label}>Safety</button></DialogTrigger>}
    <DialogContent overlayClassName="z-[89]" className="z-[90] max-h-[85dvh] w-[92vw] max-w-sm overflow-y-auto">
      <DialogTitle>Member safety</DialogTitle>
      <DialogDescription>{action==='block'?'Block contact in both directions and remove your Coven connection. Unblocking will not restore the connection.':action==='hide'?'Hide their posts and group messages. They can still contact you. Manage hidden members in Safety.':action==='report'?'Staff will receive this item, its author, your account, reason and notes.':'You can mute alerts separately in the conversation.'}</DialogDescription>
      {saved?<p role="status">Report received for review.</p>:!action?<div className="grid gap-3">
        {targetType&&targetId&&<Button onClick={()=>setAction('report')}>Report {label}</Button>}
        <Button variant="outline" onClick={()=>setAction('hide')}>Hide member</Button>
        <Button variant="destructive" onClick={()=>setAction('block')}>Block member</Button>
      </div>:<form className="grid gap-3" onSubmit={e=>{e.preventDefault();void submit()}}>
        {action==='report'&&<><label>Reason<select className="block w-full bg-background p-2 border" value={reason} onChange={e=>setReason(e.target.value)}>
          <option value="harassment">Harassment</option><option value="threats">Threat</option><option value="child_safety">Child safety</option><option value="hate_speech">Hate speech</option><option value="spam">Spam</option><option value="other">Other</option>
        </select></label><label>Optional notes<textarea className="block w-full border bg-background p-2" value={notes} maxLength={500} onChange={e=>setNotes(e.target.value)}/></label></>}
        {error&&<p role="alert">{error}</p>}
        <Button disabled={busy} type="submit">{action==='report'?'Submit report':action==='hide'?'Confirm hide':'Confirm block'}</Button>
        <Button type="button" variant="outline" disabled={busy} onClick={reset}>Back</Button>
      </form>}
    </DialogContent>
  </Dialog>
}
export function HiddenMembers(){
 const [rows,setRows]=useState<{id:string;name:string}[]>([]);
 const [error,setError]=useState(false);
 const [revision,refresh]=useState(0);
 useEffect(()=>{
   const controller=new AbortController();
   const sync=()=>refresh(n=>n+1);
   window.addEventListener('spellful:peer-safety',sync);
   void fetch('/api/community/hides',{credentials:'include',signal:controller.signal}).then(async res=>{
     if(res.status===401)return;
     if(!res.ok)throw Error();
     const data=await res.json();
     if(!controller.signal.aborted){setRows(data.members);setError(false)}
   }).catch(()=>{if(!controller.signal.aborted)setError(true)});
   return ()=>{controller.abort();window.removeEventListener('spellful:peer-safety',sync)};
 },[revision]);
 async function show(userId:string){
   try{
     const r=await fetch('/api/community/hides',{method:'PUT',credentials:'include',headers:{'Content-Type':'application/json'},body:JSON.stringify({userId,hidden:false})});
     if(!r.ok||(await r.json()).hidden!==false)throw Error();
     notifyPeerSafety({userId,action:'show'});
   }catch{setError(true)}
 }
 return <section><h2 className="font-semibold">Hidden members</h2>{error&&<button onClick={()=>refresh(n=>n+1)}>Could not update. Retry</button>}{!error&&!rows.length&&<p>No hidden members.</p>}
 {rows.map(row=><Button key={row.id} variant="outline" onClick={()=>void show(row.id)}>Show {row.name}</Button>)}</section>
}
