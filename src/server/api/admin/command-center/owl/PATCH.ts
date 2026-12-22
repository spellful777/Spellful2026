import type { Request, Response } from 'express';
import { eq } from 'drizzle-orm';
import { db } from '@/server/db/client.js';
import { auditEvents, communityNotifications, communityReports, owlInteractions as item } from '@/server/db/schema.js';
import { getAuthSession } from '@/server/lib/auth-session.js';
import { hasRole } from '@/server/lib/require-role.js';
import { OWL_ID } from '@/lib/spellful-owl';

export default async function handler(req: Request, res: Response) {
  res.setHeader('Cache-Control','private, no-store');
  const session=await getAuthSession(req);
  if (!session || !hasRole(session,'admin')) return res.sendStatus(403);
  const {id,action,message=''}=req.body;
  if (!Number.isSafeInteger(id) || id<1 || !['claim','resolve'].includes(action) ||
    typeof message !== 'string' || message.length>1000) return res.sendStatus(400);
  const actor=session.user.id;
  const code = await db.transaction(async tx=>{
    const [current]=await tx.select().from(item).where(eq(item.id,id)).for('update');
    if (!current) return 404;
    const allowed = action==='claim' ? ['open','done'] : ['open','reviewing'];
    if (!allowed.includes(current.status)) return 409;
    if (current.reportId) {
      const [report] = await tx.select().from(communityReports).where(eq(communityReports.id,current.reportId)).for('update');
      if (report?.status!=='pending') return 409;
      if (action==='resolve') await tx.update(communityReports).set({status:'resolved',resolvedBy:actor,resolvedAt:new Date()}).where(eq(communityReports.id,current.reportId));
    }
    const status=action==='claim'?'reviewing':'closed';
    const note=message.trim();
    await tx.update(item).set({status,staffId:actor,staffNote:note || null}).where(eq(item.id,id));
    if (action==='resolve') await tx.insert(communityNotifications).values({userId:current.memberId,actorId:OWL_ID,type:'owl_staff',
      message:'Spellful staff · Case #'+id+'\n'+(note || 'A team member reviewed and closed your request.')});
    await tx.insert(auditEvents).values({actorId:actor,action:'owl.'+action,targetId:current.memberId,reason:'Case #'+id,newValue:status});
    return 200;
  });
  return code===200 ? res.json({ok:true}) : res.status(code).json({error:code===409?'This case was already updated. Refresh the queue.':'Case unavailable.'});
}
