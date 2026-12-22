# Spellful social release

## App Review notes for the updated build

Spellful connects witches, pagans and spiritual practitioners through member posts, friend connections and shared activities. Home opens directly to conversations. Tarot and astrology remain optional personal tools.

1. Launch without signing in to read public Sparks. Open Forums to browse discussion topics.
2. Sign in with the review account provided in App Store Connect. In Discover, choose Interests and save topics. Use Discover to follow a member. Return to Home and select Following.
3. On Home, tap Post and choose an audience and reply permissions. Public Sparks from public profiles appear at the top of Home immediately. The Friends feed shows accepted Coven connections. Use the post menu to report content. Blocking is available on member profiles.
4. Tap Coven, then Coven Circles. Join an open circle or open a public gathering and respond to its poll. Host lets a public profile create a circle. Private groups use Messages.
5. Open Weekly ritual. Check off a practice and jump to the shared discussion. Completions stay on this device. Publishing a reply is optional.
6. Open My Altar from Home to see the daily horoscope and personal tools. Profile also links to the Grimoire and personal settings.

## Before submission

- Use the matching client and API together. Verify the hosted manifest and the iOS workflow checksums. For staging, build with the staging API origin. Select an unused build number before submitting.
- Test against the staging database. Verify the existing circle, membership, forum, poll, conversation source and write receipt tables. Confirm the public forums `witches-lounge` and `moon-magic-rituals` exist.
- Use two dedicated test accounts. Verify public, restricted, blocked and reported content in both directions, media moderation, handling of reports, published support, account deletion and notification privacy. Text filters cover selected threats and scams only. Confirm moderation staffing.
- Verify signed iPhone and iPad builds, including StoreKit and restoration. Capture the six screens in the submission kit using consented content. The separate guest-only capture suite covers four public screens. Review every image before upload.
- Confirm the app name, category, age rating, privacy disclosures, subscription terms, support URL and review credentials in App Store Connect. Keep credentials out of source control. Send only the App Review notes above after verifying the flow in the submitted build.
