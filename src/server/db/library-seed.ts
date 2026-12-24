import type mysql from 'mysql2/promise';
import herbs from './library/herbs.json';
import spells from './library/spells.json';

type Row = Record<string, unknown>;
const slugify = (title: string) => title.toLowerCase().replace(/[^a-z0-9\s-]/g, '').trim().replace(/\s+/g, '-').replace(/-+/g, '-');
const snake = (key: string) => key.replace(/[A-Z]/g, letter => '_' + letter.toLowerCase());

export function libraryRows(library: 'herbs' | 'spells'): Row[] {
  return library === 'herbs'
    ? (herbs as Row[]).map(herb => ({ status: 'approved', ...herb }))
    : (spells as Row[]).map(spell => ({ ...spell, slug: slugify(String(spell.title)), relatedSpellIds: [], status: 'approved', isAdminCreated: true }));
}

/**
 * Fill the public herb and spell libraries when a database has no rows at all.
 * Existing rows, including pending or rejected ones, are never touched. Each library is filled
 * at most once, so an administrator who empties one later does not see it come back.
 */
export async function seedEmptyLibraries(conn: mysql.Connection) {
  for (const library of ['herbs', 'spells'] as const) {
    await conn.beginTransaction();
    try {
      // The marker row also makes a second server starting at the same time wait, then skip.
      const [marker] = await conn.execute<mysql.ResultSetHeader>('INSERT IGNORE INTO spellful_data_migrations (name) VALUES (?)', ['seed_empty_' + library]);
      const [existing] = await conn.query<mysql.RowDataPacket[]>(`SELECT 1 FROM ${library} LIMIT 1`);
      if (marker.affectedRows && !existing.length) {
        for (const row of libraryRows(library)) {
          const keys = Object.keys(row);
          await conn.execute(`INSERT INTO ${library} (${keys.map(key => '`' + snake(key) + '`').join(',')}) VALUES (${keys.map(() => '?').join(',')})`,
            keys.map(key => {
              const value = row[key];
              return value === undefined ? null : value !== null && typeof value === 'object' ? JSON.stringify(value) : value as string | number | boolean | null;
            }));
        }
      }
      await conn.commit();
    } catch (error) { await conn.rollback(); throw error; }
  }
}
