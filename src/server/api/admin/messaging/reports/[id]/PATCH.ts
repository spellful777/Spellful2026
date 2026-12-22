import type { Request, Response } from 'express';
import { sql } from 'drizzle-orm';
import { db } from '@/server/db/client.js';
import { selectRows } from '@/server/db/select-rows.js';
import { auditEvents, communityNotifications } from '@/server/db/schema.js';
import { getAuthSession } from '@/server/lib/auth-session.js';
import { hasRole } from '@/server/lib/require-role.js';

const notices = {
  warn: 'A moderator has warned you about a message. Review the community guidelines before messaging again.',
  restrict: 'A moderator has restricted your ability to send messages. Contact Spellful support for a review.',
  lift: 'A moderator has lifted a messaging restriction. Other restrictions may still apply.',
};

import {safetyCount} from '@/server/lib/peer-metrics.js';
export default async function handler(req: Request<{ id: string }>, res: Response) {
  const session = await getAuthSession(req);
  if (!session?.user?.id || !hasRole(session, 'admin')) return res.status(403).json({ error: 'Forbidden' });
  const actorId = session.user.id;
  const reportId = Number(req.params.id);
  const { action, note } = req.body ?? {};
  if (!Number.isSafeInteger(reportId) || reportId < 1 ||
      !['resolve', 'dismiss', 'warn', 'restrict', 'lift'].includes(action)) {
    return res.status(400).json({ error: 'Invalid report action' });
  }
  let age=0;
  const result = await db.transaction(async tx => {
    const [rows] = await tx.execute(sql`
      SELECT reported_user_id, status, created_at FROM message_reports WHERE id = ${reportId} FOR UPDATE
    `);
    type Decision = {reported_user_id:string;status:string;created_at?:Date};
    let report = selectRows<Decision>(rows)[0];
    if (!report && action === 'lift') {
      const [remaining] = await tx.execute(sql`
        SELECT user_id AS reported_user_id, 'restrict' AS status FROM messaging_restrictions
        WHERE report_id=${reportId} FOR UPDATE
      `);
      report = selectRows<Decision>(remaining)[0];
    }
    if (!report) return { status:404, error:'Report not found' };
    if (report.status !== (action === 'lift' ? 'restrict' : 'pending')) {
      return { status:409, error:'Report has already changed. Refresh and try again.' };
    }
    if(report.created_at)age=Math.max(0,(Date.now()-new Date(report.created_at).getTime())/3600000);
    const targetId = report.reported_user_id;
    if (action === 'restrict') {
      await tx.execute(sql`INSERT INTO messaging_restrictions (report_id,user_id) VALUES (${reportId},${targetId})`);
    } else if (action === 'lift') {
      const [removed] = await tx.execute(sql`DELETE FROM messaging_restrictions WHERE report_id=${reportId} AND user_id=${targetId}`);
      if (!removed.affectedRows) return {status:409, error:'No active restriction for this report'};
    }
    if (Object.hasOwn(notices, action)) {
      await tx.insert(communityNotifications).values({
        userId:targetId, type:'mod_notice', message:notices[action as keyof typeof notices],
      });
    }
    await tx.execute(sql`UPDATE message_reports SET status=${action}, reviewed_by=${actorId},
      reviewed_at=NOW() WHERE id=${reportId}`);
    await tx.insert(auditEvents).values({
      actorId, targetId, action:'msg_report_' + action, oldValue:report.status, newValue:action,
      reason:'Message report #' + reportId + (typeof note === 'string' ? ' ' + note.slice(0,350) : ''),
    });
    return null;
  });
  if (result) return res.status(result.status).json({ error:result.error });
  if(action!=='lift')safetyCount('moderation_first_response','inbox',age<1?'under1':age<12?'1-12':age<20?'12-20':age<24?'20-24':'overdue');
  return res.json({ ok:true, action });
}
