import { threadAccess } from '@/server/lib/dm-access.js';
/**
 * PUT /api/conversations/:id/wallpaper
 * Upserts the shared wallpaper preference for this conversation.
 * Both participants see the same wallpaper — only Coven friends may set it.
 * Body: { themeId?, customImageUrl?, dimAmount?, blurAmount? }
 */
import type { Request, Response } from 'express';
import { getAuthSession } from '@/server/lib/auth-session.js';
import { db } from '@/server/db/client.js';
import { sql } from 'drizzle-orm';

const ALLOWED_THEMES = ['default', 'celestial', 'moonlit', 'botanical', 'amethyst', 'minimalist', 'starfield'];

export default async function handler(req: Request<{ id: string }>, res: Response) {
  const session = await getAuthSession(req);
  if (!session?.user?.id) return res.status(401).json({ error: 'Unauthorized' });
  const myId = session.user.id;

  const convId = Number(req.params.id);
  if (!Number.isSafeInteger(convId) || convId <= 0) return res.status(400).json({ error: 'Invalid id' });

  const ctx = await threadAccess(myId, convId, 'owner');
  if ('error' in ctx) return res.status(ctx.status).json({ error: ctx.error });
  res.set('Cache-Control', 'private, no-store');
  if (ctx.pending || ctx.sendPolicy === 'deny') return res.status(403).json({ error: 'Unavailable' });
  if (!ctx.connected) {
    return res.status(403).json({ error: 'Wallpaper customization is only available between Coven friends.' });
  }

  const body = req.body as {
    themeId?: string;
    customImageUrl?: string | null;
    dimAmount?: number;
    blurAmount?: number;
  };

  const themeId = body.themeId ?? 'default';
  if (!ALLOWED_THEMES.includes(themeId) && themeId !== 'custom') {
    return res.status(400).json({ error: `themeId must be one of: ${ALLOWED_THEMES.join(', ')}, custom` });
  }

  const customImageUrl = body.customImageUrl ?? null;
  const dimAmount = Math.min(100, Math.max(0, Math.round(body.dimAmount ?? 40)));
  const blurAmount = Math.min(20, Math.max(0, Math.round(body.blurAmount ?? 0)));

  // Upsert shared row keyed by conversation_id only
  await db.execute(sql`
    INSERT INTO messenger_wallpapers (conversation_id, theme_id, custom_image_url, dim_amount, blur_amount)
    VALUES (${convId}, ${themeId}, ${customImageUrl}, ${dimAmount}, ${blurAmount})
    ON DUPLICATE KEY UPDATE
      theme_id = VALUES(theme_id),
      custom_image_url = VALUES(custom_image_url),
      dim_amount = VALUES(dim_amount),
      blur_amount = VALUES(blur_amount),
      updated_at = NOW()
  `);

  res.json({ ok: true, themeId, customImageUrl, dimAmount, blurAmount });
}
