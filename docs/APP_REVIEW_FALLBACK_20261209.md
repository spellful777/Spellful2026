# App Review fallback candidate — 2026-12-09

Status: **draft, do not deploy or submit.** Base: 801f2d4bc367dc80c091bbda1878542d3e3c3b0e. This branch is independent of the existing GoDaddy staging work. Do not replace production or reset existing member data. Do not update App Store Connect before the owner authorizes a fallback submission.

## Changes included
- Exact authentication origin allowlist. Configure BETTER_AUTH_URL and, if needed, comma-separated BETTER_AUTH_TRUSTED_ORIGINS with exact HTTPS origins; no wildcards. Non-production loopback must be configured explicitly. Known staging preview is included only with AIRO_PREVIEW=true. Verify actual hosting environment before deployment.
- Generic authentication service errors; no database setup instructions in public responses.
- Guest landing page emphasizes Sparks and Coven, with direct public feed access. Dashboard onboarding introduces Sparks, Coven and Grimoire.
- Draft community-first listing in app-store-launch/metadata/community-first-fallback.json. Confirm every claim against the actual candidate before use. Do not replace the submitted listing or use mock screenshots.

## Evidence observed (source inspection, not production certification)
- Server entry configures Helmet, HSTS, request size limits, and authentication, API, messaging, upload and report rate limiters. Confirm each limiter is mounted on actual routes in standalone and hosted modes and validate proxy trust.
- Auth config requires email verification and 12-character passwords, supports TOTP and sets secure production cookies.
- DM client uses ECDH and AES-GCM, stores exportable private JWK in browser localStorage with global keys. Assess cross-account/device isolation, key replacement, plaintext fallback, attachments, group messages, notification previews, and key authenticity. Do not claim universal E2EE. Do not rotate or delete existing keys without tested migration and recovery.
- Dream vault uses AES-GCM and PBKDF2 (310000 iterations), supports plaintext legacy data, and leaves metadata visible. Verify default/optional behavior, migrations, locked state, backup and recovery; do not claim all journal entries are encrypted.
- App Review guideline 4.3(b) differentiation remains discretionary. No statement that Apple identified a security breach.

## Mandatory release gates — all pending until independently verified
- [ ] Reconcile with latest staging branch; ensure no lost member data, changes or compiled assets. Rebuild production bundle, sync iOS, use a separate staging backend and synthetic fixtures.
- [ ] npm ci; npm run type-check; npx vitest run src/lib/auth/trusted-origins.test.ts; full suite; npm audit --omit=dev --audit-level=high; review moderate advisories and lockfile. No forced upgrades or automatic deployment. Record logs and exceptions.
- [ ] Verify exact trusted origins, sign-in, email OTP, password reset, Apple login if enabled, session renewal, logout, 2FA, role enforcement, unauthorized request rejection, CSRF/XSS/SQL injection defenses and rate limits.
- [ ] Use two synthetic members and anonymous session to test public/Coven/private post, profile, journal and message isolation; test blocked users, cross-account keys, and session persistence. Confirm private information excluded from search, notifications and logs. Review encryption against the observations above.
- [ ] UGC guideline 1.2: effective objectionable-content filtering before publication or moderation workflow as applicable, visible report and block controls for posts/replies/messages/profiles, report queue and prompt escalation, published support contact and community standards. Test on-device, not merely source presence.
- [ ] Review spell/herb content for hazardous instructions, health claims and age-appropriate content. Confirm privacy policy, App Privacy declarations, privacy manifest, retention/deletion, in-app account deletion, and export compliance.
- [ ] Real iPhone and iPad: reviewer credentials, first launch, sign-in, onboarding, Sparks, Coven, reporting/blocking, shared readings, journal, Academy, accessibility and crash-free navigation. Use StoreKit sandbox to verify Plus purchase, cancel, restore, entitlements, subscription disclosures and expiration. Use current configured price.
- [ ] Capture real native screenshots/video: (1) Sparks feed (2) Coven & member discovery (3) share a reading as a Spark (4) Academy & resource library (5) Grimoire (6) moderation/privacy. No personal data; no unimplemented features.
- [ ] Native enhancements: optional Face ID journal lock with tested recovery, home-screen WidgetKit moon/reading widget with opt-in non-sensitive data, push notification permission and deep links with private previews off, Coven cosmic update cards with opt-in chart sharing and accessible reduced-motion interaction. These are planned, not implemented by this candidate; do not advertise until verified.
- [ ] Owner approval, then isolated deployment, post-deployment smoke tests, exact build/commit traceability, signed archive and TestFlight verification. Do not submit while appeal active unless owner explicitly chooses that path.

## Suggested reviewer route
Open the public Sparks feed without an account. Sign in using the designated synthetic reviewer account supplied in App Review notes (never commit credentials). Discover a member/topic, follow or invite, share a reading to Sparks, review the moderation controls, and save a reading into Grimoire. Explore Academy and the integrated tools. Record exact labels on the final build. Explain 4.3(b) differentiation through the integrated social and educational workflow, not a claim that no competing app exists.

Guidelines: https://developer.apple.com/app-store/review/guidelines/
