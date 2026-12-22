import {useState} from 'react';
import {Button} from '@/components/ui/button';
type Item={id:number;targetType:string;status:string;ownerId?:string|null;elapsedHours?:number;firstResponseAt?:string|null;priority?:number};
export function Deadline({row}:{row:Item}){
  const age=Number(row.elapsedHours??0);
  const text=row.firstResponseAt?'First response in '+age+'h':row.status!=='pending'?'Historical decision':
    age>=24?'Overdue · '+age+'h':age>=20?'Due within 4h':age>=12?'12h reminder · '+(24-age)+'h left':(24-age)+'h left';
  return <span className="block text-sm font-semibold">{row.priority===0?'Urgent · ':''}{text} · {row.ownerId?'Assigned':'Unassigned'}</span>
}
export function PeerTriage({row,reload,removal=false}:{row:Item;reload:()=>void;removal?:boolean}){
 const [busy,setBusy]=useState(false), [error,setError]=useState(''),[note,setNote]=useState('');
 async function act(action:string){
   setBusy(true);setError('');
   try{
     const response=await fetch('/api/admin/community/reports/'+row.id,{method:'PATCH',credentials:'include',
       headers:{'Content-Type':'application/json'},body:JSON.stringify({action,reason:note})});
     if(!response.ok || (await response.json()).ok!==true)throw Error();
     setNote('');reload();
   }catch{setError('Decision could not be confirmed. Refresh this case before trying again.')}
   finally{setBusy(false)}
 }
 return <div className="space-y-2"><Deadline row={row}/>
 {row.status==='pending'&&<div className="flex flex-wrap gap-2">
  <Button size="sm" disabled={busy} onClick={()=>void act(row.ownerId?'release':'claim')}>{row.ownerId?'Release assignment':'Assign to me'}</Button>
  {(!row.firstResponseAt||removal)&&<><label>Review action taken<input className="block bg-background border p-2" maxLength={500} value={note} onChange={e=>setNote(e.target.value)}/></label>
  {!row.firstResponseAt&&<Button size="sm" disabled={busy||!note.trim()} onClick={()=>void act('respond')}>Record first response</Button>}</>}
  {removal&&['guestbook','group_message'].includes(row.targetType)&&<Button size="sm" variant="destructive" disabled={busy||!note.trim()} onClick={()=>{if(window.confirm('Remove this reported item and resolve the case?'))void act('remove')}}>Remove reported item</Button>}
 </div>}
 {error&&<p role="alert">{error}</p>}</div>
}
export function QueuePages({offset,more,go}:{offset:number;more:boolean;go:(n:number)=>void}){
 return <nav aria-label="Reports pages" className="flex gap-2 items-center my-3">
  <Button disabled={offset===0} onClick={()=>go(Math.max(0,offset-25))}>Previous</Button>
  <span>Page {1+offset/25}</span><Button disabled={!more} onClick={()=>go(offset+25)}>Next</Button>
 </nav>
}
