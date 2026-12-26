import { test, expect, type Page, type Locator } from 'playwright/test';
import { randomUUID } from 'node:crypto';
import { actor, fixture } from './helpers';

async function body(page: Page, path: string) {
  const response = await page.request.get(path);
  expect(response.ok(), path.split('?')[0]).toBeTruthy();
  return response.json();
}
function postPath(id: string) {
  if (!/^\d+$/.test(id)) throw new Error('Expected a numeric post ID');
  return '/community/post/' + id;
}
function reply(page: Page, id: string) {
  if (!/^\d+$/.test(id)) throw new Error('Expected a numeric reply ID');
  return page.locator('#reply-' + id);
}
const button = (root: Locator | Page, name: string | RegExp) => root.getByRole('button', {name, exact: typeof name === 'string'});

test('T01 · empty feeds, incoming invite, failed load and profile completion', async ({browser}) => {
  const a = await actor(browser, 'A', 'T01');
  await a.goto('/');
  await expect(button(a, 'New post')).toBeVisible();
  for (const [view, link] of [['friends','Find Coven friends'], ['following','Find people to follow']]) {
    await a.goto('/community?view=' + view);
    await expect(a.getByRole('link', {name:link})).toHaveAttribute('href', '/community/discover?tab=interests');
  }
  await a.goto('/community?view=coven');
  await expect(a.getByText(/Review your incoming invitations/)).toBeVisible();
  await expect(a.getByRole('link',{name:'Find people',exact:true})).toBeVisible();
  await a.route('**/api/coven', route => route.fulfill({json:{connections:[]}}), {times:1});
  await a.reload();
  await expect(a.getByText('Meet someone who shares your interests.')).toBeVisible();
  await a.route('**/api/coven', route => route.fulfill({status:503, json:{}}), {times:1});
  await a.reload();
  await expect(a.getByText('Couldn’t load your Coven members.')).toBeVisible();
  await expect(a.getByText('Meet someone who shares your interests.')).toHaveCount(0);
  await a.goto('/messages');
  await expect(button(a,'Start a Conversation')).toBeVisible();
  await expect(a.getByRole('link',{name:'Discover Members',exact:true}).first()).toBeVisible();
  await a.goto('/dashboard');
  await expect(a).toHaveURL(url => url.pathname === '/');
  await a.goto('/sanctuary');
  await expect(a).toHaveURL(url => url.pathname === '/you');
  await a.goto('/account/edit-profile');
  await a.getByPlaceholder('Tell your story…').fill('Synthetic reader ' + randomUUID().slice(0,8));
  await button(a,'Save Changes').click();
  await expect(button(a,'Saved')).toBeVisible();
});
  const task = a.locator('a[href="/account/edit-profile"]').filter({hasText:'Edit profile'});
  await expect(open.first()).toBeVisible();
  await task.first().click();
  await expect(a).toHaveURL(/\/account\/edit-profile$/);
  await a.goBack();
  await expect(task.first()).toBeVisible();
  const prefs = () => body(a,'/api/dashboard/preferences');
  expect((await prefs()).firstWeekProgress.completedDays).not.toContain(7);
  await task.first().click();
  await a.getByPlaceholder('Tell your story…').fill('Synthetic reader ' + randomUUID().slice(0,8));
  await button(a,'Save Changes').click();
  await expect(button(a,'Saved')).toBeVisible();
  await expect.poll(async () => (await prefs()).firstWeekProgress.completedDays).toContain(7);
});

