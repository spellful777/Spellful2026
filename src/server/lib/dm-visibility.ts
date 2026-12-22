import { sql, type SQL } from 'drizzle-orm';

export function mutualFollowers(viewer: string | SQL, other: string | SQL) {
  return sql`EXISTS (SELECT 1 FROM user_follows outbound
    JOIN user_follows inbound ON inbound.following_id = outbound.follower_id
      AND inbound.follower_id = outbound.following_id
    WHERE outbound.follower_id = ${viewer} AND outbound.following_id = ${other})`;
}

/** SQL equivalent of contactPolicy(inboxPermission(...)) !== 'deny'. Apply it
 * before pagination, including for pending requests and delayed notifications. */
export function pendingRequestAllowed(viewer: string | SQL, sender: SQL) {
  const member = sql`COALESCE(target.message_permission, 'coven')`;
  const pref = sql`COALESCE(setting.who_can_message, 'everyone')`;
  return sql`EXISTS (
    SELECT 1 FROM user target
    LEFT JOIN messaging_privacy_settings setting ON setting.user_id = target.id
    WHERE target.id = ${viewer}
      AND target.deletion_requested_at IS NULL AND (
        (${member} IN ('open','everyone','requests','coven')
          AND ${pref} IN ('everyone','requests','connections')
          AND ((${member} <> 'coven' AND ${pref} <> 'connections') OR EXISTS (
            SELECT 1 FROM coven_connections pair WHERE pair.status = 'accepted'
              AND ((pair.requester_id = ${viewer} AND pair.receiver_id = ${sender})
                OR (pair.receiver_id = ${viewer} AND pair.requester_id = ${sender})))))
        OR (${member} IN ('open','mutuals') AND ${pref} IN ('everyone','mutuals')
          AND (${member} = 'mutuals' OR ${pref} = 'mutuals')
          AND ${mutualFollowers(viewer, sender)})
      )
  )`;
}
