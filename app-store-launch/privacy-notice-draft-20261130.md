# Spellful privacy notice — replacement draft

Prepared November 30, 2026 (America/Phoenix), with baseline inspection at `a3fb160a3d2efe0a063412f7eb665cb2ee7300c5`. **Unpublished draft.** Signed build 13 from `fd0ccf2da05a205ebe5a70c2b78dd063eded36e6` is now Apple `VALID`; What to Test and assignment to `Spellful Internal QA` were verified in [run 46557290647](https://github.com/spellful777/Spellful2026/actions/runs/46557290647). The matching backend package is verified, but live deployment, the public privacy page, hosting/edge behavior and actual device flows remain pending. This document does not change `src/pages/privacy.tsx`, App Store privacy labels, or the live privacy policy.

The customer-facing text below removes unsupported generic claims about job applications, income/marital status, and named advertising networks. It distinguishes encrypted direct messages from group and system messages. The operational checks after the draft must be resolved before publishing it; an unverified privacy promise must not become a public statement by copying this file.

---

# Spellful Privacy Notice

Spellful provides spiritual tools and a member community through spellful.com and the Spellful app. This notice describes the information used to provide accounts, saved content, social features and optional Spellful Plus membership.

## Information you choose to provide

**Account and profile information.** When you register or edit your account, we receive the information you submit, such as your email address, display name, username and profile choices. Optional profile fields include a biography, pronouns, an area or location, spiritual path, interests, social links and profile images. Your privacy settings control the intended audience for profile information and social activity.

Some optional information, including spiritual practices and the content you share, can reveal personal beliefs or other sensitive details. Choose what you want to include and check the audience before sharing.

**Astrology and saved practice.** Birth-chart and compatibility tools use the birth details you enter. Information saved to your account can include dates, times, birthplaces, chart information, readings, intentions, notes, bookmarks and journal entries. Compatibility records can also contain another person's name and birth details that you supply. Only add another person's information when you have permission to do so.

**Community content and connections.** We store the posts, replies, reviews, photos, videos, reactions and other content you submit, together with the account and conversation information needed to display them. We also keep the member relationships you create, such as follows, Coven connections, blocks and message requests. Coven refers to mutual friendships; following is a separate relationship.

Publicly shared content can be viewed, copied or reshared by other people. Changing a setting or deleting the original does not remove copies someone else has already saved.

**Messages and the dream journal.** The one-to-one member messaging feature encrypts message content on the device before sending it to Spellful. We still store information needed to operate messaging, including the participating accounts, encrypted content, message times and delivery state. Group-chat messages and official or system-generated messages use different storage and are not covered by the same end-to-end encryption claim.

The dream vault encrypts protected dream fields on the device using your journal passphrase. Account information and entry metadata, such as dates and moon phases, are separate from that encrypted content. Other saved Grimoire content is not automatically covered by the dream-vault encryption. Keep your device and passphrase secure; losing the passphrase can prevent access to encrypted entries.

**Support, safety and applications.** When you contact support, report content, or apply for a creator or organization role, we receive the information and attachments you submit. We use them to respond, investigate reports or review the application.

**Purchases.** Apple processes purchases made through the iOS App Store. Spellful receives the transaction and subscription information needed to verify purchases, provide Plus access and process subscription updates. This includes product and transaction identifiers, subscription status, relevant dates and the connection to your Spellful account. Apple handles payment-card information for these purchases.

## Information used to operate the service

Account sessions and security records can contain your IP address, browser or device information, sign-in times and account identifiers. We use these records to maintain sessions, troubleshoot problems and protect accounts.

We store feature activity needed to operate the service, such as read or delivery states, saved items, notification preferences, moderation history and membership status. Administrators can review service activity and aggregated counts to understand reliability, participation and support needs.

The website and app use local storage and cookies for functions such as authentication, saved preferences and device-held encryption material. Browser controls can clear stored data, but doing so may sign you out or remove access to locally held messaging keys.

## When other services receive information

**Hosting and email delivery.** Spellful uses its hosting and email infrastructure to store account data, serve the app and deliver requested account or service messages. The providers operating that infrastructure process the information necessary for those services.

**GIPHY.** Opening the GIF picker or searching for a GIF makes requests to GIPHY. GIPHY receives your search text and the network information associated with those requests. Loading a GIF can also contact the service hosting that media.

**Birthplace lookup.** Searching for a birth city uses OpenStreetMap's Nominatim service. The city text and network request information are sent to that service to find location coordinates.

**Fonts and linked media.** Displaying the interface can load fonts from Google's font services. Images, videos, profile links or other content hosted on an external service can cause your device to contact that service when loaded or opened.

**Apple.** App Store billing and subscription management are handled by Apple under its own terms and privacy practices.

An outside service may have its own retention and privacy practices. Review the provider's notice before using a feature or following an external link.

## How we use and share information

We use information to provide and personalize the features you choose, manage accounts and purchases, deliver notifications, answer support requests, maintain the service and handle safety or abuse reports.

We share information with other members according to the feature and audience you select, and with providers needed to operate the relevant service. We may disclose information when required by a lawful request or when necessary to protect the rights and safety of members or the service.

Selecting an optional email category allows Spellful to send messages in that category. You can change email preferences in your account or use the unsubscribe controls provided in applicable emails. Essential account and security messages are handled separately.

## Your choices and deletion

Use your account controls to edit profile information, adjust visibility, manage contact and notification preferences, block members and report content. Account settings provide a data-export feature. That export covers the categories shown by the export tool; contact us if you need help with other account information.

You can request account deletion through Account > Privacy > Delete Account. The app explains a 30-day cancellation period. After that period, the account becomes eligible for the scheduled deletion process.

Cancel an App Store subscription in your Apple subscription settings. An account-deletion request and an App Store subscription cancellation are separate actions.

## Security

We use access controls and technical safeguards designed to protect information. Encryption protects specific features as described above; it does not mean that every kind of account or service data is hidden from Spellful. No device or service can guarantee complete security.

## Children

Spellful is not directed to children under 13. If you believe a child has provided information in violation of this notice, contact us so we can investigate. The App Store age rating is determined separately from the app's eligibility rules.

## Changes and contact

We will post revisions to this notice and update its effective date. If a change materially affects how information is handled, we will provide appropriate notice.

For privacy requests, contact legal@spellful.com. For product support, use https://spellful.com/about#support.

---

## Required verification before turning this draft into the public notice

1. **Retention and deletion:** finalize the deletion and retention language against verified live behavior. Confirm the complete account/data/media purge, the six-hour scheduler on the actual host, any retained transaction or moderation records, backup retention and provider deletion responsibilities. The 30-day grace period is source-backed; an all-data-deleted-in-30-days promise is not.
2. **Runtime providers and tracking:** the build-12-era server could inject AdSense from a runtime manifest. The matching build-13 backend source disables that repository-controlled manifest/script path and blocks stale publisher-declaration files in its serving modes. Its package is verified; live deployment is not. Verify the deployed revision and inspect hosting/edge configuration, rendered HTML and network traffic for independent injection or older code. Confirm any consented legacy analytics and Academy metrics behavior before completing Apple purposes or tracking answers. This source change does not establish an analytics-free or tracker-free service, “no data collection,” or “no third parties.”
3. **Authenticator secrecy:** the build-12-era source constructed an external QR-image request containing the TOTP enrollment URI. The verified signed build-13 source uses local QR generation in `TwoFactorSettings.tsx` with password-confirmed enrollment. Confirm the complete enrollment flow on a device and verify deployment of the web client. Successful signing, upload and Apple processing do not establish those live results.
4. **Geographic processing and vendor terms:** verify the actual hosting/email providers, processing locations, contractual restrictions and retention. Do not preserve the old template's U.S.-only operations/availability claim without evidence.
5. **Contacts and scope:** verify legal@spellful.com and support@spellful.com are monitored. Confirm the legal controller/contact details appropriate to the territories actually selected for launch.
6. **Age and enabled features:** confirm the membership eligibility rules, provider login and enabled account-security features against the submitted app. Do not claim Apple Declared Age Range checks or parental controls that are absent.
7. **Apple consistency:** use the same final data inventory for the public notice, App Privacy labels, reviewer notes and in-app disclosures. No declaration was filed by preparing this text.

## Source evidence

- Account/profile storage: `src/server/db/schema.ts`; `src/server/api/account/profile/PATCH.ts`; `src/server/api/account/astrology/PATCH.ts`; `src/server/api/signup-meta/POST.ts`.
- Social graph and activity: `src/server/db/schema.ts`; `src/server/api/admin/engagement/GET.ts`; `src/server/api/admin/messaging/analytics/GET.ts`.
- One-to-one encryption and metadata: `src/lib/dm-crypto.ts`; `src/server/api/conversations/[id]/messages/POST.ts`.
- Group/system exceptions: `src/server/api/groups/[id]/messages/POST.ts`; `messages.systemMessage` in `src/server/db/schema.ts`.
- Dream encryption scope: `src/lib/dream-crypto.ts`; ordinary Grimoire fields in `src/server/db/schema.ts`.
- GIPHY: `src/components/CommentGifPicker.tsx`.
- Birth-city lookup: `src/pages/birth-chart.tsx`; compatibility records in `synastryPartners`.
- External fonts: `src/styles/globals.css`.
- Email and consent: `src/server/email.ts`; `src/server/api/account/email-consent/POST.ts`.
- Data export and deletion: `src/server/api/account/export/GET.ts`; `src/server/lib/account-deletion.ts`.
- Build-13 local authenticator setup: `src/components/TwoFactorSettings.tsx`; `src/pages/account.tsx`.
- Build-13 backend disabling of repository-controlled advertising: `src/server/adsense-manifest.ts`; `src/server/entry.ts`; `export-plugins/no-advertising-plugin.ts`; `vite.config.ts`. Hosting/edge behavior requires separate inspection.

## Apple references

- [App privacy details](https://developer.apple.com/app-store/app-privacy-details/)
- [App Review Guidelines, section 5.1.1](https://developer.apple.com/app-store/review/guidelines/)
- [Account deletion](https://developer.apple.com/support/offering-account-deletion-in-your-app/)
