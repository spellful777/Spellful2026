import { sql } from 'drizzle-orm';
import { OWL_ID } from '@/lib/owl-identity';
import { user } from '@/server/db/schema.js';

// Display the official badge for Hexley's system account and current admins.
// Badge eligibility is separate from permissions; keep the legacy admin fallback.
export const authorOfficial = sql<number>`(
  ${user.id} = ${OWL_ID}
  or coalesce(${user.platformRole} in ('owner', 'admin'), ${user.isAdmin}, false)
)`.mapWith(value => Number(value) === 1);
