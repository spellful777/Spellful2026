import {useEffect,useState} from 'react';
import {peerVersion} from '@/lib/peer-contract';
import {Button} from '@/components/ui/button';
import {Dialog,DialogContent,DialogTitle,DialogDescription} from '@/components/ui/dialog';
const required='spellful:agreement-required';
export function PeerAgreement(){
 const [open,setOpen]=useState(false),[error,setError]=useState(false),[busy,setBusy]=useState(false);
 useEffect(()=>{
   const show=()=>{setOpen(true);setError(false)};
   window.addEventListener(required,show);
   return ()=>window.removeEventListener(required,show);
 },[]);
 async function accept(){
   if(busy)return;
   setBusy(true);setError(false);
   try{
     const response=await fetch('/api/community/acceptance',{method:'POST',credentials:'include',
       headers:{'Content-Type':'application/json'},body:JSON.stringify({accept:true,version:peerVersion,locale:navigator.language||'en'})});
     if(!response.ok||(await response.json()).accepted!==true)throw Error();
     setOpen(false);
   }catch{setError(true)}finally{setBusy(false)}
 }
 return <Dialog open={open} onOpenChange={next=>{if(!busy)setOpen(next)}}>
   <DialogContent overlayClassName="z-[250]" className="z-[251] w-[92vw] max-w-md max-h-[88dvh] overflow-y-auto">
    <DialogTitle>Before you contribute</DialogTitle>
    <DialogDescription>Review version {peerVersion}. Nothing was published. After accepting, try your action again.</DialogDescription>
    <p>Respect consent and privacy. No harassment, threats, scams, hate, exploitation or child sexual abuse material. Use Report to flag unsafe content and Block to stop contact.</p>
    <div className="flex flex-wrap gap-4 underline"><a target="_blank" rel="noreferrer" href="/terms">Terms of Use</a><a target="_blank" rel="noreferrer" href="/community/help/safety">Community Rules</a></div>
    <p>Accepting does not sign you up for marketing or analytics. You can still browse, report abuse or delete your account without accepting.</p>
    {error&&<p role="alert">Could not confirm acceptance. Please retry.</p>}
    <Button onClick={()=>void accept()} disabled={busy}>Accept Terms and Community Rules</Button>
    <Button variant="outline" disabled={busy} onClick={()=>setOpen(false)}>Keep browsing</Button>
   </DialogContent>
 </Dialog>
}
