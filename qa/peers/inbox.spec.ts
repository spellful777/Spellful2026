import { test, expect, type Page } from 'playwright/test';
import { actor, fixture } from './helpers';

const thread = (id: number) => '/api/conversations/' + id + '/messages';
const groups = '/api/groups';
const preferences = '/api/messaging/privacy';
const inbox = '/api/conversations';
const summary = '/api/notifications/summary';
const input = (page: Page) => page.getByRole('textbox', { name: 'Write a message' });
const bubble = (page: Page, id: number) => page.locator('[data-message-id="' + id + '"]');
const marker = () => 'QA-' + crypto.randomUUID();
const id = (key: string) => {
  const n = Number(fixture(key));
  if (!Number.isSafeInteger(n) || n <= 0) throw Error('Expected positive fixture ID for ' + key);
  return n;
};
async function api(page: Page, path: string, data?: object, method = data ? 'POST' : 'GET') {
  const response = await page.request.fetch(path, { method, data });
  expect(response.status(), method + ' ' + path.split('?')[0]).toBeGreaterThanOrEqual(200);
  expect(response.status(), method + ' ' + path.split('?')[0]).toBeLessThan(300);
  return response.json();
}
async function open(page: Page, conv: number) {
  await page.goto('/messages?conversation=' + conv);
  await expect(input(page)).toBeEnabled();
}
async function send(page: Page, conv: number, text: string) {
  await input(page).fill(text);
  const sent = page.waitForResponse(r => new URL(r.url()).pathname === thread(conv)
    && r.request().method() === 'POST' && r.request().postDataJSON().status !== 'draft');
  await page.getByRole('button', { name: 'Send message', exact: true }).click();
  const response = await sent;
  expect(response.status()).toBe(201);
  return Number((await response.json()).id);
}
async function option(page: Page, message: number, action: string) {
  await bubble(page, message).getByRole('button', { name: 'Message options' }).click();
  await page.getByRole('dialog', { name: 'Message options' }).getByRole('button', { name: action, exact: true }).click();
  if (['Restore to drafts','Move to trash','Delete for me'].includes(action)) {
    await expect(bubble(page,message)).toHaveCount(0);
  }
}
async function folder(page: Page, name: 'Drafts' | 'Inbox' | 'Trash') {
  const tab = page.getByRole('button', { name, exact: true }).and(page.locator('[aria-pressed]'));
  await tab.click();
  await expect(tab).toHaveAttribute('aria-pressed', 'true');
}
async function invite(page: Page, groupId: number) {
  const rows = (await api(page, groups + '/invitations')).invitations;
  return rows.find((i: { groupId: number }) => i.groupId === groupId);
}
const decide = (page: Page, invitation: number, choice: 'accept' | 'decline') =>
  api(page, groups + '/invitations/' + invitation + '/' + choice, {});

test('T05 • private invitations need consent and remain out of search', async ({ browser }) => {
  const [a, b, c] = await Promise.all([actor(browser,'A','T05'), actor(browser,'B','T05'), actor(browser,'C','T05')]);
  const name = marker(), aid = fixture('T05_A'), bid = fixture('T05_B');
  await api(b, preferences, { groupInvitePermission:'nobody' }, 'PATCH');
  await api(a, preferences, { groupInvitePermission:'everyone' }, 'PATCH');
  const denied = await c.request.post(groups, { data: { name, memberIds:[bid] } });
  expect(denied.status()).toBe(403);
  expect((await api(b, groups + '/invitations')).invitations.some((i:{groupName:string}) => i.groupName === name)).toBe(false);
  const { groupId } = await api(c, groups, { name, memberIds:[aid], historyPolicy:'from_join' });
  const room = groups + '/' + groupId;
  const first = await invite(a, groupId);
  expect(first.groupName).toBe(name);
  expect((await a.request.get(room + '/messages')).status()).toBe(404);
  expect((await api(c, room + '/members')).members).toHaveLength(1);
  await decide(a, first.id, 'decline');
  expect(await invite(a, groupId)).toBeUndefined();
  await api(c, room + '/invite', { inviteeId:aid });
  await decide(a, (await invite(a, groupId)).id, 'accept');
  expect((await api(a,room + '/members')).members.filter((m:{userId:string})=>m.userId===aid)).toHaveLength(1);
  expect((await api(b,'/api/community/search?q='+name)).posts).toHaveLength(0);
  expect((await api(b,groups)).groups.some((g:{id:number})=>g.id===groupId)).toBe(false);
});

