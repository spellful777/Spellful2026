import type {Request,Response} from 'express';
import {sql,type SQL} from 'drizzle-orm';
import {OWL_ID} from '@/lib/owl-identity.js';
import {SPELLFUL_TEAM_ID} from '@/lib/team-identity.js';
import {validView,type ProductEvent,type SafetyEvent} from '@/lib/peer-contract.js';
import {db} from '../db/client.js';


import {selectRows} from '../db/select-rows.js';

const eligible=sql`u.email_verified=1 AND u.is_internal_qa=0 AND COALESCE(u.is_admin,0)=0
 AND u.platform_role='member' AND u.id NOT IN (${OWL_ID},${SPELLFUL_TEAM_ID}) AND u.deletion_requested_at IS NULL`;
function quietly(work:Promise<unknown>){void work.catch(()=>{console.warn('peer.counter_unavailable')})}
export async function verifiedAt(member:string){
 await db.execute(sql`UPDATE user SET peer_verified_at=COALESCE(peer_verified_at,UTC_TIMESTAMP()) WHERE id=${member} AND email_verified=1`)
}
export async function pruneEnrollments(){
 try{
  await db.execute(sql`DELETE FROM peer_enrollment WHERE expires_at<=UTC_TIMESTAMP()`);
  await db.execute(sql`UPDATE user SET peer_verified_at=NULL WHERE peer_verified_at<UTC_TIMESTAMP()-INTERVAL 14 DAY`);
 }catch{console.warn('peer.expiry_failed')}
}
export function safetyCount(event:SafetyEvent,surface:'profile'|'guestbook'|'forum'|'group'|'inbox',bucket='none'){
 quietly(Promise.resolve().then(()=>db.execute(sql`INSERT INTO peer_safety_daily VALUES(UTC_DATE(),1,${event},${surface},${bucket},1)
  ON DUPLICATE KEY UPDATE total=total+1`)));
}
const bits:Partial<Record<ProductEvent,number>>={signup_verified:1,peer_reciprocated:2,week_two_returned:4,dm_first_sent:8};
async function count(member:string,event:ProductEvent,surface:string,bucket='none',condition:SQL=sql`true`){
 const bit=bits[event]??0;
 const week2=event==='week_two_returned';
 const window=week2?sql`u.peer_verified_at<=UTC_TIMESTAMP()-INTERVAL 7 DAY`:sql`u.peer_verified_at>UTC_TIMESTAMP()-INTERVAL 7 DAY`;
 await db.transaction(async tx=>{
   if(bit){
    const [changed]=await tx.execute(sql`UPDATE peer_enrollment e JOIN user u ON u.id=e.user_id
     SET e.mask=e.mask | ${bit} WHERE e.user_id=${member} AND (e.mask & ${bit})=0
     AND ${window} AND ${eligible} AND (e.mask & 128)=0 AND e.expires_at>UTC_TIMESTAMP() AND ${condition}`);
    if(!changed.affectedRows)return;
   }
   const day=bit?sql`DATE(u.peer_verified_at)`:sql`UTC_DATE()`;
   const cell=week2?sql`IF((e.mask & 2)=2,'connected','unconnected')`:sql`${bucket}`;
   await tx.execute(sql`INSERT INTO peer_funnel_daily(day_utc,schema_version,event_name,surface,bucket,total)
     SELECT ${day},1,${event},${surface},${cell},1 FROM peer_enrollment e JOIN user u ON u.id=e.user_id
     WHERE e.user_id=${member} AND ${eligible} AND (e.mask & 128)=0 AND e.expires_at>UTC_TIMESTAMP()
     ON DUPLICATE KEY UPDATE total=total+1`);
 });
}
export function productCount(member:string,event:ProductEvent,surface:string){
 quietly(count(member,event,surface))
}
export function reciprocal(member:string,actor:string,condition:SQL=sql`true`){
 if(member===actor||!actor||!member)return;
 return count(member,'peer_reciprocated','community','none',sql`EXISTS(SELECT 1 FROM user u WHERE u.id=${actor} AND ${eligible}) AND ${condition}`).catch(()=>console.warn('peer.counter_unavailable'));
}
export function delivered(me:string,peer:string,conversation:number,id:number,pending:boolean){
 productCount(me,pending?'dm_request_sent':'dm_first_sent','inbox');
 if(!pending)reciprocal(peer,me,sql`EXISTS(SELECT 1 FROM messages m WHERE m.conversation_id=${conversation}
  AND m.id<${id} AND m.sender_id=${peer} AND m.status='sent' AND m.deleted_at IS NULL)`);
}
export async function measurement(req:Request,res:Response){
 const {getAuthSession}=await import('./auth-session.js');
 const member=(await getAuthSession(req))?.user?.id;
 if(!member)return res.sendStatus(401);
 res.set('Cache-Control','private, no-store');
 const b=req.body??{};
 if(req.method==='PUT'){
  if(Object.keys(b).join(',')!=='enabled'||typeof b.enabled!=='boolean')return res.sendStatus(400);
  if(!b.enabled){
    await db.execute(sql`UPDATE peer_enrollment SET mask=mask|128 WHERE user_id=${member}`);
    return res.sendStatus(204);
  }
  await db.execute(sql`INSERT IGNORE INTO peer_enrollment(user_id,expires_at) SELECT u.id, u.peer_verified_at+INTERVAL 14 DAY
    FROM user u WHERE u.id=${member} AND ${eligible} AND u.peer_verified_at>UTC_TIMESTAMP()-INTERVAL 7 DAY`);
  await db.execute(sql`UPDATE peer_enrollment SET mask=mask & 127 WHERE user_id=${member} AND (mask & 128)=128`);
  await count(member,'signup_verified','account');
 }else{
  if(!validView(b))return res.sendStatus(400);
  await count(member,b.event,b.surface,b.bucket);
  if(b.event==='discovery_viewed')await count(member,'week_two_returned','community');
 }
 return res.sendStatus(204)
}
export async function metricsSummary(req:Request,res:Response){
 const {getAuthSession}=await import('./auth-session.js');
 const {hasRole}=await import('./require-role.js');
 const session=await getAuthSession(req);
 if(!session?.user?.id||!hasRole(session as {user?:Record<string,unknown>},'admin'))return res.sendStatus(403);
 if(!['funnel','safety'].includes(String(req.query.kind)))return res.sendStatus(400);
 const table=req.query.kind==='safety'?sql`peer_safety_daily`:sql`peer_funnel_daily`;
 const [rows]=await db.execute(sql`SELECT day_utc,schema_version,event_name,surface,bucket,total FROM ${table}
 WHERE total>=10 AND day_utc>=UTC_DATE()-INTERVAL 90 DAY ORDER BY day_utc DESC,event_name,surface,bucket`);
 return res.set('Cache-Control','private, no-store').json({cells:selectRows(rows)})
}
