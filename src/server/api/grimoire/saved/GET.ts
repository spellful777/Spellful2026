import type { Request, Response } from 'express';
import { sql } from 'drizzle-orm';
import { db } from '@/server/db/client.js';
import { getAuthSession } from '@/server/lib/auth-session.js';
import { postAudienceAllows, readableReplies } from '@/server/lib/community-post-access.js';

const pageSize = 24;

export default async function handler(req: Request, res: Response) {
  res.setHeader('Cache-Control', 'private, no-store');
  const viewer = (await getAuthSession(req))?.user?.id;
  if (!viewer) return res.sendStatus(401);
  const page = Number(req.query.page ?? 1);
  if (!Number.isSafeInteger(page) || page < 1 || page > 100000) return res.sendStatus(400);

  // Read the original saves. Changing access, editing a reading, or removing a bookmark
  // takes effect here without synchronizing a second copy of a member's collection.
  const queries = {
    posts: sql`select 'post' kind, community_posts.id id, max(b.created_at) savedAt,
      community_posts.title title, null destination, null detail
      from (select post_id, created_at from community_bookmarks where user_id=${viewer}
        union all select post_id, created_at from grimoire_community_refs where user_id=${viewer}) b
      join community_posts on community_posts.id=b.post_id
      where not community_posts.is_hidden and ${postAudienceAllows(viewer)} group by community_posts.id,community_posts.title
      union all select 'reply', r.id, b.created_at, r.body, cast(r.post_id as char), null
      from community_reply_favorites b join community_replies r on r.id=b.reply_id
      join community_posts on community_posts.id=r.post_id
      where b.user_id=${viewer} and not community_posts.is_hidden and ${postAudienceAllows(viewer)}
        and r.id in (${readableReplies(viewer)})`,
    spells: sql`select 'spell' kind,s.id id,ss.created_at savedAt,s.title title,s.slug destination,null detail
      from spell_saves ss join spells s on s.id=ss.spell_id where ss.user_id=${viewer} and s.status='approved'`,
    lessons: sql`select 'lesson' kind,id,created_at savedAt,lesson_slug title,topic_slug destination,null detail
      from academy_bookmarks where user_id=${viewer}`,
    readings: sql`select 'tarot' kind,id,created_at savedAt,spread_name title,null destination,
      json_object('cards',cards,'intention',intention,'notes',notes) detail from tarot_readings where user_id=${viewer}
      union all select 'chart',id,created_at,partner_name,null,json_object('summary',summary,'scores',scores,'notes',notes)
      from synastry_partners where user_id=${viewer}
      union all select 'ritual',id,created_at,ritual_name,null,json_object('steps',steps,'herbs',herbs,'crystals',crystals,
        'affirmations',affirmations,'journalPrompts',journal_prompts,'moonPhase',moon_phase,'intention',intention,'notes',notes)
      from moon_rituals where user_id=${viewer}`,
    entries: sql`select 'entry' kind,id,created_at savedAt,title,type destination,json_object('content',content,'notes',notes) detail
      from grimoire_entries where user_id=${viewer} and type not in ('dream','dream_vault_config')
        and ((json_extract(metadata,'$.sourceSpellId') is null and json_extract(metadata,'$.spellSlug') is null) or updated_at > created_at)
        and (json_extract(metadata,'$.sourceReadingId') is null or updated_at > created_at)`,
    dreams: sql`select 'dream' kind,id,created_at savedAt,'Dream journal entry' title,null destination,null detail
      from grimoire_entries where user_id=${viewer} and type='dream'`,
  };
  type Filter = keyof typeof queries;
  const filter = String(req.query.filter ?? 'all');
  if (filter !== 'all' && !Object.hasOwn(queries, filter)) return res.sendStatus(400);
  const sources = filter === 'all' ? Object.values(queries) : [queries[filter as Filter]];
  const [rows] = await db.execute(sql`select * from (${sql.join(sources, sql` union all `)}) saved
    order by savedAt desc, kind, id desc limit ${pageSize + 1} offset ${(page - 1) * pageSize}`) as unknown as
    [Array<{kind:string; id:number; savedAt:Date; title:string; destination:string|null; detail:unknown}>, unknown];
  res.json({items:rows.slice(0,pageSize).map(item => ({...item,
    detail: typeof item.detail === 'string' ? JSON.parse(item.detail) : item.detail})), hasMore:rows.length > pageSize});
}
