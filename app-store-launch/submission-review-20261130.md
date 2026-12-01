# Spellful — App Store submission package

Prepared November 30, 2026 (America/Phoenix), and updated after signed build 13 reached internal TestFlight. Source inspection started at `032f8c7e26f85b6a40060b0b0f517b36a6000a98`; the signed candidate is `fd0ccf2da05a205ebe5a70c2b78dd063eded36e6`. This package records the verified upload and prepared submission materials. App Review submission, approval, live publication and actual device/backend verification remain separate unfinished steps. Current release identity and remaining gates are recorded in `IOS_RELEASE_READINESS.md`.

## Verified Apple status on November 30

The build-13 workflow and earlier read-only App Store Connect checks, using the existing GitHub `testflight` environment, established the following. The older draft-state observations are labeled separately from the new upload:

| Item | Observed status | Meaning |
| --- | --- | --- |
| Uploaded build 13 | Apple `VALID` at `2026-12-01T02:12:13Z`; What to Test verified; `Spellful Internal QA` assignment verified at `02:12:16Z` | [Signed run 46557290647](https://github.com/spellful777/Spellful2026/actions/runs/46557290647) succeeded. This was 7:12 p.m. November 30 in Phoenix; actual device and live backend checks remain. |
| App Store version 1.0, last observed before build-13 upload | `PREPARE_FOR_SUBMISSION`; no selected build | No public App Review submission is verified; refresh the draft state before selecting a build. |
| Previous uploaded build 12 | `VALID`; What to Test saved; internal QA group assignment verified | [Signed run 46548826513](https://github.com/spellful777/Spellful2026/actions/runs/46548826513) is superseded by build 13 for the current candidate. |
| Uploaded build 11 | `VALID`, `APP_STORE_ELIGIBLE`, `MISSING_EXPORT_COMPLIANCE` | Processing succeeded; export-compliance information is outstanding. |
| Uploaded build 9 | `usesNonExemptEncryption=false`; available for internal testing | An older testable build exists; its declaration is not a new compliance determination or proof it contains the latest changes. |

Build 13 was signed from `fd0ccf2da05a205ebe5a70c2b78dd063eded36e6` with native web-asset SHA-256 `5f80748aebe5d3b8f08b1ffb1fcbe5690a0a7b41aa23a2d907c80fcf1b768b27`. Its matching [backend workflow 46557290940](https://github.com/spellful777/Spellful2026/actions/runs/46557290940) passed TypeScript, 142 tests across 18 files, six database TLS tests, and compilation/restoration verification of 618 files. The package is persisted at commit `902685444f72762c6482955324e5b38da600b241`; packaging did not deploy it to the live host.

The [November 30 metadata check](https://github.com/spellful777/Spellful2026/actions/runs/46548826456) returned zero screenshots in both legacy sets and Asset Library placements, unset inspected age-declaration answers, and zero subscription groups. A later [safe metadata read](https://github.com/spellful777/Spellful2026/actions/runs/46551816619) also confirmed that the review-details record, en-US privacy-policy URL/subtitle and both categories are absent. Apple denied draft build selection with HTTP 403 and subscription setup stopped before any write on a separate 403 availability read. The [exact subscription draft plan](subscription-setup-plan.md), [privacy/age source review](privacy-age-review-20261130.md) and native screenshot workflow address these concrete gaps. Readiness changes after this snapshot are recorded in `IOS_RELEASE_READINESS.md`. API reports never expose reviewer credentials.

## 1. Listing fields

The canonical [English listing JSON](metadata/en-US.json) and [readable listing copy](metadata/listing-copy.md) now match this package. They preserve the existing name **Spellful** and supersede the old proposed rename and legacy description. They are prepared drafts, not saved Apple records. Subtitle, promotional text, marketing URL and secondary category are optional; an absent optional field is not itself a submission blocker. The primary category remains the existing **Lifestyle** proposal; no secondary category is selected by the draft.

Reuse the existing Spellful app record and `com.spellful.app`; do not create a replacement app. The repository currently targets version `1.0` and monthly product `com.spellful.plus.monthly`. Confirm both against App Store Connect before selecting the final build.

| Field | Prepared value | Verification still needed |
| --- | --- | --- |
| Name | Spellful | Preserve the existing registered name. |
| Subtitle | Tarot, Astrology & Community | Proposed copy; check the current saved subtitle before changing it. |
| Keywords | astrology,horoscope,zodiac,birth,chart,tarot,moon,witchcraft,natal,manifestation,grimoire,ritual | 96 ASCII bytes; uses the unchanged app name. |
| Support URL | https://spellful.com/about#support | Source contains `support@spellful.com`; verify the deployed page and monitored mailbox. |
| Privacy URL | https://spellful.com/privacy | Reconcile policy with actual data processing before filing labels. |
| Marketing URL | https://spellful.com/ | Verify the public page. |
| Terms URL | https://spellful.com/terms | Verify the public page and the applicable App Store EULA. |
| Category | Lifestyle | Existing proposal; verify the saved category. |
| Intended U.S. Plus price | $4.99/month | Confirm the App Store product; native purchase UI must use StoreKit's localized price. |

### Promotional text

Free tarot, astrology and moon tools meet a spiritual community. Find your Coven and make your profile your own with optional Spellful Plus.

### Description

Make room for your practice and your people.

Spellful brings tarot, astrology, moon magic and a spiritual community together. Explore the core tools for free, then create a free account to save your practice and connect with other members.

TAROT, ASTROLOGY & MOON MAGIC
Draw tarot cards, explore their meanings and save your readings. Discover birth charts, zodiac information, lunar phases, a moon calendar and ritual inspiration for personal reflection.

YOUR PERSONAL GRIMOIRE
Keep saved content in your Grimoire and return to the ideas that matter to you. Use the dream journal to record your reflections and explore the dream symbol library.

FIND YOUR COVEN
Follow members, build friendships through Coven requests and join community discussions. Share posts, reply, reshare and save favorites. Send messages subject to members' privacy settings. Reporting, blocking and account privacy controls are part of the free experience.

FREE CORE, OPTIONAL PERSONALIZATION
Core spiritual education, tarot readings, moon information, community participation and basic journaling and saving remain free. Some features require a free account.

Spellful Plus is an optional monthly subscription for personalizing your member profile: upload your own profile photo, choose additional curated Spellful banners, select profile accent colors and choose whether to display a supporter badge. Banner uploads are not offered.

SUBSCRIPTION INFORMATION
The localized subscription price is displayed before purchase. Payment is charged to your Apple Account. The subscription renews automatically unless canceled at least 24 hours before the current period ends. Manage or cancel it in your App Store account settings. Restore Purchases is available on the Plus page.

Privacy: https://spellful.com/privacy
Terms: https://spellful.com/terms

Astrology and divination are intended for personal reflection and entertainment.

### Scope of the purchase promise

The inspected `/plus` page and `src/content/pages/plus.json` promise custom avatar uploads, curated banner selection, profile accents and an optional supporter badge. They label gifting, alternate app icons, seasonal releases, custom private Grimoire collections, early access and annual membership as **planned, not available**. Do not advertise these as included in the submitted subscription. Creator applications are free and require manual approval independently of Plus; the planned marketplace has no Spellful commissions or listing fees. Do not describe a functioning marketplace checkout until it is implemented and tested.

## 2. App Review information

Use dedicated, ordinary member accounts with synthetic content. Do not use the owner's account, a staff account that bypasses payment checks, real private conversations, or a temporary password that expires during review. Enter credentials and reviewer contact details privately in App Store Connect, never in this repository. Supply a second synthetic member for messaging and relationship checks. If the subscription is included, provide access that lets reviewers exercise its purchase flow rather than only a permanently entitled account.

### Review notes draft

**Editorial draft — not upload-ready.** The following text and the canonical JSON `review_notes` still contain preparation instructions. Finalize actual device/OS results, matching live backend details, regional restrictions and privately supplied review access; remove editorial instructions before saving the final notes in App Store Connect. Build-13 processing does not verify these flows.

Spellful is a spiritual education and community app. Core tarot readings, moon information, community participation and basic journaling/saving are free. A free account is required for saved content and social features. Spellful Plus is an optional monthly auto-renewable subscription for custom profile photos, additional curated banners, profile accent colors and an optional supporter badge. Purchases use Apple's in-app purchase flow; Restore Purchases is on the Plus page. The product identifier is com.spellful.plus.monthly.

After signing in with the supplied review account, open Coven/Community for the feed, replies, sharing and community discussions. Coven denotes mutual friendships; following is separate. The Inbox opens messaging. Account > Customize Profile opens Profile Studio. The Plus page contains the purchase and restoration controls. Account > Privacy > Delete Account starts the account deletion flow; the app explains its 30-day cancellation period. About > Spellful support contains our support contact.

Use only the supplied synthetic accounts and content when testing messaging, blocking, reporting and deletion. The navigation details below identify the implemented routes. Add the final tested device/OS combinations, backend service details and any actual regional restrictions to these notes before submission.

### Source-backed navigation to confirm on the submitted build

| Task | Navigation / route | Expected verification |
| --- | --- | --- |
| Sign in | `/login` | Fresh install, relaunch and password-reset path work. |
| Tarot | `/tarot` | Draw/reveal and save a reading with a non-Plus account. |
| Astrology | `/birth-chart`, `/astrology` | Chart input and result render correctly on iPhone. |
| Lunar tools | `/moon-calendar`, `/moon-ritual` | Current data, page layout and actions work. |
| Saved items | `/grimoire`; saved posts use `/grimoire?saved=posts` | Saved content persists and respects its audience. |
| Feed and groups | `/community`; `/community?view=groups` | Text/media posts, replies, reactions and resharing work. |
| Coven requests | `/community?view=coven&tab=requests` | Both synthetic accounts see consistent request states. |
| Activity | `/community/notifications` | An item opens its actual destination. |
| Direct messages | `/messages` | Send, receive, reopen and preserve history on two devices. |
| Report content | Another member's post menu > Report post; reply menu > Report | The report reaches the moderation queue. |
| Message safety | Inbox conversation options > Block member; message options > Report | Block enforcement and reporting work beyond the UI. |
| Profile cosmetics | Account > Customize Profile; `/account/profile`, Look tab | Plus upload, curated banner, accent and Save Changes persist. |
| Plus purchase | `/plus` > Subscribe; Restore Purchases | Localized product loads; sandbox transaction grants the correct account access. |
| Account deletion | `/account` > Privacy > Delete Account; also `/account/security` | Request, confirmation, cancellation and scheduled purge work; test a disposable account. |
| Support / policy | `/about#support`, `/privacy`, `/terms` | Public URLs resolve and contact information is usable. |

Sources: `src/routes.tsx`, `src/lib/community-navigation.ts`, `src/pages/account.tsx`, `src/pages/account/profile.tsx`, `src/pages/plus.tsx`, `src/components/SparkActions.tsx`, `src/pages/community/post/[id].tsx`, `src/pages/messages.tsx`. This table records code paths, not a completed device test.

## 3. Privacy, age rating and screenshots

Privacy answers must include data collected through the embedded web experience and its providers. The following is a working inventory, not submitted labels:

| Observed feature | Apple disclosure area to evaluate |
| --- | --- |
| Registration, profiles and member IDs | Name, email address, user ID; purposes and account linkage. |
| Birth details and optional location | Location and other personal data actually transmitted/stored; distinguish birthplace input from current device location. |
| Posts, replies, journals and saved content | Other User Content; determine which data leaves the device and remains linked to an account. |
| Private messaging | Emails or Text Messages, including non-SMS messages; assess stored ciphertext and metadata accurately. |
| Avatars, photos and videos | Photos or Videos; include upload storage and third-party media behavior. |
| Plus transactions | Purchases and associated identifiers; do not claim to collect card details merely because Apple bills the user. |
| GIPHY, support, logs and analytics | Evaluate actual provider requests, support content, usage/diagnostics, identifiers and retention. |

`src/pages/privacy.tsx` still includes broad Google, Meta, LinkedIn and Microsoft advertising/analytics language. The [replacement privacy notice draft](privacy-notice-draft-20261130.md) and [App Privacy data map](privacy-data-map-20261130.md) reconcile the source without publishing new claims. Verify runtime providers, retention and consent behavior before applying either. The build-12-era server could inject AdSense through `airo-adsense.json`. The matching build-13 backend source disables that repository-controlled path and stale publisher declarations; its package is verified, but deployed source, hosting/edge injection and analytics still need live verification. The signed build-13 source also replaces the external authenticator QR request with local generation; actual device enrollment and the deployed web client remain to be checked. Group/system messages are not covered by the one-to-one encryption claim, and in-app social graphs and spiritual-path fields need explicit Apple disclosure review. Neither no-ad product intent nor encryption establishes “Data Not Collected.” Verify the final archive's Capacitor privacy manifest and required-reason API declarations. Determine export compliance from the actual encryption, including messaging/journaling.

For age rating, declare the implemented **user-generated content, messaging/chat and social-media** capabilities. Apple's September 2026 submission requirement includes social media. Do not select “social media disabled for users under 13” without the required age-range implementation. Let the truthful questionnaire determine the rating; the ordinary social-media option has a minimum 13+ rating. Review content-frequency answers and any higher minimum age in the Terms.

Use current native captures with synthetic content. Preserve the existing six-image order: 01 daily magic, 02 tarot, 03 Grimoire, 04 rituals, 05 calendar, 06 community. An additional profile/Plus capture can explain current cosmetics after purchase verification. Do not publish old handoff mockups with personal names or dated data as device evidence.

| Screenshot set | Accepted portrait examples | Requirement |
| --- | --- | --- |
| iPhone Dynamic Island, medium | 1179 × 2556 or 1206 × 2622 | Apple's current required iPhone set; follow App Store Connect's available scaling behavior. |
| iPhone Dynamic Island, large | 1290 × 2796 or 1320 × 2868 | Useful additional set; existing artwork size alone is not a native capture. |
| iPad 13-inch | 2064 × 2752 or 2048 × 2732 | Required when the submitted app supports iPad. |

JPEG/JPG/PNG, no alpha/transparency, one to ten screenshots per device size. App preview video is optional.

## 4. Open release gates

- **Current Apple state:** build 13 is Apple `VALID`, its What to Test text is verified, and it is assigned to `Spellful Internal QA`. The pre-upload check last showed version 1.0 in `PREPARE_FOR_SUBMISSION` with no selected build. A prior attempt to select build 12 was denied with HTTP 403. Resolve authorized editing access and refresh the version/build state before selecting the current candidate; the build-13 upload did not establish selection or public App Review submission. Verify the selected build's export compliance and distribution eligibility. TestFlight availability is separate from App Store submission.
- **Matching live backend:** the signed source and matching backend package are identified above. Deploy through the established hosting process, preserve existing member data, read the live build identity and prove build 13 uses the intended production services. The package workflow does not verify live deployment, the public privacy page, hosting/edge configuration or account flows.
- **Build eligibility:** the signed build-13 workflow passed the required SDK checks and Apple processing. Verify the final selected version/build remains eligible before submission.
- **StoreKit review path:** Apple reviews IAP in Sandbox. The release source now keeps Production strict by default and permits fully verified Sandbox transactions for dedicated ordinary review accounts explicitly listed in the server-only `APPLE_SANDBOX_REVIEW_USER_IDS` allowlist. This requires the correct numeric `APPLE_APP_ID`, `APPLE_STORE_ENVIRONMENT=Production`, deployment of the updated verifier, and the Sandbox notification URL pointing to `/api/plus/apple-notify` on that backend. Removing an account from the allowlist revokes its Sandbox entitlement. No live configuration was changed by this package. Verify purchase and restoration on the submitted app/backend; a local StoreKit configuration test does not establish that path. Verify product/group availability, Paid Apps Agreement, renewals/refunds and server notifications; submit the first IAP with the app version.
- **Safety:** reporting and block routes exist. Demonstrate objectionable-content filtering and moderation handling as well; length/file validation and a report button alone do not establish all of guideline 1.2.
- **Deletion:** verify scheduled purge covers associated data/uploads and all supported login types; verify Apple token handling if Apple login is enabled. A scheduled timestamp alone is not evidence of completed deletion.
- **Device behavior:** complete the focused checks in the navigation table, including media selection, keyboards, safe areas, relaunch and denied-permission behavior, using signed build 13.
- **Submission materials:** reconcile privacy policy/labels, age answers and export compliance; confirm legal ownership/category/availability; supply current native screenshots, durable review access and accurate reviewer notes. Uploading this document does not complete these fields.

## Official Apple references

- [Submit an app](https://developer.apple.com/help/app-store-connect/manage-submissions-to-app-review/submit-an-app)
- [Current SDK minimum](https://developer.apple.com/news/upcoming-requirements/?id=04282026a)
- [App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/)
- [Configure IAP for review in Sandbox](https://developer.apple.com/help/app-review/before-submitting-for-review/configure-in-app-purchases/)
- [App Store Server API environments](https://developer.apple.com/documentation/AppStoreServerAPI)
- [Account deletion](https://developer.apple.com/go/?id=ar-ad-support)
- [App Privacy Details](https://developer.apple.com/app-store/app-privacy-details/)
- [Third-party SDK requirements](https://developer.apple.com/support/third-party-SDK-requirements/)
- [2026 social-media declaration](https://developer.apple.com/wwdc26/guides/app-store/)
- [Age rating questionnaire](https://developer.apple.com/help/app-store-connect/manage-app-information/set-an-app-age-rating/)
- [Screenshot specifications](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications/)
- [Complete review information](https://developer.apple.com/help/app-review/before-submitting-for-review/complete-review/)
- [Export compliance](https://developer.apple.com/help/app-store-connect/manage-app-information/determine-and-upload-app-encryption-documentation/)
