/**
 * GET /api/admin/moderator/queue
 * Returns community reports scoped to the forums the calling user is assigned to moderate.
 * Admins and owners see all reports.
 * Requires: moderator+ role.
 * Query: ?status=pending&limit=25&offset=0
 */
import type { Request, Response } from 'express';
import { db } from '@/server/db/client.js';
import {
  communityReports,
  communityModeratorAssignments,
  communityPosts,
  communityCategories,
} from '@/server/db/schema.js';
import {activeScope,priority,elapsedHours,queuePage} from '@/server/lib/peer-triage.js';
import { eq, and, asc, sql, or,gt,isNull } from 'drizzle-orm';
import { getAuthSession } from '@/server/lib/auth-session.js';
import { hasRole } from '@/server/lib/require-role.js';

export default async function handler(req: Request, res: Response) {
  const session = await getAuthSession(req);
  if (!session?.user?.id || !hasRole(session as { user?: Record<string, unknown> }, 'moderator')) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  if (!db) return res.status(503).json({ error: 'Database unavailable' });

  const userId = session.user.id as string;
  const isAdmin = hasRole(session as { user?: Record<string, unknown> }, 'admin');

  const statusFilter = typeof req.query.status === 'string' ? req.query.status : 'pending';
  const {limit,offset}=queuePage(req.query);
  res.set('Cache-Control','private, no-store');
  // For moderators (not admin), restrict to assigned forums
  let assignedForumSlugs: string[] | null = null;
  if (!isAdmin) {
    const assignments = await db
      .select({ forumSlug: communityModeratorAssignments.forumSlug })
      .from(communityModeratorAssignments)
      .where(and(eq(communityModeratorAssignments.userId, userId),or(isNull(communityModeratorAssignments.expiresAt),gt(communityModeratorAssignments.expiresAt,new Date()))));
    assignedForumSlugs = assignments.map((a) => a.forumSlug);
    if (assignedForumSlugs.length === 0) {
      return res.json({ reports: [], hasMore: false, assignedForums: [] });
    }
  }

  const conditions = [activeScope(userId,isAdmin)];
  if (['pending', 'resolved', 'dismissed'].includes(statusFilter)) {
    conditions.push(eq(communityReports.status, statusFilter));
  }

  // Join posts → categories to get the category slug for scope filtering
  const rows = await db
    .select({
      id: communityReports.id, ownerId:communityReports.ownerId,firstResponseAt:communityReports.firstResponseAt,elapsedHours,priority,alertHours:communityReports.alertHours,
      targetType: communityReports.targetType,
      targetId: communityReports.targetId,
      targetStringId: communityReports.targetStringId,
      reason: communityReports.reason,
      status: communityReports.status,
      createdAt: communityReports.createdAt,
      details: communityReports.details,
      categorySlug: communityCategories.slug,
    })
    .from(communityReports)
    .leftJoin(communityPosts, and(
      or(and(eq(communityReports.targetType,'post'),eq(communityReports.targetId,communityPosts.id)),
        and(eq(communityReports.targetType,'reply'),sql`${communityPosts.id}=(select post_id from community_replies where id=${communityReports.targetId})`)),
    ))
    .leftJoin(communityCategories, eq(communityPosts.categoryId, communityCategories.id))
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(priority,asc(communityReports.createdAt),asc(communityReports.id))
    .limit(limit + 1)
    .offset(offset);

  return res.json({reports:rows.slice(0,limit),hasMore:rows.length>limit,assignedForums:assignedForumSlugs??'all'});
}
