import { X509Certificate } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { isIP } from 'node:net';
import { join } from 'node:path';

/**
 * Strict connection options for the database TLS preflight and reviewed rollout.
 * This helper never falls back to an unverified or unencrypted connection.
 * Existing generated connection files are unchanged until the host is verified.
 */
export function databaseTlsOptions(host, environment = process.env) {
  if (typeof host !== 'string' || !host || host !== host.trim()
    || /[\s/:\\]/u.test(host) || isIP(host)) {
    throw new Error('Database TLS requires the provider hostname that matches its certificate.');
  }

  let inline = environment.SPELLFUL_DATABASE_CA_PEM?.trim();
  let file = environment.SPELLFUL_DATABASE_CA_FILE?.trim();
  if (!inline && !file) {
    const configPath = join(environment.NOMAD_TASK_DIR || '/local', 'config.json');
    if (existsSync(configPath)) {
      let config;
      try { config = JSON.parse(readFileSync(configPath, 'utf8')); }
      catch { throw new Error('The hosting database CA configuration could not be read.'); }
      inline = typeof config.SPELLFUL_DATABASE_CA_PEM?.VALUE === 'string'
        ? config.SPELLFUL_DATABASE_CA_PEM.VALUE.trim() : undefined;
      file = typeof config.SPELLFUL_DATABASE_CA_FILE?.VALUE === 'string'
        ? config.SPELLFUL_DATABASE_CA_FILE.VALUE.trim() : undefined;
    }
  }
  if (inline && file) {
    throw new Error('Configure only one database CA source.');
  }
  let ca = inline;
  if (file) {
    try { ca = readFileSync(file, 'utf8'); }
    catch { throw new Error('The configured database CA file could not be read.'); }
  }
  if (ca) {
    ca = ca.replace(/\\r\\n|\\n/gu, '\n').replace(/\r\n/gu, '\n').trim();
    const certificates = ca.match(/-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----/gu);
    if (!certificates?.length || certificates.join('').replace(/\s/gu, '') !== ca.replace(/\s/gu, '')) {
      throw new Error('The configured database CA must contain only PEM certificates.');
    }
    try { certificates.forEach(value => new X509Certificate(value)); }
    catch { throw new Error('The configured database CA contains an invalid certificate.'); }
  }

  // mysql2 normalizes this object in place when creating a connection.
  return {
    rejectUnauthorized: true,
    verifyIdentity: true,
    minVersion: 'TLSv1.2',
    ...(ca ? { ca } : {}),
  };
}
