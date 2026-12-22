import type { Request, Response } from 'express';
import {and,eq,sql} from 'drizzle-orm';
import {db} from '@/server/db/client.js';
import {communityReports as reports,communityModActions} from '@/server/db/schema.js';
import {getAuthSession} from '@/server/lib/auth-session.js';
import {hasRole} from '@/server/lib/require-role.js';
import {activeScope,elapsedHours} from '@/server/lib/peer-triage.js';
import {safetyCount} from '@/server/lib/peer-metrics.js';
export default async function handler(req: Request<{id:string}>,res: Response){
 const session=await getAuthSession(req);
 if(!session?.user?.id||!hasRole(session,'moderator'))return res.sendStatus(403);
 const me=session.user.id,admin=hasRole(session,'admin'),id=Number(req.params.id);
 const {status,reason,escalated,action}=req.body??{};
 const op=escalated===true?'escalate':action??status;
 if(!Number.isSafeInteger(id)||id<1||!['claim','release','escalate','respond','resolved','dismissed','remove'].includes(op))
   return res.status(400).json({error:'Invalid decision.'});
 const note=typeof reason==='string'?reason.trim().slice(0,500):'';
 if(['respond','escalate'].includes(op)&&!note)return res.status(400).json({error:'Give a reason for this action.'});
 const saved=await db.transaction(async tx=>{
   const [row]=await tx.select({owner:reports.ownerId,first:reports.firstResponseAt,age:elapsedHours,
     target:reports.targetType,item:reports.targetId,author:reports.targetStringId})
     .from(reports).where(and(eq(reports.id,id),eq(reports.status,'pending'),activeScope(me,admin))).limit(1).for('update');
   if(!row || (row.owner && row.owner!==me && !(admin&&op==='release')))return null;
   const closes=['resolved','dismissed','remove'].includes(op);
   if(op==='remove'){
     if(!admin || !['group_message','guestbook'].includes(row.target))return null;
     const [removed]=row.target==='group_message'
       ? await tx.execute(sql`UPDATE group_messages SET deleted_at=NOW(), content='' WHERE id=${row.item} AND sender_id=${row.author} AND deleted_at IS NULL`)
       : await tx.execute(sql`DELETE FROM profile_guestbook_entries WHERE id=${row.item} AND author_user_id=${row.author}`);
     if(!removed.affectedRows)return null;
   }
   const first=!row.first && (op==='respond'||closes);
   await tx.update(reports).set({ownerId:op==='release'||op==='escalate'?null:me,
     ...(op==='escalate'?{escalatedAt:new Date()}:{}),
     ...(first?{firstResponseAt:new Date()}:{}),
     ...(closes?{status:op==='dismissed'?'dismissed':'resolved',resolvedBy:me,resolvedAt:new Date()}:{})
   }).where(eq(reports.id,id));
   await tx.insert(communityModActions).values({modId:me,targetType:'report',targetId:String(id),action:op,reason:note||null});
   return {first,age:Number(row.age)};
 });
 if(!saved)return res.status(409).json({error:'This case has changed or is unavailable. Refresh the queue.'});
 if(saved.first)safetyCount('moderation_first_response','forum',saved.age<1?'under1':saved.age<12?'1-12':saved.age<20?'12-20':saved.age<24?'20-24':'overdue');
 res.json({ok:true});
}