test('T06 • leave and rejoin reset history, preserve unrelated drafts and transfer ownership', async ({browser}) => {
  const [a,c] = await Promise.all([actor(browser,'A','T06'),actor(browser,'C','T06')]);
  const aid=fixture('T06_A'), ab=id('T06_AB');
  const { groupId } = await api(c,groups,{ name:marker(),memberIds:[aid],historyPolicy:'from_join' });
  const room=groups+'/'+groupId;
  const post=()=>api(c,room+'/messages',{ content:marker(),idempotencyKey:crypto.randomUUID() });
  const before=await post();
  await decide(a,(await invite(a,groupId)).id,'accept');
  const during=await post();
  const history=async()=>{
    const seen:number[]=[];
    let cursor='';
    for (;;) {
      const data=await api(a,room+'/messages'+cursor);
      seen.push(...data.messages.map((m:{id:number})=>m.id));
      if (!data.hasMore) return seen;
      expect(data.oldestId).toBeGreaterThan(0);
      expect(seen.length).toBeLessThan(500);
      cursor='?before='+data.oldestId;
    }
  };
  expect(await history()).toContain(during.messageId);
  expect(await history()).not.toContain(before.messageId);
  await api(a,room+'/leave',{});
  expect((await a.request.get(room+'/messages')).status()).toBe(404);
  const between=await post();
  await api(c,room+'/invite',{inviteeId:aid});
  const rejoin=(await invite(a,groupId)).id;
  await decide(a,rejoin,'accept');
  expect((await a.request.post(groups+'/invitations/'+rejoin+'/accept')).status()).toBe(409);
  const after=await post();
  const seen=await history();
  expect(seen).toContain(after.messageId);
  for(const m of [before,during,between]) expect(seen).not.toContain(m.messageId);
  await api(c,room+'/leave',{});
  expect((await api(a,room+'/members')).members).toMatchObject([{userId:aid,role:'admin'}]);
  expect((await api(a,thread(ab)+'?status=draft')).messages).toHaveLength(1);
  for(const suffix of ['', '?status=draft']) expect([403,404]).toContain((await c.request.get(thread(ab)+suffix)).status());
});

test('T07 • Restore never delivers and Send now consumes one private draft', async ({browser})=>{
  const [a,c] = await Promise.all([actor(browser,'A','T07'),actor(browser,'C','T07')]);
  const ac=id('T07_AC'), legacy=id('T07_LEGACY'), text=marker();
  const before=(await api(c,summary)).messages;
  const previous=(await api(c,thread(ac))).messages.length;
  await a.setViewportSize({width:390,height:844});
  await open(a,ac);
  a.on('dialog', dialog=>dialog.accept());
  const autosave=a.waitForResponse(r=>new URL(r.url()).pathname===thread(ac) && r.request().method()==='POST'
    && r.request().postDataJSON().status==='draft');
  await input(a).fill(text);
  const saved=Number((await (await autosave).json()).id);
  await folder(a,'Drafts');
  await option(a,saved,'Move to trash');
  await folder(a,'Trash');
  await option(a,saved,'Restore to drafts');
  for(const width of [390,1280]){
    await a.setViewportSize({width,height:844});
    await a.reload();
    await folder(a,'Drafts');
    await expect(bubble(a,saved)).toContainText(text);
    expect((await api(c,thread(ac)+'?status=draft')).messages).toHaveLength(0);
    expect((await api(c,thread(ac))).messages).toHaveLength(previous);
    expect((await api(c,summary)).messages).toBe(before);
  }
  await folder(a,'Trash');
  await option(a,legacy,'Restore to drafts');
  await folder(a,'Drafts');
  await expect(bubble(a,legacy)).toBeVisible();
  expect((await api(c,thread(ac))).messages).toHaveLength(previous);
  const sent=a.waitForResponse(r=>new URL(r.url()).pathname==='/api/messages/'+legacy && r.request().method()==='PATCH');
  await option(a,legacy,'Send now');
  const committed=(await (await sent).json()).id;
  await api(a,'/api/messages/'+legacy,{status:'sent'},'PATCH');
  const list=(await api(c,thread(ac))).messages;
  expect(list).toHaveLength(previous+1);
  expect(list.filter((m:{id:number})=>m.id===committed)).toHaveLength(1);
  await folder(a,'Trash');
  await expect(bubble(a,saved)).toContainText(text);
});

