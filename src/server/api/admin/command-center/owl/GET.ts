import type { Request, Response } from 'express';
import { and, desc, eq, lt, sql } from 'drizzle-orm';
import { db } from '@/server/db/client.js';
import { communityPosts, communityReplies, communityReports, owlInteractions as item, user } from '@/server/db/schema.js';
import { getAuthSession } from '@/server/lib/auth-session.js';
import { hasRole } from '@/server/lib/require-role.js';

export default async function handler(req: Request, res: Response) {
  res.setHeader('Cache-Control','private, no-store');
  if (!hasRole(await getAuthSession(req),'admin')) return res.sendStatus(403);
  const before = req.query.before == null ? undefined : Number(req.query.before);
  const view = req.query.view ?? 'attention';
  if ((before !== undefined && (!Number.isSafeInteger(before) || before<1)) || !['attention','all','closed'].includes(String(view))) return res.sendStatus(400);
  const status = sql<string>`case when ${communityReports.status} in ('resolved','dismissed') then 'closed' else ${item.status} end`;
  const rows = await db.select({id:item.id,kind:item.kind,status,question:item.question,answer:item.answer,
    path:item.path,postId:item.postId,replyId:item.replyId,reportId:item.reportId,member:user.username,memberName:user.name,
    staffNote:item.staffNote,createdAt:item.createdAt,targetType:communityReports.targetType,reason:communityReports.reason,
    target:sql<string|null>`case ${communityReports.targetType} when 'reply' then left(${communityReplies.body},600)
      when 'post' then left(${communityPosts.body},600) when 'profile' then ${communityReports.targetStringId} end`})
    .from(item).leftJoin(user,eq(user.id,item.memberId)).leftJoin(communityReports,eq(communityReports.id,item.reportId))
    .leftJoin(communityPosts,eq(communityPosts.id,item.postId)).leftJoin(communityReplies,eq(communityReplies.id,item.replyId))
    .where(and(before ? lt(item.id,before):undefined,view==='attention'?sql`${status} in ('open','reviewing')`:view==='closed'?sql`${status}='closed'`:undefined))
    .orderBy(desc(item.id)).limit(26);
  return res.json({items:rows.slice(0,25),next:rows.length>25?rows[24].id:null});
}
