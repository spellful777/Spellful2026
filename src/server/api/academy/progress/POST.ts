import type { Request, Response } from 'express';
import { sql } from 'drizzle-orm';
import { db } from '../../../db/client.js';
import { academyLessonProgress } from '../../../db/schema.js';
import { getAuthSession } from '../../../lib/auth-session.js';
import { getLesson } from '../../../../lib/academy-data.js';

export default async function handler(req: Request, res: Response) {
  const session = await getAuthSession(req);
  if (!session) return res.status(401).json({ error: 'Unauthorized' });
  const { topicSlug, lessonSlug, completed, quizScore } = req.body ?? {};
  if (!getLesson(topicSlug, lessonSlug) || (completed !== undefined && typeof completed !== 'boolean') ||
      (quizScore != null && (!Number.isInteger(quizScore) || quizScore < 0 || quizScore > 100))) {
    return res.status(400).json({ error: 'Invalid lesson progress' });
  }
  try {
    // A delayed view must never undo a completed quiz.
    await db.insert(academyLessonProgress).values({ userId: session.user.id, topicSlug, lessonSlug,
      completed: completed === true, quizScore: completed ? quizScore ?? null : null, completedAt: completed ? new Date() : null,
    }).onDuplicateKeyUpdate({ set: {
      lastViewedAt: sql`CURRENT_TIMESTAMP`,
      ...(completed ? { completed: true, completedAt: sql`COALESCE(${academyLessonProgress.completedAt}, CURRENT_TIMESTAMP)`, ...(quizScore != null && {quizScore}) } : {}),
    } });
    res.json({ ok: true });
  } catch { res.status(500).json({ error: 'Failed to save progress' }); }
}