test('T08 • DM settings agree and relationship changes apply to first contact and active chats', async ({browser})=>{
  const [a,b,c]=await Promise.all([actor(browser,'A','T08'),actor(browser,'B','T08'),actor(browser,'C','T08')]);
  const aid=fixture('T08_A'), bid=fixture('T08_B');
  const start=()=>a.request.post(inbox,{data:{recipientId:bid}});
  async function setAccount(perm:string,expected:string) {
    await api(b,'/api/account/privacy-settings',{messagePermission:perm},'PATCH');
    expect((await api(b,preferences)).settings.whoCanMessage).toBe(expected);
    expect((await api(b,'/api/account/privacy-settings')).settings.messagePermission).toBe(perm);
  }
  await setAccount('nobody','nobody');
  expect((await start()).status()).toBe(403);
  await setAccount('mutuals','mutuals');
  expect((await start()).status()).toBe(403);
  await api(a,'/api/community/follows',{targetUserId:bid,following:true});
  expect((await start()).status()).toBe(403);
  await setAccount('requests','requests');
  const ac = await start();
  expect(ac.status()).toBe(201);
  const ab = Number((await ac.json()).id);
  const share={conversationId:ab,contentType:'moon',contentId:'moon',contentTitle:marker(),contentUrl:'/moon'};
  expect((await api(a,'/api/share',share)).pending).toBe(true);
  const pending=(await api(b,'/api/message-requests')).requests.filter((r:{conversationId:number})=>r.conversationId===ab);
  expect(pending).toHaveLength(1);
  await api(b,thread(ab));
  expect((await api(a,inbox+'/'+ab+'/receipts')).lastReadMessageId).toBeNull();
  await api(b,'/api/message-requests/'+pending[0].id+'/accept',{});
  const trial=async (eligible:boolean) => {
    expect((await start()).status()).toBe(eligible?200:403);
    expect((await a.request.post('/api/share',{data:share})).status()).toBe(eligible?201:403);
  };
  await setAccount('open','everyone');
  await trial(true);
  await setAccount('mutuals','mutuals');
  await trial(false);
  await api(b,'/api/community/follows',{targetUserId:aid,following:true});
  await trial(true);
  await setAccount('coven','connections');
  await trial(false);
  const {connectionId}=await api(a,'/api/coven/request',{receiverId:bid});
  await api(b,'/api/coven/respond',{connectionId,action:'accept'});
  await trial(true);
  expect((await c.request.post(inbox,{data:{recipientId:bid}})).status()).toBe(403);
  await api(b,preferences,{whoCanMessage:'nobody'},'PATCH');
  expect((await api(b,'/api/account/privacy-settings')).settings.messagePermission).toBe('nobody');
  await trial(false);
  await b.goto('/messages');
  await b.getByRole('button',{name:'Message settings'}).click();
  await b.getByRole('button',{name:'Privacy',exact:true}).click();
  const picker=b.getByRole('combobox',{name:'Who can message me'});
  await expect(picker).toHaveValue('nobody');
  await picker.selectOption('everyone');
  await b.route('**/api/messaging/privacy', async route=>route.request().method()==='PATCH'
    ? route.fulfill({status:503,json:{error:'Fixture outage'}}) : route.continue());
  await b.getByRole('button',{name:'Save settings'}).click();
  await expect(b.getByRole('alert').filter({hasText:'Could not save'})).toBeVisible();
  await expect(b.getByText('Settings saved')).toHaveCount(0);
  await trial(false);
});

