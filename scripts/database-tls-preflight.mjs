#!/usr/bin/env node
// Read-only hosting check. Never prints credentials, hostnames, CA contents, or
// driver error messages. It neither runs migrations nor changes runtime config.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import mysql from 'mysql2/promise';
import { databaseTlsOptions } from '../src/server/db/tls-options.mjs';

export function readPreflightConfiguration(environment = process.env) {
  let config;
  try {
    config = JSON.parse(readFileSync(join(environment.NOMAD_TASK_DIR || '/local', 'config.json'), 'utf8'));
  } catch { throw new Error('The hosting database configuration could not be read.'); }
  const value = config?.DATABASE?.VALUE;
  const port = Number(value?.PORT);
  if (!value || typeof value.HOST !== 'string' || typeof value.USERNAME !== 'string'
    || typeof value.PASSWORD !== 'string' || typeof value.NAME !== 'string'
    || !value.USERNAME || !value.PASSWORD || !value.NAME
    || !Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('The hosting database configuration is incomplete.');
  }
  const caEnvironment = { ...environment };
  // Airo injects configured secrets as { VALUE }, while exported hosts use env.
  for (const key of ['SPELLFUL_DATABASE_CA_PEM', 'SPELLFUL_DATABASE_CA_FILE']) {
    if (caEnvironment[key] === undefined && typeof config[key]?.VALUE === 'string') {
      caEnvironment[key] = config[key].VALUE;
    }
  }
  return {
    host: value.HOST, port, user: value.USERNAME, password: value.PASSWORD,
    database: value.NAME, ssl: databaseTlsOptions(value.HOST, caEnvironment),
    connectTimeout: 10_000,
  };
}

export async function checkDatabaseTls(options, connect = mysql.createConnection) {
  if (options?.ssl?.rejectUnauthorized !== true || options?.ssl?.verifyIdentity !== true) {
    throw new Error('The database TLS check requires certificate and hostname verification.');
  }
  let connection;
  try {
    connection = await connect(options);
    await connection.ping();
    const [rows] = await connection.query("SHOW SESSION STATUS LIKE 'Ssl_cipher'");
    const cipher = rows?.[0]?.Value;
    if (typeof cipher !== 'string' || !cipher.trim()) {
      throw new Error('The database did not confirm an encrypted session.');
    }
    return { checkedAt: new Date().toISOString(), authenticated: true,
      certificateVerified: true, hostnameVerified: true, encrypted: true, ping: 'passed' };
  } finally {
    if (connection) await connection.end().catch(() => undefined);
  }
}

async function main() {
  if (process.argv.length !== 3 || process.argv[2] !== '--check') {
    console.log('Run node scripts/database-tls-preflight.mjs --check inside the existing hosting environment.');
    console.log('This performs a verified TLS handshake, authentication, ping and read-only TLS status query.');
    return;
  }
  console.log(JSON.stringify(await checkDatabaseTls(readPreflightConfiguration()), null, 2));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(() => {
    console.error('Database TLS preflight failed. Check the provider hostname, trusted CA, credentials and connectivity in the hosting environment. No unverified retry was made.');
    process.exitCode = 1;
  });
}
