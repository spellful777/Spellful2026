import type { Connection } from 'mysql2/promise';
export function insertMissingHerbs(connection: Connection): Promise<number>;
