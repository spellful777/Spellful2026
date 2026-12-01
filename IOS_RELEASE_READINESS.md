# Spellful iOS release readiness

Updated November 30, 2026 (America/Phoenix).

## Continuation candidate — build 13

Build 12 remains the last Apple-verified upload until the new signed workflow
completes. Build 13 is being prepared from the same release branch to include:

- Authenticator setup that generates its QR image locally, confirms the current
  password, verifies the enrollment code and preserves recovery codes. Disabling
  requires successful password verification; login supports a backup code.
- Forum-scoped moderator access, checked before report pagination and inside
  moderation transactions, with global controls reserved for admin/owner roles.
- Disabled repository-controlled AdSense injection, including stale hosting
  manifests, and rejected stale advertising declaration files in all serving
  modes. Live hosting/edge injection and analytics remain separate checks.
- Synchronized canonical App Store copy and a source-backed privacy inventory
  and replacement-notice draft. These documents have not been saved to Apple or
  published as the live policy.
- A read-only database TLS preflight and an exact unapplied rollout patch for
  17 connection files. The generated database client is marked immutable;
  provider-host verification and an authorized generated-file exception remain
  necessary. See [database TLS rollout](app-store-launch/database-tls-rollout.md).

The live `/spellful-build.json` returned revision
`ad1a7a109c75eed1ddc93083f4af5717da151c08` during this continuation, with the public
health route returning HTTP 200. This does not establish that the matching
review backend is deployed. The support, privacy and terms routes return HTTP
200; their content and operational promises still require the release checks.

The existing screenshot workflow targets the build-12-era source and is still
a separate evidence item. New authentication screens must be tested with build
13. No public App Review submission or live hosting publication is authorized
by these preparation results.

Local continuation verification passed 60 tests across the authenticator,
moderation-scope, SSR and advertising-serving suites, plus six strict MySQL TLS
preflight tests. The TLS fixtures verify trusted, untrusted and wrong-host
certificates before authentication. Workflow YAML and canonical metadata JSON
parse successfully. Full TypeScript, signed archive/upload and the new matching
backend package remain pending their cloud workflows; these local checks do
not establish a successful connection to the hosting database.

## Verified Apple state

