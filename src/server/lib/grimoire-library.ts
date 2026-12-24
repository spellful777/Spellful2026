import { sql, type SQL } from 'drizzle-orm';
import { postAudienceAllows, readableReplies } from './community-post-access.js';

/** Saves come from tables whose text was created with different collations, and JSON is always binary.
 * A database refuses to combine or compare those, so every source is given the same one first. */
export const libraryText = (value: SQL) => sql`(convert(${value} using utf8mb4) collate utf8mb4_unicode_ci)`;
const alike = (source: SQL) => sql`select ${libraryText(sql`src.kind`)} kind,src.id id,src.savedAt savedAt,${libraryText(sql`src.title`)} title,
  ${libraryText(sql`src.destination`)} destination,${libraryText(sql`cast(src.detail as char)`)} detail,src.ownEntry ownEntry,src.favorite favorite from (${source}) src`;

export function librarySources(viewer: string) {
  const entryDetail = sql`json_object('content',content,'notes',notes,'tags',tags,'moonPhase',moon_phase,'resourceSpread',json_unquote(json_extract(metadata,'$.resourceSpread')))`;
  // Unedited mirrors are represented by the original save. Keep independently edited copies.
  const independentEntry = sql`((json_extract(metadata,'$.sourceSpellId') is null and json_extract(metadata,'$.spellSlug') is null
    and json_extract(metadata,'$.sourceReadingId') is null) or updated_at > created_at or is_favorite=true)`;
  const sources = {
    post: sql`select 'post' kind,p.id,p.savedAt,community_posts.title title,null destination,
      json_object('author',coalesce(nullif(u.username,''),u.name),'content',community_posts.body) detail,0 ownEntry,0 favorite
      from (select post_id id,max(created_at) savedAt from (
        select post_id,created_at from community_bookmarks where user_id=${viewer}
        union all select post_id,created_at from grimoire_community_refs where user_id=${viewer}
      ) saves group by post_id) p join community_posts on community_posts.id=p.id join user u on u.id=community_posts.user_id
      where not community_posts.is_hidden and ${postAudienceAllows(viewer)}`,
    reply: sql`select 'reply' kind,r.id,b.created_at savedAt,case when r.spark_media is not null and (r.body = '' or r.body = '<p></p>') then 'Photo reply' else r.body end title,cast(r.post_id as char) destination,
      json_object('author',coalesce(nullif(u.username,''),u.name),'context',community_posts.title) detail,0 ownEntry,0 favorite
      from community_reply_favorites b join community_replies r on r.id=b.reply_id join user u on u.id=r.user_id
      join community_posts on community_posts.id=r.post_id where b.user_id=${viewer} and not community_posts.is_hidden
      and ${postAudienceAllows(viewer)} and r.id in (${readableReplies(viewer)})`,
    spell: sql`select 'spell' kind,s.id,ss.created_at savedAt,s.title,s.slug destination,
      json_object('content',s.subtitle,'intention',s.intention) detail,0 ownEntry,0 favorite
      from spell_saves ss join spells s on s.id=ss.spell_id where ss.user_id=${viewer} and s.status='approved'`,
    lesson: sql`select 'lesson' kind,id,created_at savedAt,lesson_slug title,topic_slug destination,null detail,0 ownEntry,0 favorite
      from academy_bookmarks where user_id=${viewer}`,
    tarot: sql`select 'tarot' kind,id,created_at savedAt,spread_name title,null destination,
      json_object('cards',json_extract(cards,'$'),'intention',intention,'notes',notes) detail,0 ownEntry,0 favorite from tarot_readings where user_id=${viewer}`,
    chart: sql`select 'chart' kind,id,created_at savedAt,partner_name title,null destination,
      json_object('summary',summary,'scores',json_extract(scores,'$'),'notes',notes) detail,0 ownEntry,0 favorite from synastry_partners where user_id=${viewer}`,
    ritual: sql`select 'ritual' kind,id,created_at savedAt,ritual_name title,null destination,
      json_object('steps',json_extract(steps,'$'),'herbs',json_extract(herbs,'$'),'crystals',json_extract(crystals,'$'),
      'affirmations',json_extract(affirmations,'$'),'journalPrompts',json_extract(journal_prompts,'$'),'moonPhase',moon_phase,'intention',intention,'notes',notes) detail,
      0 ownEntry,0 favorite from moon_rituals where user_id=${viewer}`,
    entry: sql`select 'entry' kind,id,created_at savedAt,title,type destination,${entryDetail} detail,
      case when (type='rune' and json_extract(metadata,'$.runes') is not null) or (type='numerology' and json_extract(metadata,'$.mode') is not null)
        or json_unquote(json_extract(metadata,'$.source')) in ('horoscope','solar-return','natal-chart','resource-spread') then 0 else 1 end ownEntry,
      is_favorite favorite from grimoire_entries where user_id=${viewer} and type not in ('dream','dream_vault_config') and ${independentEntry}`,
    dream: sql`select 'dream' kind,id,created_at savedAt,'Dream journal entry' title,null destination,null detail,1 ownEntry,is_favorite favorite
      from grimoire_entries where user_id=${viewer} and type='dream'`,
  };
  return Object.fromEntries(Object.entries(sources).map(([kind, source]) => [kind, alike(source)])) as typeof sources;
}
