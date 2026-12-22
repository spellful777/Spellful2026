import { and, eq, ne, sql } from 'drizzle-orm';
import { user } from '@/server/db/schema.js';
import { authorVisible } from './community-post-access.js';
import { publicDiscoveryEligible } from './people-suggestions.js';
import { SPELLFUL_TEAM_ID } from './welcome-message.js';

export function memberQuery(input: unknown) {
  const query = typeof input === 'string' ? input.trim().slice(0, 70).toLowerCase() : '';
  const handle = query.replace(/^@/, '');
  const username = sql`locate(${handle}, lower(${user.username}))`;
  const name = sql`locate(${handle}, lower(${user.name}))`;
  return {
    query, handle,
    matches: handle ? sql`(${username} > 0 or ${name} > 0)` : sql`false`,
    priority: query ? sql`case when lower(${user.username})=${handle} then 0
      when ${username}=1 then 1 when ${name}>0 then 2 else 3 end` : sql`0`,
  };
}

// Exact handles, partial names and topic searches share one visibility boundary.
// A message picker additionally checks contact policy before ranking and limiting.
export function discoverableTo(viewer?: string, searching = false) {
  return and(
    publicDiscoveryEligible(),
    authorVisible(user.id, viewer),
    ne(user.id, SPELLFUL_TEAM_ID),
    searching ? eq(user.searchIndexed, true) : undefined,
  )!;
}

export const publicTags = sql`case when json_contains(coalesce(${user.profileSections},'[]'),
  '{"id":"interests","enabled":false}') then '[]' else coalesce(${user.interestTags},'[]') end`;
