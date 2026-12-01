# Database certificate verification — prepared rollout

Prepared November 30, 2026. **Not applied to the existing runtime connections.**

## Finding and exact proposed change

The database pool, startup migration, quote reservation and legacy maintenance
connections explicitly set `rejectUnauthorized: false`. Encryption alone does
not authenticate the database server under that configuration.

`database-tls-rollout.patch` replaces all 17 inspected connection call sites with
the shared `databaseTlsOptions` helper. It requires a trusted certificate, a
matching provider hostname and TLS 1.2 or newer. There is no insecure fallback.
The helper supports the platform's trusted roots or a provider CA supplied as
`SPELLFUL_DATABASE_CA_PEM` or `SPELLFUL_DATABASE_CA_FILE`, through environment
variables or the existing Airo task-local secret format. Never configure both.
An IP address is not accepted in place of the provider's certificate hostname.

The pool's source file `src/server/db/client.ts` is explicitly marked
`TREAT AS IMMUTABLE - This file is protected by the file-edit tool`. This patch
preserves that header and remains unapplied. Applying it requires the owner's
explicit authorization for that generated-file exception or a provider-supported
configuration change. No protection was removed and no generated configuration
file was modified.

## Hosting verification before rollout

1. Obtain the database hostname and, if needed, its current trust bundle from the
   hosting provider. Do not trust a certificate downloaded through an already
   unverified connection merely because it was presented by that connection.
2. Configure the CA through the existing server-only secret mechanism. Keep
   credentials, private keys and runtime configuration outside this repository.
3. Run the read-only preflight inside the actual hosting environment:

   ```bash
   node scripts/database-tls-preflight.mjs --check
   ```

   It performs a verified handshake, authenticates, pings and checks the session
   TLS cipher. It does not run migrations, change accounts or print database
   credentials, hostnames, certificate contents or raw driver error messages.
4. After a successful preflight and approval of the generated-file exception,
   review and apply the exact patch to the current source:

   ```bash
   git apply --check app-store-launch/database-tls-rollout.patch
   git apply app-store-launch/database-tls-rollout.patch
   ```

5. Build the matching backend package; verify startup, sign-in, reads, writes,
   startup migrations and quote reservation on the preview before the owner's
   live publication. Preserve existing member data and the previous known
   working package. Fix a failed trust chain at its source; do not restore
   `rejectUnauthorized: false` as a convenience retry.

## Validation and limits

`node --test scripts/database-tls-preflight.test.mjs` exercises actual mysql2
TLS handshakes against a disposable local protocol fixture. A matching trusted
certificate authenticates; an untrusted certificate and wrong hostname are
rejected before authentication. Additional tests cover malformed/conflicting CA
configuration, the Airo secret format, read-only checks and cleanup on failure.

The patch passes `git apply --check`. No real hosting handshake has been run in
this environment because the host's database configuration is unavailable here.
The current release **must not report the live TLS issue as fixed** until the
approved patch is applied, packaged, deployed and checked on the host.

References: [mysql2 SSL documentation](https://sidorares.github.io/node-mysql2/docs/documentation/ssl)
and the installed mysql2 implementation in `lib/base/connection.js`.
