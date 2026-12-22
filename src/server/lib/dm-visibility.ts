import { sql, type SQL } from 'drizzle-orm';

/** Apply stricter recipient settings to pre-existing requests, including summaries. */
export function pendingRequestAllowed(viewer: string, sender: SQL) {
  return sql`EXISTS (
    SELECT 1 FROM user target
    LEFT JOIN messaging_privacy_settings setting ON setting.user_id = target.id
    WHERE target.id = ${viewer}
      AND target.deletion_requested_at IS NULL
      AND COALESCE(target.message_permission, 'coven') IN ('open','everyone','requests','coven')
      AND COALESCE(setting.who_can_message, 'everyone') IN ('everyone','requests','connections')
      AND ((COALESCE(target.message_permission, 'coven') <> 'coven'
        AND COALESCE(setting.who_can_message, 'everyone') <> 'connections') OR EXISTS (
          SELECT 1 FROM coven_connections pair WHERE pair.status = 'accepted'
            AND ((pair.requester_id = ${viewer} AND pair.receiver_id = ${sender})
              OR (pair.receiver_id = ${viewer} AND pair.requester_id = ${sender}))))
  )`;
}
