/**
 * Herbal Grimoire 2.0 — expanded catalog seed
 * Adds 80+ new ingredients (herbs, roots, resins, woods, flowers, crystals, oils)
 * to the existing 49. Safe to re-run — uses INSERT IGNORE on name.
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

const NEW_HERBS = JSON.parse(readFileSync(new URL('./library/herbs.json', import.meta.url), 'utf-8'));

// Build INSERT query
const cols = [
  'name','aliases','category','botanical_name','plant_family','plant_part','region',
  'element','planet','zodiac','magical_uses','spell_types','best_timing','moon_phase',
  'notes','spell_components','source_label','tradition_attribution','correspondence_provenance',
  'safety_notes','pregnancy_caution','pet_toxicity','drug_interactions',
  'ingestion_warning','smoke_warning','topical_warning','identity_warning',
  'citation_url','last_verified_date','status',
];

let inserted = 0;
let skipped = 0;

for (const h of NEW_HERBS) {
  try {
    const vals = [
      h.name, h.aliases ?? '', h.category,
      h.botanicalName ?? '', h.plantFamily ?? '', h.plantPart ?? '', h.region ?? '',
      h.element ?? '', h.planet ?? '', h.zodiac ?? '',
      h.magicalUses, h.spellTypes, h.bestTiming, h.moonPhase ?? '',
      h.notes ?? '', h.spellComponents ?? '',
      h.sourceLabel ?? 'TRADITIONAL CORRESPONDENCE',
      h.traditionAttribution ?? '', h.correspondenceProvenance ?? '',
      h.safetyNotes ?? null,
      h.pregnancyCaution ? 1 : 0,
      h.petToxicity ? 1 : 0,
      h.drugInteractions ?? null,
      h.ingestionWarning ?? null,
      h.smokeWarning ?? null,
      h.topicalWarning ?? null,
      h.identityWarning ?? null,
      h.citationUrl ?? '', h.lastVerifiedDate ?? '',
      h.status ?? 'approved',
    ];
    const placeholders = cols.map(() => '?').join(', ');
    await conn.execute(
      `INSERT IGNORE INTO herbs (${cols.join(', ')}) VALUES (${placeholders})`,
      vals
    );
    inserted++;
    process.stdout.write(`✓ ${h.name}\n`);
  } catch (err) {
    skipped++;
    console.error(`✗ ${h.name}: ${err.message}`);
  }
}

await conn.end();
console.log(`\nSeed complete. Inserted: ${inserted}, Skipped (duplicates): ${skipped}`);
