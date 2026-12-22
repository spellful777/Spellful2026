import { and, eq, isNotNull, ne, sql } from 'drizzle-orm';
import { user } from '@/server/db/schema.js';
import { QA_EMAIL_PATTERN, QA_NAME_PATTERN, QA_USERNAME_PATTERN } from './qa-privacy.js';

/** The identity check is a safety net for fixtures created before the startup
 * backfill or imported afterwards. No client-visible flag or email is returned. */
export function notInternalQa() {
  return and(eq(user.isInternalQa, false), sql`not (
    coalesce(${user.isAdmin}, false) = false
    and coalesce(${user.platformRole}, 'member') = 'member'
    and coalesce(${user.accountType}, 'community_member') = 'community_member'
    and (lower(trim(coalesce(${user.email}, ''))) regexp ${QA_EMAIL_PATTERN} or (
      lower(trim(coalesce(${user.name}, ''))) regexp ${QA_NAME_PATTERN}
      and (${user.username} is null or ${user.username} = '' or lower(${user.username}) regexp ${QA_USERNAME_PATTERN})
    ))
  )`)!;
}

/** All discovery surfaces must opt members in, and must never recommend
 * internal testing identities even if an old preference is accidentally stale. */
export function publicDiscoveryEligible() {
  return and(notInternalQa(), eq(user.profileVisibility, 'public'), eq(user.discoverable, true))!;
}

/** Coven invitations additionally require a chosen username and permission. */
export function covenSuggestionEligible() {
  return and(publicDiscoveryEligible(), isNotNull(user.username), ne(user.username, ''),
    sql`coalesce(${user.invitePermission}, 'everyone') <> 'nobody'`)!;
}

/** Filter only an already-authorized, non-dismissed candidate pool. Keep fresh
 * recommendations first, but allow followed members when there are none. */
export function freshSuggestionFilter(resume: string) {
  return sql`(candidates.following = 0 or candidates.id = ${resume}
    or not exists (select 1 from candidates fresh where fresh.following = 0))`;
}
