import {useEffect,useRef,useState} from 'react';
import {peerVersion} from '@/lib/peer-contract';
import {provideAgreementPrompt} from '@/lib/peer-agreement';
import {Button} from '@/components/ui/button';
import {Dialog,DialogContent,DialogTitle,DialogDescription} from '@/components/ui/dialog';
export function PeerAgreement(){
 const [open,setOpen]=useState(false),[error,setError]=useState(false),[busy,setBusy]=useState(false);
 const answer=useRef<((accepted:boolean)=>void)|undefined>(undefined);
 function finish(accepted:boolean){setOpen(false);answer.current?.(accepted);answer.current=undefined}
 useEffect(()=>{
   const withdraw=provideAgreementPrompt(()=>new Promise(resolve=>{answer.current=resolve;setOpen(true);setError(false)}));
   return ()=>{withdraw();answer.current?.(false);answer.current=undefined};
 },[]);
 async function accept(){
   if(busy)return;
   setBusy(true);setError(false);
   try{
     const response=await fetch('/api/community/acceptance',{method:'POST',credentials:'include',
       headers:{'Content-Type':'application/json'},body:JSON.stringify({accept:true,version:peerVersion,locale:navigator.language||'en'})});
     if(!response.ok||(await response.json()).accepted!==true)throw Error();
     finish(true);
   }catch{setError(true)}finally{setBusy(false)}
 }
 return <Dialog open={open} onOpenChange={next=>{if(!busy&&!next)finish(false)}}>
   <DialogContent overlayClassName="z-[250]" className="z-[251] w-[92vw] max-w-md max-h-[88dvh] overflow-y-auto">
    <DialogTitle>Before you contribute</DialogTitle>
    <DialogDescription>We keep Spellful kind, so everyone agrees to a few rules before their first post. Nothing has been published yet. When you accept, we’ll finish what you started.</DialogDescription>
    <p>Respect consent and privacy. No harassment, threats, hate, sexually explicit content, scams, spam, harmful misinformation, exploitation or child sexual abuse material. We don’t tolerate objectionable content or abusive members. You must be 13 or older. Use Report to flag unsafe content and Block to stop contact.</p>
    <div className="flex flex-wrap gap-4 underline"><a target="_blank" rel="noreferrer" href="/terms">Terms of Use</a><a target="_blank" rel="noreferrer" href="/community/help/safety">Community Rules</a></div>
    <p>Accepting does not sign you up for marketing or analytics. You can still browse, report abuse or delete your account without accepting.</p>
    {error&&<p role="alert">Could not confirm acceptance. Please retry.</p>}
    <Button onClick={()=>void accept()} disabled={busy}>Accept Terms and Community Rules</Button>
    <Button variant="outline" disabled={busy} onClick={()=>finish(false)}>Keep browsing</Button>
    <p className="text-xs text-muted-foreground">Rules version {peerVersion}</p>
   </DialogContent>
 </Dialog>
}
