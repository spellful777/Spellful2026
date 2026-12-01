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
  communityReplies,
  communityCategories,
} from '@/server/db/schema.js';
import { eq, and, or, desc } from 'drizzle-orm';
import { getAuthSession } from '@/server/lib/auth-session.js';
import { hasRole } from '@/server/lib/require-role.js';
import { activeModerationAssignment, moderationReportScope } from '@/server/lib/moderation-scope.js';

export default async function handler(req: Request, res: Response) {
  const session = await getAuthSession(req);
  if (!session?.user?.id || !hasRole(session as { user?: Record<string, unknown> }, 'moderator')) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  if (!db) return res.status(503).json({ error: 'Database unavailable' });

  const userId = session.user.id as string;
  const isAdmin = hasRole(session as { user?: Record<string, unknown> }, 'admin');

  const statusFilter = typeof req.query.status === 'string' ? req.query.status : 'pending';
  const requestedLimit = req.query.limit === undefined ? 25 : Number(req.query.limit);
  const offset = req.query.offset === undefined ? 0 : Number(req.query.offset);
  if (!Number.isSafeInteger(requestedLimit) || requestedLimit < 1 ||
      !Number.isSafeInteger(offset) || offset < 0 ||
      !['pending', 'resolved', 'dismissed'].includes(statusFilter)) {
    return res.status(400).json({ error: 'Invalid queue filters.' });
  }
  const limit = Math.min(requestedLimit, 100);

  // For moderators (not admin), restrict to assigned forums
  let assignedForumSlugs: string[] | null = null;
  if (!isAdmin) {
    const assignments = await db
      .select({ forumSlug: communityModeratorAssignments.forumSlug })
      .from(communityModeratorAssignments)
      .where(activeModerationAssignment(userId));
    assignedForumSlugs = assignments.map((a) => a.forumSlug);
    if (assignedForumSlugs.length === 0) {
      return res.json({ reports: [], hasMore: false, assignedForums: [] });
    }
  }

  const conditions = [eq(communityReports.status, statusFilter),
    moderationReportScope(userId, isAdmin)];

  // Join posts → categories to get the category slug for scope filtering
  const rows = await db
    .select({
      id: communityReports.id,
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
    .leftJoin(communityReplies, and(eq(communityReports.targetType, 'reply'),
      eq(communityReports.targetId, communityReplies.id)))
    .leftJoin(communityPosts, or(
      and(eq(communityReports.targetType, 'post'), eq(communityReports.targetId, communityPosts.id)),
      and(eq(communityReports.targetType, 'reply'), eq(communityReplies.postId, communityPosts.id)),
    ))
    .leftJoin(communityCategories, eq(communityPosts.categoryId, communityCategories.id))
    .where(and(...conditions))
    .orderBy(desc(communityReports.createdAt), desc(communityReports.id))
    .limit(limit + 1)
    .offset(offset);

  // Apply scope in SQL before pagination so other forums cannot consume this page.
  const hasMore = rows.length > limit;
  return res.json({
    reports: rows.slice(0, limit),
    hasMore,
    assignedForums: assignedForumSlugs ?? 'all',
  });
}
