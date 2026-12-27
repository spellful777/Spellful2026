# Spellful Social App Review guide

Use this walkthrough only after testing the selected iOS archive against its deployed backend. This guide is a release-preparation document, not a statement that the app is approved or ready to submit. Keep demo credentials in the private App Review Information fields in App Store Connect.

## App positioning

Spellful Social is a community-first social networking app. Its primary value is helping people discover one another, publish posts, follow conversations, form mutual connections, participate in topic communities, message one another and organize gatherings. Astrology, tarot, witchcraft and spiritual practice are interest areas within the community—not the app's sole purpose.

## Suggested reviewer notes

Spellful Social helps people find and connect with a community around shared interests. Members can browse public discussions, discover and follow other members, create posts with audience and reply controls, participate in topic forums, use private and group messaging, and organize gatherings with RSVP polls. Members can also form mutual Coven connections and save useful community posts to a personal Grimoire. Spiritual practices, astrology and tarot are optional interest areas and are not required to use the social features.

On the welcome page, **Browse the public community** opens guest discussions. Sign in with the demo login supplied in App Review Information. The following actions use a free account. Exact labels and paths below must be checked against the submitted binary; update this guide if the UI differs.

1. Open **Discover** and browse member profiles and public community content while signed in. Follow a member and inspect the feed's following/community views.
2. Open **Post**. Compose a short test post, inspect the audience selector and reply controls, and publish only using the prepared fictional demo account. Verify the post appears in the intended feed and not in a restricted audience.
3. Open **Coven** and demonstrate member discovery, mutual connection requests, topic forums and activity. Explain that followers and mutual Coven connections are separate relationships if the current build exposes both.
4. Open **Messages** and demonstrate a private conversation and a group conversation using prepared demo accounts. Verify a newly sent message appears on both test accounts.
5. Open a scheduled community gathering and use **Discuss & RSVP**. If the current build permits hosting, inspect the gathering form and RSVP poll using fictional test data.
6. On another member's post, use its menu → **Report**. Open that member's profile menu → **Block**. Verify the reported item reaches the moderation queue and that blocked members cannot continue unwanted contact or view restricted interactions. Use **Profile → Privacy → Restricted Members** if present to inspect restricted accounts.
7. Open **Profile → Security → Delete account** and inspect the account deletion flow. Members with a password enter it. Members who joined with an email code or a sign-in provider receive an emailed code. Use a disposable test account for a confirmed deletion test; verify the stated cancellation window and final purge behavior against the backend.
8. Optionally demonstrate a weekly community ritual, guided breathing, personal progress checklist and Grimoire. Completing a private exercise must not publish personal information without the member's action.
9. If the optional monthly Spellful Plus product is enabled in the submitted build, demonstrate the purchase and restore flow with an Apple sandbox account. Verify the displayed price, subscription duration, terms and restore behavior. Do not imply that core community features require Plus.

Support: https://spellful.com/about#support  
Privacy policy: https://spellful.com/privacy  
Community safety: https://spellful.com/community/help/safety

## Guideline 4.3(b) differentiation

Lead the review with the social network itself: member discovery, public and following feeds, member-created posts, audience and reply controls, mutual connections, forums, private and group messaging, gatherings and RSVP polls. Demonstrate a complete social loop: discover a member, follow or connect, join a discussion, publish a post to a chosen audience, and continue the conversation. Spiritual tools and content enrich the community but are not the primary reason the app exists.

Do not describe a feature as available unless it is present and working in the submitted archive and deployed backend. Avoid screenshots or promotional language that make the app appear to be only a tarot, horoscope or single-purpose spiritual utility.

## Release blockers and pre-submission verification

- **User-generated content safety:** Verify that objectionable material is filtered before it is posted, that users can report content and receive timely moderation, that abusive users can be blocked, and that published contact information is reachable. Test posts, replies, profiles, bios, forums, group messages, direct messages and every other user-generated surface.
- **Photo and video moderation:** The existing account-rules change documents that text is filtered but uploaded photos and videos are not screened. Do not submit with unrestricted user media uploads unless effective pre-publication media moderation is implemented and tested. Otherwise disable photo/video uploads and verify the controls are unavailable in the submitted binary and backend. Do not rely on a report button as a substitute for pre-publication filtering.
- **Moderation operations:** Verify reports reach a staffed moderation queue, response ownership and escalation are defined, prohibited content is removed, repeat offenders can be restricted, and appeals/contact paths work. Test block, unblock and restricted-member behavior across all relevant surfaces.
- **Account lifecycle:** Test account deletion from inside the app, identity confirmation, cancellation window, final deletion/purge and any retained data disclosures. Confirm the flow works for accounts without a password where applicable.
- **Privacy and age:** Confirm the age gate, privacy policy, terms, community rules, data collection, third-party SDK disclosures, tracking answers, permissions and App Store privacy labels match the exact binary and production backend.
- **Core social functionality:** Test guest browsing, signup/sign-in, member discovery, follow/unfollow, mutual connection requests, feeds, posting, audience controls, replies, forums, private/group messaging, gatherings, RSVP, notifications, reporting and blocking on clean test accounts.
- **Store listing:** Confirm the app name is **Spellful Social** in App Store Connect and in the installed app where the platform displays it. Confirm subtitle, description, keywords, screenshots, preview, primary category (**Social Networking**), secondary category (**Lifestyle**, if appropriate), age rating and support URL match the product. Check current Apple character limits and screenshot specifications.
- **Purchases:** If Plus is included, test purchase, restore, cancellation messaging, current price and subscription terms in sandbox. Core community participation must remain available without a subscription if that is the product promise.
- **Build and service:** Record the exact version, build number, source commit, iOS scheme, backend environment and tested devices. Test the release archive—not only a web preview—and keep the production backend, demo account and reviewer support contact available throughout review. Check crash-free launch, sign-in, session persistence, network failures and server load.
- **Native extras:** Only mention widgets, Live Activities, Siri shortcuts or Apple Watch support if the submitted archive includes those targets and they have passed real-device tests. See [the scheme and device instructions](../ios/App/COMPANIONS.md).

Use [en-US.json](metadata/en-US.json) for the proposed listing and [What to Test](testflight-what-to-test.txt) for the TestFlight plan. No App Store submission or approval is implied by this document.

## Screenshot and preview plan

Capture the actual running release app with fictional demo accounts. Prioritize social networking rather than tarot or astrology.

| Order | Screen | Show in the actual capture |
| --- | --- | --- |
| 01 | Home / community feed | Member-created posts, meaningful discussion and visible interactions |
| 02 | Discover | Member profiles and shared interests |
| 03 | Post | Composer with audience and reply controls visible |
| 04 | Coven | Mutual connections and community discovery |
| 05 | Forums or Messages | A real topic discussion or private/group conversation using demo data |
| 06 | Gatherings | A future gathering with its RSVP poll |
| 07 | Optional practice | Weekly ritual or Grimoire as a supporting feature, not the lead |

Check [Apple's current screenshot specifications](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications/) for each supported device family. Exclude test logins, personal data, private messages and notification banners. Review screenshots against [Guideline 2.3.3](https://developer.apple.com/help/app-review/guideline-reference/2-3-3-screenshots) and check [App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/) before submission.