test('T02 · people, new DM and group picker honor visibility and blocks', async ({browser}) => {
  const a = await actor(browser,'A','T02');
  const b = await actor(browser,'B','T02');
  const c = fixture('C_HANDLE'), hidden = fixture('B_HANDLE');
  const routes = ['/api/community/people?member=1&','/api/users/search?','/api/users/search?purpose=group&'];
  async function handles(path:string, query:string):Promise<string[]> {
    const result = await body(a,path + new URLSearchParams({q:query}));
    return (result.people ?? result.users).map((item:{username:string}) => item.username);
  }
  for (const path of routes) {
    for (const query of [c, c.slice(0,4), '@'+c.slice(0,4), c.toUpperCase()]) {
      expect((await handles(path,query))[0]).toBe(c);
    }
  }
  async function visible(expected:boolean) {
    for (const path of routes) for (const value of [hidden, '@'+hidden, hidden.slice(0,4)]) {
      expect((await handles(path,value)).includes(hidden)).toBe(expected);
    }
  }
  async function setPrivacy(data:object) {
    const result = await b.request.patch('/api/account/privacy-settings',{data});
    expect(result.ok()).toBeTruthy();
  }
  await visible(false);
  await setPrivacy({profileVisibility:'public',discoverable:true,searchIndexed:true});
  await visible(true);
  await setPrivacy({searchIndexed:false});
  await visible(false);
  await setPrivacy({searchIndexed:true,discoverable:false});
  await visible(false);
  await setPrivacy({discoverable:true});
  await visible(true);
  const block = await b.request.post('/api/community/blocks',{data:{userId:fixture('A_ID')}});
  expect((await block.json()).blocked).toBe(true);
  await visible(false);
  await a.goto('/community/discover');
  await a.getByRole('searchbox',{name:'Search people'}).fill('@' + hidden);
  await expect(a.getByText(/No matches for/)).toBeVisible();
  await a.goto('/messages');
  await button(a,'New message').click();
  await a.getByPlaceholder('Search by name or @username…').fill('@' + c.slice(0,4));
  await expect(a.getByText('@' + c,{exact:true}).first()).toBeVisible();
  await a.goto('/messages?circle=new');
  await a.getByPlaceholder('Search by name or username…').fill('@' + c.slice(0,4));
  await expect(a.getByRole('dialog').getByText('@' + c,{exact:true})).toBeVisible();
});

test('T03 · search recovery, forum membership, Circle return and note four', async ({browser}) => {
  const a = await actor(browser,'A','T03');
  await a.goto('/community/search?q=tarrot');
  await button(a,'Try Tarot').click();
  await expect(a.getByLabel('Search posts')).toHaveValue('Tarot');
  await a.goto('/community/search?tag=tarot');
  await a.getByLabel('Search posts').fill('T03 synthetic');
  await button(a,'Search').click();
  await expect(a.getByRole('heading',{name:'Posts tagged #tarot'})).toBeVisible();
  await expect(a.getByRole('link',{name:'T03 synthetic cards'})).toBeVisible();
  await expect(a.getByRole('link',{name:'T03 synthetic artwork'})).toHaveCount(0);
  await button(a,'Remove filter').click();
  await expect(a.getByRole('link',{name:'T03 synthetic artwork'})).toBeVisible();
  await a.goto('/community?view=forums');
  await expect(a.locator('.forum-row').first()).toBeVisible();
  const remaining = a.locator('.forum-row').filter({has:button(a,'Join')});
  for (let count = await remaining.count(); count > 0; count--) {
    const row = remaining.first();
    const join = button(row,'Join');
    const id = await row.getByRole('link').getAttribute('href');
    await join.click();
    await expect(button(a.locator('.forum-row').filter({has:a.locator('a[href="' + id + '"]')}),'Joined')).toBeVisible();
  }
  await expect(a.getByText('You’ve joined every available forum.')).toBeVisible();
  const forum = await a.locator('.forum-row strong').first().innerText();
  await a.getByRole('searchbox',{name:'Search forums'}).fill(forum);
  await expect(a.locator('.forum-row strong').first()).toHaveText(forum);
  await expect(a.getByText('No matching forums.')).toHaveCount(0);
  await a.goto('/circles');
  const search = a.getByRole('searchbox',{name:'Search circles'});
  await search.fill('T03 gathering');
  await expect(a).toHaveURL(/q=T03\+gathering/);
  const discussion = a.getByRole('link',{name:'Open discussion',exact:true});
  await discussion.click();
  await a.getByText('Back to Circles',{exact:true}).click();
  await expect(search).toHaveValue('T03 gathering');
  await expect(discussion).toBeFocused();
  await a.goto('/u/' + fixture('C_HANDLE') + '?tab=about');
  await button(a,'Guestbook').click();
  await expect(a.getByText('T03 fourth note',{exact:true})).toHaveCount(0);
  await button(a,'Show more notes').click();
  await expect(a.getByText('T03 fourth note',{exact:true})).toBeVisible();
});

