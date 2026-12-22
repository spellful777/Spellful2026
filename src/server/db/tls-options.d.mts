import type { SslOptions } from 'mysql2';

export function databaseTlsOptions(
  host: string,
  environment?: Record<string, string | undefined>,
): SslOptions;
