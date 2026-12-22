import type { Connection, RowDataPacket } from 'mysql2/promise';

// MySQL DDL commits independently. Discover each column again after interrupted upgrades.
export async function ensurePeerSchema(conn: Connection) {
  const key = "CONCAT('spellful.peers.', MD5(DATABASE()))";
  const [locks] = await conn.query<RowDataPacket[]>(`SELECT GET_LOCK(${key},30) AS ok`);
  if (Number(locks[0]?.ok)!==1) throw new Error('Peer migration locked');
  try {
    const [cols] = await conn.query<RowDataPacket[]>(`SELECT TABLE_NAME AS tbl, COLUMN_NAME AS col,
      CHARACTER_MAXIMUM_LENGTH AS len, CHARACTER_SET_NAME AS cs, COLLATION_NAME AS coll
      FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE()
      AND TABLE_NAME IN ('user','community_reports')`);
    const id = cols.find(row=>row.tbl==='user' && row.col==='id');
    if (!id || !/^\w+$/.test(id.cs) || !/^\w+$/.test(id.coll)) throw new Error('Missing member reference');
    const member = `VARCHAR(36) CHARACTER SET ${id.cs} COLLATE ${id.coll}`;
    const fields = cols.filter(row=>row.tbl==='community_reports');
    if (Number(fields.find(row=>row.col==='target_type')?.len)<20)
      await conn.execute('ALTER TABLE community_reports MODIFY target_type VARCHAR(20) NOT NULL');
    for (const [column,definition] of Object.entries({
      owner_id: `${member} NULL, ADD CONSTRAINT peer_owner_fk FOREIGN KEY(owner_id) REFERENCES user(id) ON DELETE SET NULL`,
      first_response_at: 'DATETIME NULL',
      escalated_at: 'DATETIME NULL',
      alert_hours: 'TINYINT UNSIGNED NOT NULL DEFAULT 0',
    })) if (!fields.some(row=>row.col===column))
      await conn.execute(`ALTER TABLE community_reports ADD COLUMN ${column} ${definition}`);
    const [indexes]=await conn.query<RowDataPacket[]>("SHOW INDEX FROM community_reports WHERE Key_name='idx_pending_age'");
    if (!indexes.length) await conn.execute('ALTER TABLE community_reports ADD INDEX idx_pending_age (status, first_response_at, created_at, id)');
    await conn.execute(`CREATE TABLE IF NOT EXISTS peer_hides(
      viewer_id ${member} NOT NULL, member_id ${member} NOT NULL,
      PRIMARY KEY(viewer_id,member_id), FOREIGN KEY(viewer_id) REFERENCES user(id) ON DELETE CASCADE,
      FOREIGN KEY(member_id) REFERENCES user(id) ON DELETE CASCADE) ENGINE=InnoDB`);
    await conn.execute(`CREATE TABLE IF NOT EXISTS peer_rule_acceptance(
      user_id ${member} NOT NULL, version VARCHAR(64) NOT NULL, locale VARCHAR(20) NOT NULL,
      accepted_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(user_id,version),
      FOREIGN KEY(user_id) REFERENCES user(id) ON DELETE CASCADE) ENGINE=InnoDB`);
    if (!cols.some(row=>row.tbl==='user' && row.col==='peer_verified_at'))
      await conn.execute('ALTER TABLE user ADD COLUMN peer_verified_at DATETIME NULL');
    await conn.execute(`CREATE TABLE IF NOT EXISTS peer_enrollment(
      user_id ${member} PRIMARY KEY, expires_at DATETIME NOT NULL, mask TINYINT UNSIGNED NOT NULL DEFAULT 0,
      INDEX idx_peer_expiry(expires_at), FOREIGN KEY(user_id) REFERENCES user(id) ON DELETE CASCADE) ENGINE=InnoDB`);
    for (const table of ['peer_funnel_daily','peer_safety_daily']) {
      await conn.execute(`CREATE TABLE IF NOT EXISTS ${table} (
        day_utc DATE NOT NULL, schema_version TINYINT NOT NULL, event_name VARCHAR(48) NOT NULL,
        surface VARCHAR(16) NOT NULL, bucket VARCHAR(16) NOT NULL, total BIGINT UNSIGNED NOT NULL DEFAULT 0,
        PRIMARY KEY(day_utc,schema_version,event_name,surface,bucket)) ENGINE=InnoDB`);
    }
  } finally { await conn.query(`SELECT RELEASE_LOCK(${key})`); }
}
