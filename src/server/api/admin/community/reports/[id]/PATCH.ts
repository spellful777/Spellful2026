/**
 * PATCH /api/admin/community/reports/:id
 * Resolve or dismiss an assigned-forum report. Admins may handle all reports.
 */
import type { Request, Response } from 'express';
import { db } from '@/server/db/client.js';
import { communityReports, communityModActions } from '@/server/db/schema.js';
import { and, eq } from 'drizzle-orm';
import { getAuthSession } from '@/server/lib/auth-session.js';
import { hasRole } from '@/server/lib/require-role.js';
import { moderationReportScope } from '@/server/lib/moderation-scope.js';

export default async function handler(req: Request<{ id: string }>, res: Response) {
  const session = await getAuthSession(req);
  if (!session?.user?.id || !hasRole(session as { user?: Record<string, unknown> }, 'moderator')) {
    return res.status(403).json({ error: 'Admin only' });
  }

  const reportId = Number(req.params.id);
  if (!Number.isSafeInteger(reportId) || reportId < 1) return res.status(400).json({ error: 'Invalid id' });

  const { status, reason } = req.body as { status?: string; reason?: string };
  if (!status || !['resolved', 'dismissed'].includes(status)) {
    return res.status(400).json({ error: 'status must be resolved or dismissed' });
  }

  const changed = await db.transaction(async tx => {
    const [report] = await tx.select({ id: communityReports.id }).from(communityReports)
      .where(and(eq(communityReports.id, reportId), moderationReportScope(session.user.id,
        hasRole(session as { user?: Record<string, unknown> }, 'admin')))).for('update');
    if (!report) return false;
    await tx.update(communityReports).set({ status, resolvedBy: session.user.id, resolvedAt: new Date() })
      .where(eq(communityReports.id, reportId));
    await tx.insert(communityModActions).values({ modId: session.user.id, targetType: 'report',
      targetId: String(reportId), action: status, reason: reason ?? null });
    return true;
  });
  if (!changed) return res.status(404).json({ error: 'Report not found.' });
  res.json({ ok: true });
}