test('T09 • lost acknowledgement does not move a message or overwrite a new draft', async ({browser})=>{
  const [a,c]=await Promise.all([actor(browser,'A','T09'),actor(browser,'C','T09')]);
  const ac=id('T09_AC'), ab=id('T09_AB');
  const second=await a.context().newPage();
  await a.setViewportSize({width:1280,height:850});
  await Promise.all([open(a,ac),open(second,ac)]);
  const initial=(await api(c,summary)).alertMessages;
  const first=marker(),other=marker();
  let restore!:()=>void;
  const release=new Promise<void>(resolve=>{restore=resolve});
  let submitted!:object, committed=0;
  await a.route('**'+thread(ac),async route=>{
    if (route.request().method()!=='POST' || route.request().postDataJSON().status==='draft') return route.continue();
    submitted=route.request().postDataJSON();
    const saved=await route.fetch();
    committed=Number((await saved.json()).id);
    await release;
    await route.abort('failed');
  });
  try {
    await input(a).fill(first);
    await a.getByRole('button',{name:'Send message',exact:true}).click();
    await expect.poll(()=>committed).toBeGreaterThan(0);
    await a.getByRole('button',{name:'Back',exact:true}).click();
    await a.locator('[data-conversation-id="'+ab+'"]').click();
    await expect(input(a)).toBeEnabled();
    await input(a).fill(other);
    await a.context().setOffline(true);
    restore();
    await expect(input(a)).toHaveValue(other);
    await expect(bubble(a,committed)).toHaveCount(0);
  } finally {
    restore();
    await a.context().setOffline(false);
  }
  const retry=await api(a,thread(ac),submitted);
  expect(retry).toMatchObject({id:committed,duplicate:true});
  await expect(input(a)).toHaveValue(other);
  expect((await api(c,summary)).alertMessages).toBe(initial+1);
  expect((await api(c,thread(ac))).messages.filter((m:{id:number})=>m.id===committed)).toHaveLength(1);
  await second.reload();
  await expect(bubble(second,committed)).toContainText(first);
  await expect(bubble(second,committed)).toHaveCount(1);
});

test('T13 • edits, personal hides and shared removal converge after reconnect',async ({browser})=>{
  const [a,c]=await Promise.all([actor(browser,'A','T13'),actor(browser,'C','T13')]);
  const ac=id('T13_AC');
  const otherA=await a.context().newPage(),otherC=await c.context().newPage();
  await Promise.all([a,otherA,c,otherC].map(p=>open(p,ac)));
  const [old,personal,deleted,edited]=[marker(),marker(),marker(),marker()];
  const first=await send(a,ac,old),second=await send(a,ac,personal),third=await send(a,ac,deleted);
  await expect(bubble(c,third)).toContainText(deleted);
  a.on('dialog', dialog=>dialog.accept());
  await c.context().setOffline(true);
  try {
    await option(a,first,'Edit');
    await a.getByRole('textbox',{name:'Edit message'}).fill(edited);
    await a.getByRole('button',{name:'Save edit'}).click();
    await expect(bubble(a,first)).toContainText(edited);
    await option(a,second,'Delete for me');
    await expect(bubble(a,second)).toHaveCount(0);
    await option(a,third,'Delete for everyone');
    await expect(bubble(a,third).filter({hasText:deleted})).toHaveCount(0);
  } finally { await c.context().setOffline(false); }
  await expect(bubble(c,first)).toContainText(edited);
  for(const p of [a,otherA,c,otherC]) {
    await p.reload();
    await expect(bubble(p,first)).toContainText(edited);
    await expect(bubble(p,third)).toHaveCount(0);
    await expect(bubble(p,second)).toHaveCount(p===a || p===otherA ? 0 : 1);
    const view=(await api(p,inbox+'?conversation='+ac)).conversations[0];
    expect(view.lastMessage.id).toBe(p===a || p===otherA ? first : second);
    await expect(p.getByText(deleted,{exact:true})).toHaveCount(0);
  }
});

test('T21 • no presence, read or typing disclosures and no muted alerts',async ({browser})=>{
  const [a,b]=await Promise.all([actor(browser,'A','T21'),actor(browser,'B','T21')]);
  const ab=id('T21_AB'),cb=id('T21_CB'),bid=fixture('T21_B');
  await api(b,preferences,{showReadReceipts:false,showTypingIndicators:false,presenceVisibility:'nobody'},'PATCH');
  await api(b,inbox+'/'+ab+'/state',{isMuted:true},'PATCH');
  const count=await api(b,summary);
  const request=(await api(b,'/api/message-requests')).requests.find((r:{conversationId:number})=>r.conversationId===cb);
  expect(request).toBeTruthy();
  await api(b,thread(cb));
  expect((await api(b,summary)).requests).toBe(count.requests);
  await b.goto('/messages?conversation='+ab+'&message='+id('T21_OLD'));
  await expect(bubble(b,id('T21_OLD'))).toBeVisible();
  await folder(b,'Drafts');
  await expect(b.getByText('Drafts — only visible to you')).toBeVisible();
  expect((await api(b,summary)).messages).toBe(count.messages);
  await open(a,ab);
  const sent=await send(a,ab,marker());
  const unseen=await api(b,summary);
  expect(unseen.messages).toBe(count.messages+1);
  expect(unseen.alertMessages).toBe(count.alertMessages);
  await open(b,ab);
  await expect(bubble(b,sent)).toBeVisible();
  await expect.poll(async()=> (await api(b,summary)).messages).toBeLessThan(unseen.messages);
  await api(b,inbox+'/'+ab+'/typing',{});
  expect((await api(a,inbox+'/'+ab+'/typing')).typing).toBe(false);
  expect((await api(a,inbox+'/'+ab+'/receipts')).lastReadMessageId).toBeNull();
  expect(await api(a,'/api/presence/'+encodeURIComponent(bid))).toMatchObject({online:false,lastSeen:null});
  await b.context().setOffline(true);
  await b.context().setOffline(false);
  await b.reload();
  await expect(bubble(b,sent)).toBeVisible();
  expect((await api(a,inbox+'/'+ab+'/receipts')).lastReadMessageId).toBeNull();
});

