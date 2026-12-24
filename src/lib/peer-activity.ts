import {readAnalyticsChoice,websiteOnly} from './web-analytics';
import {validView} from './peer-contract';
import {askForAgreement} from './peer-agreement';

const endpoint='/api/community/measurement';
let active=false, generation=0;
let journey:{expires:number;surface:string;stage:'search'|'opened'|'profile'}|undefined;
function emit(event:string,surface:string,bucket='none'){
 const data={event,surface,bucket,schema_version:1};
 if(!active||readAnalyticsChoice()!==true||!validView(data))return;
 void fetch(endpoint,{method:'POST',credentials:'include',referrerPolicy:'no-referrer',
  headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}).catch(()=>{});
}
export function viewDiscovery(path:string){
 const s=path==='/community/discover'?'people':path==='/community/search'?'search':path==='/community'?'feed':
    path==='/messages'?'inbox':path==='/circles'?'circle':path.startsWith('/community/forum/')?'forum':null;
 if(s)emit('discovery_viewed',s);
}
export function connectMeasurement(){
 if(!websiteOnly())return;
 const run=++generation;
 let current:boolean|undefined;
 function sync(){
   const enabled=readAnalyticsChoice()===true;
   if(current===enabled)return;
   current=enabled;active=false;journey=undefined;
   void fetch(endpoint,{method:'PUT',credentials:'include',referrerPolicy:'no-referrer',
      headers:{'Content-Type':'application/json'},body:JSON.stringify({enabled})})
     .then(r=>{if(r.ok&&generation===run&&enabled&&current&&readAnalyticsChoice()===true){active=true;viewDiscovery(location.pathname)}}).catch(()=>{});
 }
 function clicked(e:MouseEvent){
   if(!active||!journey||journey.stage!=='search'||journey.expires<Date.now()||!(e.target instanceof Element))return;
   const href=e.target.closest('a')?.getAttribute('href')??'';
   const type=href.startsWith('/u/')?'person':href.startsWith('/community/post/')?'post':href.startsWith('/circles/')?'circle':null;
   if(type){emit('discovery_result_opened',journey.surface,type);journey.stage='opened'}
 }
 sync();window.addEventListener('cookie-consent-changed',sync);window.addEventListener('focus',sync);
 document.addEventListener('click',clicked,true);
 return ()=>{generation++;active=false;journey=undefined;window.removeEventListener('cookie-consent-changed',sync);
  window.removeEventListener('focus',sync);document.removeEventListener('click',clicked,true)}
}
async function observe(path:string,response:Response,requestGeneration:number){
 if(!active||!response.ok||readAnalyticsChoice()!==true)return;
 if(/^\/api\/profile\/[^/]+$/.test(path)&&location.pathname.startsWith('/u/')){
   emit('profile_viewed','profile');
   if(journey?.stage==='opened'&&journey.expires>Date.now())journey.stage='profile';
   return
 }
 const surface=path==='/api/community/people'?'people':path==='/api/community/search'?'search':path==='/api/users/search'?'inbox':null;
 if(!surface)return;
 const data=await response.clone().json();
 const items=data?.posts??data?.users??data?.people;
 if(requestGeneration!==generation||!active||!Array.isArray(items))return;
 const n=items.length;
 if(!n)emit('empty_state_shown',surface);
 emit('discovery_search_completed',surface,n===0?'0':n<5?'1-4':n<20?'5-19':'20+');
 journey={surface,stage:'search',expires:Date.now()+1800000};
}
export function installPeerResponses(){
 const prior=window.fetch;
 window.fetch=async(input,init)=>{
  const raw=typeof input==='string'?input:input instanceof URL?input.href:input.url;
  const run=generation;
  const response=await prior.call(window,input,init);
  if(!raw.startsWith('/api/'))return response;
  // Finish what the member started once they accept. Otherwise keep the refusal and their draft.
  // A second refusal is returned as it is, so this never loops.
  if(response.status===428)return !init?.signal?.aborted&&await askForAgreement()?prior.call(window,input,init):response;
  if(run===generation&&active&&(init?.method??'GET').toUpperCase()==='GET')
    void observe(raw.split('?')[0],response,run).catch(()=>{});
  return response;
 };
 return ()=>{window.fetch=prior};
}
