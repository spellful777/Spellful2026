import type { Request, Response } from 'express';
import { and, eq, sql } from 'drizzle-orm';
import { db } from '@/server/db/client.js';
import { user } from '@/server/db/schema.js';
import { authorVisible } from '@/server/lib/community-post-access.js';
import { memberAvatar } from '@/server/lib/member-avatar.js';
import { authorOfficial } from '@/server/lib/official-author.js';
import { profileAvatar } from '@/lib/default-avatars.js';
import { getAuthSession } from '@/server/lib/auth-session.js';
import { SPELLFUL_TEAM_ID } from '@/server/lib/welcome-message.js';
import { freshSuggestionFilter, publicDiscoveryEligible } from '@/server/lib/people-suggestions.js';
import { areas, defaults, interests, isArea, type DiscoverySettings } from '@/lib/people-discovery.js';

const publicTags = sql`case when json_contains(coalesce(${user.profileSections},'[]'),
  '{"id":"interests","enabled":false}') then '[]' else coalesce(${user.interestTags},'[]') end`;
const text = (value: unknown) => typeof value === 'string' ? value.trim() : '';
function topics(value: unknown): string[] {
  let data: unknown = value;
  if (typeof value === 'string') {
    try { data = JSON.parse(value); } catch { return []; }
  }
  if (!Array.isArray(data)) return [];
  const normalized = new Set(data.filter((tag): tag is string => typeof tag === 'string').map(tag => tag.trim().toLowerCase()));
  return interests.filter(t => normalized.has(t.toLowerCase()));
}
interface Row { id:string; username:string|null; name:string|null; image:string; tags:unknown; authorOfficial:number|string|boolean|null;
  following:number; connected:number; recent:number; newcomer:number }
const eligible = (viewer?: string) => and(publicDiscoveryEligible(),
  authorVisible(user.id,viewer),sql`${user.id} <> ${SPELLFUL_TEAM_ID}`);

