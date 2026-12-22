import {test,expect,type Page} from 'playwright/test';
import {randomUUID} from 'node:crypto';
import {actor,fixture,target} from './helpers';
import {validView} from '../../src/lib/peer-contract';

const queue='/api/admin/community/reports',reports='/api/community/reports',agreement='/api/community/acceptance';
async function get(page:Page,path:string) {
 const res=await page.request.get(path,{maxRedirects:0});
 expect(res.status()).toBe(200);
 return res.json();
}
function num(name:string){
 const value=Number(fixture(name));
 if(!Number.isSafeInteger(value)||value<1)throw Error('Positive fixture ID required');
 return value;
}
type Row={id:number;targetType:string;targetId:number;targetStringId:string;ownerId:string|null;firstResponseAt:string|null;elapsedHours:number;alertHours:number};
test('T11c · community reports retain attribution across repeat submissions',async({browser})=>{
 const a=await actor(browser,'A','T11c'),staff=await actor(browser,'STAFF','T11c');
 const b=fixture('T11C_B');
 const targets=[['profile',b],['post',num('T11C_POST')],['reply',num('T11C_REPLY')],['guestbook',num('T11C_ENTRY')],['group_message',num('T11C_MESSAGE')]] as const;
 for(const [targetType,targetId] of targets){
   const data={targetType,targetId,reason:'harassment',details:'synthetic review'};
   const first=await a.request.post(reports,{data});
   expect(first.status()).toBe(201);
   const retry=await a.request.post(reports,{data});
   expect(retry.status()).toBe(['guestbook','group_message'].includes(targetType)?200:409);
   const rows:Row[]=await get(staff,queue+'?limit=100');
   const cases=rows.filter(r=>r.targetType===targetType&&(targetType==='profile'?r.targetStringId:r.targetId)===targetId);
   expect(cases.length).toBe(1);
   if(['guestbook','group_message','profile'].includes(targetType))expect(cases[0].targetStringId===b).toBeTruthy();
 }
});
test('T11d · group report retries in place and preserves notes',async({browser})=>{
 const a=await actor(browser,'A','T11d');
 await a.goto('/messages?group='+num('T11D_GROUP'));
 await a.getByRole('button',{name:'Safety options for this message'}).first().click();
 const dialog=a.getByRole('dialog',{name:'Member safety'});
 await dialog.getByRole('button',{name:'Report message'}).click();
 const notes=dialog.getByRole('textbox',{name:'Optional notes'});
 await notes.fill('fixture note');
 await a.route('**'+reports,r=>r.fulfill({status:503,json:{}}),{times:1});
 await dialog.getByRole('button',{name:'Submit report'}).click();
 await expect(dialog.getByRole('alert')).toBeVisible();
 await expect(notes).toHaveValue('fixture note');
 await dialog.getByRole('button',{name:'Submit report'}).click();
 await expect(dialog.getByRole('status')).toContainText('Report received');
});
test('T12 · case 101, assignment, SLA and messaging enforcement',async({browser})=>{
 const staff=await actor(browser,'STAFF','T12'),c=await actor(browser,'C','T12'),b=await actor(browser,'B','T12');
 expect((await c.request.get(queue)).status()).toBe(403);
 const first=await staff.request.get(queue+'?limit=100');
 expect(first.headers()['x-has-more']).toBe('true');
 const rows:Row[]=await first.json();
 const last:Row[]=await get(staff,queue+'?limit=100&offset=100');
 expect(new Set([...rows,...last].map(r=>r.id)).size).toBeGreaterThan(100);
 const id=num('T12_OLD'),old=rows.find(r=>r.id===id);
 expect(old?.elapsedHours).toBeGreaterThanOrEqual(23);
 expect(old?.alertHours).toBeGreaterThanOrEqual(20);
 for(const action of ['claim','respond']){
   expect((await staff.request.patch(queue+'/'+id,{data:{action,reason:'Synthetic staff review'}})).ok()).toBeTruthy();
   const item=(await get(staff,queue+'?limit=100') as Row[]).find(r=>r.id===id);
   expect(Boolean(item?.ownerId)).toBe(true);
   expect(Boolean(item?.firstResponseAt)).toBe(action==='respond');
 }
 const route='/api/admin/messaging/reports/';
 const warn=num('T12_WARN'),restrict=num('T12_RESTRICT');
 for(const [id,action] of [[warn,'warn'],[restrict,'restrict'],[restrict,'lift']] as const){
   const reply=await staff.request.patch(route+id,{data:{action,note:'Synthetic review'}});
   expect(reply.status()).toBe(200);
   const send=await b.request.post('/api/groups/'+num('T12_GROUP')+'/messages',{data:{content:'QA '+randomUUID(),idempotencyKey:randomUUID()}});
   if(action==='restrict')expect(send.status()).toBe(403);
   else expect(send.ok()).toBeTruthy();
 }
});
test('T18 · versioned pre-publication agreement and refusal',async({browser})=>{
 const a=await actor(browser,'A','T18'),b=await actor(browser,'B','T18');
 for(const page of [a,b]){
   const state=await get(page,agreement);
   expect(state.accepted).toBe(false);
   for(const path of ['/api/community/posts','/api/community/posts/1/replies','/api/account/avatar','/api/circles','/api/groups','/api/conversations/1/messages']){
     expect((await page.request.post(path,{data:{}})).status()).toBe(428);
   }
   expect((await page.request.post(agreement,{data:{accept:false,version:state.version,locale:'en'}})).status()).toBe(400);
   expect((await get(page,agreement)).accepted).toBe(false);
 }
 await a.goto('/community');
 await a.evaluate(()=>fetch('/api/community/posts',{method:'POST'}).then(r=>r.status));
 const dialog=a.getByRole('dialog',{name:'Before you contribute'});
 await dialog.getByRole('button',{name:'Keep browsing'}).click();
 expect((await get(a,agreement)).accepted).toBe(false);
 await a.evaluate(()=>fetch('/api/community/posts',{method:'POST'}).then(r=>r.status));
 await dialog.getByRole('button',{name:'Accept Terms and Community Rules'}).click();
 await expect(dialog).toHaveCount(0);
 expect((await get(a,agreement)).accepted).toBe(true);
 expect((await get(b,agreement)).accepted).toBe(false);
 await a.goto('/terms');
 await expect(a.getByText(/Child safety and reporting/i).first()).toBeVisible();
});
test('T19 · web account deletion reauthentication, scheduling and cancellation',async({browser})=>{
 const a=await actor(browser,'A','T19'),path='/account/security?manage=deletion',api='/api/account/delete';
 const web=await browser.newPage({baseURL:target(),serviceWorkers:'block'});
 try{
  await web.goto(path);
  await expect.poll(()=>new URL(web.url()).searchParams.get('redirect')).toBe(path);
 }finally{await web.close()}
 await a.goto(path);
 expect((await get(a,api)).scheduledDeletionAt).toBeNull();
 expect((await a.request.post(api,{data:{password:'invalid-fixture-only'}})).status()).toBe(403);
 expect((await get(a,api)).scheduledDeletionAt).toBeNull();
 await a.getByRole('button',{name:'Request account deletion'}).click();
 await a.getByLabel('Current Spellful password').fill(fixture('T19_PASSWORD'));
 await a.getByRole('button',{name:'Confirm deletion'}).click();
 const cancel=a.getByRole('button',{name:'Cancel deletion'});
 await expect(cancel).toBeVisible();
 const due=Date.parse((await get(a,api)).scheduledDeletionAt);
 expect(Math.abs(due-Date.now()-30*86400000)).toBeLessThan(120000);
 await cancel.click();
 await expect(a.getByText(/Deletion cancelled/)).toBeVisible();
 expect((await get(a,api)).scheduledDeletionAt).toBeNull();
});
test('T20 · one human milestone, suppression, consent and event schema',async({browser})=>{
 const a=await actor(browser,'A','T20'),c=await actor(browser,'C','T20'),staff=await actor(browser,'STAFF','T20');
 const endpoint='/api/community/measurement',summary='/api/admin/peer-metrics?kind=funnel';
 const cells=async()=>{
   const {cells}=await get(staff,summary);
   expect(cells.every((cell:{total:number})=>Number(cell.total)>=10)).toBe(true);
   return cells.filter((cell:{event_name:string})=>cell.event_name==='peer_reciprocated').reduce((n:number,row:{total:number})=>n+Number(row.total),0);
 };
 expect(await cells()).toBe(0);
 const outgoing:unknown[]=[];
 a.on('request',r=>{if(new URL(r.url()).pathname===endpoint&&r.method()==='POST')outgoing.push(r.postDataJSON())});
 await a.goto('/community');
 await a.getByRole('button',{name:'Allow analytics'}).click();
 await expect.poll(()=>outgoing.length).toBeGreaterThan(0);
 expect(outgoing.every(validView)).toBe(true);
 const data={schema_version:1,event:'profile_viewed',surface:'profile',bucket:'none',extra:'rejected'};
 expect((await a.request.post(endpoint,{data})).status()).toBe(400);
 expect((await a.request.get(summary)).status()).toBe(403);
 const post=num('T20_POST');
 for(let i=0;i<2;i++){
   const result=await c.request.post('/api/community/posts/'+post+'/replies',{data:{body:'QA reply '+i,draftToken:randomUUID()}});
   expect(result.status()).toBe(201);
   await expect.poll(cells).toBe(10);
 }
 const revoked=a.waitForResponse(r=>new URL(r.url()).pathname===endpoint&&r.request().method()==='PUT'&&r.request().postDataJSON().enabled===false);
 await a.evaluate(()=>(window as Window & {revokeAnalyticsConsent?:()=>void}).revokeAnalyticsConsent?.());
 expect((await revoked).ok()).toBe(true);
 const n=outgoing.length;
 await a.goto('/community/discover?tab=interests');
 await a.getByRole('button',{name:'Decline'}).click();
 expect(outgoing.length).toBe(n);
 expect(await cells()).toBe(10);
});
