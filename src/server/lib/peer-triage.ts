import { sql, type SQL } from 'drizzle-orm';
import { db } from '../db/client.js';
import {communityReports as r} from '../db/schema.js';

export function activeScope(actor:string,admin:boolean):SQL {
  if(admin)return sql`true`;
  return sql`EXISTS (SELECT 1 FROM community_moderator_assignments a
    JOIN community_categories c ON c.slug=a.forum_slug JOIN community_posts p ON p.category_id=c.id
    WHERE a.user_id=${actor} AND (a.expires_at IS NULL OR a.expires_at>NOW()) AND
    ((${r.targetType}='post' AND p.id=${r.targetId}) OR (${r.targetType}='reply' AND EXISTS (
      SELECT 1 FROM community_replies rep WHERE rep.id=${r.targetId} AND rep.post_id=p.id))))`;
}
export const priority=sql<number>`CASE
  WHEN ${r.reason} IN ('threats','child_safety') OR ${r.escalatedAt} IS NOT NULL THEN 0
  WHEN ${r.createdAt}<=DATE_SUB(NOW(),INTERVAL 20 HOUR) THEN 1
  WHEN ${r.reason} IN ('hate_speech','harassment') OR ${r.createdAt}<=DATE_SUB(NOW(),INTERVAL 12 HOUR) THEN 2
  ELSE 3 END`;
export const elapsedHours=sql<number>`TIMESTAMPDIFF(HOUR,${r.createdAt},COALESCE(${r.firstResponseAt},NOW()))`;
export function queuePage(query:{limit?:unknown;offset?:unknown}){
  const limit=Number(query.limit),offset=Number(query.offset);
  return {limit:Number.isSafeInteger(limit)&&limit>0?Math.min(100,limit):25,
    offset:Number.isSafeInteger(offset)&&offset>=0?offset:0};
}
// The staff view shows persistent alerts. Log a content-free wakeup only on a threshold transition.
export async function refreshPeerAlerts(){
  try {
    for (const hours of [24,20,12]) {
      const [result]=await db.execute(sql`UPDATE community_reports SET alert_hours=${hours}
        WHERE status='pending' AND first_response_at IS NULL AND alert_hours<${hours}
        AND created_at<=TIMESTAMPADD(HOUR,${-hours},NOW())`);
      if(result.affectedRows)console.warn(JSON.stringify({event:'moderation.due',hours,count:result.affectedRows}));
    }
  }catch{console.error('moderation.alert_refresh_failed')}
}
