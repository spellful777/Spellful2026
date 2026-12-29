import type {Request,Response,NextFunction} from 'express';
import { sql } from 'drizzle-orm';
import {db} from '../db/client.js';
import {selectRows} from '../db/select-rows.js';
import {getAuthSession} from './auth-session.js';
import {blockedText,filterMessage} from './community-filter.js';
import {peerVersion,requiresPeerTerms} from '@/lib/peer-contract.js';
async function accepted(id:string){
  const [rows]=await db.execute(sql`SELECT 1 FROM peer_rule_acceptance WHERE user_id=${id} AND version=${peerVersion} LIMIT 1`);
  return selectRows(rows).length>0;
}
export async function peerTerms(req:Request,res:Response){
 const member=(await getAuthSession(req))?.user?.id;
 if(!member)return res.sendStatus(401);
 res.set('Cache-Control','private, no-store');
 if(req.method==='POST'){
   const {version,accept,locale}=req.body??{};
   if(version!==peerVersion||accept!==true||typeof locale!=='string'||!/^[a-zA-Z]{2,8}(-[a-zA-Z0-9]{1,8})*$/.test(locale)||locale.length>20)
     return res.status(400).json({error:'Review the current rules.'});
   await db.execute(sql`INSERT INTO peer_rule_acceptance(user_id,version,locale) VALUES(${member},${peerVersion},${locale})
      ON DUPLICATE KEY UPDATE version=VALUES(version)`);
 }
 return res.json({version:peerVersion,accepted:await accepted(member)});
}
// Everything here is shown to other members on a profile, group, guestbook or shared item.
const textFields=['bio','name','username','description','text','content','review','caption','title','altText',
 'location','pronouns','profileStatus','witchPath','value','interestTags','practiceLabels'];
const contributedText=(body:Record<string,unknown>)=>textFields.flatMap(field=>body[field]);
export async function peerTermsGuard(req:Request,res:Response,next:NextFunction){
 if(!requiresPeerTerms(req.method,req.path,req.body))return next();
 const id=(await getAuthSession(req))?.user?.id;
 if(!id)return res.sendStatus(401);
 if(!await accepted(id))return res.status(428).json({error:'Review and accept the Terms and Community Rules before contributing.',version:peerVersion});
 const b=req.body??{};
 if(blockedText(...contributedText(b)))
   return res.status(422).json({error:filterMessage});
 next();
}
