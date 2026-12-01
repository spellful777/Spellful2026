/**
 * Herbal Grimoire 2.0 — expanded catalog seed
 * Adds 80+ new ingredients (herbs, roots, resins, woods, flowers, crystals, oils)
 * to the existing 49. Safe to re-run — preserves existing entries by name.
 *
 * Source labels used:
 *   TRADITIONAL CORRESPONDENCE — magical associations from documented folk/occult traditions
 *   DOCUMENTED HISTORICAL USE  — attested in historical herbalism texts or ethnobotany
 *   VERIFIED BOTANICAL FACT    — taxonomy/morphology from Kew POWO or equivalent
 *   UNVERIFIED                 — editorial convention; no primary source located
 *
 * Safety notes: no medical dosing or treatment claims. Warnings are factual hazard flags.
 * Run with: node src/server/db/seed-herbs-v2.mjs
 */
import { insertMissingHerbs } from './herb-catalog.mjs';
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
  await conn.beginTransaction();
  const added = await insertMissingHerbs(conn);
  await conn.commit();
  console.log(`Added ${added} missing catalog entries.`);
} catch (error) {
  await conn.rollback();
  throw error;
} finally {
  await conn.end();
}
