# Spellful iOS release readiness

Updated December 1, 2026 (America/Phoenix).

## Recovery checkpoint: build 14 is not uploaded

The latest staging source includes the free Folklore Library and other changes absent from build 13. The local combined candidate passed focused checks and TypeScript, but its execution workspace disconnected before commit, packaging or upload. The exact five-file screenshot repair has been recovered; the final merge/passwordless-deletion buffers are currently unavailable. See the [December 1 recovery checkpoint](app-store-launch/recovery-checkpoint-20261201.md) for preserved evidence, source heads, reconstruction details and the outstanding deletion-challenge cleanup fix. This release tree does not yet contain the complete combined candidate.

## Current candidate: build 13 is in internal TestFlight

[The build 13 workflow](https://github.com/spellful777/Spellful2026/actions/runs/46557290647) completed successfully. Apple confirmed `VALID` at 7:12 p.m. Phoenix on November 30. The en-US What to Test text was read back and assignment to the existing `Spellful Internal QA` group was verified. The [December 1, 8:34 a.m. read-only refresh](https://github.com/spellful777/Spellful2026/actions/runs/46580988454/attempts/2) reconfirmed `VALID`, `APP_STORE_ELIGIBLE`, `IN_BETA_TESTING` and `usesNonExemptEncryption=false`. This is an internal testing candidate; it is not a public App Review submission.

| Release identity | Verified value |
| --- | --- |
| App | Spellful, `com.spellful.app`, Apple ID `6839234489` |
| Version / build | 1.0 / 13 |
| Signed source | `fd0ccf2da05a205ebe5a70c2b78dd063eded36e6` |
| Bundled API origin | `https://spellful.com` |
| Native web-asset SHA-256 | `5f80748aebe5d3b8f08b1ffb1fcbe5690a0a7b41aa23a2d907c80fcf1b768b27` |
| Matching backend package commit | `902685444f72762c6482955324e5b38da600b241` |
| Backend compiled source | `fd0ccf2da05a205ebe5a70c2b78dd063eded36e6` |
| Backend archive SHA-256 | `40c9d70238297ebe1084e313b194532c82e5a629fe7e4454af069f5a565cd12e` |

The app bundles its client through Capacitor. Website changes do not update an already installed iOS client. The signed pipeline records the source, native asset digest, build number and backend origin in the app's `ios-release.json`.

## Verified cloud results

- **Signed iOS:** full TypeScript checking, five release/status-manifest tests, 46 purchase/deletion/native-request/authenticator tests, web compilation, Capacitor synchronization, archive identity, archive/export/upload, Apple processing, What to Test and internal QA assignment passed in [run 46557290647](https://github.com/spellful777/Spellful2026/actions/runs/46557290647).
- **Matching backend:** full TypeScript, 142 tests across 18 files, six strict database TLS preflight tests, execution of the pinned Linux media tools, client/server compilation, verification of 618 compiled files and clean/warm archive restoration passed in [run 46557290940](https://github.com/spellful777/Spellful2026/actions/runs/46557290940).
- The backend package is persisted in the release branch and available as [artifact 15444755047](https://github.com/spellful777/Spellful2026/actions/runs/46557290940/artifacts/15444755047). Packaging did not deploy hosting or connect to member data.
- Local focused authenticator/moderation/advertising checks also passed 60 tests. These overlap the cloud suites and are not an additional independent test total.
- The TLS fixtures exercise real mysql2 TLS handshakes: matching trusted certificates authenticate; untrusted and wrong-host certificates fail before authentication. They do not establish a successful connection to the GoDaddy database.
- The moderator tests exercise real route handlers and MySQL-generated SQL against a disposable SQLite fixture. They verify scoping, pagination, expiry, failure and rollback behavior; production MySQL concurrency remains a separate live check.
- [Simulator run 46581495778](https://github.com/spellful777/Spellful2026/actions/runs/46581495778) passed native app build/install/launch and exactly one local Xcode StoreKit purchase-and-restore test (9.855 seconds, zero failures). This exercised the real Capacitor bridge but did not test Apple Sandbox or live backend entitlements; live-account provisioning was skipped. Earlier or later runs cancelled without assigned runner steps provide no additional code-test evidence.

## Changes included in the release source

### Authenticator and moderator safeguards

- Generate authenticator QR images locally with the existing QR package. Remove the third-party request containing the enrollment secret.
- Require the current password for enrollment and disabling, use the installed Better Auth APIs, and accept only verified success responses. Provide a manual setup key if local canvas rendering fails.
- Show recovery codes after enrollment, require acknowledgement that they were saved, clear secrets when the dialog closes, and support full-length backup-code sign-in.
- Restrict forum moderators to active assignments. Scope post/reply/report access before pagination and recheck authorization inside each moderation transaction. Global profile reports, audit history, categories, announcements and badge controls require admin/owner roles. Keep target mutation and audit insertion atomic.

### Advertising and draft disclosures

- Disable repository-controlled AdSense loading/injection even if an old hosting manifest enables it. Reject stale `/ads.txt` and `/app-ads.txt` declarations before static serving in Express, Vite development and Vite preview.
- This source change does not establish that the currently published site uses it or that hosting/edge code injects nothing. Analytics and third-party requests remain separate privacy checks.
- Synchronize the canonical listing copy with current implemented features. Prepare a source-backed App Privacy inventory and replacement privacy-notice draft. These remain drafts; neither the Apple listing nor the public privacy page was updated by this work.

### Existing release fixes retained

- Supported Apple SDK checks, unused-build guard, source/backend identity, App Store-eligible export and the source-audited `ITSAppUsesNonExemptEncryption=false` declaration. See the [encryption inventory](app-store-launch/encryption-inventory.md).
- Camera, microphone and photo-library purpose descriptions for member-selected capture and uploads.
- Account-deletion scheduling in hosted Vite and standalone serving, atomic locked purges, valid audit handling, the 30-day cancellation period and current-session password verification.
- Fully verified Sandbox purchase entitlements restricted to server-allowlisted review accounts, with account/environment binding and production-entitlement priority.
- Conservative Spark/avatar cleanup in both serving modes after migration, reference checks before serving uploaded avatars, preservation of active/reused files and retryable failure handling.

## Native screenshots: not yet ready

Both [capture run 46552738384](https://github.com/spellful777/Spellful2026/actions/runs/46552738384) and [build-13-source capture run 46580988466](https://github.com/spellful777/Spellful2026/actions/runs/46580988466) failed. Neither produced a complete validated submission set, and no screenshot was uploaded to Apple.

The second run passed source/build/sync preparation and captured useful Home and Moon diagnostics. Explicit application termination then stalled teardown; other cases encountered accessibility IPC/shared-readiness failures. The iPad captured Home after a slow boot but stalled during teardown until the deadline. These are observed automation failures, not evidence that all underlying app flows passed.

The recovered five-file repair uses one continuous navigation journey per device with one launch and no explicit termination, cached accessibility content, visible-viewport checks and actual failure counts. It preserves the heading, loading, error, keyboard, alert and foreground safeguards plus the 45-second deadline. The workflow uses `macos-26` and prepares candidate number 14.

Nine Python checks, YAML parsing and whitespace checks passed before environment disconnection. Nine Swift timing/content scenarios still need compilation and execution on macOS. No new capture was launched for this checkpoint; the complete image set and visual review remain pending. See the [recovery record](app-store-launch/recovery-checkpoint-20261201.md).

## Last observed Apple draft state and access blocker

The latest [read-only status and metadata inspection](https://github.com/spellful777/Spellful2026/actions/runs/46580988454) completed successfully on its second attempt at approximately 8:34 a.m. Phoenix on December 1. Build 13 is `VALID`, `APP_STORE_ELIGIBLE` and `IN_BETA_TESTING`, with no export-compliance blocker. Version 1.0 remains `PREPARE_FOR_SUBMISSION`, release type `AFTER_APPROVAL`, and selected build `null`. Both screenshot APIs report zero assets. The App Review details record is absent; the en-US privacy-policy URL and primary category remain missing; inspected age declarations are unset; and there are zero subscription groups. The absent subtitle and secondary category are optional. Description, keywords and support URL remain present.

[Build selection run 46551816821](https://github.com/spellful777/Spellful2026/actions/runs/46551816821) had verified the exact app, draft and valid build 12, then Apple denied the selection PATCH with HTTP 403. [Subscription preparation run 46551816748](https://github.com/spellful777/Spellful2026/actions/runs/46551816748) stopped before any write because availability inspection returned HTTP 403. No subscription group/product was created and neither denied mutation was retried through another endpoint.

The guarded build-selection workflow is now prepared to target the verified build 13. Its action trigger is unchanged; updating the candidate number does not authorize or execute another denied write. Resolve the Apple access issue before deliberately running it.

The configured credentials can upload and manage internal TestFlight. The precise reason for the App Store preparation denial is not established by the sanitized response. Authorized account access is needed to inspect the role/app permissions and resolve the blocker. The secure Apple Account sign-in request was cancelled without a verified signed-in session. Browser control and the execution workspace are now unavailable. No denied operation was retried through an alternate endpoint.

## Database TLS rollout remains unapplied

The read-only [TLS preflight and rollout plan](app-store-launch/database-tls-rollout.md) supports a trusted provider hostname and optional provider CA, requires certificate and hostname verification, and never retries insecurely. The companion patch covers 17 connection files but is intentionally unapplied. Existing database files carry immutable/generated-file instructions. Provider-supported integration or an explicit owner exception, followed by host-side certificate verification, is required before changing those runtime connections.

The existing database runtime has not been claimed fixed by diagnostic tests. Do not disable certificate checks to make the preflight pass.

## Remaining release gates

The earlier live build-identity check returned `ad1a7a109c75eed1ddc93083f4af5717da151c08`, an older source than build 13. A later read could not be completed from this environment, so the current live revision is not newly verified. The successful package is not evidence of deployment.

1. **Matched deployment:** use the established GoDaddy process to deploy the verified matching backend, preserve member data, read its public build identity, and test sign-in, media posts/replies, notification destinations and two-account messaging. The user reserves live publication.
2. **Purchases and review accounts:** configure the verified `APPLE_APP_ID=6839234489`, `APPLE_STORE_ENVIRONMENT=Production`, server-only review-account allowlist and Sandbox notification URL. Verify signed purchase, restore, renewal and expiration on the actual candidate. Xcode StoreKit fixtures are separate evidence.
3. **Deletion and safety:** verify the complete hosted deletion/media path, enabled passwordless/provider account deletion and provider revocation. Demonstrate objectionable-content filtering and a staffed report/moderation response; report/block routes and scoped moderator access alone do not establish the whole requirement.
4. **TLS and privacy:** complete host-side certificate verification and the authorized rollout. Reconcile the public policy, runtime vendors/retention, App Privacy labels and age questionnaire with the [privacy review](app-store-launch/privacy-age-review-20261130.md). Do not infer no tracking or no collected data from the no-ad intent or encryption.
5. **Listing and screenshots:** verify the native capture set, finish exact listing fields, current age declarations, durable reviewer access and the [subscription plan](app-store-launch/subscription-setup-plan.md) after authorized Apple access is available. Keep credentials private.
6. **Public submission:** select the verified current build only after the release gates are complete. Resolve the user's prior requirement to confirm irreversible production paid-billing activation against the actual submission/release behavior; the draft currently uses AFTER_APPROVAL. Internal TestFlight does not perform public submission.

## Durable evidence and commands

Branch: `release/app-store-20261130`; [draft PR #9](https://github.com/spellful777/Spellful2026/pull/9). No live hosting publication, public App Review submission or production paid-billing activation was performed.

- Read current Apple builds/version state: `node scripts/app-store-status.mjs` in the existing secure `testflight` environment.
- Read screenshot counts, age declarations and product states: `node scripts/app-store-metadata-status.mjs`.
- Post-upload processing/notes/internal group: `node scripts/testflight-notes.mjs BUILD_NUMBER app-store-launch/testflight-what-to-test.txt`.
- Apple credentials stay in the secure environment. Reports omit keys, tokens, tester identities and reviewer credentials.

Earlier successful baseline: [build 12](https://github.com/spellful777/Spellful2026/actions/runs/46548826513) and [its backend package](https://github.com/spellful777/Spellful2026/actions/runs/46551816722). Build 13 and its matching package supersede these as the latest verified upload. A newer combined candidate is still required for the current staging features.
