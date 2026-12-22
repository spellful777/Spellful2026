import { sql } from 'drizzle-orm';

/** Filter only an already-authorized, non-dismissed candidate pool. Keep fresh
 * recommendations first, but allow followed members when there are none. */
export function freshSuggestionFilter(resume: string) {
  return sql`(candidates.following = 0 or candidates.id = ${resume}
    or not exists (select 1 from candidates fresh where fresh.following = 0))`;
}
