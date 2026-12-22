# T19, T20 and startup evidence

Record the Git revision, Node version, database engine and version, UTC timestamp, tester and links to sanitized results. Use synthetic accounts only. Mark each step **passed**, **failed** or **unverified**. A generated schema alone proves no database behavior.

## Local rehearsal

Run from the repository root after installing the locked dependencies, including tsx and drizzle-kit.

```sh
node --import tsx scripts/verify-peer-db.ts --check
```

The offline check generates DDL in memory, verifies table references and checks the absence of the columns being migrated. It uses the checked-out Drizzle schema with selected additions removed and the prior narrow report type. This is a synthetic approximation. Cross-check it against sanitized schema-only metadata from the actual previous deployment before release.

For the full test provision a fresh, isolated, TLS-enabled MySQL-compatible staging instance bound only to loopback. Use the same engine and SQL modes as the target. Set its default timezone to UTC, enable InnoDB and use a nonstandard TCP port. Do not use a tunnel to an existing database. Grant the dedicated user `spellful_peer_test` schema privileges only on the literal `spellful_peer_test_` prefix. Escape underscores in grant patterns. Include create/drop database, table, reference, index, alter and data privileges for those schemas. Inject `SPELLFUL_PEER_TEST_PASSWORD` through a test secret manager. Do not store it in this repository.

```sh
SPELLFUL_DISPOSABLE_DB=yes SPELLFUL_PEER_TEST_PORT=13306 node --import tsx scripts/verify-peer-db.ts --run
```

The runner always uses 127.0.0.1 and a new, random database name. It creates a private temporary configuration, loads application database modules after selecting that configuration and removes the generated database and temporary configuration on normal exit or caught failure. A hard interruption can leave test resources behind. Destroy the isolated instance and discard its credentials after use.

- [ ] Offline check exits zero. Capture the generated table count.
- [ ] Both real startup migration passes exit without logged errors. On pass two, columns and indexes match pass one. The pending report, unsent draft and restrictive DM permission survive. Older subscriptions stay unbound. Group history excludes the seeded pre-join message.
- [ ] T20 uses the actual metrics functions on synthetic enrollment records. Self-interaction, opted-out and expired rows do not increment the aggregate. Two concurrent reciprocal signals plus one retry produce one counter increment. Expiry removes C’s enrollment and verification timestamp. This tests counting after eligibility, separate from client consent and real interaction triggers.
- [ ] Cancellation and day 29 preserve A, the session, subscription, post, upload row, group ownership and two shared messages.
- [ ] Day 31 removes A, both sides of A–B chat, the draft, hidden-message row, A's group membership and messages, key, post, media metadata, hide edges, rules receipt, measurement enrollment, session and push subscription. The de-identified daily total survives. B inherits the group as admin. B's session, subscription, group message and B–C chat and draft remain.
- [ ] Second cleanup preserves those invariants with exactly one target-free purge audit event. Require the final cleanup marker and zero exit status. Keep sanitized stage names and counts. Exclude passwords, cookies, tokens, bodies, file URLs and SQL dumps.

## Separate staging and device evidence

The runner sets the request timestamp directly, then invokes the real purge job. The following checks cover authentication, external services and delivery that a database rehearsal cannot establish. Use another isolated staging fixture for these steps.

- [ ] From a signed-out browser without the app, open the published deletion URL and the `/privacy` request link. Follow `/account/security?manage=deletion`, sign in and verify that the deletion panel is reachable. Check the support path for a member without a usable password.
- [ ] Sign in as A on two devices. In Security, confirm a wrong password fails and a valid request sends `POST /api/account/delete`. Check `GET /api/account/delete` after refresh, the UTC deadline and the displayed local time. Cancel via `DELETE /api/account/delete`. Check both sessions, posts and chat access after another cleanup. Verify request and cancellation audit records.
- [ ] Repeat the request. In the isolated fixture advance only A beyond 30 days. Run the scheduled job twice. Confirm both sessions expire, push stops and B loses the shared thread while B–C and group access survive. Check feed, profile, directory, search, thumbnails and blocked lists after refresh. Verify in-app disclosure of shared history loss before confirmation.
- [ ] Reconcile remaining reports, audit logs and aggregates, including any retained identifiers. For external media, CDN caches, device caches, authentication providers, email, backups and legal holds, record the owner, removal mechanism, retention deadline and restoration safeguards. A deleted upload row alone does not prove object deletion.
- [ ] Attach redacted screenshots and a status-only timeline. Record any mismatch as a release blocker until triaged. Keep database proof separate from signed iOS, Android and browser evidence.