The read-only [Apple status workflow](https://github.com/spellful777/Spellful2026/actions/runs/46546539686) queried App Store Connect on November 30 at 5:36 p.m. Phoenix time. It resolved the existing Spellful app by `com.spellful.app`, app ID `6839234489`.

| Item | Observed state |
| --- | --- |
| Public app version | 1.0, `PREPARE_FOR_SUBMISSION` |
| Selected build | None |
| Public release setting | `AFTER_APPROVAL` |
| Latest uploaded build | 12, `VALID`; verified archive is App Store eligible |
| Build 12 TestFlight | What to Test verified and assigned to existing `Spellful Internal QA`; export-compliance blocker cleared |
| Builds 10 and 11 | Missing export-compliance response |
| Build 9 | Internal TestFlight available; no nonexempt encryption declared |
| en-US listing | Description, keywords and support URL present; content accuracy and remaining metadata require review |
| Native screenshots | Zero in both legacy sets and Asset Library, verified in [the metadata run](https://github.com/spellful777/Spellful2026/actions/runs/46548826456) |
| Age declarations | Inspected social-media, messaging, UGC and related fields unset |
| Plus subscription | Zero groups; draft setup stopped before writes because Apple denied availability inspection with HTTP 403 |
| App Review details | Entire review-details record absent |
| App information | en-US privacy-policy URL and subtitle missing; primary and secondary categories absent |

The earlier [build 11](https://github.com/spellful777/Spellful2026/actions/runs/45905818787), from source `12b3eb5999a499597198be0ec0212e902ba4189b`, also archived and uploaded successfully. Build 12 is the latest verified upload described below. Neither is a public App Store submission.

## Verified build 12 baseline

[Build 12 workflow](https://github.com/spellful777/Spellful2026/actions/runs/46548826513), source `67a8fba8c04b49fba7d903b6600a00ee14dc4703`, has passed full TypeScript checking, targeted purchase/deletion/native-request tests, web compilation, Capacitor sync and bundled release-identity checks. Archive, export and upload all succeeded. Apple confirmed `VALID`, en-US What to Test was read back, and membership in the existing `Spellful Internal QA` group was verified on November 30 at 6:13 p.m. Phoenix time. The pre-assignment state was `READY_FOR_BETA_TESTING` internally and `READY_FOR_BETA_SUBMISSION` externally. The native web-asset SHA-256 is `eb36baefe9737cb7210a87c848b83f96b11094b8bb8fb2639af04d454e60a94e`.

Branch: `release/app-store-20261130`. Candidate build: **12**, version **1.0**. Source incorporates staging revision `a4fc258383487e76d4adefa9303e82a8cc4ec566`, whose feature source is `7130e16cf2c2cddcb1dd53168df79914e89650a5`, including the latest media-caption and Activity navigation work, plus the release fixes below. The matching hosted backend package is now compiled and verified from `d5508ad5ef4f6b49ba4998e4390a16af6a819ba5`, persisted in package commit `0ed3ec4857aac2647f2ff6589f77cc8e50645286`. Deployment and live-backend verification remain outstanding. The signed pipeline records its final commit, native web-asset hash, build number and backend in `ios-release.json` inside the app.

The app bundles `dist/client` through Capacitor. Website changes require a new native build. The candidate explicitly targets `https://spellful.com`; the workflow also provides an explicit staging choice. A signed upload is a test candidate until the matching hosted backend and device flows are verified.

### Release changes

- Add the current release and staging branches to the upload workflow, require an unused build number, check Xcode/iOS SDK 26+, run TypeScript and focused native/purchase tests, and record the native source/backend identity.
- Export an App Store-eligible build, verify archive identity/privacy manifest/export-compliance value, confirm Apple's processing state, update What to Test, and assign the processed build only to the existing internal QA group.
- Add camera, microphone and photo-library purpose descriptions for member-selected media capture and uploads.
- Explicitly retain `ITSAppUsesNonExemptEncryption=false` based on the unchanged OS WebCrypto implementation and the [encryption inventory](app-store-launch/encryption-inventory.md). The workflow verifies the signed archive; it does not remove encryption.
- Repair account deletion: run the scheduler in hosted Vite as well as standalone serving; use an atomic, locked purge; remove the invalid nonexistent audit actor; preserve the 30-day cancellation period; verify the existing session's password without creating another session.
- Add a restricted Apple Sandbox purchase-review path. Ordinary production members cannot gain Plus from Sandbox purchases. Only server-configured dedicated reviewer accounts may do so, after full signature/bundle/account checks. Production entitlements take priority and notifications cannot change an unrelated account/environment.
- Add idempotent Spark/avatar cleanup in both serving modes after migration. Stop serving unreferenced uploaded avatars, remove only recognized orphan files older than 24 hours after repeat database checks, preserve active/reused files, and retry failures. Correct Vite middleware ordering so generic static media cannot bypass the avatar reference check.
- Prepare current [listing and reviewer notes](app-store-launch/submission-review-20261130.md) and read-only screenshot/age/subscription inspection.

## Validation evidence

- 29 focused purchase-policy, entitlement and notification tests passed.
- Eight deletion tests passed, including a disposable loopback MariaDB fixture, rollback on failure, cancellation and overlapping workers.
- 42 focused media cleanup/reference/upload tests passed, including real decoder tests on Linux and conservative deletion/failure cases.
- Eight subscription-plan/draft guard tests and six screenshot-export validation tests passed.
- Ten release/status metadata tests passed. Tests cover API projection/privacy, origin-restricted pagination, duplicate build prevention and native backend/plugin identity.
- Workflow YAML, JavaScript syntax, plist parsing and whitespace checks passed.
- The signed build-12 cloud workflow passed the full TypeScript check. A previous local run was killed by resource limits and is not counted as evidence. The subsequent backend packaging run also passed full TypeScript with the cleanup additions. Native screenshot capture is separately verified by its workflow.
- Xcode archive, export, upload, Apple processing, TestFlight notes and internal QA assignment for build 12 passed in the signed workflow. Actual device purchase/restore and the matched live backend still require verification.

## Verified backend package

[Packaging run 46551816722](https://github.com/spellful777/Spellful2026/actions/runs/46551816722) passed full TypeScript checking, 82 tests across 12 files, Linux media-tool execution, client/server compilation, verification of 618 compiled files, and clean/warm archive restoration. The package-only commit preserves the two archive parts and manifest on the release branch. It did not deploy hosting or access member data.

- Compiled source: `d5508ad5ef4f6b49ba4998e4390a16af6a819ba5`.
- Package commit: `0ed3ec4857aac2647f2ff6589f77cc8e50645286`.
- Archive SHA-256: `5d4ff6eb18050727f8bd017d5e513b0a821e97242b9830ad6281a57af590f305`.
- [Verified package artifact](https://github.com/spellful777/Spellful2026/actions/runs/46551816722/artifacts/15441282711).

## Concrete Apple access blocker

[Build selection run 46551816821](https://github.com/spellful777/Spellful2026/actions/runs/46551816821) verified build 12 and the existing iOS 1.0 draft, then Apple denied the relationship PATCH with HTTP 403. The build remains unselected. [Subscription draft run 46551816748](https://github.com/spellful777/Spellful2026/actions/runs/46551816748) stopped before any write because app-availability inspection returned HTTP 403. No group or product was created.

The existing credentials can upload and manage the verified internal TestFlight build, but these App Store preparation operations are denied. The exact API role/cause is not established by the sanitized errors. An authorized App Store Connect account/key with the required access is needed before those operations can continue. No permission guard was removed and no rejected mutation was retried through another endpoint.

## Backend and submission gates

1. Deploy the matching backend source through the established GoDaddy release process, preserve member data, verify its revision, and confirm real sign-in, media posts/replies, notification destinations and two-account messaging.
2. Configure the verified numeric `APPLE_APP_ID=6839234489`, `APPLE_STORE_ENVIRONMENT=Production`, and server-only `APPLE_SANDBOX_REVIEW_USER_IDS` for dedicated ordinary-member review/test accounts. Configure Apple's Sandbox notification URL to `/api/plus/apple-notify`. Verify a real signed purchase, restore, renewal and expiration. Xcode's local StoreKit fixture is separate evidence.
3. Verify deletion across the complete hosted schema, associated uploaded files and any enabled passwordless/provider sign-in. The credential-account scheduler/database path and conservative physical-media cleanup are covered by targeted tests; live-host behavior, passwordless deletion and provider revocation remain separate checks. Old cached avatar copies cannot be retroactively removed by these changes.
4. Demonstrate objectionable-content filtering and a staffed report/moderation response. Report/block routes exist; their presence alone does not establish the entire social-content requirement. Resolve database TLS verification from the earlier audit before production launch.
5. Use the [privacy and age source review](app-store-launch/privacy-age-review-20261130.md) and [exact subscription setup plan](app-store-launch/subscription-setup-plan.md). Reconcile the privacy policy's legacy advertising/provider language with actual deployed services and Apple privacy labels. Confirm social-media, messaging and UGC age declarations, current native iPhone/iPad screenshots, subscription readiness and durable reviewer access.
6. Select the verified current build in the existing App Store version and submit it for public App Review once these gates pass. TestFlight assignment does not perform that submission.

## Durable evidence and commands

- Read current Apple builds/version state: `node scripts/app-store-status.mjs` in the existing secure `testflight` environment.
- Read screenshot counts, age declarations and product states: `node scripts/app-store-metadata-status.mjs`.
- Post-upload processing/notes/internal group: `node scripts/testflight-notes.mjs BUILD_NUMBER app-store-launch/testflight-what-to-test.txt`.
- All Apple credentials remain in the existing secure environment. Reports omit keys, tokens, tester identities and reviewer credentials.
