# Spellful App Store release checkpoint — December 1, 2026

This checkpoint separates verified release artifacts from interrupted local preparation. It was saved after the execution environment disconnected. It is not a completed build 14 candidate, a deployment, or an App Review submission.

## Verified release artifacts

| Item | Verified result | Evidence |
| --- | --- | --- |
| iOS version 1.0 / build 13 | Signed, uploaded, Apple VALID, APP_STORE_ELIGIBLE, assigned to existing internal QA group | [Signed pipeline](https://github.com/spellful777/Spellful2026/actions/runs/46557290647) |
| Matching build 13 backend | Packaged and restoration-checked; not deployed | [Backend pipeline](https://github.com/spellful777/Spellful2026/actions/runs/46557290940), [artifact](https://github.com/spellful777/Spellful2026/actions/runs/46557290940/artifacts/15444755047) |
| Native simulator | App build/install/launch and one local Xcode StoreKit purchase-and-restore test passed | [Simulator pipeline](https://github.com/spellful777/Spellful2026/actions/runs/46581495778) |
| App Store draft | PREPARE_FOR_SUBMISSION; selected build null; zero screenshots; review details absent; zero subscription groups | [Read-only inspection, attempt 2](https://github.com/spellful777/Spellful2026/actions/runs/46580988454/attempts/2) |

Build 13 identity:

- Bundle: `com.spellful.app`; Apple app ID: `6839234489`.
- Signed source: `fd0ccf2da05a205ebe5a70c2b78dd063eded36e6`.
- API origin: `https://spellful.com`.
- Native web-asset SHA-256: `5f80748aebe5d3b8f08b1ffb1fcbe5690a0a7b41aa23a2d907c80fcf1b768b27`.
- Matching backend package commit: `902685444f72762c6482955324e5b38da600b241`.
- Backend archive SHA-256: `40c9d70238297ebe1084e313b194532c82e5a629fe7e4454af069f5a565cd12e`.

The signed pipeline passed full TypeScript, five release/status tests, 46 regression tests, web build, Capacitor sync, archive/export/upload and processing verification. Apple confirmed VALID at 7:12 p.m. Phoenix on November 30.

The backend pipeline passed full TypeScript, 142 tests in 18 files, six TLS preflight tests, pinned Linux media-tool execution, 618 compiled-file checks and clean/warm restoration. These checks did not deploy hosting or establish a live database TLS connection.

The simulator ran exactly one `testMonthlyPurchaseAndRestoreInXcode` case, lasting 9.855 seconds with zero failures. It exercised the Capacitor NativePurchases bridge, product lookup, purchase, signed transaction, finish, restore and account token against local Xcode StoreKit. It did not verify Apple Sandbox, production purchases or live backend entitlements. Live-account provisioning was skipped.

## Source changed after build 13

Before this checkpoint, the durable release head was `f2473643a46486bd36e16a15aabb9a31f70481c2`, tree `4b3347d10577237111b315b35f7f5ffe328a5771`.

At the last read on December 1, staging `codex/godaddy-production-start` was `fbff07ce714a9f96a3b0368a3fbd79c5e7742b9d`. It includes 36 commits after the former common base `a4fc258383487e76d4adefa9303e82a8cc4ec566`, including the free Folklore Library, private Grimoire saves, WitchTok guidance, navigation/discovery and footer changes. Build 13 does not contain these newer commits.

A local no-commit merge of that staging head into the release branch completed its source conflict resolution. Thirty-eight focused checks passed for server entry, advertising declarations/plugin, public sitemap and folklore data; full TypeScript also passed after the later deletion work. The execution environment disconnected before a merge commit, package, signed build or upload could be created.

**The combined merge and final passwordless-deletion buffers are not part of this checkpoint commit.** Their exact final contents cannot currently be retrieved. Do not infer that passing local checks establish the contents of this Git tree, and do not mark build 14 as uploaded. The prior local workspace may be recoverable after environment restoration; otherwise those changes require reconstruction and new validation.

## Exactly recovered screenshot repair

The five screenshot files were recovered from recorded patch operations against immutable release contents. Their recovered tree was `a0e62ff81fd9c2ed1a5a13d14d43d02bc9aa8a2c`. The checkpoint preserves these exact files:

- `.github/workflows/app-store-screenshots.yml`
- `qa/ios/screenshots/SpellfulScreenshots.swift`
- `qa/ios/screenshots/ReadinessWindow.swift`
- `qa/ios/screenshots/ReadinessWindowTests.swift`
- `qa/ios/screenshots/README.md`

Recorded change totals match the final pre-disconnection diff: +3/−3, +41/−34, +28/−0, +25/−1 and +14/−6 respectively. No application source was reconstructed as part of this recovery.

[Capture run 46580988466](https://github.com/spellful777/Spellful2026/actions/runs/46580988466), using build-13 application source, failed. iPhone Home and Moon produced useful diagnostic images, but explicit application termination stalled teardown; Tarot encountered an accessibility IPC timeout; another case failed during shared Home readiness. The iPad boot took roughly six minutes, then captured Home before teardown stalled until the deadline. There is no complete validated submission set, and no images were uploaded to Apple.

The recovered repair:

- Uses one continuous Home → Tarot → Moon → Spell Library journey per device with one launch and no explicit `app.terminate()`.
- Uses a cached accessibility snapshot for error/loading text and intersects text frames with the visible WebView viewport; invalid, empty or infinite viewports fail closed.
- Preserves a 45-second readiness deadline, two observations separated by two seconds, an actually hittable heading and foreground/keyboard/alert checks.
- Uses actual failure count for failure diagnostics.
- Moves capture to the `macos-26` runner and prepares candidate number 14.

Nine Python checks, YAML parsing and whitespace validation passed before disconnection. The added Swift coverage comprises nine timing/content scenarios, but it has not been compiled or executed on macOS. No capture run was launched for this checkpoint. Existing diagnostic images are not approved submission assets.

## Interrupted passwordless-deletion work: reconstruction record

The implementation below passed local checks but its final source and test files are currently unavailable. This section records behavior and boundaries for recovery; it is not a substitute for the source or a claim that it has shipped.

### Intended behavior

Credential accounts retain current-session Better Auth password verification and require an explicit successful response. Passwordless members request an eight-digit email confirmation sent only to their current database email.

The verifier is HMAC-bound to user ID, session ID, email and deletion action. The existing verification table is used; the primary key is `del-` plus the first 32 hexadecimal characters of SHA-256 over `spellful-account-deletion:` plus user ID. The identifier is `spellful:account-deletion:<userId>`. Compact JSON remains within the existing 255-character value column and records version, hourly window, attempts, sends, last-send time, expiry, binding and verifier.

User-row locking serializes requests even before a challenge exists. The code allows five attempts and three sends per hour across sessions, a 60-second resend interval, and at most ten minutes of validity bounded by the hourly window. It rechecks session ownership/expiry and the credential set under lock. A credential fingerprint protects password verification from a concurrent credential change.

Failed attempts are committed before surfacing the failure. Code consumption, deletion scheduling and audit insertion share one transaction; audit failure rolls everything back. Failed email delivery invalidates only the exact issued verifier, retains quota consumption, and does not log codes or addresses.

Cancellation checks state, invalidates the challenge and records its audit atomically. The 30-day cancellation period remains. The status endpoint returns only the confirmation method and scheduled time, never the password fingerprint.

Same-origin and JSON guards protect writes, including validation of forwarded protocol and malformed Host values before deriving the origin. Native transport routes only the exact deletion and confirmation paths through authenticated Capacitor HTTP, using the API origin.

A shared panel serves both account privacy and security screens, reloads scheduled status, supports password/code confirmation, checks successful server responses and reports failed cancellation. Closing the confirmation form clears local input without cancelling an already scheduled deletion in another session.

### Files that need recovery or reconstruction

New files:

- `src/server/lib/account-deletion-confirmation.ts`
- `src/server/lib/account-deletion-request.ts`
- `src/server/lib/account-deletion-confirmation.test.ts`
- `src/server/api/account/delete/GET.ts`
- `src/server/api/account/delete/confirmation/POST.ts`
- `src/components/AccountDeletionPanel.tsx`
- `src/components/AccountDeletionPanel.test.tsx`

Modified files:

- `src/server/api/account/delete/POST.ts`
- `src/server/api/account/delete/DELETE.ts`
- `src/pages/account.tsx`
- `src/pages/account/security.tsx`
- `src/lib/native-api.ts`
- `src/lib/__tests__/native-api.test.ts`
- `src/server/lib/account-deletion.integration.test.ts`

The root integration also registered GET `/api/account/delete` and POST `/api/account/delete/confirmation` in `src/server/entry.ts`; the confirmation route used the sensitive-account limiter.

### Validation and an unresolved cleanup issue

Thirty local tests passed across four files: 18 route/service cases, six panel cases, three native transport cases and three existing deletion-scheduler cases. Five optional MariaDB cases were skipped. The transactional fixture exercised actual MySQL-dialect handler/service SQL on disposable SQLite; it did not prove live InnoDB concurrency. Full TypeScript passed. No real member account, email or live database was used.

**A concrete cleanup gap remains:** the new verification row has no foreign key, and the existing permanent account purge does not remove this identifier namespace. The requested correction was not applied before disconnection. Add exact-identifier deletion inside the existing locked purge transaction. Verify that only the target account's challenge is removed, other members and namespaces remain, and a failed user deletion rolls challenge removal back. Add the optional MariaDB fixture assertions without representing skipped database tests as executed.

Live email delivery, native authenticated confirmation, cancellation/expiry and any enabled Sign in with Apple revocation still require verification.

## Other interrupted build 14 preparation

Local workflow edits had prepared build number 14 for signed upload and draft-selection tooling and added deletion/UI/native/sitemap/folklore tests to appropriate gates. Those edits, apart from the recovered screenshot workflow, are not included here. Do not run a selection workflow against an assumed build 14.

The combined server-entry resolution retained staging canonical sitemap/robots/SSR behavior and private utility handling, while preserving release deletion/media schedulers, advertising-declaration rejection and no-store community responses. Reconcile both sides again if recovery is unavailable.

The merge temporarily selected staging's generated hosted archive files solely to resolve index conflicts. They were not a valid package for the combined source. Always regenerate a backend package after source reconciliation; do not deploy either set of merged archive files as the new candidate.

The local listing draft added this free feature description:

> Explore folklore and mythology, follow related learning paths and privately save entries to your Grimoire with a free account.

That listing change and its synchronized JSON/review copy need recovery or reapplication. They have not been written to Apple. Keep Spellful Plus at the agreed optional $4.99/month product `com.spellful.plus.monthly`, with no annual plan, trial or additional tier. Core tools, education and community remain free; the present paid scope is cosmetics.

## Apple access and current draft state

The latest read-only check, December 1 at approximately 8:34 a.m. Phoenix, reconfirmed build 13 VALID and IN_BETA_TESTING with export compliance clear. Version 1.0 was PREPARE_FOR_SUBMISSION, selected build null, and release type AFTER_APPROVAL.

Both screenshot APIs reported zero assets; App Review details were absent; the privacy-policy URL and primary category were missing; inspected age answers were unset; and there were zero subscription groups. The missing subtitle and secondary category are optional fields, not independent submission blockers.

[Build-selection run 46551816821](https://github.com/spellful777/Spellful2026/actions/runs/46551816821) verified the exact draft/build and then received HTTP 403 on the selection write. [Subscription preparation 46551816748](https://github.com/spellful777/Spellful2026/actions/runs/46551816748) received HTTP 403 while inspecting availability and stopped before any write. The precise permission/cause is unverified; there is no evidence that an unsigned agreement is the cause. No denied operation was retried through an alternate endpoint.

The secure Apple Account sign-in request was cancelled. There is no verified authenticated browser session, and browser control is now unavailable. Resume through legitimate authorized access when available; do not request an Apple password or API private key in chat.

The existing credential can upload and manage internal TestFlight. An authorized App Store Connect web session may be sufficient to finish draft setup; key replacement is not automatically required. Actual reviewer contact details and durable private reviewer credentials remain needed.

## Remaining release gates and restart order

1. Restore or recreate an execution workspace. Inspect any surviving local merge and uncommitted buffers before overwriting them. Fetch both current branches again; preserve changes made after the heads recorded here.
2. Recover/reconstruct the combined staging and release source, complete deletion challenge cleanup, regenerate aligned listing drafts and run meaningful source/database checks. Protected database files remain governed by their existing instructions.
3. Build, package and upload the current signed candidate and matching backend; verify Apple processing and actual source/web-asset identity. Build 14 is only a proposed next number and must be checked for availability again.
4. Run the repaired native capture, inspect complete readiness evidence and every export visually, and verify native user flows.
5. Complete authorized App Store draft access and set up the single agreed subscription, listing, age/privacy declarations and real review contact/account details.
6. Deploy through the user's established publication process and verify the live backend identity. The user retains control of live publication.
7. Verify real Apple Sandbox purchase/restore/renewal/expiration against the matching backend and server-allowlisted review accounts. Local Xcode StoreKit success does not satisfy this gate.
8. Complete objectionable-content filtering and staffed moderation, hosted deletion/provider revocation, and the privacy/runtime vendor checks.
9. Complete the provider-supported database TLS rollout. The strict helper/preflight and 17-file patch are prepared; the patch remains unapplied because protected generated runtime files require a supported configuration route or explicit owner exception. Live certificate/hostname verification remains untested. Current runtime connections must not be described as fixed.
10. Review the concrete final submission and release behavior before activating production paid billing. The user previously required confirmation for irreversible production paid-billing activation, and AFTER_APPROVAL can cause release after acceptance.

Current live website revision could not be newly verified from this environment. A failed public request is not proof that the site is down. No live deployment, public App Review submission or production paid-billing activation was performed.