test('T24 • zero, 50 and 100 chats use bounded previews with and without SSE',async ({browser})=>{
  test.setTimeout(150_000);
  for (const [name,size] of [['A',0],['B',50],['C',100]] as const){
    const desktop=await actor(browser,name,'T24');
    const mobile=await actor(browser,name,'T24');
    await mobile.setViewportSize({width:390,height:844});
    await desktop.setViewportSize({width:1280,height:850});
    const group=id('T24_GROUP');
    const reads=[0,0], keys=[0,0];
    for(const [i,page] of [desktop,mobile].entries()){
      page.on('request',req=>{
        const url=new URL(req.url());
        if(url.pathname==='/api/keys' && url.searchParams.has('userId'))keys[i]++;
        if(url.pathname===groups+'/'+group+'/messages')reads[i]++;
      });
      if(i===1) await page.route('**/api/stream/messages*',route=>route.abort('failed'));
      await page.goto('/messages');
      await expect(page.locator('[data-group-id="'+group+'"]')).toBeVisible();
      if(size>50) await page.getByRole('button',{name:'Load more conversations'}).click();
      await expect(page.locator('[data-conversation-id]')).toHaveCount(size);
      expect(keys[i]).toBe(0);
    }
    expect((await api(mobile,summary)).groups).toBe((await api(desktop,summary)).groups);
    if(size===0){
      await Promise.all([desktop,mobile].map(p=>p.locator('[data-group-id="'+group+'"]').click()));
      for(const page of [desktop,mobile])await expect(page.getByText('Group fixture history',{exact:true}).last()).toBeVisible();
      const start=reads[1];
      await expect.poll(()=>reads[1],{timeout:23_000,intervals:[1000]}).toBe(start+1);
      await mobile.unroute('**/api/stream/messages*');
      await mobile.reload();
      await expect(mobile.getByRole('button',{name:'New message',exact:true})).toBeVisible();
    } else {
      const chat=id('T24_'+name+'_LINKED');
      for(const page of [desktop,mobile]) {
        await open(page,chat);
        await expect(page.locator('[data-message-id]').filter({hasText:'Linked device fixture'})).toHaveCount(1);
      }
    }
    await Promise.all([desktop.context().close(),mobile.context().close()]);
  }
});


