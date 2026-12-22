import { sql } from 'drizzle-orm';
import { communityPosts } from '@/server/db/schema.js';
import { postAudienceAllows } from './community-post-access.js';

// Member circles point to a moderated forum discussion. The directory never stores a
// second copy of the text. Hidden, removed, blocked or restricted posts drop out.
export function circleDirectory(viewer?: string) {
  return sql`from spellful_circles c
    left join community_conversation_sources s on s.source_key = concat('circle:', c.slug)
    left join ${communityPosts} on ${communityPosts.id} = s.post_id
    left join community_polls poll on poll.post_id = s.post_id
    where c.membership_type = 'open' and (
      (c.created_by is null and c.slug not like 'member-%' and s.source_key is null)
      or (c.created_by = ${communityPosts.userId} and ${communityPosts.isHidden} = false
        and ${postAudienceAllows()} and ${postAudienceAllows(viewer)})
    )`;
}