test('T04 · delayed panel never gates first contact and no message is sent on open', async ({browser}) => {
  const a = await actor(browser,'A','T04');
  const c = fixture('C_HANDLE');
  const post = a.locator('[data-feed-post-id="' + fixture('C_POST') + '"]');
  let sent = 0;
  a.on('request', req => {
    if (req.method()==='POST' && /^\/api\/conversations\/\d+\/messages$/.test(new URL(req.url()).pathname)) sent++;
  });
  await a.goto('/');
  const byline = post.locator('.spark-byline-author').first();
  const preview = await byline.evaluate(link => link.tagName === 'BUTTON');
  await byline.click();
  if (preview) await a.getByRole('link',{name:'View profile'}).click();
  await expect(a).toHaveURL(new RegExp('/u/'+c+'$'));
  let release!: () => void;
  const hold = new Promise<void>(resolve => {release=resolve;});
  await a.route('**/api/profile/*/guestbook',async route => { await hold; await route.continue().catch(()=>{}); });
  const panel = a.waitForRequest(req=>new URL(req.url()).pathname.endsWith('/guestbook'));
  await button(a,'About').click();
  await panel;
  try {
    await expect(button(a,/^Follow/).first()).toBeVisible();
    await button(a,'More options').click();
    await button(a,'Message').click();
    await expect(a).toHaveURL(new RegExp('/messages\\?with='+c+'$'));
  } finally { release(); }
  const contact = button(a,"View " + fixture('C_NAME') + "'s profile").first();
  await expect(contact).toBeVisible();
  await a.reload();
  await expect(contact).toBeVisible();
  await a.goto('/messages?with=' + fixture('B_HANDLE'));
  await expect(a.getByText(/Could not start a conversation with this member/)).toBeVisible();
  await expect(contact).not.toBeVisible();
  expect(sent).toBe(0);
});

