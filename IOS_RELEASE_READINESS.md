# Spellful iOS release readiness

Updated November 30, 2026 (America/Phoenix).

## Current candidate: build 13 is in internal TestFlight

[The build 13 workflow](https://github.com/spellful777/Spellful2026/actions/runs/46557290647) completed successfully. Apple confirmed `VALID` at 7:12 p.m. Phoenix on November 30. The en-US What to Test text was read back and assignment to the existing `Spellful Internal QA` group was verified. The [10:10 p.m. read-only refresh](https://github.com/spellful777/Spellful2026/actions/runs/46580988454) reconfirmed `VALID`, `APP_STORE_ELIGIBLE`, `IN_BETA_TESTING` and `usesNonExemptEncryption=false`. This is an internal testing candidate; it is not a public App Review submission.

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
- The separate [simulator run 46557297594](https://github.com/spellful777/Spellful2026/actions/runs/46557297594) ended with an overall failure, but its only job was cancelled with no runner assigned and no recorded steps. This supplies no new simulator/StoreKit evidence and no observed failing code assertion. Its exact infrastructure cause is unverified. The later package-commit run is `action_required` with no jobs; that gate was not bypassed. The fresh [simulator run 46580996866](https://github.com/spellful777/Spellful2026/actions/runs/46580996866) acquired a runner and is progressing through the native checks; its result is still pending.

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

[Capture run 46552738384](https://github.com/spellful777/Spellful2026/actions/runs/46552738384) failed and produced zero validated submission screenshots. It targeted the build-12-era source `a3fb160a3d2efe0a063412f7eb665cb2ee7300c5`.

The iPhone app rendered the expected Home screen, but repeated expensive accessibility queries prevented the required four readiness polls from fitting within the deadline. All feature tests failed during shared setup. Four recovered PNGs show the same Home screen and are diagnostic evidence only. The overall xcodebuild timeout interrupted result finalization. The iPad simulator separately exceeded its first-boot data-migration budget before app tests began.

The bounded repair combines error queries and uses elapsed stable time while preserving heading, loading, error, keyboard and alert checks. The fresh [build-13-source capture run 46580988466](https://github.com/spellful777/Spellful2026/actions/runs/46580988466), from `6903bb927920f124df3f3f2df922901434441af3`, is running and still needs successful execution, exported readiness evidence and visual review. No diagnostic screenshot has been labeled as a submission asset or uploaded to Apple.

The repaired harness passed nine local Python checks, including real graceful-interruption and forced-termination cases. Timed-out commands remain failures even if diagnostics finalize with exit zero. The workflow will compile/run five focused Swift timing scenarios before native capture. Application-source paths are unchanged from signed build 13; only capture tooling and release documents changed for this retry.

## Last observed Apple draft state and access blocker

The latest [read-only status and metadata inspection](https://github.com/spellful777/Spellful2026/actions/runs/46580988454) completed successfully at 10:10 p.m. Phoenix on November 30. Build 13 is `VALID`, `APP_STORE_ELIGIBLE` and `IN_BETA_TESTING`, with no export-compliance blocker. Version 1.0 remains `PREPARE_FOR_SUBMISSION`, release type `AFTER_APPROVAL`, and selected build `null`. Both screenshot APIs report zero assets. The App Review details record is absent; the en-US privacy-policy URL/subtitle and primary category remain missing; inspected age declarations are unset; and there are zero subscription groups. A secondary category is optional. Description, keywords and support URL remain present.

[Build selection run 46551816821](https://github.com/spellful777/Spellful2026/actions/runs/46551816821) had verified the exact app, draft and valid build 12, then Apple denied the selection PATCH with HTTP 403. [Subscription preparation run 46551816748](https://github.com/spellful777/Spellful2026/actions/runs/46551816748) stopped before any write because availability inspection returned HTTP 403. No subscription group/product was created and neither denied mutation was retried through another endpoint.

The guarded build-selection workflow is now prepared to target the verified build 13. Its action trigger is unchanged; updating the candidate number does not authorize or execute another denied write. Resolve the Apple access issue before deliberately running it.

The configured credentials can upload and manage internal TestFlight. The precise reason for the App Store preparation denial is not established by the sanitized response. Authorized account access is needed to inspect the role/app permissions and resolve the blocker. The browser currently shows the normal Apple Account sign-in page; a secure sign-in request timed out without a verified signed-in session.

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
6. **Public submission:** select the verified current build in the existing App Store version and submit for review only after the gates and the user's final authorization. Internal TestFlight does not perform this action.

## Durable evidence and commands

Branch: `release/app-store-20261130`; [draft PR #9](https://github.com/spellful777/Spellful2026/pull/9). No live hosting publication, public App Review submission or production paid-billing activation was performed.

- Read current Apple builds/version state: `node scripts/app-store-status.mjs` in the existing secure `testflight` environment.
- Read screenshot counts, age declarations and product states: `node scripts/app-store-metadata-status.mjs`.
- Post-upload processing/notes/internal group: `node scripts/testflight-notes.mjs BUILD_NUMBER app-store-launch/testflight-what-to-test.txt`.
- Apple credentials stay in the secure environment. Reports omit keys, tokens, tester identities and reviewer credentials.

Earlier successful baseline: [build 12](https://github.com/spellful777/Spellful2026/actions/runs/46548826513) and [its backend package](https://github.com/spellful777/Spellful2026/actions/runs/46551816722). Build 13 and its matching package supersede these for the current candidate.
