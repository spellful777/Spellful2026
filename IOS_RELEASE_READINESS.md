# Spellful iOS release readiness

Updated November 30, 2026 (America/Phoenix).

## Verified Apple state

The read-only [Apple status workflow](https://github.com/spellful777/Spellful2026/actions/runs/46546539686) queried App Store Connect on November 30 at 5:36 p.m. Phoenix time. It resolved the existing Spellful app by `com.spellful.app`, app ID `6839234489`.

| Item | Observed state |
| --- | --- |
| Public app version | 1.0, `PREPARE_FOR_SUBMISSION` |
| Selected build | None |
| Public release setting | `AFTER_APPROVAL` |
| Latest uploaded build | 11, `VALID`, `APP_STORE_ELIGIBLE` |
| Builds 10 and 11 | Missing export-compliance response |
| Build 9 | Internal TestFlight available; no nonexempt encryption declared |
| en-US listing | Description, keywords and support URL present; content accuracy and remaining metadata require review |

The latest verified signed upload before this work is [build 11](https://github.com/spellful777/Spellful2026/actions/runs/45905818787), from source `12b3eb5999a499597198be0ec0212e902ba4189b`. Archive, export and upload succeeded. This is distinct from a public App Store submission.

## Current candidate

Branch: `release/app-store-20261130`. Candidate build: **12**, version **1.0**. Source incorporates staging revision `a4fc258383487e76d4adefa9303e82a8cc4ec566`, whose feature source is `7130e16cf2c2cddcb1dd53168df79914e89650a5`, including the latest media-caption and Activity navigation work, plus the release fixes below. The staging revision only refreshes the hosted archive; a new hosted package containing the release server fixes is still required before web deployment. The signed pipeline records its final commit, native web-asset hash, build number and backend in `ios-release.json` inside the app.

The app bundles `dist/client` through Capacitor. Website changes require a new native build. The candidate explicitly targets `https://spellful.com`; the workflow also provides an explicit staging choice. A signed upload is a test candidate until the matching hosted backend and device flows are verified.

### Release changes

- Add the current release and staging branches to the upload workflow, require an unused build number, check Xcode/iOS SDK 26+, run TypeScript and focused native/purchase tests, and record the native source/backend identity.
- Export an App Store-eligible build, verify archive identity/privacy manifest/export-compliance value, confirm Apple's processing state, update What to Test, and assign the processed build only to the existing internal QA group.
- Add camera, microphone and photo-library purpose descriptions for member-selected media capture and uploads.
- Explicitly retain `ITSAppUsesNonExemptEncryption=false` based on the unchanged OS WebCrypto implementation and the [encryption inventory](app-store-launch/encryption-inventory.md). The workflow verifies the signed archive; it does not remove encryption.
- Repair account deletion: run the scheduler in hosted Vite as well as standalone serving; use an atomic, locked purge; remove the invalid nonexistent audit actor; preserve the 30-day cancellation period; verify the existing session's password without creating another session.
- Add a restricted Apple Sandbox purchase-review path. Ordinary production members cannot gain Plus from Sandbox purchases. Only server-configured dedicated reviewer accounts may do so, after full signature/bundle/account checks. Production entitlements take priority and notifications cannot change an unrelated account/environment.
- Prepare current [listing and reviewer notes](app-store-launch/submission-review-20261130.md) and read-only screenshot/age/subscription inspection.

## Validation recorded before cloud build

- 29 focused purchase-policy, entitlement and notification tests passed.
- Eight deletion tests passed, including a disposable loopback MariaDB fixture, rollback on failure, cancellation and overlapping workers.
- Eight release/status metadata tests passed. Tests cover API projection/privacy, origin-restricted pagination, duplicate build prevention and native backend/plugin identity.
- Workflow YAML, JavaScript syntax, plist parsing and whitespace checks passed.
- Local TypeScript found two pre-existing query-option errors and unused imports; these are resolved in the integrated source. A later local run was killed by resource limits, so it is not counted as a passing check. The signed workflow requires a successful fresh TypeScript check before archiving.
- Xcode compilation, signed upload and actual device behavior for build 12 are pending until their workflow results are recorded.

## Backend and submission gates

1. Deploy the matching backend source through the established GoDaddy release process, preserve member data, verify its revision, and confirm real sign-in, media posts/replies, notification destinations and two-account messaging.
2. Configure the verified numeric `APPLE_APP_ID=6839234489`, `APPLE_STORE_ENVIRONMENT=Production`, and server-only `APPLE_SANDBOX_REVIEW_USER_IDS` for dedicated ordinary-member review/test accounts. Configure Apple's Sandbox notification URL to `/api/plus/apple-notify`. Verify a real signed purchase, restore, renewal and expiration. Xcode's local StoreKit fixture is separate evidence.
3. Verify deletion across the complete hosted schema, associated uploaded files and any enabled passwordless/provider sign-in. Current fixes cover the credential-account scheduler/database path; they do not prove provider revocation or physical-media cleanup.
4. Demonstrate objectionable-content filtering and a staffed report/moderation response. Report/block routes exist; their presence alone does not establish the entire social-content requirement. Resolve database TLS verification from the earlier audit before production launch.
5. Reconcile the privacy policy's legacy advertising/provider language with actual deployed services and Apple privacy labels. Confirm social-media, messaging and UGC age declarations, current native iPhone/iPad screenshots, subscription readiness and durable reviewer access.
6. Select the verified current build in the existing App Store version and submit it for public App Review once these gates pass. TestFlight assignment does not perform that submission.

## Durable evidence and commands

- Read current Apple builds/version state: `node scripts/app-store-status.mjs` in the existing secure `testflight` environment.
- Read screenshot counts, age declarations and product states: `node scripts/app-store-metadata-status.mjs`.
- Post-upload processing/notes/internal group: `node scripts/testflight-notes.mjs BUILD_NUMBER app-store-launch/testflight-what-to-test.txt`.
- All Apple credentials remain in the existing secure environment. Reports omit keys, tokens, tester identities and reviewer credentials.
