import { seedEmptyLibraries } from './library-seed.js';
import { ensurePeerSchema } from './peer-migration.js';
import { ensureInboxSchema } from './inbox-migration.js';
import { ensureConversationStateKey } from './conversation-state.js';
import { initializeCommunityHelp } from './community-help.mjs';
import { OWL_ID, OWL_NAME, OWL_HANDLE, OWL_AVATAR, OWL_BIO } from '@/lib/owl-identity';
import { SPELLFUL_TEAM_ID, SPELLFUL_TEAM_NAME } from '@/lib/team-identity';
/**
 * Startup migration — adds any missing user-table columns.
 *
 * Runs automatically when the server starts. Each ALTER is guarded by a
 * SHOW COLUMNS check so it is safe to re-run on every boot.
 *
 * This handles the case where a project restore rolls back schema.ts changes
 * without touching the live database, leaving the two out of sync.
 */
import mysql from 'mysql2/promise';
import categories from './community-categories.json';
import { getDatabaseCredentials } from './config.js';
import { QA_EMAIL_PATTERN, QA_NAME_PATTERN, QA_USERNAME_PATTERN } from '../lib/qa-privacy.js';

interface ColumnRow {
  Field: string;
  Collation: string | null;
}

export async function runStartupMigration(): Promise<boolean> {
  let inboxReady = false;
  const cfg = getDatabaseCredentials();
  let conn: mysql.Connection | null = null;
  let step = 'connect';

  try {
    conn = await mysql.createConnection({
      host: cfg.host,
      user: cfg.user,
      password: cfg.password,
      database: cfg.database,
      port: cfg.port,
      ssl: { rejectUnauthorized: false },
    });

    try {
      await conn.execute(`CREATE TABLE IF NOT EXISTS academy_daily_counts (
        day DATE NOT NULL, metric VARCHAR(40) NOT NULL, total INT UNSIGNED NOT NULL DEFAULT 0,
        PRIMARY KEY (day, metric)
      )`);
    } catch { console.error('Academy aggregate counters could not be initialized'); }

    // ── user table ────────────────────────────────────────────────────────────
    step = 'read-user-schema';
    const [cols] = await (conn.execute('SHOW FULL COLUMNS FROM user') as unknown as Promise<[ColumnRow[], unknown]>);
    const existing = new Set(cols.map((c) => c.Field));
    // MySQL requires matching collations on both sides of a text foreign key.
    // Only new tables inherit this definition. Never convert existing user IDs.
    const idCollation = cols.find(col => col.Field === 'id')?.Collation;
    if (!idCollation || !/^[a-zA-Z0-9]+_[a-zA-Z0-9_]+$/.test(idCollation)) {
      throw new Error('Missing account ID collation');
    }
    const accountIdType = `VARCHAR(36) CHARACTER SET ${idCollation.split('_')[0]} COLLATE ${idCollation}`;
    // Rename the existing official account before later schema work can fail.
    // Its stable ID preserves all previous posts, replies and conversations.
    step = 'update-team-identity';
    await conn.execute('UPDATE user SET name = ? WHERE id = ? AND NOT (name <=> ?)',
      [SPELLFUL_TEAM_NAME, SPELLFUL_TEAM_ID, SPELLFUL_TEAM_NAME]);
    step = 'apply-schema';

    const userAlters: Array<{ col: string; sql: string }> = [
      { col: 'comment_gifs_enabled', sql: 'ALTER TABLE user ADD COLUMN comment_gifs_enabled BOOLEAN NULL' },
      { col: 'share_likes_with_coven', sql: 'ALTER TABLE user ADD COLUMN share_likes_with_coven BOOLEAN NOT NULL DEFAULT FALSE' },
      { col: 'featured_about', sql: 'ALTER TABLE user ADD COLUMN featured_about JSON NULL' },
      { col: 'is_admin',            sql: 'ALTER TABLE user ADD COLUMN is_admin BOOLEAN DEFAULT FALSE' },
      { col: 'phone_number',        sql: 'ALTER TABLE user ADD COLUMN phone_number VARCHAR(30)' },
      { col: 'two_factor_enabled',  sql: 'ALTER TABLE user ADD COLUMN two_factor_enabled BOOLEAN DEFAULT FALSE' },
      { col: 'birth_date',          sql: 'ALTER TABLE user ADD COLUMN birth_date VARCHAR(20)' },
      { col: 'birth_time',          sql: 'ALTER TABLE user ADD COLUMN birth_time VARCHAR(10)' },
      { col: 'birth_location',      sql: 'ALTER TABLE user ADD COLUMN birth_location VARCHAR(255)' },
      { col: 'sun_sign',            sql: 'ALTER TABLE user ADD COLUMN sun_sign VARCHAR(50)' },
      { col: 'moon_sign',           sql: 'ALTER TABLE user ADD COLUMN moon_sign VARCHAR(50)' },
      { col: 'rising_sign',         sql: 'ALTER TABLE user ADD COLUMN rising_sign VARCHAR(50)' },
      { col: 'backup_email',        sql: 'ALTER TABLE user ADD COLUMN backup_email VARCHAR(255)' },
      { col: 'referral_source',     sql: 'ALTER TABLE user ADD COLUMN referral_source VARCHAR(100)' },
      { col: 'username',            sql: 'ALTER TABLE user ADD COLUMN username VARCHAR(50) UNIQUE' },
      { col: 'bio',                 sql: "ALTER TABLE user ADD COLUMN bio VARCHAR(160) DEFAULT ''" },
      { col: 'location',            sql: "ALTER TABLE user ADD COLUMN location VARCHAR(100) DEFAULT ''" },
      { col: 'witch_path',          sql: "ALTER TABLE user ADD COLUMN witch_path VARCHAR(100) DEFAULT ''" },
      { col: 'profile_visibility',  sql: "ALTER TABLE user ADD COLUMN profile_visibility VARCHAR(20) DEFAULT 'private'" },
      { col: 'avatar_style',        sql: "ALTER TABLE user ADD COLUMN avatar_style VARCHAR(50) DEFAULT 'mystic-purple'" },
      { col: 'member_tour_pending', sql: 'ALTER TABLE user ADD COLUMN member_tour_pending BOOLEAN NOT NULL DEFAULT FALSE' },
      { col: 'spellbot_signup_pending', sql: 'ALTER TABLE user ADD COLUMN spellbot_signup_pending BOOLEAN NOT NULL DEFAULT FALSE' },
      { col: 'welcome_sent',        sql: 'ALTER TABLE user ADD COLUMN welcome_sent BOOLEAN DEFAULT FALSE' },
      { col: 'cover_image',         sql: 'ALTER TABLE user ADD COLUMN cover_image TEXT NULL DEFAULT NULL' },
      { col: 'cover_preset',        sql: "ALTER TABLE user ADD COLUMN cover_preset VARCHAR(50) NOT NULL DEFAULT ''" },
      { col: 'accent_color',        sql: "ALTER TABLE user ADD COLUMN accent_color VARCHAR(30) NOT NULL DEFAULT ''" },
      { col: 'pronouns',            sql: "ALTER TABLE user ADD COLUMN pronouns VARCHAR(60) NOT NULL DEFAULT ''" },
      { col: 'interest_tags',       sql: 'ALTER TABLE user ADD COLUMN interest_tags JSON NULL DEFAULT NULL' },
      { col: 'social_links',        sql: 'ALTER TABLE user ADD COLUMN social_links JSON NULL DEFAULT NULL' },
      { col: 'share_following',           sql: 'ALTER TABLE user ADD COLUMN share_following BOOLEAN NOT NULL DEFAULT FALSE' },
      { col: 'hide_online_status',        sql: 'ALTER TABLE user ADD COLUMN hide_online_status BOOLEAN DEFAULT FALSE' },
      { col: 'message_permission',         sql: "ALTER TABLE user ADD COLUMN message_permission VARCHAR(20) NOT NULL DEFAULT 'coven'" },
      { col: 'invite_permission',          sql: "ALTER TABLE user ADD COLUMN invite_permission VARCHAR(20) NOT NULL DEFAULT 'everyone'" },
      { col: 'notification_preferences',   sql: 'ALTER TABLE user ADD COLUMN notification_preferences JSON NULL DEFAULT NULL' },
      // Profile 3.0
      { col: 'avatar_preset',               sql: "ALTER TABLE user ADD COLUMN avatar_preset VARCHAR(60) NOT NULL DEFAULT ''" },
      { col: 'username_normalized',        sql: 'ALTER TABLE user ADD COLUMN username_normalized VARCHAR(50) NULL' },
      { col: 'username_changed_at',        sql: 'ALTER TABLE user ADD COLUMN username_changed_at TIMESTAMP NULL DEFAULT NULL' },
      { col: 'profile_theme',              sql: "ALTER TABLE user ADD COLUMN profile_theme VARCHAR(50) NOT NULL DEFAULT ''" },
      { col: 'avatar_frame',               sql: "ALTER TABLE user ADD COLUMN avatar_frame VARCHAR(50) NOT NULL DEFAULT ''" },
      { col: 'practice_labels',            sql: 'ALTER TABLE user ADD COLUMN practice_labels JSON NULL DEFAULT NULL' },
      { col: 'profile_status',             sql: "ALTER TABLE user ADD COLUMN profile_status VARCHAR(100) NOT NULL DEFAULT ''" },
      { col: 'profile_sections',           sql: 'ALTER TABLE user ADD COLUMN profile_sections JSON NULL DEFAULT NULL' },
      // Profile 4.0
      { col: 'profile_layout',              sql: "ALTER TABLE user ADD COLUMN profile_layout VARCHAR(20) NOT NULL DEFAULT 'classic'" },
      // Profile 5.0 — field-level visibility
      { col: 'bio_visibility',              sql: "ALTER TABLE user ADD COLUMN bio_visibility VARCHAR(20) NOT NULL DEFAULT 'public'" },
      { col: 'location_visibility',         sql: "ALTER TABLE user ADD COLUMN location_visibility VARCHAR(20) NOT NULL DEFAULT 'public'" },
      { col: 'zodiac_visibility',           sql: "ALTER TABLE user ADD COLUMN zodiac_visibility VARCHAR(20) NOT NULL DEFAULT 'public'" },
      { col: 'social_links_visibility',     sql: "ALTER TABLE user ADD COLUMN social_links_visibility VARCHAR(20) NOT NULL DEFAULT 'public'" },
      // Social links — public opt-in
      { col: 'instagram_handle',            sql: "ALTER TABLE user ADD COLUMN instagram_handle VARCHAR(100) NOT NULL DEFAULT ''" },
      { col: 'show_instagram_public',       sql: 'ALTER TABLE user ADD COLUMN show_instagram_public BOOLEAN NOT NULL DEFAULT FALSE' },
      { col: 'is_internal_qa', sql: 'ALTER TABLE user ADD COLUMN is_internal_qa BOOLEAN NOT NULL DEFAULT FALSE' },
      // Privacy Sanctuary columns (preflight Phase 1)
      { col: 'discoverable',          sql: 'ALTER TABLE user ADD COLUMN discoverable BOOLEAN NOT NULL DEFAULT TRUE' },
      { col: 'search_indexed',        sql: 'ALTER TABLE user ADD COLUMN search_indexed BOOLEAN NOT NULL DEFAULT TRUE' },
      { col: 'guestbook_enabled',     sql: 'ALTER TABLE user ADD COLUMN guestbook_enabled BOOLEAN NOT NULL DEFAULT TRUE' },
      { col: 'mentions_allowed',      sql: 'ALTER TABLE user ADD COLUMN mentions_allowed BOOLEAN NOT NULL DEFAULT TRUE' },
      { col: 'notif_preview_private', sql: 'ALTER TABLE user ADD COLUMN notif_preview_private BOOLEAN NOT NULL DEFAULT FALSE' },
      { col: 'birthday_visibility',   sql: "ALTER TABLE user ADD COLUMN birthday_visibility VARCHAR(20) NOT NULL DEFAULT 'coven'" },
    ];

    for (const { col, sql } of userAlters) {
      if (existing.has(col)) continue;
      try {
        await conn.execute(sql);
        console.log(JSON.stringify({ event: 'startup.migration.column.added', col }));
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        // Duplicate column is harmless — another instance beat us to it
        if (!msg.includes('Duplicate column')) {
          console.error(JSON.stringify({ event: 'startup.migration.column.error', col, msg: msg.slice(0, 120) }));
        }
      }
    }

    // ── two_factor table ──────────────────────────────────────────────────────
    try {
      await conn.execute(`CREATE TABLE IF NOT EXISTS two_factor (
        id VARCHAR(36) PRIMARY KEY,
        secret VARCHAR(255) NOT NULL,
        backup_codes TEXT NOT NULL,
        user_id VARCHAR(36) NOT NULL,
        verified BOOLEAN DEFAULT FALSE,
        failed_verification_count INT DEFAULT 0,
        locked_until TIMESTAMP NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES user(id) ON DELETE CASCADE
      )`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error(JSON.stringify({ event: 'startup.migration.two_factor.error', msg: msg.slice(0, 120) }));
    }

    // ── messages: system_message column ─────────────────────────────────────
    try {
      const [msgCols] = await (conn.execute('SHOW COLUMNS FROM messages') as unknown as Promise<[ColumnRow[], unknown]>);
      const msgColSet = new Set((msgCols as ColumnRow[]).map((c) => c.Field));
      if (!msgColSet.has('system_message')) {
        await conn.execute('ALTER TABLE messages ADD COLUMN system_message TEXT');
        console.log(JSON.stringify({ event: 'startup.migration.column.added', col: 'system_message' }));
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (!msg.includes('Duplicate column')) {
        console.error(JSON.stringify({ event: 'startup.migration.messages.error', msg: msg.slice(0, 120) }));
      }
    }

    // Device alerts are opt-in and expire with the authenticated session.
    try {
      await conn.execute(`CREATE TABLE IF NOT EXISTS spellful_apple_devices (
        session_id VARCHAR(36) PRIMARY KEY,
        token VARCHAR(256) CHARACTER SET ascii COLLATE ascii_bin NOT NULL UNIQUE,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        FOREIGN KEY (session_id) REFERENCES session(id) ON DELETE CASCADE
      )`);
    } catch { console.error('Apple device registration unavailable'); }

    // ── push_subscriptions table ──────────────────────────────────────────────
    try {
      await conn.execute(`
        CREATE TABLE IF NOT EXISTS push_subscriptions (
          id INT AUTO_INCREMENT PRIMARY KEY,
          user_id ${accountIdType} NOT NULL,
          endpoint TEXT NOT NULL,
          p256dh TEXT NOT NULL,
          auth VARCHAR(255) NOT NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          INDEX idx_push_user (user_id),
          FOREIGN KEY (user_id) REFERENCES user(id) ON DELETE CASCADE
        )`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error(JSON.stringify({ event: 'startup.migration.push_subscriptions.error', msg: msg.slice(0, 120) }));
    }


    // ── dashboard_preferences table ───────────────────────────────────────────
    try {
      await conn.execute(`
        CREATE TABLE IF NOT EXISTS dashboard_preferences (
          user_id VARCHAR(36) PRIMARY KEY,
          onboarding_complete BOOLEAN DEFAULT FALSE,
          interests JSON DEFAULT ('[]'),
          theme VARCHAR(30) DEFAULT 'celestial',
          density VARCHAR(20) DEFAULT 'comfortable',
          dashboard_title VARCHAR(80) DEFAULT '',
          timezone VARCHAR(100) DEFAULT 'UTC',
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          FOREIGN KEY (user_id) REFERENCES user(id) ON DELETE CASCADE
        )`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error(JSON.stringify({ event: 'startup.migration.dashboard_preferences.error', msg: msg.slice(0, 120) }));
    }

    // ── dashboard_preferences — add first_week_progress column ────────────────
    try {
      await conn.execute(
        'ALTER TABLE dashboard_preferences ADD COLUMN first_week_progress JSON NULL DEFAULT NULL'
      );
    } catch { /* column already exists — safe to ignore */ }

    // ── dashboard_widgets table ───────────────────────────────────────────────
    try {
      await conn.execute(`
        CREATE TABLE IF NOT EXISTS dashboard_widgets (
          id INT AUTO_INCREMENT PRIMARY KEY,
          user_id VARCHAR(36) NOT NULL,
          widget_type VARCHAR(50) NOT NULL,
          sort_order INT NOT NULL DEFAULT 0,
          is_visible BOOLEAN DEFAULT TRUE,
          settings JSON DEFAULT ('{}'),
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          INDEX idx_dashboard_widgets_user (user_id),
          UNIQUE KEY uq_dashboard_widget (user_id, widget_type),
          FOREIGN KEY (user_id) REFERENCES user(id) ON DELETE CASCADE
        )`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error(JSON.stringify({ event: 'startup.migration.dashboard_widgets.error', msg: msg.slice(0, 120) }));
    }

    // ── typing_indicators table ─────────────────────────────────────────────
    try {
      await conn.execute(`
        CREATE TABLE IF NOT EXISTS typing_indicators (
          user_id ${accountIdType} NOT NULL,
          conversation_id INT NOT NULL,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          PRIMARY KEY (user_id, conversation_id),
          FOREIGN KEY (user_id) REFERENCES user(id) ON DELETE CASCADE,
          FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE
        )`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error(JSON.stringify({ event: 'startup.migration.typing_indicators.error', msg: msg.slice(0, 120) }));
    }

    // ── messages: reply_to_id, edited_at, deleted_at, idempotency_key columns ─
    for (const colDef of [
      `ALTER TABLE messages ADD COLUMN reply_to_id INT NULL DEFAULT NULL`,
      `ALTER TABLE messages ADD COLUMN edited_at TIMESTAMP NULL DEFAULT NULL`,
      `ALTER TABLE messages ADD COLUMN deleted_at TIMESTAMP NULL DEFAULT NULL`,
      `ALTER TABLE messages ADD COLUMN idempotency_key VARCHAR(128) NULL DEFAULT NULL`,
    ]) {
      try {
        await conn.execute(colDef);
      } catch (e) {
        // Ignore "Duplicate column" — column already exists
        const msg = e instanceof Error ? e.message : String(e);
        if (!msg.includes('Duplicate column')) {
          console.error(JSON.stringify({ event: 'startup.migration.messages_phase3.error', msg: msg.slice(0, 120) }));
        }
      }
    }

    // ── message_reactions table ──────────────────────────────────────────────
    try {
      await conn.execute(`
        CREATE TABLE IF NOT EXISTS message_reactions (
          id INT NOT NULL AUTO_INCREMENT,
          message_id INT NOT NULL,
          user_id ${accountIdType} NOT NULL,
          emoji VARCHAR(16) NOT NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (id),
          UNIQUE KEY uq_reaction (message_id, user_id, emoji),
          FOREIGN KEY (message_id) REFERENCES messages(id) ON DELETE CASCADE,
          FOREIGN KEY (user_id) REFERENCES user(id) ON DELETE CASCADE
        )`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error(JSON.stringify({ event: 'startup.migration.message_reactions.error', msg: msg.slice(0, 120) }));
    }

    // ── messenger_wallpapers table ────────────────────────────────────────────
    try {
      await conn.execute(`
        CREATE TABLE IF NOT EXISTS messenger_wallpapers (
          id INT NOT NULL AUTO_INCREMENT,
          conversation_id INT NOT NULL,
          theme_id VARCHAR(50) NOT NULL DEFAULT 'default',
          custom_image_url TEXT,
          dim_amount TINYINT UNSIGNED NOT NULL DEFAULT 40,
          blur_amount TINYINT UNSIGNED NOT NULL DEFAULT 0,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          PRIMARY KEY (id),
          UNIQUE KEY uq_wallpaper_conv (conversation_id),
          FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE
        )`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error(JSON.stringify({ event: 'startup.migration.messenger_wallpapers.error', msg: msg.slice(0, 120) }));
    }
    // ── messenger_wallpapers: migrate to shared (conversation-keyed) wallpaper ─
    try {
      // Drop old per-user unique key if it exists (idempotent)
      await conn.execute(`ALTER TABLE messenger_wallpapers DROP INDEX uq_wallpaper`);
    } catch { /* index may not exist — safe to ignore */ }
    try {
      // Drop user_id FK and column if they exist (idempotent)
      await conn.execute(`ALTER TABLE messenger_wallpapers DROP FOREIGN KEY messenger_wallpapers_ibfk_1`);
    } catch { /* may not exist */ }
    try {
      await conn.execute(`ALTER TABLE messenger_wallpapers DROP COLUMN user_id`);
    } catch { /* may not exist */ }
    try {
      // Add shared unique key on conversation_id if not already present
      await conn.execute(`ALTER TABLE messenger_wallpapers ADD UNIQUE KEY uq_wallpaper_conv (conversation_id)`);
    } catch { /* already exists — safe to ignore */ }

    // ── quotes table ──────────────────────────────────────────────────────────
    try {
      await conn.execute(`
        CREATE TABLE IF NOT EXISTS quotes (
          id INT NOT NULL AUTO_INCREMENT,
          text TEXT NOT NULL,
          normalized_hash VARCHAR(64) NOT NULL,
          theme VARCHAR(50) NOT NULL DEFAULT 'general',
          accent VARCHAR(20) NOT NULL DEFAULT 'gold',
          active TINYINT(1) NOT NULL DEFAULT 1,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (id),
          UNIQUE KEY uq_quote_hash (normalized_hash),
          INDEX idx_quotes_active (active)
        )`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error(JSON.stringify({ event: 'startup.migration.quotes.error', msg: msg.slice(0, 120) }));
    }

    // ── user_quote_history table ──────────────────────────────────────────────
    try {
      await conn.execute(`
        CREATE TABLE IF NOT EXISTS user_quote_history (
          id INT NOT NULL AUTO_INCREMENT,
          user_id VARCHAR(36) NOT NULL,
          quote_id INT NOT NULL,
          shown_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (id),
          UNIQUE KEY uq_user_quote (user_id, quote_id),
          INDEX idx_uqh_user (user_id),
          FOREIGN KEY (user_id) REFERENCES user(id) ON DELETE CASCADE,
          FOREIGN KEY (quote_id) REFERENCES quotes(id) ON DELETE CASCADE
        )`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error(JSON.stringify({ event: 'startup.migration.user_quote_history.error', msg: msg.slice(0, 120) }));
    }

    // ── message_requests table ──────────────────────────────────────────────
    try {
      await conn.execute(`
        CREATE TABLE IF NOT EXISTS message_requests (
          id INT AUTO_INCREMENT PRIMARY KEY,
          conversation_id INT NOT NULL,
          requester_id ${accountIdType} NOT NULL,
          recipient_id ${accountIdType} NOT NULL,
          status VARCHAR(20) NOT NULL DEFAULT 'pending',
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          UNIQUE KEY uq_msg_req (conversation_id),
          INDEX idx_msg_req_recipient (recipient_id),
          INDEX idx_msg_req_requester (requester_id),
          FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE,
          FOREIGN KEY (requester_id) REFERENCES user(id) ON DELETE CASCADE,
          FOREIGN KEY (recipient_id) REFERENCES user(id) ON DELETE CASCADE
        )`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error(JSON.stringify({ event: 'startup.migration.message_requests.error', msg: msg.slice(0, 120) }));
    }

    // ── community_posts: audience + edited_at columns ────────────────────────
    for (const colDef of [
      `ALTER TABLE community_posts ADD COLUMN audience VARCHAR(20) NOT NULL DEFAULT 'public'`,
      `ALTER TABLE community_posts ADD COLUMN edited_at TIMESTAMP NULL DEFAULT NULL`,
    ]) {
      try {
        await conn.execute(colDef);
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        if (!msg.includes('Duplicate column')) {
          console.error(JSON.stringify({ event: 'startup.migration.community_posts_cols.error', msg: msg.slice(0, 120) }));
        }
      }
    }

    // ── username_normalized: backfill + unique index ────────────────────────
    try {
      // Backfill normalized usernames for existing rows
      await conn.execute(`
        UPDATE user
        SET username_normalized = LOWER(username)
        WHERE username IS NOT NULL AND username_normalized IS NULL
      `);
      // Add unique index if not present (safe to re-run)
      await conn.execute(`
        ALTER TABLE user ADD UNIQUE INDEX uq_username_normalized (username_normalized)
      `).catch((e: unknown) => {
        const m = e instanceof Error ? e.message : String(e);
        if (!m.includes('Duplicate key name') && !m.includes('already exists')) throw e;
      });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error(JSON.stringify({ event: 'startup.migration.username_normalized.error', msg: msg.slice(0, 120) }));
    }

    // ── username_history table ────────────────────────────────────────────────
    try {
      await conn.execute(`
        CREATE TABLE IF NOT EXISTS username_history (
          id INT AUTO_INCREMENT PRIMARY KEY,
          user_id VARCHAR(36) NOT NULL,
          old_username VARCHAR(50) NOT NULL,
          old_username_normalized VARCHAR(50) NOT NULL,
          changed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          INDEX idx_username_history_user (user_id),
          FOREIGN KEY (user_id) REFERENCES user(id) ON DELETE CASCADE
        )`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error(JSON.stringify({ event: 'startup.migration.username_history.error', msg: msg.slice(0, 120) }));
    }

    // ── profile_gallery table ─────────────────────────────────────────────────
    try {
      await conn.execute(`
        CREATE TABLE IF NOT EXISTS profile_gallery (
          id INT AUTO_INCREMENT PRIMARY KEY,
          user_id VARCHAR(36) NOT NULL,
          image_url TEXT NOT NULL,
          caption VARCHAR(200) DEFAULT '',
          alt_text VARCHAR(200) DEFAULT '',
          visibility VARCHAR(20) DEFAULT 'public',
          sort_order INT DEFAULT 0,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          INDEX idx_profile_gallery_user (user_id),
          FOREIGN KEY (user_id) REFERENCES user(id) ON DELETE CASCADE
        )`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error(JSON.stringify({ event: 'startup.migration.profile_gallery.error', msg: msg.slice(0, 120) }));
    }

    // ── profile_featured table ────────────────────────────────────────────────
    try {
      await conn.execute(`
        CREATE TABLE IF NOT EXISTS profile_featured (
          id INT AUTO_INCREMENT PRIMARY KEY,
          user_id VARCHAR(36) NOT NULL,
          item_type VARCHAR(20) NOT NULL,
          item_id INT NOT NULL,
          sort_order INT DEFAULT 0,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          INDEX idx_profile_featured_user (user_id),
          UNIQUE KEY uq_profile_featured (user_id, item_type, item_id),
          FOREIGN KEY (user_id) REFERENCES user(id) ON DELETE CASCADE
        )`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error(JSON.stringify({ event: 'startup.migration.profile_featured.error', msg: msg.slice(0, 120) }));
    }

    // ── profile_identity_fields table ──────────────────────────────────────
    try {
      await conn.execute(`
        CREATE TABLE IF NOT EXISTS profile_identity_fields (
          id INT AUTO_INCREMENT PRIMARY KEY,
          user_id VARCHAR(36) NOT NULL,
          field_key VARCHAR(50) NOT NULL,
          value TEXT NOT NULL,
          visibility VARCHAR(20) DEFAULT 'private',
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          INDEX idx_pif_user (user_id),
          UNIQUE KEY uq_pif_user_key (user_id, field_key),
          FOREIGN KEY (user_id) REFERENCES user(id) ON DELETE CASCADE
        )`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error(JSON.stringify({ event: 'startup.migration.profile_identity_fields.error', msg: msg.slice(0, 120) }));
    }

    // ── profile_collections table ─────────────────────────────────────────────
    try {
      await conn.execute(`
        CREATE TABLE IF NOT EXISTS profile_collections (
          id INT AUTO_INCREMENT PRIMARY KEY,
          user_id VARCHAR(36) NOT NULL,
          type VARCHAR(30) NOT NULL,
          title VARCHAR(80) NOT NULL,
          visibility VARCHAR(20) DEFAULT 'private',
          position INT DEFAULT 0,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          INDEX idx_pc_user (user_id),
          UNIQUE KEY uq_pc_user_type (user_id, type),
          FOREIGN KEY (user_id) REFERENCES user(id) ON DELETE CASCADE
        )`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error(JSON.stringify({ event: 'startup.migration.profile_collections.error', msg: msg.slice(0, 120) }));
    }

    // ── profile_collection_items table ────────────────────────────────────────
    try {
      await conn.execute(`
        CREATE TABLE IF NOT EXISTS profile_collection_items (
          id INT AUTO_INCREMENT PRIMARY KEY,
          collection_id INT NOT NULL,
          name VARCHAR(120) NOT NULL,
          note VARCHAR(200) DEFAULT '',
          emoji VARCHAR(10) DEFAULT '',
          visibility VARCHAR(20) DEFAULT 'public',
          position INT DEFAULT 0,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          INDEX idx_pci_collection (collection_id),
          FOREIGN KEY (collection_id) REFERENCES profile_collections(id) ON DELETE CASCADE
        )`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error(JSON.stringify({ event: 'startup.migration.profile_collection_items.error', msg: msg.slice(0, 120) }));
    }

    // ── profile_playlists table ──────────────────────────────────────────────
    try {
      await conn.execute(`
        CREATE TABLE IF NOT EXISTS profile_playlists (
          id INT AUTO_INCREMENT PRIMARY KEY,
          user_id VARCHAR(36) NOT NULL,
          provider VARCHAR(20) NOT NULL,
          canonical_url TEXT NOT NULL,
          provider_playlist_id VARCHAR(120) NOT NULL,
          custom_title VARCHAR(100) DEFAULT '',
          description VARCHAR(300) DEFAULT '',
          visibility VARCHAR(20) DEFAULT 'private',
          position INT DEFAULT 0,
          is_featured TINYINT DEFAULT 0,
          is_current_vibe TINYINT DEFAULT 0,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          INDEX idx_pp_user (user_id),
          FOREIGN KEY (user_id) REFERENCES user(id) ON DELETE CASCADE
        )`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error(JSON.stringify({ event: 'startup.migration.profile_playlists.error', msg: msg.slice(0, 120) }));
    }

    // ── profile_soundscapes_settings table ────────────────────────────────────
    try {
      await conn.execute(`
        CREATE TABLE IF NOT EXISTS profile_soundscapes_settings (
          user_id VARCHAR(36) PRIMARY KEY,
          enabled TINYINT DEFAULT 0,
          visibility VARCHAR(20) DEFAULT 'private',
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          FOREIGN KEY (user_id) REFERENCES user(id) ON DELETE CASCADE
        )`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error(JSON.stringify({ event: 'startup.migration.profile_soundscapes_settings.error', msg: msg.slice(0, 120) }));
    }

    // ── profile_guestbook_settings table ─────────────────────────────────────
    try {
      await conn.execute(`
        CREATE TABLE IF NOT EXISTS profile_guestbook_settings (
          user_id VARCHAR(36) PRIMARY KEY,
          enabled TINYINT DEFAULT 0,
          allowed_submitters VARCHAR(20) DEFAULT 'coven',
          visibility VARCHAR(20) DEFAULT 'coven',
          require_approval TINYINT DEFAULT 1,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          FOREIGN KEY (user_id) REFERENCES user(id) ON DELETE CASCADE
        )`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error(JSON.stringify({ event: 'startup.migration.profile_guestbook_settings.error', msg: msg.slice(0, 120) }));
    }

    // ── profile_guestbook_entries table ───────────────────────────────────────
    try {
      await conn.execute(`
        CREATE TABLE IF NOT EXISTS profile_guestbook_entries (
          id INT AUTO_INCREMENT PRIMARY KEY,
          profile_user_id VARCHAR(36) NOT NULL,
          author_user_id VARCHAR(36) NOT NULL,
          text VARCHAR(300) NOT NULL,
          moderation_state VARCHAR(20) DEFAULT 'pending',
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          INDEX idx_pge_profile (profile_user_id),
          INDEX idx_pge_author (author_user_id),
          FOREIGN KEY (profile_user_id) REFERENCES user(id) ON DELETE CASCADE,
          FOREIGN KEY (author_user_id) REFERENCES user(id) ON DELETE CASCADE
        )`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error(JSON.stringify({ event: 'startup.migration.profile_guestbook_entries.error', msg: msg.slice(0, 120) }));
    }

    // ── profile_guestbook_bans table ──────────────────────────────────────────
    try {
      await conn.execute(`
        CREATE TABLE IF NOT EXISTS profile_guestbook_bans (
          id INT AUTO_INCREMENT PRIMARY KEY,
          profile_user_id VARCHAR(36) NOT NULL,
          banned_user_id VARCHAR(36) NOT NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          UNIQUE KEY uq_pgb (profile_user_id, banned_user_id),
          INDEX idx_pgb_profile (profile_user_id),
          FOREIGN KEY (profile_user_id) REFERENCES user(id) ON DELETE CASCADE,
          FOREIGN KEY (banned_user_id) REFERENCES user(id) ON DELETE CASCADE
        )`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error(JSON.stringify({ event: 'startup.migration.profile_guestbook_bans.error', msg: msg.slice(0, 120) }));
    }

    // ── profile_milestones table ──────────────────────────────────────────────
    try {
      await conn.execute(`
        CREATE TABLE IF NOT EXISTS profile_milestones (
          id INT AUTO_INCREMENT PRIMARY KEY,
          user_id VARCHAR(36) NOT NULL,
          source_type VARCHAR(30) DEFAULT 'manual',
          title VARCHAR(120) NOT NULL,
          milestone_date VARCHAR(20) DEFAULT '',
          note VARCHAR(300) DEFAULT '',
          visibility VARCHAR(20) DEFAULT 'private',
          position INT DEFAULT 0,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          INDEX idx_pm_user (user_id),
          FOREIGN KEY (user_id) REFERENCES user(id) ON DELETE CASCADE
        )`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error(JSON.stringify({ event: 'startup.migration.profile_milestones.error', msg: msg.slice(0, 120) }));
    }

    // ── message_reports table ──────────────────────────────────────────────
    try {
      await conn.execute(`
        CREATE TABLE IF NOT EXISTS message_reports (
          id INT AUTO_INCREMENT PRIMARY KEY,
          message_id INT NOT NULL,
          conversation_id INT NOT NULL,
          reporter_id ${accountIdType} NOT NULL,
          reported_user_id ${accountIdType} NOT NULL,
          reason VARCHAR(50) NOT NULL,
          details VARCHAR(500) NULL,
          status VARCHAR(20) NOT NULL DEFAULT 'pending',
          reviewed_by VARCHAR(36) NULL,
          reviewed_at TIMESTAMP NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          UNIQUE KEY uq_msg_report (reporter_id, message_id),
          INDEX idx_msg_report_reported (reported_user_id),
          INDEX idx_msg_report_status (status),
          FOREIGN KEY (reporter_id) REFERENCES user(id) ON DELETE CASCADE,
          FOREIGN KEY (reported_user_id) REFERENCES user(id) ON DELETE CASCADE
        )`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error(JSON.stringify({ event: 'startup.migration.message_reports.error', msg: msg.slice(0, 120) }));
    }

    // ── community_blocks table ──────────────────────────────────────────────
    try {
      await conn.execute(`
        CREATE TABLE IF NOT EXISTS community_blocks (
          id INT AUTO_INCREMENT PRIMARY KEY,
          blocker_id VARCHAR(36) NOT NULL,
          blocked_id VARCHAR(36) NOT NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          UNIQUE KEY uq_block (blocker_id, blocked_id),
          INDEX idx_block_blocker (blocker_id),
          INDEX idx_block_blocked (blocked_id),
          FOREIGN KEY (blocker_id) REFERENCES user(id) ON DELETE CASCADE,
          FOREIGN KEY (blocked_id) REFERENCES user(id) ON DELETE CASCADE
        )`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error(JSON.stringify({ event: 'startup.migration.community_blocks.error', msg: msg.slice(0, 120) }));
    }

    // ── user: deletion_requested_at for soft-delete ─────────────────────────────
    try {
      await conn.execute(
        `ALTER TABLE user ADD COLUMN deletion_requested_at TIMESTAMP NULL DEFAULT NULL`
      );
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (!msg.includes('Duplicate column')) {
        console.error(JSON.stringify({ event: 'startup.migration.user_deletion_requested_at.error', msg: msg.slice(0, 120) }));
      }
    }

    // ── community_reports: target_string_id for profile/string targets ────────
    try {
      await conn.execute(
        `ALTER TABLE community_reports ADD COLUMN target_string_id VARCHAR(36) NULL DEFAULT NULL`
      );
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (!msg.includes('Duplicate column')) {
        console.error(JSON.stringify({ event: 'startup.migration.community_reports_string_id.error', msg: msg.slice(0, 120) }));
      }
    }

    // ── RBAC Phase 1: platform_role + account_type on user ───────────────────
    for (const { col, sql } of [
      { col: 'platform_role', sql: "ALTER TABLE user ADD COLUMN platform_role VARCHAR(30) NOT NULL DEFAULT 'member'" },
      { col: 'account_type',  sql: "ALTER TABLE user ADD COLUMN account_type VARCHAR(30) NOT NULL DEFAULT 'community_member'" },
    ]) {
      if (!existing.has(col)) {
        try {
          await conn.execute(sql);
          console.log(JSON.stringify({ event: 'startup.migration.column.added', col }));
        } catch (e) {
          const msg = e instanceof Error ? e.message : String(e);
          if (!msg.includes('Duplicate column')) {
            console.error(JSON.stringify({ event: 'startup.migration.rbac.error', col, msg: msg.slice(0, 120) }));
          }
        }
      }
    }

    // ── Seed bw@spellful.com as Platform Owner ────────────────────────────────
    try {
      await conn.execute(
        `UPDATE user SET platform_role = 'owner' WHERE email = 'bw@spellful.com' AND platform_role != 'owner'`
      );
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error(JSON.stringify({ event: 'startup.migration.owner_seed.error', msg: msg.slice(0, 120) }));
    }

    // ── audit_events table ────────────────────────────────────────────────────
    try {
      await conn.execute(`
        CREATE TABLE IF NOT EXISTS audit_events (
          id INT AUTO_INCREMENT PRIMARY KEY,
          actor_id VARCHAR(36) NOT NULL,
          target_id VARCHAR(36) NULL,
          action VARCHAR(80) NOT NULL,
          old_value VARCHAR(100) NULL,
          new_value VARCHAR(100) NULL,
          reason VARCHAR(300) DEFAULT '',
          ip_address VARCHAR(45) DEFAULT '',
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          INDEX idx_audit_actor (actor_id),
          INDEX idx_audit_target (target_id),
          INDEX idx_audit_action (action),
          FOREIGN KEY (actor_id) REFERENCES user(id) ON DELETE CASCADE,
          FOREIGN KEY (target_id) REFERENCES user(id) ON DELETE SET NULL
        )`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error(JSON.stringify({ event: 'startup.migration.audit_events.error', msg: msg.slice(0, 120) }));
    }

    // ── user_badges table ─────────────────────────────────────────────────────
    try {
      await conn.execute(`
        CREATE TABLE IF NOT EXISTS user_badges (
          id INT AUTO_INCREMENT PRIMARY KEY,
          user_id VARCHAR(36) NOT NULL,
          badge_key VARCHAR(60) NOT NULL,
          badge_type VARCHAR(20) NOT NULL DEFAULT 'interest',
          issued_by VARCHAR(36) NULL,
          is_visible TINYINT DEFAULT 1,
          sort_order INT DEFAULT 0,
          reason VARCHAR(200) DEFAULT '',
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          UNIQUE KEY uq_user_badge (user_id, badge_key),
          INDEX idx_ub_user (user_id),
          FOREIGN KEY (user_id) REFERENCES user(id) ON DELETE CASCADE,
          FOREIGN KEY (issued_by) REFERENCES user(id) ON DELETE SET NULL
        )`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error(JSON.stringify({ event: 'startup.migration.user_badges.error', msg: msg.slice(0, 120) }));
    }

    // Internal QA cleanup: retain accounts and conversations, but make
    // known fixtures private before they can appear in member search.
    // Only standard members with the reserved fixture email or the exact
    // numbered QA name and generated/missing username are classified.
    try {
      const [result] = await conn.execute<mysql.ResultSetHeader>(`
        UPDATE user SET is_internal_qa = TRUE,
          profile_visibility = 'private', discoverable = FALSE, search_indexed = FALSE
        WHERE (is_internal_qa = TRUE OR (
          COALESCE(is_admin, FALSE) = FALSE
          AND COALESCE(platform_role, 'member') = 'member'
          AND COALESCE(account_type, 'community_member') = 'community_member'
          AND (LOWER(email) REGEXP ? OR (
            LOWER(TRIM(name)) REGEXP ?
            AND (username IS NULL OR username = '' OR LOWER(username) REGEXP ?)
          ))
        ))
        AND (is_internal_qa = FALSE OR NOT (profile_visibility <=> 'private')
          OR NOT (discoverable <=> FALSE) OR NOT (search_indexed <=> FALSE))
      `, [QA_EMAIL_PATTERN, QA_NAME_PATTERN, QA_USERNAME_PATTERN]);
      console.log(JSON.stringify({ event: 'startup.migration.qa_privacy', updated: result.affectedRows }));
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error(JSON.stringify({ event: 'startup.migration.qa_privacy.error', msg: msg.slice(0, 120) }));
    }

    // ── account_type_history table ────────────────────────────────────────────
    try {
      await conn.execute(`
        CREATE TABLE IF NOT EXISTS account_type_history (
          id INT AUTO_INCREMENT PRIMARY KEY,
          user_id VARCHAR(36) NOT NULL,
          from_type VARCHAR(30) NOT NULL,
          to_type VARCHAR(30) NOT NULL,
          changed_by VARCHAR(36) NULL,
          reason VARCHAR(200) DEFAULT '',
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          INDEX idx_ath_user (user_id),
          FOREIGN KEY (user_id) REFERENCES user(id) ON DELETE CASCADE,
          FOREIGN KEY (changed_by) REFERENCES user(id) ON DELETE SET NULL
        )`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error(JSON.stringify({ event: 'startup.migration.account_type_history.error', msg: msg.slice(0, 120) }));
    }

    // ── creator_applications table ────────────────────────────────────────────
    try {
      await conn.execute(`
        CREATE TABLE IF NOT EXISTS creator_applications (
          id INT AUTO_INCREMENT PRIMARY KEY,
          reference_id VARCHAR(36) NOT NULL,
          user_id VARCHAR(36) NOT NULL,
          status VARCHAR(30) NOT NULL DEFAULT 'pending_review',
          creator_name VARCHAR(255) NOT NULL,
          contact_email VARCHAR(255) NOT NULL,
          website_url VARCHAR(500) DEFAULT '',
          instagram_handle VARCHAR(100) DEFAULT '',
          bluesky_handle VARCHAR(100) DEFAULT '',
          threads_handle VARCHAR(100) DEFAULT '',
          x_handle VARCHAR(100) DEFAULT '',
          other_social VARCHAR(300) DEFAULT '',
          creator_category VARCHAR(100) NOT NULL,
          work_description TEXT NOT NULL,
          work_samples TEXT NOT NULL,
          reason_for_applying TEXT NOT NULL,
          additional_notes TEXT NULL,
          agreed_to_guidelines TINYINT NOT NULL DEFAULT 0,
          reviewed_by VARCHAR(36) NULL,
          reviewed_at TIMESTAMP NULL,
          review_decision VARCHAR(30) DEFAULT '',
          review_reason TEXT NULL,
          notification_sent TINYINT DEFAULT 0,
          notification_sent_at TIMESTAMP NULL,
          notification_retries INT DEFAULT 0,
          submitted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          UNIQUE KEY uq_ca_ref (reference_id),
          INDEX idx_ca_user (user_id),
          INDEX idx_ca_status (status),
          FOREIGN KEY (user_id) REFERENCES user(id) ON DELETE CASCADE,
          FOREIGN KEY (reviewed_by) REFERENCES user(id) ON DELETE SET NULL
        )`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error(JSON.stringify({ event: 'startup.migration.creator_applications.error', msg: msg.slice(0, 120) }));
    }

    // ── creator_applications: add requested_account_type column ──────────────
    try {
      const [cacols] = await conn.execute(`SHOW COLUMNS FROM creator_applications LIKE 'requested_account_type'`) as unknown as [unknown[]];
      if ((cacols as unknown[]).length === 0) {
        await conn.execute(`ALTER TABLE creator_applications ADD COLUMN requested_account_type VARCHAR(30) NOT NULL DEFAULT 'creator' AFTER status`);
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error(JSON.stringify({ event: 'startup.migration.creator_applications.requested_account_type.error', msg: msg.slice(0, 120) }));
    }

    // ── creator_application_events table ─────────────────────────────────────
    try {
      await conn.execute(`
        CREATE TABLE IF NOT EXISTS creator_application_events (
          id INT AUTO_INCREMENT PRIMARY KEY,
          application_id INT NOT NULL,
          actor_id VARCHAR(36) NULL,
          event_type VARCHAR(50) NOT NULL,
          note TEXT NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          INDEX idx_cae_app (application_id),
          FOREIGN KEY (application_id) REFERENCES creator_applications(id) ON DELETE CASCADE,
          FOREIGN KEY (actor_id) REFERENCES user(id) ON DELETE SET NULL
        )`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error(JSON.stringify({ event: 'startup.migration.creator_application_events.error', msg: msg.slice(0, 120) }));
    }

    // ── Performance indexes for messages ──────────────────────────────────────
    for (const { name, sql: indexSql } of [
      { name: 'idx_messages_conv_status', sql: 'ALTER TABLE messages ADD INDEX idx_messages_conv_status (conversation_id, status, created_at)' },
      { name: 'idx_messages_conv_read', sql: 'ALTER TABLE messages ADD INDEX idx_messages_conv_read (conversation_id, sender_id, read_at)' },
      { name: 'idx_conversations_p1', sql: 'ALTER TABLE conversations ADD INDEX idx_conversations_p1 (participant1_id, updated_at)' },
      { name: 'idx_conversations_p2', sql: 'ALTER TABLE conversations ADD INDEX idx_conversations_p2 (participant2_id, updated_at)' },
    ]) {
      try {
        await conn.execute(indexSql);
        console.log(JSON.stringify({ event: 'startup.migration.index.added', name }));
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        if (!msg.includes('Duplicate key name') && !msg.includes('already exists')) {
          console.error(JSON.stringify({ event: 'startup.migration.index.error', name, msg: msg.slice(0, 120) }));
        }
      }
    }

    // ── user_follows table ────────────────────────────────────────────────────
    try {
      await conn.execute(`
        CREATE TABLE IF NOT EXISTS user_follows (
          id INT AUTO_INCREMENT PRIMARY KEY,
          follower_id VARCHAR(36) NOT NULL,
          following_id VARCHAR(36) NOT NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          UNIQUE KEY uq_follow (follower_id, following_id),
          INDEX idx_follow_follower (follower_id),
          INDEX idx_follow_following (following_id),
          FOREIGN KEY (follower_id) REFERENCES user(id) ON DELETE CASCADE,
          FOREIGN KEY (following_id) REFERENCES user(id) ON DELETE CASCADE
        )`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error(JSON.stringify({ event: 'startup.migration.user_follows.error', msg: msg.slice(0, 120) }));
    }

    // Merge legacy follows once so restarting cannot restore an unfollowed account.
    try {
      await conn.execute(`
        CREATE TABLE IF NOT EXISTS spellful_data_migrations (
          name VARCHAR(100) PRIMARY KEY
        ) ENGINE=InnoDB`);
      const [legacyTable] = await conn.query<mysql.RowDataPacket[]>("SHOW TABLES LIKE 'community_follows'");
      if (legacyTable.length) {
        await conn.beginTransaction();
        const [migration] = await conn.execute<mysql.ResultSetHeader>(
          "INSERT IGNORE INTO spellful_data_migrations (name) VALUES ('merge_legacy_community_follows')"
        );
        if (migration.affectedRows) {
          await conn.execute(`
            INSERT IGNORE INTO user_follows (follower_id, following_id, created_at)
            SELECT follower_id, following_id, created_at FROM community_follows
          `);
        }
        await conn.commit();
      }
    } catch (e) {
      await conn.rollback();
      console.error(JSON.stringify({ event: 'startup.migration.merge_follows.error', msg: String(e).slice(0, 120) }));
    }

    // ── spellful_circles table ────────────────────────────────────────────────
    try {
      await conn.execute(`
        CREATE TABLE IF NOT EXISTS spellful_circles (
          id INT AUTO_INCREMENT PRIMARY KEY,
          slug VARCHAR(80) NOT NULL,
          name VARCHAR(120) NOT NULL,
          description TEXT NOT NULL,
          icon VARCHAR(10) DEFAULT '🔮',
          membership_type VARCHAR(20) NOT NULL DEFAULT 'open',
          created_by VARCHAR(36) NULL,
          member_count INT NOT NULL DEFAULT 0,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          UNIQUE KEY uq_circle_slug (slug),
          INDEX idx_circle_created_by (created_by),
          FOREIGN KEY (created_by) REFERENCES user(id) ON DELETE SET NULL
        )`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error(JSON.stringify({ event: 'startup.migration.spellful_circles.error', msg: msg.slice(0, 120) }));
    }

    // ── circle_memberships table ──────────────────────────────────────────────
    try {
      await conn.execute(`
        CREATE TABLE IF NOT EXISTS circle_memberships (
          id INT AUTO_INCREMENT PRIMARY KEY,
          circle_id INT NOT NULL,
          user_id VARCHAR(36) NOT NULL,
          role VARCHAR(20) NOT NULL DEFAULT 'member',
          status VARCHAR(20) NOT NULL DEFAULT 'active',
          joined_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          UNIQUE KEY uq_circle_member (circle_id, user_id),
          INDEX idx_cm_user (user_id),
          INDEX idx_cm_circle (circle_id),
          FOREIGN KEY (circle_id) REFERENCES spellful_circles(id) ON DELETE CASCADE,
          FOREIGN KEY (user_id) REFERENCES user(id) ON DELETE CASCADE
        )`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error(JSON.stringify({ event: 'startup.migration.circle_memberships.error', msg: msg.slice(0, 120) }));
    }

    // ── Seed default Spellful Circles ─────────────────────────────────────────
    try {
      const defaultCircles = [
        { slug: 'herbalists-circle', name: "Herbalists' Circle", description: 'A gathering place for those who work with plant medicine, herbal remedies, and botanical magic.', icon: '🌿' },
        { slug: 'tarot-study-circle', name: 'Tarot Study Circle', description: 'Explore the cards together — from beginner pulls to deep symbolic study and spreads.', icon: '🔮' },
        { slug: 'lunar-practice-circle', name: 'Lunar Practice Circle', description: 'Moon rituals, lunar cycles, and celestial timing for your magical practice.', icon: '🌙' },
        { slug: 'beginners-coven', name: "Beginner's Coven", description: 'A welcoming, judgment-free space for those just beginning their magical journey.', icon: '✨' },
      ];
      for (const c of defaultCircles) {
        await conn.execute(
          `INSERT IGNORE INTO spellful_circles (slug, name, description, icon, membership_type) VALUES (?, ?, ?, ?, 'open')`,
          [c.slug, c.name, c.description, c.icon],
        );
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error(JSON.stringify({ event: 'startup.migration.circles_seed.error', msg: msg.slice(0, 120) }));
    }

    // ── tarot_shares table ────────────────────────────────────────────────────
    try {
      await conn.execute(`
        CREATE TABLE IF NOT EXISTS tarot_shares (
          id INT AUTO_INCREMENT PRIMARY KEY,
          public_id VARCHAR(36) NOT NULL,
          owner_user_id VARCHAR(36) NOT NULL,
          source_reading_id INT NULL,
          spread_type VARCHAR(60) NOT NULL,
          spread_name VARCHAR(80) NOT NULL,
          cards_snapshot JSON NOT NULL,
          share_mode VARCHAR(30) NOT NULL DEFAULT 'cards_and_summary',
          public_title VARCHAR(120) NOT NULL DEFAULT '',
          public_summary VARCHAR(400) NOT NULL DEFAULT '',
          published_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          revoked_at TIMESTAMP NULL DEFAULT NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          UNIQUE KEY uq_tarot_share_public_id (public_id),
          INDEX idx_ts_owner (owner_user_id),
          INDEX idx_ts_revoked (revoked_at),
          FOREIGN KEY (owner_user_id) REFERENCES user(id) ON DELETE CASCADE
        )`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error(JSON.stringify({ event: 'startup.migration.tarot_shares.error', msg: msg.slice(0, 120) }));
    }

    // ── share_birthday_in_feed column on user ─────────────────────────────────
    if (!existing.has('share_birthday_in_feed')) {
      try {
        await conn.execute(`ALTER TABLE user ADD COLUMN share_birthday_in_feed BOOLEAN NOT NULL DEFAULT FALSE`);
        console.log(JSON.stringify({ event: 'startup.migration.column.added', col: 'share_birthday_in_feed' }));
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        if (!msg.includes('Duplicate column')) {
          console.error(JSON.stringify({ event: 'startup.migration.share_birthday.error', msg: msg.slice(0, 120) }));
        }
      }
    }

    // ── birthday_reflections table ────────────────────────────────────────────
    try {
      await conn.execute(`
        CREATE TABLE IF NOT EXISTS birthday_reflections (
          id INT AUTO_INCREMENT PRIMARY KEY,
          user_id VARCHAR(36) NOT NULL,
          year INT NOT NULL,
          reflection TEXT NOT NULL,
          generated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          journal_saved BOOLEAN NOT NULL DEFAULT FALSE,
          journal_saved_at TIMESTAMP NULL,
          dismissed BOOLEAN NOT NULL DEFAULT FALSE,
          dismissed_at TIMESTAMP NULL,
          UNIQUE KEY uq_birthday_reflection (user_id, year),
          INDEX idx_br_user (user_id),
          FOREIGN KEY (user_id) REFERENCES user(id) ON DELETE CASCADE
        )`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error(JSON.stringify({ event: 'startup.migration.birthday_reflections.error', msg: msg.slice(0, 120) }));
    }


    // ── community_moderator_assignments table ─────────────────────────────────
    try {
      await conn.execute(`
        CREATE TABLE IF NOT EXISTS community_moderator_assignments (
          id INT AUTO_INCREMENT PRIMARY KEY,
          user_id VARCHAR(36) NOT NULL,
          forum_slug VARCHAR(80) NOT NULL,
          role VARCHAR(30) NOT NULL DEFAULT 'moderator',
          assigned_by VARCHAR(36) NULL,
          expires_at TIMESTAMP NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          UNIQUE KEY uq_cma_user_forum (user_id, forum_slug),
          INDEX idx_cma_user (user_id),
          INDEX idx_cma_forum (forum_slug),
          FOREIGN KEY (user_id) REFERENCES user(id) ON DELETE CASCADE,
          FOREIGN KEY (assigned_by) REFERENCES user(id) ON DELETE SET NULL
        )`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error(JSON.stringify({ event: 'startup.migration.community_moderator_assignments.error', msg: msg.slice(0, 120) }));
    }

    // ── friend_feed_events table ──────────────────────────────────────────────
    try {
      await conn.execute(`
        CREATE TABLE IF NOT EXISTS friend_feed_events (
          id INT AUTO_INCREMENT PRIMARY KEY,
          actor_id VARCHAR(36) NOT NULL,
          event_type VARCHAR(30) NOT NULL,
          payload JSON,
          audience VARCHAR(20) NOT NULL DEFAULT 'followers',
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          INDEX idx_ffe_actor (actor_id),
          INDEX idx_ffe_created (created_at),
          FOREIGN KEY (actor_id) REFERENCES user(id) ON DELETE CASCADE
        )`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error(JSON.stringify({ event: 'startup.migration.friend_feed_events.error', msg: msg.slice(0, 120) }));
    }

    // ── friend_feed_reactions table ───────────────────────────────────────────
    try {
      await conn.execute(`
        CREATE TABLE IF NOT EXISTS friend_feed_reactions (
          id INT AUTO_INCREMENT PRIMARY KEY,
          event_id INT NOT NULL,
          user_id VARCHAR(36) NOT NULL,
          emoji VARCHAR(16) NOT NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          UNIQUE KEY uq_feed_reaction (event_id, user_id, emoji),
          INDEX idx_ffr_event (event_id),
          FOREIGN KEY (event_id) REFERENCES friend_feed_events(id) ON DELETE CASCADE,
          FOREIGN KEY (user_id) REFERENCES user(id) ON DELETE CASCADE
        )`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error(JSON.stringify({ event: 'startup.migration.friend_feed_reactions.error', msg: msg.slice(0, 120) }));
    }

    // ── friend_feed_hidden table ──────────────────────────────────────────────
    try {
      await conn.execute(`
        CREATE TABLE IF NOT EXISTS friend_feed_hidden (
          id INT AUTO_INCREMENT PRIMARY KEY,
          user_id VARCHAR(36) NOT NULL,
          event_id INT NOT NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          UNIQUE KEY uq_feed_hidden (user_id, event_id),
          FOREIGN KEY (user_id) REFERENCES user(id) ON DELETE CASCADE,
          FOREIGN KEY (event_id) REFERENCES friend_feed_events(id) ON DELETE CASCADE
        )`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error(JSON.stringify({ event: 'startup.migration.friend_feed_hidden.error', msg: msg.slice(0, 120) }));
    }

    await conn.execute(`CREATE TABLE IF NOT EXISTS google_play_subscriptions (
      token_hash VARCHAR(64) PRIMARY KEY, user_id VARCHAR(36) NOT NULL,
      is_test BOOLEAN NOT NULL, status VARCHAR(30) NOT NULL, expires_at TIMESTAMP NULL,
      checked_at BIGINT NOT NULL, INDEX idx_google_play_user (user_id),
      FOREIGN KEY (user_id) REFERENCES user(id) ON DELETE CASCADE
    ) ENGINE=InnoDB`);

    // ── plus_subscriptions table ──────────────────────────────────────────────
    try {
      await conn.execute(`
        CREATE TABLE IF NOT EXISTS plus_subscriptions (
          id INT AUTO_INCREMENT PRIMARY KEY,
          user_id VARCHAR(36) NOT NULL,
          apple_original_transaction_id VARCHAR(255) NOT NULL,
          apple_product_id VARCHAR(100) NOT NULL DEFAULT 'com.spellful.plus.monthly',
          status VARCHAR(30) NOT NULL DEFAULT 'pending',
          environment VARCHAR(20) NOT NULL DEFAULT 'sandbox',
          expires_at TIMESTAMP NULL,
          grace_period_until TIMESTAMP NULL,
          cancelled_at TIMESTAMP NULL,
          last_verified_at TIMESTAMP NULL,
          raw_notification_payload TEXT NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          UNIQUE KEY uq_ps_original_txn (apple_original_transaction_id),
          INDEX idx_ps_user (user_id),
          INDEX idx_ps_status (status),
          INDEX idx_ps_expires (expires_at),
          FOREIGN KEY (user_id) REFERENCES user(id) ON DELETE CASCADE
        )`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error(JSON.stringify({ event: 'startup.migration.plus_subscriptions.error', msg: msg.slice(0, 120) }));
    }

    try {
      await conn.execute('ALTER TABLE plus_subscriptions ADD COLUMN apple_signed_date BIGINT NULL');
    } catch (error) {
      if ((error as { code?: string }).code !== 'ER_DUP_FIELDNAME') throw error;
    }

    // ── plus_settings table ───────────────────────────────────────────────────
    try {
      await conn.execute(`
        CREATE TABLE IF NOT EXISTS plus_settings (
          user_id VARCHAR(36) PRIMARY KEY,
          show_supporter_badge BOOLEAN NOT NULL DEFAULT FALSE,
          active_theme VARCHAR(50) NOT NULL DEFAULT '',
          active_layout VARCHAR(30) NOT NULL DEFAULT '',
          practice_widget_order JSON NULL,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          FOREIGN KEY (user_id) REFERENCES user(id) ON DELETE CASCADE
        )`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error(JSON.stringify({ event: 'startup.migration.plus_settings.error', msg: msg.slice(0, 120) }));
    }

    // ── practice_routines table ───────────────────────────────────────────────
    try {
      await conn.execute(`
        CREATE TABLE IF NOT EXISTS practice_routines (
          id INT AUTO_INCREMENT PRIMARY KEY,
          user_id VARCHAR(36) NOT NULL,
          name VARCHAR(100) NOT NULL,
          description VARCHAR(300) NOT NULL DEFAULT '',
          steps JSON NULL,
          reminder_enabled BOOLEAN NOT NULL DEFAULT FALSE,
          reminder_time VARCHAR(10) NOT NULL DEFAULT '',
          reminder_days JSON NULL,
          is_template BOOLEAN NOT NULL DEFAULT FALSE,
          sort_order INT NOT NULL DEFAULT 0,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          INDEX idx_pr_user (user_id),
          FOREIGN KEY (user_id) REFERENCES user(id) ON DELETE CASCADE
        )`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error(JSON.stringify({ event: 'startup.migration.practice_routines.error', msg: msg.slice(0, 120) }));
    }

    // ── community_posts: share_count column ─────────────────────────────────
    try {
      await conn.execute(
        `ALTER TABLE community_posts ADD COLUMN share_count INT NOT NULL DEFAULT 0`
      );
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (!msg.includes('Duplicate column')) {
        console.error(JSON.stringify({ event: 'startup.migration.community_posts_share_count.error', msg: msg.slice(0, 120) }));
      }
    }

    // ── user: signup_source column ────────────────────────────────────────────
    try {
      await conn.execute(
        `ALTER TABLE user ADD COLUMN signup_source VARCHAR(60) NOT NULL DEFAULT ''`
      );
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (!msg.includes('Duplicate column')) {
        console.error(JSON.stringify({ event: 'startup.migration.user_signup_source.error', msg: msg.slice(0, 120) }));
      }
    }

    // ── bug_reports table ──────────────────────────────────────────────────────
    try {
      await conn.execute(`
        CREATE TABLE IF NOT EXISTS bug_reports (
          id INT AUTO_INCREMENT PRIMARY KEY,
          reporter_id VARCHAR(36) NULL,
          title VARCHAR(255) NOT NULL,
          description TEXT NOT NULL,
          page_url VARCHAR(500) DEFAULT '',
          status VARCHAR(20) NOT NULL DEFAULT 'new',
          assigned_to VARCHAR(36) NULL,
          resolved_at TIMESTAMP NULL,
          resolved_by VARCHAR(36) NULL,
          admin_note TEXT NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          INDEX idx_br_reporter (reporter_id),
          INDEX idx_br_status (status),
          INDEX idx_br_created (created_at),
          FOREIGN KEY (reporter_id) REFERENCES user(id) ON DELETE SET NULL,
          FOREIGN KEY (assigned_to) REFERENCES user(id) ON DELETE SET NULL,
          FOREIGN KEY (resolved_by) REFERENCES user(id) ON DELETE SET NULL
        )`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error(JSON.stringify({ event: 'startup.migration.bug_reports.error', msg: msg.slice(0, 120) }));
    }

    // ── daily_checkins table ──────────────────────────────────────────────────
    try {
      await conn.execute(`
        CREATE TABLE IF NOT EXISTS daily_checkins (
          id INT AUTO_INCREMENT PRIMARY KEY,
          user_id VARCHAR(36) NOT NULL,
          checkin_date VARCHAR(10) NOT NULL,
          mood VARCHAR(40) NOT NULL,
          intention VARCHAR(40) NOT NULL,
          moon_phase VARCHAR(60) DEFAULT '',
          saved_to_grimoire BOOLEAN NOT NULL DEFAULT FALSE,
          grimoire_entry_id INT NULL,
          streak_count INT NOT NULL DEFAULT 1,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          UNIQUE KEY uq_checkin_user_date (user_id, checkin_date),
          INDEX idx_checkin_user (user_id),
          INDEX idx_checkin_date (checkin_date),
          FOREIGN KEY (user_id) REFERENCES user(id) ON DELETE CASCADE
        )`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error(JSON.stringify({ event: 'startup.migration.daily_checkins.error', msg: msg.slice(0, 120) }));
    }

    // ── community_feed_cursors table ─────────────────────────────────────────
    try {
      await conn.execute(`
        CREATE TABLE IF NOT EXISTS community_feed_cursors (
          user_id VARCHAR(36) PRIMARY KEY,
          last_seen_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          FOREIGN KEY (user_id) REFERENCES user(id) ON DELETE CASCADE
        )`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error(JSON.stringify({ event: 'startup.migration.community_feed_cursors.error', msg: msg.slice(0, 120) }));
    }

    // ── coven_hearth_qotd table ───────────────────────────────────────────────
    try {
      await conn.execute(`
        CREATE TABLE IF NOT EXISTS coven_hearth_qotd (
          id INT AUTO_INCREMENT PRIMARY KEY,
          date VARCHAR(10) NOT NULL,
          question VARCHAR(500) NOT NULL,
          prompt VARCHAR(300) NULL,
          emoji VARCHAR(8) DEFAULT '\u{1F52E}',
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          UNIQUE KEY uq_qotd_date (date)
        )`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error(JSON.stringify({ event: 'startup.migration.coven_hearth_qotd.error', msg: msg.slice(0, 120) }));
    }

    // ── messages: delivered_at column ────────────────────────────────────────
    // Set when the recipient first polls/fetches the message — enables "Delivered" status.
    try {
      await conn.execute(
        `ALTER TABLE messages ADD COLUMN delivered_at TIMESTAMP NULL DEFAULT NULL`
      );
      console.log(JSON.stringify({ event: 'startup.migration.column.added', col: 'delivered_at' }));
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (!msg.includes('Duplicate column')) {
        console.error(JSON.stringify({ event: 'startup.migration.messages_delivered_at.error', msg: msg.slice(0, 120) }));
      }
    }

    await conn.execute(`
      CREATE TABLE IF NOT EXISTS email_events (
        id INT AUTO_INCREMENT PRIMARY KEY, user_id VARCHAR(36) NOT NULL, event_type VARCHAR(60) NOT NULL,
        status VARCHAR(20) NOT NULL DEFAULT 'queued', attempts INT NOT NULL DEFAULT 0,
        message_id VARCHAR(255), last_error VARCHAR(500), queued_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        sent_at TIMESTAMP NULL, updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        UNIQUE KEY email_events_user_event_uidx (user_id, event_type),
        FOREIGN KEY (user_id) REFERENCES user(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    // ── marketing_consent table ──────────────────────────────────────────────
    // One row per (userId, category). Upserted on every preference change.
    try {
      await conn.execute(`
        CREATE TABLE IF NOT EXISTS marketing_consent (
          id         INT AUTO_INCREMENT PRIMARY KEY,
          user_id    VARCHAR(36) NOT NULL,
          category   VARCHAR(40) NOT NULL,
          consented  TINYINT(1) NOT NULL DEFAULT 0,
          source     VARCHAR(30) NOT NULL DEFAULT 'signup',
          version    VARCHAR(20) NOT NULL DEFAULT '1.0',
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          UNIQUE KEY uq_mc_user_cat (user_id, category),
          INDEX idx_mc_user (user_id),
          INDEX idx_mc_category (category),
          FOREIGN KEY (user_id) REFERENCES user(id) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error(JSON.stringify({ event: 'startup.migration.marketing_consent.error', msg: msg.slice(0, 120) }));
    }

    // ── moments_email_sends table ─────────────────────────────────────────────
    // Append-only record of every Moments marketing email dispatched.
    try {
      await conn.execute(`
        CREATE TABLE IF NOT EXISTS moments_email_sends (
          id               INT AUTO_INCREMENT PRIMARY KEY,
          user_id          VARCHAR(36) NOT NULL,
          occasion         VARCHAR(40) NOT NULL,
          dedup_key        VARCHAR(80) NOT NULL,
          template_variant VARCHAR(40) NOT NULL DEFAULT 'a',
          status           VARCHAR(20) NOT NULL DEFAULT 'queued',
          message_id       VARCHAR(255) NULL,
          error_message    VARCHAR(500) NULL,
          included_plus_cta TINYINT(1) NOT NULL DEFAULT 0,
          scheduled_for    VARCHAR(20) NOT NULL,
          sent_at          TIMESTAMP NULL,
          created_at       TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          UNIQUE KEY uq_mes_dedup (user_id, dedup_key),
          INDEX idx_mes_user (user_id),
          INDEX idx_mes_occasion (occasion),
          INDEX idx_mes_status (status),
          INDEX idx_mes_scheduled (scheduled_for),
          INDEX idx_mes_created (created_at),
          FOREIGN KEY (user_id) REFERENCES user(id) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error(JSON.stringify({ event: 'startup.migration.moments_email_sends.error', msg: msg.slice(0, 120) }));
    }

    // Existing installations retain their historical receipts and get a bounded retry counter.
    const [sendColumns] = await conn.query<mysql.RowDataPacket[]>('SHOW COLUMNS FROM moments_email_sends');
    const sendLogAdditions = [
      ['attempts', 'ALTER TABLE moments_email_sends ADD COLUMN attempts INT NOT NULL DEFAULT 0'],
      ['last_attempt_at', 'ALTER TABLE moments_email_sends ADD COLUMN last_attempt_at TIMESTAMP NULL'],
    ] as const;
    for (const [column, alter] of sendLogAdditions) {
      if (sendColumns.some(row => row.Field === column)) continue;
      try { await conn.execute(alter); }
      catch (err) { if ((err as { code?: string }).code !== 'ER_DUP_FIELDNAME') throw err; }
    }

    // ── moments_scheduler_state table ────────────────────────────────────────
    // Singleton row (id=1) tracking the scheduler's operational state.
    try {
      await conn.execute(`
        CREATE TABLE IF NOT EXISTS moments_scheduler_state (
          id                    INT AUTO_INCREMENT PRIMARY KEY,
          paused                TINYINT(1) NOT NULL DEFAULT 0,
          last_run_at           TIMESTAMP NULL,
          last_run_date         VARCHAR(10) NULL,
          last_run_sent_count   INT NOT NULL DEFAULT 0,
          last_run_skip_count   INT NOT NULL DEFAULT 0,
          last_run_error_count  INT NOT NULL DEFAULT 0,
          last_run_error_detail VARCHAR(500) NULL,
          consecutive_fail_days INT NOT NULL DEFAULT 0,
          updated_at            TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
      // Seed the singleton row if it doesn't exist yet
      await conn.execute(`INSERT IGNORE INTO moments_scheduler_state (id, paused) VALUES (1, 0)`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error(JSON.stringify({ event: 'startup.migration.moments_scheduler_state.error', msg: msg.slice(0, 120) }));
    }

    // ── conversation_user_state table ─────────────────────────────────────────
    // Per-user archive, pin, mute, star, and delete-for-me (hidden) state.
    try {
      await conn.execute(`
        CREATE TABLE IF NOT EXISTS conversation_user_state (
          id            INT AUTO_INCREMENT PRIMARY KEY,
          user_id       ${accountIdType} NOT NULL,
          conversation_id INT NOT NULL,
          is_archived   TINYINT(1) NOT NULL DEFAULT 0,
          is_pinned     TINYINT(1) NOT NULL DEFAULT 0,
          is_muted      TINYINT(1) NOT NULL DEFAULT 0,
          is_starred    TINYINT(1) NOT NULL DEFAULT 0,
          is_hidden     TINYINT(1) NOT NULL DEFAULT 0,
          updated_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          cleared_through_message_id INT NOT NULL DEFAULT 0,
          UNIQUE KEY uq_cus_user_conv (user_id, conversation_id),
          CONSTRAINT fk_cus_user FOREIGN KEY (user_id) REFERENCES user(id) ON DELETE CASCADE,
          CONSTRAINT fk_cus_conv FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error(JSON.stringify({ event: 'startup.migration.conversation_user_state.error', msg: msg.slice(0, 120) }));
    }

    try {
      await conn.execute('ALTER TABLE conversation_user_state ADD COLUMN cleared_through_message_id INT NOT NULL DEFAULT 0');
    } catch (error) {
      if ((error as { code?: string }).code !== 'ER_DUP_FIELDNAME') throw error;
    }

    await ensureConversationStateKey(conn);

    // ── community_notifications table ─────────────────────────────────────────
    try {
      await conn.execute(`
        CREATE TABLE IF NOT EXISTS community_notifications (
          id          INT AUTO_INCREMENT PRIMARY KEY,
          user_id     ${accountIdType} NOT NULL,
          type        VARCHAR(40) NOT NULL,
          actor_id    VARCHAR(36) NULL,
          post_id     INT NULL,
          reply_id    INT NULL,
          is_read     TINYINT(1) NOT NULL DEFAULT 0,
          created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          INDEX idx_cn_user (user_id),
          INDEX idx_cn_read (user_id, is_read),
          FOREIGN KEY (user_id) REFERENCES user(id) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error(JSON.stringify({ event: 'startup.migration.community_notifications.error', msg: msg.slice(0, 120) }));
    }

    // ── community_announcements table ─────────────────────────────────────────
    try {
      await conn.execute(`
        CREATE TABLE IF NOT EXISTS community_announcements (
          id           INT AUTO_INCREMENT PRIMARY KEY,
          type         VARCHAR(30) NOT NULL DEFAULT 'announcement',
          title        VARCHAR(255) NOT NULL,
          body         TEXT NOT NULL,
          is_pinned    TINYINT(1) DEFAULT 0,
          is_published TINYINT(1) DEFAULT 0,
          published_at TIMESTAMP NULL,
          scheduled_for TIMESTAMP NULL,
          author_id    VARCHAR(36) NULL,
          created_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          INDEX idx_ann_type (type),
          INDEX idx_ann_published (is_published, published_at)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error(JSON.stringify({ event: 'startup.migration.community_announcements.error', msg: msg.slice(0, 120) }));
    }

    // ── community_suggestions table ───────────────────────────────────────────
    try {
      await conn.execute(`
        CREATE TABLE IF NOT EXISTS community_suggestions (
          id                INT AUTO_INCREMENT PRIMARY KEY,
          user_id           VARCHAR(36) NOT NULL,
          title             VARCHAR(255) NOT NULL,
          description       TEXT NOT NULL,
          status            VARCHAR(30) NOT NULL DEFAULT 'open',
          vote_count        INT NOT NULL DEFAULT 0,
          staff_response    TEXT NULL,
          staff_response_by VARCHAR(36) NULL,
          staff_response_at TIMESTAMP NULL,
          created_at        TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at        TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          INDEX idx_sug_status (status),
          INDEX idx_sug_votes (vote_count),
          INDEX idx_sug_user (user_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error(JSON.stringify({ event: 'startup.migration.community_suggestions.error', msg: msg.slice(0, 120) }));
    }

    // ── community_suggestion_votes table ──────────────────────────────────────
    try {
      await conn.execute(`
        CREATE TABLE IF NOT EXISTS community_suggestion_votes (
          id            INT AUTO_INCREMENT PRIMARY KEY,
          suggestion_id INT NOT NULL,
          user_id       VARCHAR(36) NOT NULL,
          created_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          UNIQUE KEY uq_sug_vote (suggestion_id, user_id),
          INDEX idx_sv_user (user_id),
          FOREIGN KEY (suggestion_id) REFERENCES community_suggestions(id) ON DELETE CASCADE,
          FOREIGN KEY (user_id) REFERENCES user(id) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error(JSON.stringify({ event: 'startup.migration.community_suggestion_votes.error', msg: msg.slice(0, 120) }));
    }

    // ── community_appeals table ───────────────────────────────────────────────
    try {
      await conn.execute(`
        CREATE TABLE IF NOT EXISTS community_appeals (
          id          INT AUTO_INCREMENT PRIMARY KEY,
          user_id     VARCHAR(36) NOT NULL,
          target_type VARCHAR(30) NOT NULL,
          target_id   INT NOT NULL,
          reason      TEXT NOT NULL,
          status      VARCHAR(20) NOT NULL DEFAULT 'pending',
          admin_note  TEXT NULL,
          created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          INDEX idx_appeal_user (user_id),
          INDEX idx_appeal_status (status),
          FOREIGN KEY (user_id) REFERENCES user(id) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error(JSON.stringify({ event: 'startup.migration.community_appeals.error', msg: msg.slice(0, 120) }));
    }

    try {
      await initializeCommunityHelp(conn);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error(JSON.stringify({ event: 'startup.migration.community_help.error', msg: msg.slice(0, 120) }));
    }

    // ── group_conversations table ──────────────────────────────────────────────
    try {
      await conn.execute(`
        CREATE TABLE IF NOT EXISTS group_conversations (
          id INT AUTO_INCREMENT PRIMARY KEY,
          name VARCHAR(120) NOT NULL,
          description VARCHAR(300) NOT NULL DEFAULT '',
          avatar_url TEXT NULL,
          created_by ${accountIdType} NOT NULL,
          coven_connection_id INT NULL,
          history_policy VARCHAR(20) NOT NULL DEFAULT 'from_join',
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          INDEX idx_gc_created_by (created_by),
          FOREIGN KEY (created_by) REFERENCES user(id) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error(JSON.stringify({ event: 'startup.migration.group_conversations.error', msg: msg.slice(0, 120) }));
    }

    // ── group_members table ───────────────────────────────────────────────────
    try {
      await conn.execute(`
        CREATE TABLE IF NOT EXISTS group_members (
          id INT AUTO_INCREMENT PRIMARY KEY,
          group_id INT NOT NULL,
          user_id ${accountIdType} NOT NULL,
          role VARCHAR(20) NOT NULL DEFAULT 'member',
          joined_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          history_visible_from TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
          left_at TIMESTAMP NULL,
          UNIQUE KEY uq_gm_group_user (group_id, user_id),
          INDEX idx_gm_user (user_id),
          INDEX idx_gm_group (group_id),
          FOREIGN KEY (group_id) REFERENCES group_conversations(id) ON DELETE CASCADE,
          FOREIGN KEY (user_id) REFERENCES user(id) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error(JSON.stringify({ event: 'startup.migration.group_members.error', msg: msg.slice(0, 120) }));
    }

    // ── group_messages table ──────────────────────────────────────────────────
    try {
      await conn.execute(`
        CREATE TABLE IF NOT EXISTS group_messages (
          id INT AUTO_INCREMENT PRIMARY KEY,
          group_id INT NOT NULL,
          sender_id ${accountIdType} NOT NULL,
          content TEXT NOT NULL,
          system_message TEXT NULL,
          reply_to_id INT NULL,
          edited_at TIMESTAMP NULL,
          deleted_at TIMESTAMP NULL,
          idempotency_key VARCHAR(128) NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          INDEX idx_grpmsg_group (group_id, created_at),
          INDEX idx_grpmsg_sender (sender_id),
          UNIQUE KEY uq_grpmsg_idem (group_id, idempotency_key),
          FOREIGN KEY (group_id) REFERENCES group_conversations(id) ON DELETE CASCADE,
          FOREIGN KEY (sender_id) REFERENCES user(id) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error(JSON.stringify({ event: 'startup.migration.group_messages.error', msg: msg.slice(0, 120) }));
    }

    // ── group_invitations table ───────────────────────────────────────────────
    try {
      await conn.execute(`
        CREATE TABLE IF NOT EXISTS group_invitations (
          id INT AUTO_INCREMENT PRIMARY KEY,
          group_id INT NOT NULL,
          inviter_id ${accountIdType} NOT NULL,
          invitee_id ${accountIdType} NOT NULL,
          status VARCHAR(20) NOT NULL DEFAULT 'pending',
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          UNIQUE KEY uq_gi_group_invitee (group_id, invitee_id),
          INDEX idx_gi_invitee (invitee_id),
          INDEX idx_gi_inviter (inviter_id),
          FOREIGN KEY (group_id) REFERENCES group_conversations(id) ON DELETE CASCADE,
          FOREIGN KEY (inviter_id) REFERENCES user(id) ON DELETE CASCADE,
          FOREIGN KEY (invitee_id) REFERENCES user(id) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error(JSON.stringify({ event: 'startup.migration.group_invitations.error', msg: msg.slice(0, 120) }));
    }

    // ── group_user_state table ────────────────────────────────────────────────
    try {
      await conn.execute(`
        CREATE TABLE IF NOT EXISTS group_user_state (
          id INT AUTO_INCREMENT PRIMARY KEY,
          user_id ${accountIdType} NOT NULL,
          group_id INT NOT NULL,
          is_archived TINYINT(1) NOT NULL DEFAULT 0,
          is_pinned TINYINT(1) NOT NULL DEFAULT 0,
          is_muted TINYINT(1) NOT NULL DEFAULT 0,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          UNIQUE KEY uq_gus_user_group (user_id, group_id),
          FOREIGN KEY (user_id) REFERENCES user(id) ON DELETE CASCADE,
          FOREIGN KEY (group_id) REFERENCES group_conversations(id) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error(JSON.stringify({ event: 'startup.migration.group_user_state.error', msg: msg.slice(0, 120) }));
    }

    // ── conversation_drafts table ─────────────────────────────────────────────
    try {
      await conn.execute(`
        CREATE TABLE IF NOT EXISTS conversation_drafts (
          id INT AUTO_INCREMENT PRIMARY KEY,
          user_id ${accountIdType} NOT NULL,
          conversation_id INT NULL,
          group_id INT NULL,
          content TEXT NOT NULL,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          UNIQUE KEY uq_draft_user_conv (user_id, conversation_id),
          UNIQUE KEY uq_draft_user_group (user_id, group_id),
          INDEX idx_draft_user (user_id),
          FOREIGN KEY (user_id) REFERENCES user(id) ON DELETE CASCADE,
          FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE,
          FOREIGN KEY (group_id) REFERENCES group_conversations(id) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error(JSON.stringify({ event: 'startup.migration.conversation_drafts.error', msg: msg.slice(0, 120) }));
    }

    // ── messaging_privacy_settings table ─────────────────────────────────────
    try {
      await conn.execute(`
        CREATE TABLE IF NOT EXISTS messaging_privacy_settings (
          user_id ${accountIdType} PRIMARY KEY,
          who_can_message VARCHAR(20) NOT NULL DEFAULT 'everyone',
          presence_visibility VARCHAR(20) NOT NULL DEFAULT 'everyone',
          show_typing_indicators TINYINT(1) NOT NULL DEFAULT 1,
          show_read_receipts TINYINT(1) NOT NULL DEFAULT 1,
          group_invite_permission VARCHAR(20) NOT NULL DEFAULT 'everyone',
          allow_voice_messages TINYINT(1) NOT NULL DEFAULT 1,
          notification_preview TINYINT(1) NOT NULL DEFAULT 1,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          FOREIGN KEY (user_id) REFERENCES user(id) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error(JSON.stringify({ event: 'startup.migration.messaging_privacy_settings.error', msg: msg.slice(0, 120) }));
    }

    // ── group_message_reactions table ────────────────────────────────────────
    try {
      await conn.execute(`
        CREATE TABLE IF NOT EXISTS group_message_reactions (
          id INT AUTO_INCREMENT PRIMARY KEY,
          message_id INT NOT NULL,
          user_id ${accountIdType} NOT NULL,
          emoji VARCHAR(16) NOT NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          UNIQUE KEY uq_gmr (message_id, user_id, emoji),
          FOREIGN KEY (message_id) REFERENCES group_messages(id) ON DELETE CASCADE,
          FOREIGN KEY (user_id) REFERENCES user(id) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error(JSON.stringify({ event: 'startup.migration.group_message_reactions.error', msg: msg.slice(0, 120) }));
    }

    // ── Performance indexes for group messages ────────────────────────────────
    for (const { name, sql: indexSql } of [
      { name: 'idx_grpmsg_group_created', sql: 'ALTER TABLE group_messages ADD INDEX idx_grpmsg_group_created (group_id, created_at)' },
      { name: 'idx_gm_active', sql: 'ALTER TABLE group_members ADD INDEX idx_gm_active (group_id, left_at)' },
    ]) {
      try {
        await conn.execute(indexSql);
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        if (!msg.includes('Duplicate key name') && !msg.includes('already exists')) {
          console.error(JSON.stringify({ event: 'startup.migration.group_index.error', name, msg: msg.slice(0, 120) }));
        }
      }
    }

    step = 'inbox-safety';

    // ── platform_settings table ──────────────────────────────────────────────
    // Key-value store for platform-level configuration (messaging config, etc.)
    try {
      await conn.execute(`
        CREATE TABLE IF NOT EXISTS platform_settings (
          key_name   VARCHAR(80) PRIMARY KEY,
          value      TEXT NOT NULL,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error(JSON.stringify({ event: 'startup.migration.platform_settings.error', msg: msg.slice(0, 120) }));
    }
    await ensureInboxSchema(conn);
    await ensurePeerSchema(conn);
    // Some older table creation steps are best effort. Check the actual
    // columns required by the permission and moderation paths before opening.
    await conn.query(`SELECT p.who_can_message, p.group_invite_permission, p.notification_preview,
      p.show_read_receipts, p.show_typing_indicators, p.presence_visibility,
      r.reported_user_id, r.status, s.key_name, s.value
      FROM messaging_privacy_settings p, message_reports r, platform_settings s LIMIT 0`);
    inboxReady = true;
    step = 'community-schema';
    for (const statement of [
      'ALTER TABLE community_categories ADD COLUMN members_only BOOLEAN NOT NULL DEFAULT FALSE',
      'ALTER TABLE community_posts ADD COLUMN reply_policy VARCHAR(12) NULL',
      'ALTER TABLE community_posts ADD COLUMN allow_reshares BOOLEAN NULL',
      'ALTER TABLE community_posts ADD COLUMN forum_post BOOLEAN NOT NULL DEFAULT FALSE',
      'ALTER TABLE community_replies ADD COLUMN gif_url TEXT NULL',
      'ALTER TABLE community_replies ADD COLUMN spark_media JSON NULL',
      'ALTER TABLE community_posts ADD COLUMN spark_media JSON NULL',
      'ALTER TABLE community_posts ADD COLUMN post_location VARCHAR(80) NULL',
      'ALTER TABLE community_posts ADD COLUMN spark_topic VARCHAR(40) NULL',
      'ALTER TABLE community_posts ADD COLUMN spark_reading JSON NULL',
      'ALTER TABLE community_posts ADD COLUMN original_spark_id INT NULL',
      'ALTER TABLE community_posts ADD COLUMN reshare_of INT NULL',
      'ALTER TABLE community_posts ADD COLUMN original_reply_id INT NULL',
      'ALTER TABLE community_posts ADD COLUMN reply_reshare BOOLEAN NOT NULL DEFAULT FALSE',
      'ALTER TABLE community_replies ADD COLUMN suppress_link_preview BOOLEAN NOT NULL DEFAULT FALSE',
    ]) {
      try {
        await conn.execute(statement);
      } catch (error) {
        if ((error as { code?: string }).code !== 'ER_DUP_FIELDNAME') throw error;
      }
    }

    await conn.execute(`CREATE TABLE IF NOT EXISTS grimoire_collections (
      id INT PRIMARY KEY AUTO_INCREMENT, user_id VARCHAR(36) NOT NULL, name VARCHAR(80) NOT NULL,
      UNIQUE KEY uq_grimoire_collection (user_id,name), FOREIGN KEY (user_id) REFERENCES user(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
    await conn.execute(`CREATE TABLE IF NOT EXISTS grimoire_collection_items (
      collection_id INT NOT NULL, kind VARCHAR(16) NOT NULL, item_id INT NOT NULL,
      PRIMARY KEY (collection_id,kind,item_id), FOREIGN KEY (collection_id) REFERENCES grimoire_collections(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
    await conn.execute(`CREATE TABLE IF NOT EXISTS grimoire_stars (
      user_id VARCHAR(36) NOT NULL, kind VARCHAR(16) NOT NULL, item_id INT NOT NULL,
      PRIMARY KEY (user_id,kind,item_id), FOREIGN KEY (user_id) REFERENCES user(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);

    await conn.execute(`CREATE TABLE IF NOT EXISTS community_welcome_pin (
      slot INT PRIMARY KEY, post_id INT NOT NULL, FOREIGN KEY (post_id) REFERENCES community_posts(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);

    await conn.execute(`CREATE TABLE IF NOT EXISTS community_write_receipts (
      user_id VARCHAR(36) NOT NULL, token VARCHAR(36) NOT NULL, digest VARCHAR(64) NOT NULL, item_id INT NULL,
      UNIQUE KEY uq_community_write (user_id,token), FOREIGN KEY (user_id) REFERENCES user(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);

    // A 280-grapheme post can exceed 300 database characters.
    const [shortTitles] = await conn.execute(
      "SELECT 1 FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='community_posts' AND column_name='title' AND data_type='varchar'"
    );
    if (Array.isArray(shortTitles) && shortTitles.length) {
      await conn.execute('ALTER TABLE community_posts MODIFY title TEXT NOT NULL');
    }

    await conn.execute(`
      CREATE TABLE IF NOT EXISTS spark_media_uploads (
        id VARCHAR(36) PRIMARY KEY,
        user_id VARCHAR(36) NOT NULL,
        post_id INT NULL,
        kind VARCHAR(10) NOT NULL,
        FOREIGN KEY (user_id) REFERENCES user(id) ON DELETE CASCADE,
        FOREIGN KEY (post_id) REFERENCES community_posts(id) ON DELETE SET NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    try {
      await conn.execute(`ALTER TABLE spark_media_uploads ADD COLUMN reply_id INT NULL,
        ADD CONSTRAINT fk_spark_media_reply FOREIGN KEY (reply_id) REFERENCES community_replies(id) ON DELETE CASCADE`);
    } catch (error) {
      if ((error as { code?: string }).code !== 'ER_DUP_FIELDNAME') throw error;
    }

    await conn.execute(`
      CREATE TABLE IF NOT EXISTS community_reply_favorites (
        user_id VARCHAR(36) NOT NULL,
        reply_id INT NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY uq_reply_favorite (user_id, reply_id),
        FOREIGN KEY (user_id) REFERENCES user(id) ON DELETE CASCADE,
        FOREIGN KEY (reply_id) REFERENCES community_replies(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await conn.execute(`
      CREATE TABLE IF NOT EXISTS community_forum_memberships (
        category_id INT NOT NULL, user_id VARCHAR(36) NOT NULL,
        UNIQUE KEY uq_forum_member(category_id,user_id),
        FOREIGN KEY (category_id) REFERENCES community_categories(id) ON DELETE CASCADE,
        FOREIGN KEY (user_id) REFERENCES user(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    step = 'community-conversation-sources';
    await conn.execute(`CREATE TABLE IF NOT EXISTS community_conversation_sources (
      source_key VARCHAR(160) PRIMARY KEY, post_id INT NULL UNIQUE, published BOOLEAN NOT NULL DEFAULT FALSE,
      FOREIGN KEY (post_id) REFERENCES community_posts(id) ON DELETE SET NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);

    step = 'people-discovery';
    await conn.execute(`CREATE TABLE IF NOT EXISTS people_preferences (
      user_id VARCHAR(36) PRIMARY KEY, topics JSON NULL, personalized BOOLEAN NOT NULL DEFAULT TRUE,
      listed_area VARCHAR(40) NULL, INDEX idx_people_area(listed_area),
      FOREIGN KEY (user_id) REFERENCES user(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
    await conn.execute(`CREATE TABLE IF NOT EXISTS people_dismissals (
      viewer_id VARCHAR(36) NOT NULL, member_id VARCHAR(36) NOT NULL, PRIMARY KEY (viewer_id,member_id),
      FOREIGN KEY (viewer_id) REFERENCES user(id) ON DELETE CASCADE,
      FOREIGN KEY (member_id) REFERENCES user(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);

    // An accounts-only restore leaves the category table empty. Respect any
    // categories already configured by an administrator, including disabled ones.
    step = 'initialize-community-categories';
    const [existingCategories] = await conn.execute<mysql.RowDataPacket[]>(
      'SELECT id FROM community_categories LIMIT 1'
    );
    if (!existingCategories.length) {
      const rows = categories.map(c => [c.name, c.slug, c.description, c.icon, c.sort]);
      await conn.query(
        `INSERT INTO community_categories (name, slug, description, icon, sort_order)
         VALUES ? ON DUPLICATE KEY UPDATE id = id`,
        [rows]
      );
    }
    step = 'community-owl';
    await conn.execute(`CREATE TABLE IF NOT EXISTS owl_used_intros (
      intro_hash VARCHAR(64) CHARACTER SET ascii PRIMARY KEY
    ) ENGINE=InnoDB`);
    await conn.execute(`CREATE TABLE IF NOT EXISTS owl_welcome_sequence (
      id INT PRIMARY KEY, issued INT UNSIGNED NOT NULL
    ) ENGINE=InnoDB`);
    await conn.execute(`CREATE TABLE IF NOT EXISTS owl_welcomes (
      member_id VARCHAR(36) PRIMARY KEY, FOREIGN KEY (member_id) REFERENCES user(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
    await conn.execute(`CREATE TABLE IF NOT EXISTS owl_report_locks (
      member_id VARCHAR(36) PRIMARY KEY, FOREIGN KEY (member_id) REFERENCES user(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
    await conn.beginTransaction();
    const [backfill] = await conn.execute<mysql.ResultSetHeader>(
      "INSERT IGNORE INTO spellful_data_migrations (name) VALUES ('owl_existing_posters')"
    );
    if (backfill.affectedRows) await conn.execute(`INSERT IGNORE INTO owl_welcomes (member_id)
      SELECT DISTINCT user_id FROM community_posts WHERE type='spark' AND reshare_of IS NULL`);
    await conn.commit();
    await conn.execute(`CREATE TABLE IF NOT EXISTS owl_interactions (
      id INT PRIMARY KEY AUTO_INCREMENT, member_id VARCHAR(36) NOT NULL, kind VARCHAR(20) NOT NULL,
      status VARCHAR(16) NOT NULL, post_id INT NULL, reply_id INT NULL, report_id INT UNIQUE,
      question TEXT, answer TEXT NOT NULL, path VARCHAR(250), staff_id VARCHAR(36), staff_note TEXT,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_owl_status(status,id), INDEX idx_owl_member(member_id,kind,created_at),
      FOREIGN KEY (member_id) REFERENCES user(id) ON DELETE CASCADE,
      FOREIGN KEY (post_id) REFERENCES community_posts(id) ON DELETE SET NULL,
      FOREIGN KEY (reply_id) REFERENCES community_replies(id) ON DELETE SET NULL,
      FOREIGN KEY (report_id) REFERENCES community_reports(id) ON DELETE SET NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
    await conn.beginTransaction();
    const [introMigration] = await conn.execute<mysql.ResultSetHeader>(
      "INSERT IGNORE INTO spellful_data_migrations (name) VALUES ('owl_reserve_earlier_intros')"
    );
    if (introMigration.affectedRows) await conn.execute(`INSERT IGNORE INTO owl_used_intros (intro_hash)
      SELECT SHA2(LOWER(REGEXP_SUBSTR(answer,'^[^.!?]+[.!?]')),256) FROM owl_interactions
      WHERE kind='welcome' OR answer LIKE 'Welcome to the Coven!%'`);
    await conn.commit();
    // Preserve the owl's ID so its existing conversations, cases and friendships stay linked.
    // Only the system row may be renamed. A collision with a member must fail visibly.
    const [owlRows] = await conn.execute<mysql.RowDataPacket[]>('SELECT id FROM user WHERE id = ?', [OWL_ID]);
    if (owlRows.length) {
      await conn.execute(`UPDATE user SET name=?, username=?, username_normalized=?, image=?, bio=?, profile_visibility='public',
        bio_visibility='public', cover_image=NULL, cover_preset='spellful-default' WHERE id=?`,
        [OWL_NAME, OWL_HANDLE, OWL_HANDLE, OWL_AVATAR, OWL_BIO, OWL_ID]);
    } else {
      await conn.execute(`INSERT INTO user
        (id,name,email,username,username_normalized,image,bio,profile_visibility,bio_visibility,cover_preset,
         account_type,guestbook_enabled,invite_permission,message_permission,hide_online_status)
        VALUES (?, ?, 'community-owl@spellful.invalid',?,?,?,?,
         'public','public','spellful-default','official',FALSE,'nobody','nobody',TRUE)`,
        [OWL_ID, OWL_NAME, OWL_HANDLE, OWL_HANDLE, OWL_AVATAR, OWL_BIO]);
    }

    step = 'post-reactions';
    await conn.execute(`CREATE TABLE IF NOT EXISTS community_post_reactions (
      post_id INT NOT NULL, user_id ${accountIdType} NOT NULL, kind VARCHAR(12) NOT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (post_id, user_id), INDEX idx_reaction_member (user_id),
      FOREIGN KEY (post_id) REFERENCES community_posts(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES user(id) ON DELETE CASCADE
    ) ENGINE=InnoDB`);

    step = 'empty-libraries';
    // A missing library is a gap in the site, not a reason to hold back everything else.
    await seedEmptyLibraries(conn).catch(() => console.error('startup.library_fill.failed'));

  } catch (e) {
    // Never log raw SQL values. Only a completed inbox upgrade may serve messages.
    const code = e instanceof Error && 'code' in e && typeof e.code === 'string'
      && /^[A-Z0-9_]{1,64}$/.test(e.code) ? e.code : 'UNKNOWN';
    // The hosting dashboard displays the event name and omits structured fields.
    console.error(`startup.migration.failed step=${step} code=${code}`);
    if (conn && step === 'read-user-schema' && code === 'ER_NO_SUCH_TABLE') {
      try {
        const [tables] = await conn.query<mysql.RowDataPacket[]>('SHOW TABLES');
        console.error(`startup.migration.visible-tables count=${tables.length}`);
      } catch {
        console.error('startup.migration.visible-tables count=unknown');
      }
    }
  } finally {
    if (conn) await conn.end().catch(() => undefined);
  }
  return inboxReady;
}
