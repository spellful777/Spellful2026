import { test, expect, type Page } from 'playwright/test';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { readFile } from 'node:fs/promises';
import { actor, fixture } from './helpers';

const mediaPath='/api/community/spark-media/';
const communityPosts='/api/community/posts';

async function upload(page: Page, kind:'photo'|'video', bytes:Buffer, status=201) {
  const id=randomUUID();
  const response=await page.request.put(mediaPath+id+'?kind='+kind,{
    data:bytes,headers:{'content-type':'application/octet-stream'},timeout:60000,
  });
  expect(response.status()).toBe(status);
  const result=await response.json();
  if (status===201) expect(result).toMatchObject({id,kind});
  else expect(result.error).toMatch(/\S+/);
  return {id,remaining:Number(response.headers()['ratelimit-remaining'])};
}
async function check(page:Page,path:string,allowed:boolean) {
  const response=await page.request.get(mediaPath+path);
  expect(response.status()).toBe(allowed?200:404);
  if (allowed) {
    expect(response.headers()['cache-control']).toMatch(/private.*no-store/);
    expect(response.headers()['x-content-type-options']).toBe('nosniff');
    expect(response.headers()['content-type']).toMatch(/^(image|video)\//);
  }
  await response.dispose();
}

test('T14 · draft, private post, poster, revocation, file policy and stale draft',async ({browser})=>{
  test.setTimeout(200_000);
  const a=await actor(browser,'A','T14');
  const b=await actor(browser,'B','T14');
  const c=await actor(browser,'C','T14');
  const config=await (await a.request.get(mediaPath+'config')).json();
  expect(config).toMatchObject({enabled:true,photos:2,photoBytes:1048576,videoBytes:2097152,videoSeconds:2});
  const media=fixture('MEDIA_DIR');
  const photo=await readFile(resolve(media,'synthetic.jpg'));
  const video=await readFile(resolve(media,'one-second.mp4'));
  const long=await readFile(resolve(media,'three-seconds.mp4'));
  expect(photo.length).toBeLessThan(config.photoBytes);
  expect(Math.max(video.length,long.length)).toBeLessThan(config.videoBytes);
  const image=(await upload(a,'photo',photo)).id;
  const movie=(await upload(a,'video',video)).id;
  const poster=movie+'/poster';
  for(const asset of [image,movie,poster]){
    await check(a,asset+'?draft=1',true);
    await check(b,asset+'?draft=1',false);
    await check(c,asset+'?draft=1',false);
    await check(a,asset,false);
  }
  const publish=(mediaIds:string[])=>a.request.post(communityPosts,{data:{
    type:'spark',body:'Synthetic media check',audience:'coven',mediaIds,draftToken:randomUUID(),
    mediaDescriptions:mediaIds.map(id=>id===movie?'[0] Synthetic video':'Synthetic photo'),
  }});
  const extra1=(await upload(a,'photo',photo)).id;
  const extra2=(await upload(a,'photo',photo)).id;
  const overflow=await publish([image,extra1,extra2]);
  expect(overflow.status()).toBe(400);
  expect((await overflow.json()).error).toMatch(/photos/i);
  expect((await publish([image,extra1])).status()).toBe(201);
  expect((await publish([movie])).status()).toBe(201);
  for(const asset of [image,movie,poster]){
    await check(a,asset+'?draft=1',false);
    await check(c,asset,true);
    await check(b,asset,false);
  }
  const connection=fixture('T14_CONNECTION');
  expect(connection).toMatch(/^\d+$/);
  expect((await a.request.delete('/api/coven/'+connection)).ok()).toBeTruthy();
  for(const asset of [image,movie,poster]){
    await check(c,asset,false);
    await check(a,asset,true);
  }
  await upload(a,'photo',Buffer.alloc(config.photoBytes+1),413);
  await upload(a,'video',Buffer.alloc(config.videoBytes+1),413);
  await upload(a,'video',long,422);
  await upload(a,'photo',Buffer.from('not an image'),422);
  await check(a,extra2+'?draft=1',true);
  expect((await a.request.delete(mediaPath+extra2)).status()).toBe(204);
  await check(a,extra2+'?draft=1',false);
  await check(a,fixture('T14_EXPIRED')+'?draft=1',false);
  await check(a,fixture('T14_FRESH')+'?draft=1',true);
});

test('T22 · inert text, visible guestbook throttle and independent action budgets',async ({browser})=>{
  test.setTimeout(120_000);
  const a=await actor(browser,'A','T22');
  const c=await actor(browser,'C','T22');
  const staff=await actor(browser,'STAFF','T22');
  const handle=encodeURIComponent(fixture('C_HANDLE'));
  const group=fixture('T22_GROUP');
  expect(group).toMatch(/^\d+$/);
  const note='/api/profile/'+handle+'/guestbook';
  const marker='T22 synthetic';
  const sample=marker+' <em>simple text</em> & image reference preview.invalid';
  const remote:string[]=[];
  for(const member of [a,c,staff]){
    member.on('request',req=>{
      if(new URL(req.url()).hostname==='preview.invalid') remote.push(req.resourceType());
    });
  }
  expect((await c.request.patch('/api/profile',{data:{bio:sample}})).ok()).toBeTruthy();
  const circle=await c.request.post('/api/circles',{data:{name:'T22 open circle',description:sample,draftToken:randomUUID()}});
  expect(circle.status()).toBe(201);
  const circlePost=(await circle.json()).postId;
  const groupSend=await c.request.post('/api/groups/'+group+'/messages',{data:{content:sample,idempotencyKey:randomUUID()}});
  expect(groupSend.status()).toBe(201);
  const saved=await a.request.post(note,{data:{text:sample}});
  expect(saved.status()).toBe(201);
  const entry=await saved.json();
  expect(entry.moderationState).toBe('approved');
  await a.goto('/u/'+handle+'?tab=about');
  await expect(a.locator('.profile-bio')).toHaveText(sample);
  await a.getByRole('button',{name:'Guestbook',exact:true}).click();
  await expect(a.locator('#profile-guestbook')).toContainText(sample);
  const field=a.getByRole('textbox',{name:'Guestbook note'});
  await field.fill('Keep this synthetic draft');
  const response=a.waitForResponse(r=>r.request().method()==='POST' && new URL(r.url()).pathname===note);
  await a.getByRole('button',{name:'Leave a Note'}).click();
  expect((await response).status()).toBe(429);
  await expect(field).toHaveValue('Keep this synthetic draft');
  await expect(a.getByRole('alert').filter({hasText:/rate limit|try again later/i})).toBeVisible();
  await a.goto('/community/post/'+circlePost);
  await expect(a.locator('main.spark-comments')).toContainText(marker);
  await expect(a.locator('main.spark-comments em')).toHaveCount(0);
  await a.goto('/messages?group='+group);
  await expect(a.getByText(sample,{exact:true}).last()).toBeVisible();

  const report=()=>a.request.post('/api/community/reports',{data:{targetType:'post',targetId:circlePost,reason:'other',details:sample}});
  const first=await report();
  expect(first.ok()).toBeTruthy();
  const remaining=Number(first.headers()['ratelimit-remaining']);
  expect(remaining).toBeGreaterThan(0);
  const bytes=await readFile(resolve(fixture('MEDIA_DIR'),'synthetic.jpg'));
  const upload1=await upload(a,'photo',bytes);
  expect(upload1.remaining).toBeGreaterThan(0);
  for(let n=0;n<2;n++){
    await check(a,upload1.id+'?draft=1',true);
    expect((await a.request.get('/api/profile/'+handle+'?summary=1')).ok()).toBeTruthy();
  }
  const upload2=await upload(a,'photo',bytes);
  expect(upload2.remaining).toBe(upload1.remaining-1);
  const second=await report();
  expect(Number(second.headers()['ratelimit-remaining'])).toBe(remaining-1);
  for(const row of [upload1,upload2]) expect((await a.request.delete(mediaPath+row.id)).status()).toBe(204);
  await staff.goto('/admin/community');
  await expect(staff.getByText(sample,{exact:true}).first()).toBeVisible();
  expect(new URL(staff.url()).pathname).toBe('/admin/community');
  expect(remote).toEqual([]);
});