test('T15 · bounded feed snapshot and paged deep thread', async ({browser}) => {
  test.setTimeout(150_000);
  const a = await actor(browser,'A','T15');
  const c = await actor(browser,'C','T15');
  const pages: Promise<number[]>[] = [];
  a.on('response', res => {
    const url = new URL(res.url());
    if (url.pathname === '/api/community/posts' && url.searchParams.get('filter') === 'public'
        && !url.searchParams.has('afterId') && res.request().method() === 'GET') {
      pages.push(res.json().then(data=>data.posts.map((post:{id:number})=>post.id)));
    }
  });
  await a.goto('/');
  const cards = a.locator('[data-feed-post-id]');
  await expect(cards.first()).toBeVisible();
  const inserted = await c.request.post('/api/community/posts',{data:{
    type:'spark', body:'Synthetic snapshot insert', draftToken:randomUUID(), audience:'public',
  }});
  expect(inserted.status()).toBe(201);
  const insertedId = (await inserted.json()).id;
  for (let page=2; page<=20; page++) {
    if (pages.length < page) {
      await cards.last().scrollIntoViewIfNeeded();
      await a.evaluate(()=>window.scrollTo(0,document.body.scrollHeight));
    }
    await expect.poll(()=>pages.length,{timeout:10_000}).toBeGreaterThanOrEqual(page);
    await expect(a.locator('main[data-feed-pages]')).toHaveAttribute('data-feed-pages',String(page));
    expect(await cards.count()).toBeLessThanOrEqual(60);
  }
  const ids = (await Promise.all(pages.slice(0,20))).flat();
  expect(ids).toEqual(Array.from({length:400},(_,i)=>Number(fixture('T15_NEWEST'))-i));
  expect(ids).not.toContain(insertedId);
  const target = cards.last();
  const cardId = await target.getAttribute('data-feed-post-id');
  await target.locator('.spark-text').first().click();
  await expect(a).toHaveURL(new RegExp('/community/post/'+cardId+'$'));
  const calls = pages.length;
  await a.goBack();
  const restored = a.locator('[data-feed-post-id="' + cardId + '"]');
  await expect(restored).toBeInViewport();
  await expect.poll(()=>restored.evaluate(el=>el.contains(document.activeElement))).toBe(true);
  expect(pages.length - calls).toBeLessThanOrEqual(3);

  const thread = postPath(fixture('LONG_THREAD'));
  const getReplies = (sort:string,parent='0') => body(a,'/api' + thread.replace('/post/','/posts/') + '/replies?paged=1&sort='+sort+'&parent='+parent);
  for (const order of ['chrono','liked']) {
    const first = await getReplies(order);
    expect(first.replies).toHaveLength(25);
    expect(first.next.after).toBe(first.replies.at(-1).id);
    expect((await getReplies(order)).replies.map((r:{id:number})=>r.id)).toEqual(first.replies.map((r:{id:number})=>r.id));
  }
  const root = fixture('LONG_ROOT'), nested = fixture('LONG_REPLY');
  expect((await getReplies('chrono',root)).replies).toHaveLength(10);
  await a.goto(thread);
  await button(a,/^Load replies to /).first().click();
  await expect(reply(a,nested)).toBeVisible();
  await button(a,'Top').click();
  await expect(button(a,'Top')).toHaveAttribute('aria-pressed','true');
  await button(a,'Oldest').click();
  await expect(button(a,'Oldest')).toHaveAttribute('aria-pressed','true');
  await a.goto(thread + '#reply-' + nested);
  await expect(reply(a,root)).toBeVisible();
  await expect(reply(a,nested)).toBeVisible();
  await a.getByRole('textbox',{name:'Write a reply'}).fill('T15 single reply');
  await button(a,'Post Reply').click();
  await expect(a.getByText('T15 single reply',{exact:true})).toHaveCount(1);
});