export default async function handler(req: Request, res: Response) {
  res.setHeader('Cache-Control','private, no-store');
  const viewer = (await getAuthSession(req))?.user.id;
  if (req.query.member === '1' && !viewer) return res.status(401).json({error:'Your session needs to be refreshed.'});
  const tab = text(req.query.tab) || 'suggested';
  const area = text(req.query.area);
  const topic = text(req.query.topic);
  const source = text(req.query.source);
  const resume = text(req.query.resume);
  const q = text(req.query.q).slice(0,70).toLowerCase();
  const handle = q.replace(/^@/,'');
  const requested = Number(req.query.limit) || 20;
  const limit = Math.min(50, Math.max(1, Math.floor(requested)));
  if (!viewer && (tab !== 'suggested' || q || area || topic || source || resume || req.query.after || limit > 3)) return res.status(401).json({error:'Sign in to discover members.'});
  const anchors = text(req.query.after).split(',').filter(Boolean).slice(-50);
  if (!['suggested','interests','area'].includes(tab) || (area && !isArea(area)) || (topic && !interests.includes(topic)))
    return res.status(400).json({error:'Unknown discovery filter.'});
  try {
    let settings: DiscoverySettings = defaults;
    if (viewer) {
      const [rows] = await db.execute(sql`select topics,personalized,listed_area from people_preferences where user_id=${viewer}`);
      const pref = (rows as unknown as {topics:unknown;personalized:number;listed_area:string|null}[])[0];
      if (pref) settings = {topics:topics(pref.topics), personalized:!!pref.personalized, listedArea:isArea(pref.listed_area) ? pref.listed_area : null};
    }
    let relatedTopic: string | undefined;
    if (source) {
      const [profile] = await db.select({tags:publicTags}).from(user)
        .where(and(eq(user.id,source),eligible(viewer))).limit(1);
      relatedTopic = topics(profile?.tags)[0];
    }
    if ((source && !relatedTopic) || (tab === 'area' && !area && !q) || (tab === 'interests' && !topic && !q)) {
      return res.json({people:[],hasMore:false,settings});
    }
    const selectedTopic = relatedTopic || topic;
    const searchTopics = q && !q.startsWith('@') ? interests.filter(t => t.toLowerCase().includes(q)) : [];
    const matches = (tag: string) => sql`json_contains(lower(${publicTags}),${JSON.stringify(tag.toLowerCase())})`;
    const rotation = !q && !topic && !source && tab === 'suggested';
    const conditions = [eligible(viewer)!];
    if (viewer) conditions.push(sql`${user.id} <> ${viewer}`);
    else conditions.push(sql`${user.username} is not null and ${user.username} <> ''`);
    if (source) conditions.push(sql`${user.id} <> ${source}`);
    if (selectedTopic) conditions.push(matches(selectedTopic));
    if (tab === 'area' && area) conditions.push(sql`p.listed_area=${area}`);
    const follows = viewer ? sql`exists(select 1 from user_follows f where f.follower_id=${viewer} and f.following_id=${user.id})` : sql`0`;
    if (q) {
      const topicMatches = searchTopics.length ? sql.join(searchTopics.map(matches), sql` or `) : sql`false`;
      conditions.push(eq(user.searchIndexed,true), sql`(${handle ? sql`locate(${handle},lower(${user.username})) > 0 or locate(${handle},lower(${user.name})) > 0` : sql`false`}
        or ${topicMatches})`);
    } else if (viewer) {
      // A dismissal hides a recommendation; it must not broaden privacy or block rules.
      conditions.push(sql`not exists(select 1 from people_dismissals d where d.viewer_id=${viewer} and d.member_id=${user.id})`);
      // Related accounts remain recommendations; intentional topic/area browsing can include followed members.
      if (source) conditions.push(sql`(not ${follows} or ${user.id}=${resume})`);
    }
    const prefs = settings.personalized ? settings.topics : [];
    const shared = prefs.length ? sql`least(2,${sql.join(prefs.map(t=>sql`coalesce(${matches(t)},0)`),sql` + `)})` : sql`0`;
    const bridge = viewer && settings.personalized ? sql`exists(select 1 from user_follows mine
      join user bridge on bridge.id=mine.following_id join user_follows theirs on theirs.follower_id=bridge.id
      where mine.follower_id=${viewer} and theirs.following_id=${user.id}
      and bridge.is_internal_qa=false and bridge.share_following=true and bridge.discoverable=true and bridge.profile_visibility='public'
      and ${authorVisible(sql`bridge.id`,viewer)})` : sql`0`;
    const priority = q ? sql`case when lower(${user.username})=${handle} then 0
      when locate(${handle},lower(${user.username}))=1 then 1 when locate(${handle},lower(${user.name}))>0 then 2 else 3 end` : sql`0`;
    // Only original posts in open public forums supply activity signals.
    const recent = sql`(select max(s.created_at) from community_posts s join community_categories c on c.id=s.category_id
      where s.user_id=${user.id} and s.is_hidden=false and s.audience='public' and s.original_spark_id is null
      and c.is_active=true and c.members_only=false)`;
    const order = rotation ? sql`case when newcomer_slot=1 then place*5 else place+floor((place-1)/4) end`
      : sql`place`;
    // Retain the previous page as anchors if its final member is followed or hidden.
    const after = anchors.length ? sql`(select coalesce(max(position_no),0) from ordered where id in (
      ${sql.join(anchors.map(id=>sql`${id}`),sql`,`)}))` : sql`0`;
    const [result] = await db.execute(sql`with candidates as (
      select ${user.id} id,${user.username} username,${user.name} name,${memberAvatar} image,${publicTags} tags,${authorOfficial} authorOfficial,
        ${follows} following,${bridge} connected,${shared} shared,${priority} priority,${recent} last_post,
        (${user.createdAt} >= current_timestamp - interval 30 day) newcomer
      from ${user} left join people_preferences p on p.user_id=${user.id} where ${and(...conditions)}
    ), scored as (
      select candidates.*, 2*shared+connected score,
        case when ${rotation} and newcomer and shared=0 and connected=0 then 1 else 0 end newcomer_slot from candidates
      where ${viewer && rotation ? freshSuggestionFilter(resume) : sql`true`}
    ), ranked as (
      select scored.*, row_number() over(partition by newcomer_slot order by priority,score desc,last_post desc,id) place from scored
    ), ordered as (
      select ranked.*, row_number() over(order by (id=${resume}) desc,${order},id) position_no from ranked
    ) select id,username,name,image,tags,authorOfficial,following,connected,newcomer,
      coalesce(last_post >= current_timestamp - interval 30 day,0) recent from ordered
      where position_no>${after} order by position_no limit ${limit+1}`);
    const rows = result as unknown as Row[];
    const people = rows.slice(0, limit).map(r => {
      const tags = topics(r.tags);
      const common = prefs.find(t => tags.includes(t));
      const searchTopic = searchTopics.find(t => tags.includes(t));
      let reason = 'Discoverable on Spellful', detail = 'This member chose a public, discoverable profile.';
      if (tab === 'area' && area && isArea(area)) { reason='Listed in '+areas[area]; detail='This member chose to list their profile in this broad area.'; }
      else if (selectedTopic || (searchTopic && tags.includes(searchTopic))) {reason='Shares about '+(selectedTopic || searchTopic); detail='This topic appears among the member’s public interests.';}
      else if (common) {reason='You both chose '+common;detail=common+' is in your discovery interests and on this member’s public profile.';}
      else if (r.connected) {reason='Followed by someone you follow';detail='Someone you follow has a public following list that includes this member.';}
      else if (r.recent) {reason='Recently shared a public post';detail='This member contributed to a public conversation in the last 30 days.';}
      else if (r.newcomer) {reason='New to Spellful';detail='This member joined in the last 30 days.';}
      return {id:r.id,username:r.username,name:viewer ? r.name || r.username || 'Member' : '@' + r.username,image:profileAvatar(r.image),
        authorOfficial:Number(r.authorOfficial) === 1,following:Number(r.following) === 1,reason,detail};
    });
    const showingExisting = !!viewer && rotation && !resume && people.length > 0 && people.every(p => p.following);
    return res.json({people,settings,relatedTopic,showingExisting,hasMore:!!viewer && rows.length>limit});
  } catch { return res.status(503).json({error:'People discovery is temporarily unavailable. Try again.'}); }
}
