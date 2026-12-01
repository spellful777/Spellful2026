# Spellful App Privacy data map

Prepared November 30, 2026 (America/Phoenix), with baseline inspection at `a3fb160a3d2efe0a063412f7eb665cb2ee7300c5`. Signed build 13, from `fd0ccf2da05a205ebe5a70c2b78dd063eded36e6`, is now Apple `VALID`; What to Test and assignment to `Spellful Internal QA` were verified in [run 46557290647](https://github.com/spellful777/Spellful2026/actions/runs/46557290647). This is an evidence worksheet for completing Apple App Privacy, not an uploaded declaration. The matching backend is packaged, but live deployment, the public privacy page, hosting/edge behavior and actual device flows remain unverified. See `IOS_RELEASE_READINESS.md` for release identity and review the deployed services before saving final answers.

Apple's definition of collection includes off-device data accessible beyond servicing a real-time request. Its categories also cover web-view traffic, in-app social graphs and religious/philosophical information. Encryption alone does not settle whether account-linked data is collected. [Apple's definitions](https://developer.apple.com/app-store/app-privacy-details/)

## Build 13 changes and live verification boundaries

- **Authenticator setup:** the build-12-era source could send its enrollment URI to an external QR-image service. The verified signed build-13 source uses `TwoFactorSettings.tsx` to generate a QR image locally and confirm enrollment. Apple processing and source/bundle identity are verified; actual enrollment on a device and deployment of the web client still need confirmation.
- **Repository-controlled advertising:** the matching build-13 backend source disables loading/activation of the legacy AdSense manifest, removes that script from server rendering and blocks stale publisher-declaration files in the repository serving modes. The backend package passed its build and verification workflow; its live deployment, older deployed code and hosting/edge injection remain separate verification items. The change does not establish that analytics, tracking, or third-party requests are absent.

## Source-backed candidates

| Apple data area | Concrete source evidence | Likely purpose / linkage to verify |
| --- | --- | --- |
| Name, Email Address, User ID | Registration/user table, username/display name, optional recovery email, session account IDs | Account operation; linked to the member. Marketing purpose also applies where email is used for opted-in promotional categories. |
| Sensitive Info | Explicit spiritual-path and practice fields: `witchPath`, `practiceLabels`, spiritual interests. These may describe religious/philosophical beliefs. | Profile display, community discovery and personalization; linked. Do not assume these are exempt because entry is optional. |
| Contacts | Stored Coven/follow relationships form an in-app social graph. | Social functionality and discovery; linked. This does not imply device-address-book access. |
| Other User Content | Posts/replies, reviews, biography, reading notes, saved entries, chart/birth details and compatibility records | Feature operation and personalization; linked when saved. Birth details and a supplied partner's details are not equivalent to current GPS access. |
| Photos or Videos | Custom avatars, community image/video uploads | Sharing and profile personalization; linked. Review whether any separate audio features or voice-message payloads are actually enabled. |
| Emails or Text Messages | One-to-one encrypted payloads plus participants/timestamps; group `content` and official/system messages stored readable | Messaging, delivery and safety. Group/system messages must not inherit a blanket end-to-end encryption claim. |
| Purchase History | Apple transaction/product identifiers, status and entitlement records associated with a member | Plus entitlement and fraud prevention; linked. Card details processed solely by Apple are a separate question from these records. |
| Product Interaction / Other Usage Data | Read/delivery state, reactions, saves, profile choices, activity/engagement counts, signup source, email-consent history | Functionality, personalization and the actual measured service analytics. Review each purpose instead of assigning all purposes to every field. |
| Diagnostics / identifier classifications | Session and login records contain IP address and user agent; server error and security events exist | Security and diagnostics; account linkage can remain. Classify IP use according to its actual purpose, not automatically as precise location. |
| Customer Support | User-submitted support material, reports and creator/organization applications | Support, safety and application handling. Evaluate any optional-disclosure exception against all Apple criteria rather than assuming it. |

## Fields requiring additional inspection

- **Location:** optional profile area and stored birth-city/coordinate records are present. Determine the correct location/other-data classification from the saved precision and use. A separate “we never collect location” answer is not supported by a lack of GPS permission.
- **Device ID:** push-subscription endpoints and their keys are stored where web push is enabled. Verify whether identifiers qualify and whether they are present in the submitted native experience; no IDFA collection was established by this review.
- **Search History and third parties:** GIPHY search and Nominatim city search leave the device. Check provider retention and purposes. A transient request alone does not establish retained search history; neither can provider behavior be ignored.
- **Phone Number and external-provider identifiers:** schema fields exist, but schema presence alone does not prove collection in the enabled release flow. SMS controls are disabled in the inspected account UI; check actual auth configuration and routes.
- **Health information and Audio Data:** journals, content and feature settings may allow sensitive material. Verify actual structured collection and enabled voice/video behavior before selecting or excluding these categories.
- **Tracking / advertising:** the matching packaged backend disables the repository-controlled AdSense path, but does not establish a final “No tracking” answer. Confirm deployment of that source, inspect rendered HTML/network traffic and hosting/edge configuration, and assess any analytics plus media, font and location providers. Do not apply build-13 source findings retroactively to build 12 or an older live revision.
- **Retention:** ordinary account deletion, associated media, group/system content, backups, receipts and moderation retention need a verified live map. The existing export contains selected profile/community/relationship data; do not describe it as a complete export of every stored record.

## Private completion record

Record the inspected binary/build, deployed backend revision, runtime provider inventory, final purposes and linkage decisions, and who confirmed the answers. Keep any raw member examples, reviewer login data, tokens and private account settings outside the repository. Do not infer unlinked data solely because a dashboard displays aggregate counts.

## Source references

`src/server/db/schema.ts`; `src/server/api/account/profile/PATCH.ts`; `src/server/api/account/astrology/PATCH.ts`; `src/server/api/signup-meta/POST.ts`; `src/server/api/account/export/GET.ts`; `src/server/lib/account-deletion.ts`; `src/server/api/groups/[id]/messages/POST.ts`; `src/server/api/conversations/[id]/messages/POST.ts`; `src/lib/dm-crypto.ts`; `src/lib/dream-crypto.ts`; `src/server/lib/plus-entitlement.ts`; `src/components/CommentGifPicker.tsx`; `src/pages/birth-chart.tsx`; `src/styles/globals.css`; `src/components/TwoFactorSettings.tsx`; `src/server/adsense-manifest.ts`; `src/server/entry.ts`; `export-plugins/no-advertising-plugin.ts`; `vite.config.ts`; `src/lib/academy-metrics.ts`; `src/server/api/admin/engagement/GET.ts`; `src/server/api/push/subscribe/POST.ts`.

## Official references

- [Apple data categories, purposes, linkage and tracking](https://developer.apple.com/app-store/app-privacy-details/)
- [Manage app privacy](https://developer.apple.com/help/app-store-connect/manage-app-information/manage-app-privacy/)
