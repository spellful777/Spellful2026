import { sql } from 'drizzle-orm';
import { user } from '@/server/db/schema.js';

// Match hasRole's admin threshold and its fallback for pre-role accounts.
export const authorOfficial = sql<number>`coalesce(
  ${user.platformRole} in ('owner', 'admin'), ${user.isAdmin}, false
)`.mapWith(value => Number(value) === 1);
