// @vitest-environment node
import {describe,it,expect} from 'vitest';
import {validView,requiresPeerTerms,productEvents,safetyEvents} from './peer-contract';
describe('peer contribution preconditions',()=>{
 it.each(['/community/posts','/community/posts/5/replies','/community/replies/2','/community/posts/1/reshare','/profile/name/guestbook','/account/avatar','/groups','/groups/1/messages','/circles','/conversations/3/messages','/messages/6','/profile','/account/profile'])('gates %s',path=>{
  expect(requiresPeerTerms('POST',path,{status:'sent',bio:'fixture'})).toBe(true);
 });
 it.each(['/messages/3/report','/community/reports','/community/blocks','/community/hides','/account/delete','/community/acceptance','/messaging/privacy','/conversations/1/messages','/messages/1'])('keeps controls and private drafts available for %s',path=>{
  expect(requiresPeerTerms('POST',path,{status:'draft'})).toBe(false);
 });
});
describe('event allowlist',()=>{
 const valid={event:'discovery_search_completed',surface:'people',bucket:'1-4',schema_version:1};
 it('accepts only bounded dimensions',()=>{
   expect(validView(valid)).toBe(true);
   for(const value of [null,{},[],{...valid,id:1},{...valid,text:'fixture'},{...valid,surface:'name'},
     {...valid,bucket:5},{...valid,event:'__proto__'},{...valid,event:'peer_reciprocated'},{...valid,schema_version:'1'}])
      expect(validView(value)).toBe(false);
 });
 it('requires server confirmation of safety activity',()=>{
  expect(new Set([...productEvents,...safetyEvents]).size).toBe(productEvents.length+safetyEvents.length);
  for(const event of safetyEvents)expect(validView({...valid,event})).toBe(false);
 });
});