test('T10 • hide, mute and block have distinct effects and failures stay visible across tabs',async({browser})=>{
  const [a,b,c]=await Promise.all([actor(browser,'A','T10'),actor(browser,'B','T10'),actor(browser,'C','T10')]);
  const ac=id('T10_AC'), pending=id('T10_BA'), bid=fixture('T10_B'), group=id('T10_GROUP');
  expect((await api(a,'/api/community/search?q=FixtureT10B')).posts.length).toBeGreaterThan(0);
  const other=await a.context().newPage();
  await Promise.all([a,other].map(page=>page.goto('/messages?group='+group)));
  for(const page of [a,other]) await expect(page.getByText('Group safety fixture',{exact:true}).last()).toBeVisible();
  await a.getByRole('button',{name:'Safety options for this message'}).click();
  await a.getByRole('button',{name:'Hide member'}).click();
  await a.getByRole('button',{name:'Confirm hide'}).click();
  for(const page of [a,other]) await expect(page.getByText('Group safety fixture',{exact:true})).toHaveCount(0);
  expect((await api(a,'/api/community/search?q=FixtureT10B')).posts).toHaveLength(0);
  expect((await api(a,'/api/community/hides')).members.some((m:{id:string})=>m.id===bid)).toBe(true);
  expect((await api(a,'/api/message-requests')).requests).toHaveLength(1);
  await api(a,inbox+'/'+ac+'/state',{isMuted:true},'PATCH');
  const prior=await api(a,summary);
  await open(c,ac);
  await send(c,ac,marker());
  const after=await api(a,summary);
  expect(after.alertMessages).toBe(prior.alertMessages);
  expect(after.messages).toBe(prior.messages+1);
  await api(a,'/api/community/hides',{userId:bid,hidden:false},'PUT');
  await Promise.all([a,other].map(p=>p.goto('/messages?conversation='+pending)));
  const block=(page:Page)=>page.getByRole('button',{name:'Block',exact:true});
  await expect(block(other)).toBeVisible();
  a.on('dialog',dialog=>dialog.accept());
  await a.route('**/api/community/blocks',route=>route.fulfill({status:503,json:{error:'Fixture outage'}}),{times:1});
  await block(a).click();
  await expect(a.getByText('Block could not be confirmed. Please try again.')).toBeVisible();
  await expect(block(a)).toBeVisible();
  await block(a).click();
  for(const p of [a,other]) {
    await expect(block(p)).toHaveCount(0);
    await p.reload();
    expect((await api(p,'/api/message-requests')).requests).toHaveLength(0);
    expect((await api(p,summary)).alertRequests).toBe(0);
  }
  expect((await api(a,'/api/blocks')).blocks.some((m:{blockedId:string})=>m.blockedId===bid)).toBe(true);
  expect((await b.request.post(inbox,{data:{recipientId:fixture('T10_A')}})).status()).toBe(403);
  expect((await api(a,'/api/community/search?q=FixtureT10B')).posts).toHaveLength(0);
  expect((await api(a,groups+'/'+group+'/messages')).messages.some((m:{senderId:string})=>m.senderId===bid)).toBe(false);
});

for(const [scenario,kind] of [['T11a','direct message'],['T11b','pending request']] as const) {
  test(scenario+' • report a '+kind+' after a failed submission and confirm one staff case',async({browser})=>{
    const [a,staff]=await Promise.all([actor(browser,'A',scenario),actor(browser,'STAFF',scenario)]);
    const key=scenario.toUpperCase(), conversation=id(key+'_BA'), message=id(key+'_MESSAGE');
    const endpoint='/api/messages/'+message+'/report', note=marker().padEnd(500,'x');
    await a.goto('/messages?conversation='+conversation+'&message='+message);
    const target=bubble(a,message);
    await expect(target).toBeVisible();
    if(kind==='pending request'){
      await target.getByRole('button',{name:'Report message'}).click();
    }else{
      await target.getByRole('button',{name:'Message options'}).click();
      await a.getByRole('dialog',{name:'Message options'}).getByRole('button',{name:/Report message/}).click();
    }
    const report=a.getByRole('dialog',{name:'Report message'});
    await report.getByRole('combobox',{name:'Reason'}).selectOption('spam');
    const details=report.getByRole('textbox',{name:/Additional details/});
    await expect(details).toHaveAttribute('maxlength','500');
    expect((await a.request.post(endpoint,{data:{reason:'spam',details:note+'x'}})).status()).toBe(400);
    await details.fill(note);
    await a.route('**'+endpoint,route=>route.fulfill({status:503,json:{error:'Fixture outage'}}),{times:1});
    const submit=report.getByRole('button',{name:'Submit report'});
    await submit.click();
    await expect(report.getByRole('alert')).toBeVisible();
    await expect(details).toHaveValue(note);
    await expect(a.getByText('Report submitted')).toHaveCount(0);
    await submit.click();
    await expect(a.getByRole('dialog',{name:'Report submitted'})).toBeVisible();
    await api(a,endpoint,{reason:'spam',details:note});
    const cases=(await api(staff,'/api/admin/messaging/reports?status=pending')).reports
      .filter((item:{messageId:number})=>item.messageId===message);
    expect(cases).toHaveLength(1);
    expect(cases[0].reportedUsername).toBe(fixture(key+'_B_HANDLE'));
    expect(cases[0].conversationId).toBe(conversation);
    expect(cases[0].details).toBe(note);
    expect(cases[0]).not.toHaveProperty('ciphertext');
    if(kind==='pending request')expect((await api(a,'/api/message-requests')).requests).toHaveLength(1);
  });
}
