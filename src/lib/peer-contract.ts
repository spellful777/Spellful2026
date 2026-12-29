// Bump the immutable version whenever the public terms or bundled safety rules change.
export const peerVersion='2026-12-26.1';
export const productEvents=['signup_verified','discovery_viewed','empty_state_shown','discovery_search_completed',
  'discovery_result_opened','profile_viewed','follow_confirmed','coven_request_sent','coven_request_accepted',
  'membership_joined','reply_published','reaction_saved','dm_request_sent','dm_request_accepted','dm_first_sent',
  'peer_reciprocated','week_two_returned'] as const;
export const safetyEvents=['report_saved','block_saved','mute_saved','moderation_first_response'] as const;
export type ProductEvent=typeof productEvents[number];
export type SafetyEvent=typeof safetyEvents[number];
const viewDimensions={
 discovery_viewed:['feed','people','forum','circle','search','inbox'],
 empty_state_shown:['feed','people','forum','circle','search','inbox'],
 discovery_search_completed:['people','forum','circle','search','inbox'],
 discovery_result_opened:['feed','people','forum','circle','search','inbox'],
 profile_viewed:['profile']
};
export function validView(data:unknown){
 if(!data||typeof data!=='object'||Array.isArray(data)||Object.keys(data).sort().join(',')!=='bucket,event,schema_version,surface')return false;
 const {schema_version,event,surface,bucket}=data as Record<string,unknown>;
 if(schema_version!==1||typeof event!=='string'||!Object.hasOwn(viewDimensions,event)||typeof surface!=='string'||typeof bucket!=='string')return false;
 if(!viewDimensions[event as keyof typeof viewDimensions].includes(surface))return false;
 return (event==='discovery_search_completed'?['0','1-4','5-19','20+']:event==='discovery_result_opened'?['person','post','circle','forum']:['none']).includes(bucket)
}
export function requiresPeerTerms(method:string,path:string,body:Record<string,unknown>={}){
 if(!['POST','PATCH','PUT'].includes(method))return false;
 path=path.toLowerCase().replace(/\/+$/,'');
 if(path==='/messaging/notes')return body?.text!==null;
 if(/^\/messages\/[^/]+$/.test(path))return body?.status==='sent'||body?.ciphertext!=null;
 if(/^\/conversations\/[^/]+\/messages$/.test(path))return body?.status!=='draft';
 if(path==='/profile'||path==='/account/profile')return Object.keys(body??{}).some(k=>['name','username','bio','location','interestTags','witchPath','socialLinks','image','pronouns','profileStatus','practiceLabels'].includes(k));
 return [
 /^\/community\/(?:conversation|suggestions|spark-media\/[^/]+|posts(?:\/[^/]+(?:\/(?:replies|share|reshare))?)?|replies\/[^/]+(?:\/reshare)?)$/,
 /^\/(?:groups(?:\/[^/]+\/messages)?|circles|share|birth-chart\/share|horoscope\/share|tarot\/shares|account\/avatar(?:\/default)?)$/,
 /^\/profile\/(?:[^/]+\/guestbook|cover|gallery|identity|featured|collections(?:\/.*)?|milestones(?:\/.*)?|soundscapes\/playlists(?:\/.*)?)$/,
 /^\/spells(?:\/[^/]+\/reviews(?:\/[^/]+(?:\/replies)?)?)?$/
 ].some(re=>re.test(path));
}