async function tabTo(page:Page, target:Locator, limit=45) {
  await expect(target).toBeVisible();
  for (let n=0;n<limit;n++) {
    if (await target.evaluate(el=>document.activeElement===el)) break;
    await page.keyboard.press('Tab');
  }
  await expect(target).toBeFocused();
  await expect(target).toBeInViewport();
  expect(await target.evaluate(el=>{
    const css=getComputedStyle(el);
    return css.outlineStyle !== 'none' || css.boxShadow !== 'none';
  })).toBe(true);
}
async function trapped(page:Page) {
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveAccessibleName(/.+/);
  await expect.poll(()=>dialog.evaluate(el=>el.contains(document.activeElement))).toBe(true);
  for (let n=0;n<16;n++) {
    await page.keyboard.press('Tab');
    expect(await dialog.evaluate(el=>el.contains(document.activeElement))).toBe(true);
  }
  expect(await dialog.evaluate(el=>el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  return dialog;
}

test('T16 · keyboard recovery and dialog focus at narrow widths', async ({browser}) => {
  test.setTimeout(90_000);
  const a=await actor(browser,'A','T16');
  // 320 CSS px models a 640 CSS px window after 200% zoom.
  await a.setViewportSize({width:320,height:640});
  await a.goto(postPath(fixture('QUESTION')));
  const row=reply(a,fixture('C_REPLY'));
  const menu=button(row,'Comment options').first();
  await tabTo(a,menu,100);
  await tabTo(a,button(row,/^Like reply by/).first());
  await menu.focus();
  await a.keyboard.press('Enter');
  await tabTo(a,button(row,'Report reply').first());
  await a.keyboard.press('Enter');
  const modal=await trapped(a);
  await expect(button(modal,'Submit Report')).toBeDisabled();
  await modal.getByRole('radio').first().focus();
  await a.keyboard.press('Space');
  await a.route('**/api/community/reports',route=>route.fulfill({status:422,json:{error:'Select another reason.'}}),{times:1});
  await tabTo(a,button(modal,'Submit Report'));
  await a.keyboard.press('Enter');
  await expect(modal.getByRole('alert')).toHaveText('Select another reason.');
  await modal.getByRole('radio').first().focus();
  await a.keyboard.press('ArrowDown');
  await expect(button(modal,'Submit Report')).toBeEnabled();
  await a.keyboard.press('Escape');
  await expect(menu).toBeFocused();
  await a.keyboard.press('Enter');
  const safety = button(row,'Safety options for this member').first();
  await tabTo(a,safety);
  await a.keyboard.press('Enter');
  await tabTo(a,button(await trapped(a),'Block member'));
  await a.keyboard.press('Escape');
  await expect(safety).toBeFocused();
  await a.goto('/messages');
  await tabTo(a,button(a,'Groups'),80);
  await a.keyboard.press('Enter');
  const group=button(a,'New Group');
  await tabTo(a,group);
  await a.keyboard.press('Enter');
  await trapped(a);
  await a.keyboard.press('Escape');
  await expect(group).toBeFocused();
  await a.goto('/');
  const compose=button(a,'New post');
  await tabTo(a,compose,80);
  await a.keyboard.press('Enter');
  await trapped(a);
  await a.keyboard.press('Escape');
  await expect(compose).toBeFocused();
});

test('T17 · photo and video boxes, alternative text and motion controls', async ({browser})=>{
  const a=await actor(browser,'A','T17');
  await a.emulateMedia({reducedMotion:'no-preference'});
  let release!:()=>void;
  const hold = new Promise<void>(resolve=>{release=resolve;});
  const path = '**/api/community/spark-media/*';
  await a.route(path,async route=>{await hold;await route.continue().catch(()=>{});});
  await a.goto(postPath(fixture('PHOTOS')),{waitUntil:'domcontentloaded'});
  const photos=a.getByRole('link',{name:/^Open Post photo /});
  const heights: number[] = [];
  try {
    await expect(photos).toHaveCount(4);
    for(const photo of await photos.all()){
      await photo.scrollIntoViewIfNeeded();
      await expect(photo.locator('img')).toHaveAttribute('alt',/\S+/);
      const height=await photo.evaluate(el=>el.getBoundingClientRect().height);
      expect(height).toBeGreaterThan(0);
      heights.push(height);
    }
  } finally { release(); }
  for(let i=0;i<4;i++){
    const photo=photos.nth(i);
    await photo.scrollIntoViewIfNeeded();
    await expect.poll(()=>photo.locator('img').evaluate((img:HTMLImageElement)=>img.naturalWidth)).toBeGreaterThan(0);
    expect(await photo.evaluate(el=>el.getBoundingClientRect().height)).toBeCloseTo(heights[i],0);
  }
  await a.unroute(path);
  await a.goto(postPath(fixture('VIDEO')));
  const play=button(a,'Play Post video');
  const before=await play.boundingBox();
  await play.click();
  const video=a.locator('video[aria-label="Post video"]');
  await expect(video).toBeVisible();
  expect((await video.boundingBox())?.height).toBeCloseTo(before!.height,0);
  await expect.poll(()=>video.evaluate((v:HTMLVideoElement)=>v.textTracks.length)).toBeGreaterThan(0);
  await a.getByText('Transcript',{exact:true}).click();
  await expect(a.getByText(/Synthetic captions/)).toBeVisible();
  await a.goto(postPath(fixture('GIF')));
  const gif=a.locator('.reply-gif').first();
  await button(gif,/^Pause /).click();
  await expect(button(gif,/^Play /)).toBeVisible();
  await a.emulateMedia({reducedMotion:'reduce'});
  await a.reload();
  await expect(button(gif,/^Play /)).toBeVisible();
  await a.route(path,route=>route.abort('failed'));
  await a.goto(postPath(fixture('PHOTOS')));
  await expect(a.getByText(/Photo unavailable/).first()).toBeVisible();
});

test('T23 · reactions converge and a lost reply receipt does not duplicate a reply', async ({browser})=>{
  const a=await actor(browser,'A','T23');
  const c=await actor(browser,'C','T23');
  const post=fixture('QUESTION'), path=postPath(post), target=fixture('C_REPLY');
  await Promise.all([a.goto(path),c.goto(path)]);
  const row=reply(a,target), own=reply(a,fixture('A_REPLY'));
  const like=button(row,/^(?:Like|Unlike) reply by /).first();
  const count=await like.getAttribute('aria-label');
  await expect(like).toHaveAttribute('aria-pressed','false');
  await like.click();
  await expect(like).toHaveAttribute('aria-pressed','true');
  await like.click();
  await expect(like).toHaveAttribute('aria-pressed','false');
  await expect(like).toHaveAttribute('aria-label',count!);
  await c.reload();
  await expect(button(reply(c,target),/^Like reply by /).first()).toHaveAttribute('aria-label',count!);
  const endpoint='/api/community/posts/' + post + '/replies';
  const tokens:string[]=[];
  a.on('request',req=>{
    if (new URL(req.url()).pathname===endpoint && req.method()==='POST') tokens.push(req.postDataJSON().draftToken);
  });
  const respond=button(row,/^Reply to /).first();
  await respond.click();
  await button(a,'Clear reply target').click();
  expect(tokens).toHaveLength(0);
  await button(own,'Comment options').first().click();
  await button(own,'Edit').first().click();
  const edit=own.locator('textarea').first();
  await edit.fill('Draft preserved');
  await a.route('**/api/community/replies/'+fixture('A_REPLY'),route=>route.fulfill({status:503,json:{}}),{times:1});
  await button(own,'Save').first().click();
  await expect(own.getByRole('alert')).toContainText('draft');
  await expect(edit).toHaveValue('Draft preserved');
  await button(own,'Cancel').first().click();
  await a.route('**/api/community/posts/'+post+'/accept-answer',route=>route.fulfill({status:503,json:{}}),{times:1});
  await button(row,'Comment options').first().click();
  await button(row,'Mark as Answer').click();
  await expect(a.getByRole('alert').filter({hasText:/accept the answer/})).toBeVisible();
  await button(row,'Comment options').first().click();
  await expect(button(row,'Mark as Answer')).toBeVisible();
  await button(row,'Comment options').first().click();
  await respond.click();
  const draft='T23 synthetic reply';
  await a.getByRole('textbox',{name:'Write a reply'}).fill(draft);
  let createdId=0;
  await a.route('**'+endpoint,async route=>{
    const stored=await route.fetch();
    expect(stored.status()).toBe(201);
    createdId=(await stored.json()).id;
    await route.fulfill({status:503,json:{error:'Synthetic receipt lost'}});
  },{times:1});
  await button(a,'Post Reply').click();
  await expect(a.getByRole('alert').filter({hasText:'Synthetic receipt lost'})).toBeVisible();
  const retried=a.waitForResponse(res=>res.request().method()==='POST' && new URL(res.url()).pathname===endpoint);
  await button(a,'Post Reply').click();
  const result=await retried;
  expect(result.status()).toBe(200);
  expect((await result.json()).id).toBe(createdId);
  expect(tokens).toHaveLength(2);
  expect(tokens[0]).toBeTruthy();
  expect(tokens[1]).toBe(tokens[0]);
  await expect(a.getByText(draft,{exact:true})).toHaveCount(1);
  await c.goto(path+'#reply-'+createdId);
  await expect(c.getByText(draft,{exact:true})).toHaveCount(1);
  await expect.poll(async()=> {
    const {notifications}=await body(c,'/api/community/notifications');
    return notifications.filter((n:{replyId:number})=>Number(n.replyId)===createdId).length;
  }).toBe(1);
});
