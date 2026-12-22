/**
 * POST /api/community/reports
 * Submit a report for a post, reply, or profile.
 * Returns 409 if the same user already reported the same target (pending).
 */
import type { Request, Response } from 'express';
import { receiveOwlReport } from '@/server/lib/owl-report.js';
import { getAuthSession } from '@/server/lib/auth-session.js';

import { reportContribution } from '@/server/lib/peer-safety.js';
const VALID_TYPES = ['post', 'reply', 'profile', 'group_message', 'guestbook'] as const;
const VALID_REASONS = ['threats','child_safety','harassment', 'hate_speech', 'spam', 'scams', 'misinformation', 'inappropriate', 'other'] as const;

export default async function handler(req: Request, res: Response) {
  const session = await getAuthSession(req);
  if (!session?.user?.id) return res.status(401).json({ error: 'Unauthorized' });

  const { targetType, targetId, reason, details } = (req.body ?? {}) as {
    targetType?: string; targetId?: number | string; reason?: string; details?: string;
  };

  if (!targetType || targetId === undefined || !reason) {
    return res.status(400).json({ error: 'targetType, targetId, reason required' });
  }
  if (!VALID_TYPES.includes(targetType as typeof VALID_TYPES[number])) {
    return res.status(400).json({ error: 'Invalid targetType' });
  }
  if (!VALID_REASONS.includes(reason as typeof VALID_REASONS[number])) {
    return res.status(400).json({ error: 'Invalid reason' });
  }

  if (details != null && (typeof details !== 'string' || details.length > 500)) {
    return res.status(400).json({ error: 'Use at most 500 characters in the report.' });
  }
  if (targetType==='profile' && (typeof targetId !== 'string' || !targetId.trim() || targetId.length>36)) return res.status(400).json({error:'Invalid profile.'});
  if(targetType==='group_message'||targetType==='guestbook')
    return reportContribution(res,session.user.id,targetType,Number(targetId),reason,details??'');
  return receiveOwlReport(res,{member:session.user.id,postId:targetType==='post'?Number(targetId):undefined,
    replyId:targetType==='reply'?Number(targetId):undefined,profile:targetType==='profile'?String(targetId):undefined,
    reason,details:details || reason});
}
