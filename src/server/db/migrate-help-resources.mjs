import { initializeCommunityHelp } from './community-help.mjs';
/**
 * Migration: Spellful Community — Help & Resources tables
 * Creates community_rules, community_rule_acknowledgments,
 * community_faq, community_glossary tables.
 * Safe to re-run — every CREATE uses IF NOT EXISTS.
 */
import { createConnection } from 'mysql2/promise';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const configPath = join(process.env.NOMAD_TASK_DIR || '/local', 'config.json');
// eslint-disable-next-line security/detect-non-literal-fs-filename
const cfg = JSON.parse(readFileSync(configPath, 'utf-8')).DATABASE.VALUE;

const conn = await createConnection({
  host: cfg.HOST, user: cfg.USERNAME, password: cfg.PASSWORD,
  database: cfg.NAME, port: parseInt(cfg.PORT),
  ssl: { rejectUnauthorized: false },
});

try {
  await initializeCommunityHelp(conn);
  console.log('Community help is ready.');
} finally {
  await conn.end();
}
