# Spellful web release • December 22, 2026

**Published and verified.** [PR #38](https://github.com/spellful777/Spellful2026/pull/38) moved the GoDaddy project serving [spellful.com](https://spellful.com) from `9ffcf36` to [`560f100`](https://github.com/spellful777/Spellful2026/commit/560f100044e57c62ac5b242f848b8a7d45fd2b16). GoDaddy reported a healthy build and OK for the published site and infrastructure. [Exact file inventory](peer-release-files.md) · [Full diff](https://github.com/spellful777/Spellful2026/compare/9ffcf365625b01588332c950a9d59e031f55b6b8...560f100044e57c62ac5b242f848b8a7d45fd2b16)

| Evidence | Observed result |
|---|---|
| Published source branch | `codex/godaddy-production-start` matched `main` at `560f100044e57c62ac5b242f848b8a7d45fd2b16` |
| Public package | [Build marker](https://spellful.com/spellful-build.json) returned revision `f259840f0d635e77976230ce264b9205841da7d0`, matching the merged archive manifest. The previous package reported `a65ed2a7`. |
| Public package SHA-256 | `e8ae79abb7a06d2405aad8f256803805a27c5fa364f11c2bca5127a626343335` |
| Production API | [Health check](https://spellful.com/api/health) returned `status=ok` at `2026-12-22T22:24:11.550Z`. This endpoint did not expose the running API commit. |
| Signed-out checks | [Community](https://spellful.com/community) displayed its signed-out view. [Terms](https://spellful.com/terms) displayed the child safety and reporting section. |
| Packaged revision | [Final PR checks](https://github.com/spellful777/Spellful2026/actions/runs/51179948952) passed TypeScript, the inbox upgrade, hosted packaging and restore, 146 tests across 15 files, and 66 more across nine files. |
| Database | Disposable MySQL 8.4.13 with 114 synthetic prior tables passed both startup runs, duplicate recovery, consent, concurrent count deduplication, cancellation, preservation at day 29 and two purge passes at day 31. No production purge exercise was performed. |
| Browser coverage | Playwright listed 81 project and case combinations. Authenticated browser runs require independent data and sessions. They are outside the 212 passed checks. |
| Native coverage | The [iOS simulator workflow](https://github.com/spellful777/Spellful2026/actions/runs/51179948950) did not pass. Its simulator job was cancelled. No native release, store certification or real push delivery was verified. |

The instructions below distinguish deployed evidence from checks still to run. The deployed package is immutable. The separate QA branch includes proposed follow-up work for revision reporting, counters, content checks and test isolation. These follow-up edits are outside the published build. Use the release record above when comparing deployed behavior.

## Implementation and migration map

| Track | Files and expected behavior |
|---|---|
| PR #38 • Private delivery | `src/pages/messages.tsx`, `src/server/lib/dm-access.ts`, `dm-delivery.ts` and `src/server/api/messages/[id]/PATCH.ts` keep restored trash private, reject direct delivery from trash, lock the conversation, and deduplicate both client sends and draft consumption. Keep the server checks active during UI rollback. |
| PR #38 • Identity and access | `src/pages/u/[username].tsx`, `src/server/lib/dm-permissions.ts`, `dm-visibility.ts` and `message-alert-policy.ts` coordinate the `?with=` handoff, request eligibility, relationship checks, alert filtering and visibility. Existing accepted history remains available for reporting and removal. |
| PR #38 • Rooms and safety | `src/server/api/groups/`, `src/server/lib/group-access.ts`, `group-handover.ts` and `src/components/PeerSafety.tsx` separate invitations from membership, apply rejoin cutoffs, transfer ownership and require a confirmed block. |
| Discovery and performance | `src/pages/circles.tsx`, `src/server/lib/member-search.ts`, `src/hooks/useCommunityPost.ts`, `src/components/CommunitySocial.tsx` and `src/server/api/community/posts/[id]/replies/GET.ts` address visibility-aware search, bounded paging, restoration and keyboard navigation. |
| Safety and measurement | `src/server/lib/peer-safety.ts`, `peer-terms.ts`, `peer-triage.ts`, `peer-metrics.ts` and `src/lib/peer-contract.ts` cover author attribution, rules receipts, case ordering and ownership, alert thresholds, first response and aggregate-only reporting. |
| Startup | `src/server/db/migrate-startup.ts` calls `inbox-migration.ts` and `peer-migration.ts`. Compare both to `schema.ts`. The inbox adds a unique (conversation, sender, source draft) key, history and read cutoffs, and session-bound push state. Peer changes widen report target type and add owner, first response, escalation, alert and queue fields. They add `user.peer_verified_at`, `peer_hides`, `peer_rule_acceptance`, `peer_enrollment`, `peer_funnel_daily` and `peer_safety_daily`. Repeated startup must preserve existing decisions and drafts. |

## Evidence boundary

[CI run 51178902678](https://github.com/spellful777/Spellful2026/actions/runs/51178902678) passed for `f259840f0d635e77976230ce264b9205841da7d0`. The upgrade job passed the inbox upgrade twice, TypeScript, 146 tests in 15 files and the hosted build and restore comparison. The peer job passed 66 tests in nine files and rehearsed 114 synthetic prior tables on MySQL 8.4.13. Startup passed twice. Concurrent reciprocal signals counted once, opt-out and expiry checks passed, cancellation and day 29 preserved records, and both day 31 purges passed. The job removed the test database.

These results apply to that source revision. Capture replacement job links and artifact hashes after source changes. Playwright listing, a simulator compilation and a successful package restore each prove different things. Record browser, physical device, provider, store and deployed-build results independently. Leave any unobserved result open.

## Candidate and deployment identity

- [ ] Record UTC time, operator, release branch and full SHA, hosted package source SHA, deployment SHA, package hash and CI job links. Archive the file-level comparison and migration diff. Record the last known good build and the database restore point, owner and recovery procedure.
- [ ] Verify the deployment’s actual database and media isolation. GoDaddy Preview and Published can share the production database. Run write, deletion and synthetic fixture checks only in an independent environment. Never point the rehearsal at the public service or a live database replica containing member records.
- [ ] On a clean candidate checkout, verify the hosted package and verify that no runtime source files changed between the package revision and the deployment revision. A release commit containing only packaged output can have a different SHA.

```sh
git rev-parse HEAD
git diff --name-status 9ffcf365625b01588332c950a9d59e031f55b6b8 HEAD
git diff 9ffcf365625b01588332c950a9d59e031f55b6b8 HEAD -- src/server/db/
git diff --check 9ffcf365625b01588332c950a9d59e031f55b6b8 HEAD
node --version
npm ci --ignore-scripts --no-audit --no-fund
node_modules/.bin/tsc --noEmit --pretty false
node --import tsx scripts/verify-peer-db.ts --check
```

Use [the database rehearsal](peer-db-proof.md) for the disposable full startup and purge. In the GitHub Actions run for the candidate require both `upgrade` and `peer-rehearsal`. The first generates `Spellful-verified-inbox`. In a separate clean checkout with the candidate’s hosted files, verify the actual archive without rebuilding over it.

```sh
node --input-type=module <<'JS'
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {restoreHostedBuild} from './scripts/hosted-build.mjs';
const m=JSON.parse(readFileSync('scripts/hosted-build/manifest.json','utf8'));
assert.match(m.sourceRevision,/^[a-f0-9]{40}$/);
assert(restoreHostedBuild());
assert(restoreHostedBuild({complete:true}));
console.log(JSON.stringify({source:m.sourceRevision,sha256:m.sha256}));
JS
node --check dist/server.bundle.mjs
```

Set `CHECK_ORIGIN` to the intended origin without a trailing slash. Use public read-only checks with no credentials. Record the web revision and hash, API status and compiled revision independently. Compare both to the package and hosting deployment record. If a marker is absent or null, obtain the precise running revision from the provider before signing off.

```sh
set -eo pipefail
curl -fsS -H 'Cache-Control: no-cache' "${CHECK_ORIGIN}/spellful-build.json" | jq '{revision,packageSha256}'
curl -fsS -H 'Cache-Control: no-cache' "${CHECK_ORIGIN}/api/health" | jq '{status,revision,timestamp}'
```

For each signed iOS build record the bundle ID, build number, target, API origin, source commit and web asset hash from `ios/App/App/public/ios-release.json` written by `scripts/ios-release-manifest.mjs`. Compare those to the installed build and the deployment record. For any Android release record the equivalent signed build provenance, version code and actual backend. Do not infer native provenance from the website.

## Playwright execution

Use the [discovery](../qa/peers/discovery.md), [inbox](../qa/peers/inbox.md), [media](../qa/peers/media.md) and [safety](../qa/peers/safety.md) fixture briefs. Each project needs its own fresh fixture for every case, including T11a–d. Prepare A, B, C and STAFF only as required. Keep signed-in storage state, IndexedDB and fixture variables outside Git and CI artifacts. Use private, access-restricted directories. Block real outbound mail, push and media delivery at the service level. Browser interception cannot isolate server-side jobs.

```sh
npm --prefix qa/peers install --no-package-lock --ignore-scripts --no-audit --no-fund
npm --prefix qa/peers run browsers
npm --prefix qa/peers test -- --list --reporter=list
```

The four spec files declare 27 cases for T01–T24, or 81 invocations across desktop Chromium 1440×960, WebKit 390×844 and narrow Chromium 320×800. The priority sequence is T07, T08, T04, T05, T06, T10, T11a, T11b, T11c, T11d, T12, T19. Then run T01, T02, T03, T09, T13–T18 and T20–T24. Reset the database, media fixtures, session files, sink counts and isolated rate counters between cases. The runner never seeds or resets them automatically.

For each execution inject `PEER_BASE_URL`, `PEER_STATE_DIR`, `PEER_SYNTHETIC_ONLY=yes` and fixture-specific variables. Use a loopback web origin or a verified independent `https://staging.spellful.com`. The storage path is `$PEER_STATE_DIR/<project>/<scenario>/<actor>.json`. Use a project name of `desktop`, `phone` or `narrow`. Example for a single prepared case in Bash, with `EVIDENCE_DIR` set to an external restricted output directory.

```sh
set -eo pipefail
umask 077
project=desktop
scenario=T07
qa/peers/node_modules/.bin/playwright test --config qa/peers/playwright.config.ts \
  --project="$project" --grep "^.*${scenario}[^a-z0-9]" \
  | tee "$EVIDENCE_DIR/$project-$scenario.jsonl"
jq -es --arg p "$project" --arg s "$scenario" \
  'length==1 and .[0].project==$p and .[0].scenario==$s and .[0].status=="passed"' \
  "$EVIDENCE_DIR/$project-$scenario.jsonl"
```

Preserve project, case, status and duration only in test output. For each relevant action, independently capture method, route template, status, elapsed time, aggregate before and after counts and notification sink deltas. Never capture headers, cookies, tokens, IDs, raw URLs, search terms, message text, ciphertext, report notes, request bodies, storage files, database dumps, private screenshots or traces. Keep build fingerprints in the release record separately from analytics.

## API and database acceptance

| Cases | Routes | Expected delta in the synthetic fixture |
| --- | --- | --- |
| T01–04 | `GET /api/community/people`, `/api/users/search`, `/api/community/search`, `/api/profile/:username`, `/api/circles` | Hidden members and private groups yield zero eligible matches. Search and profile navigation create zero sends. Failed loads retain retry controls. |
| T05–06 | `POST /api/groups`, `/api/groups/:id/invite`, `/api/groups/invitations/:id/accept` or `/decline`, `/api/groups/:id/leave`, `GET /api/groups/:id/messages` | Creation adds one active host and pending invitations. Acceptance adds one active member. Duplicate acceptance adds zero. Departure removes access. Rejoin excludes earlier history. A remaining group has one admin. |
| T07, T09, T13 | `POST /api/conversations/:id/messages`, `PATCH /api/messages/:id`, `GET /api/conversations/:id/messages/since`, `GET /api/notifications/summary` | Trash to sent returns 409. Restore produces a private draft and zero recipient, badge, stream or push increments. Explicit delivery and replay produce one sent row and at most one eligible alert. A later draft survives. Check edits, personal hides and shared deletion on the peer device. |
| T08, T21, T24 | `PATCH /api/account/privacy-settings` and `/api/messaging/privacy`, `POST /api/conversations`, `/api/share`, `/api/message-requests/:id/accept`, `GET /api/stream/messages` | Compare both persisted audience values and relationship transitions. Denials create zero sends or push. Requests add one pending row. Verify suppression of presence, typing and receipts. Count reads and reconnects at zero, 50 and 100 conversations. |
| T10–12 | `POST /api/community/blocks`, `DELETE /api/blocks/:userId`, `PUT /api/community/hides`, `PATCH /api/conversations/:id/state`, `POST /api/community/reports`, `/api/messages/:id/report` | Failed writes leave state unchanged and retryable. A confirmed block removes pending contact and visible content across tabs. Verify one pending case per target, correct author, staff assignment and response timestamps. Run the SLA boundary checks in the safety brief. |
| T14–17, T22–23 | `GET /api/community/posts`, `GET/POST /api/community/posts/:id/replies`, `POST /api/community/posts/:id/like`, `POST /api/profile/:username/guestbook` | Verify revoked media access, no duplicate page rows, stable anchor, focus, inert content, retained throttled input and one persisted reaction or reply on retry. |
| T18–20 | `GET/POST /api/community/acceptance`, `GET/POST/DELETE /api/account/delete`, `PUT/POST /api/community/measurement`, `GET /api/admin/peer-metrics` | Decline yields zero new rule receipts. Acceptance and replay add one versioned receipt. Capture account deletion counts per the DB brief. Verify one opt-in connection and suppression below ten. |

## Independent sign-off

- [ ] **Database and rollback.** Record the exact schema diff, dry-run engine and SQL mode, duplicate check, recovery point and restore rehearsal. Stop on index conflicts. Preserve old records. If rollback is needed, keep the guarded API and additive schema. Disable messaging writes if guard availability is uncertain. Repeat T07, T08 and T10 before restoring writes.
- [ ] **Devices.** Verify two linked phones, key loss and recovery, offline retry, foreground and background reconnect, lock-screen privacy, opted-in push, denied permission, block, sign-out and account switch. Confirm no delivery to an old account. Check deletion with the app uninstalled and account recovery from a plain browser.
- [ ] **Accessibility and performance.** Exercise keyboard-only focus trapping, Escape and opener restore, VoiceOver, TalkBack, 320 px layout and 200% zoom. Record normal text contrast at least 4.5 to 1 and UI contrast at least 3 to 1. Measure field p75 CLS separately for media-rich feed and thread navigation, with platform, collection period and sample size. Target 0.10 or less. A lab run alone cannot establish field p75.
- [ ] **Store review.** On each submitted binary verify visible Terms and rules, filtering, report receipt, block, unblock, the moderation response process, in-app deletion and the Play web link `https://spellful.com/account/security?manage=deletion`. Check `/terms`, `/community/help/safety` and `/privacy` while signed out. Verify monitored `support@spellful.com` routing, child-safety owner, reporting process and escalation coverage. Test reviewer demo access in a clean session. Supply credentials only via store review fields. Match Apple privacy disclosures, Play Data safety, audience and age declarations to observed data handling. Distinguish service-readable group content and shared cards from encrypted direct messages.
- [ ] **Analytics.** Verify `schema_version=1`, allowlisted event dimensions, rejected extra properties, opt-in, decline, expiry and revocation. Check separate `funnel` and `safety` summary queries and suppression at nine versus visibility at ten. Confirm operational safety counters remain separate from the optional discovery funnel. Review short-lived enrollment cleanup at day 14.
- [ ] **Decision.** For each check record UTC time, actor role, build, environment, actual outcome, evidence location and accountable owner. Mark passed, failed or unverified. Any unresolved item needs an explicit disposition before claiming store readiness.
