# Spellful privacy and age declarations: source review

Prepared November 30, 2026. This is a review worksheet, not an assertion that Apple has accepted the declarations.

## Observed App Store Connect state

The [read-only status run](https://github.com/spellful777/Spellful2026/actions/runs/46548826456) returned an existing age declaration for version 1.0, but its current social-media, messaging, user-generated-content, parental-controls, age-assurance, unrestricted-web-access, advertising and shared-location answers were unset. No age rating was returned. No screenshot was present in either legacy screenshot sets or Asset Library placements.

## Answers directly supported by the current implementation

| Question | Supported answer | Source and reason |
| --- | --- | --- |
| Social media | Yes | The Coven/community feed lets members publish, react, reply and reshare content; see `src/pages/community` and `src/server/api/community`. |
| Messaging and chat | Yes | The Messages routes support private and group conversations. Encryption does not remove the messaging capability. |
| User-generated content | Yes | Posts, replies, uploaded images/videos, profiles and spell reviews are contributed by members. |
| Social media disabled for under-13 users using Apple age-range checking | No implementation found | No Declared Age Range API integration was found. Do not claim this exception. |
| Parental controls / age assurance | No implementation found | Account authentication, password checks and moderation are not parental controls or age assurance. |

Apple currently requires the social-media answer, and social-media functionality normally results in a minimum age rating of 13+. The final rating still depends on the full questionnaire and actual content. Do not invent a rating or answer the content-frequency questions without reviewing the submitted app.

## Content questions that still need a product-content review

Review the actual tarot artwork, articles, spells, wellness language, user-contributed content and outbound browsing behavior before completing the remaining questionnaire. In particular, assess horror/fear themes, mature or suggestive themes, nudity in artwork, violence or weapon imagery, profanity, medical/treatment claims, health/wellness material, contests and unrestricted web access. A spiritual theme alone does not establish a particular answer or exemption.

## Privacy evidence and unresolved claims

- Accounts and profiles store identifying information; account/session identifiers, community content and subscription verification are tied to a member. App Privacy cannot be declared as simply “Data Not Collected.”
- Direct-message and dream-journal content uses client-side WebCrypto. The source does not justify claiming that all account, profile, purchase or usage metadata is encrypted end to end or never collected.
- The native Plus implementation uses StoreKit, with the price supplied by Apple. The application server verifies subscription transactions and retains entitlement records. Do not claim that Spellful collects payment-card details merely because Apple processes payment.
- The current routed `src/App.tsx` does not mount the legacy CookieBanner component. No active Google/Meta/LinkedIn/Microsoft advertising tracker was identified in the inspected client imports. This is source evidence, not a full runtime network audit or a claim about the hosting provider's independent services.
- `src/pages/privacy.tsx` still contains broad template language about advertising partners, demographic data, employment applications and payment-card collection. Those statements need reconciliation with the actual service before making matching App Privacy answers. The app's privacy URL and support contact should also be checked on the deployed backend.
- Profile photos and Spark media need the current backend cleanup changes. New responses can stop serving deleted/unreferenced files, but existing browser/CDN copies created under the former long cache policy cannot be retroactively removed by a code change alone.
- Passwordless account deletion and any enabled external-provider token revocation remain unverified. The normal routed login/signup flow is email/password, but the backend email-OTP plugin can support passwordless sign-in.

## Community moderation evidence

Report, block and moderator hide/unhide paths exist. Submitted spells use a pending-review state. The current direct community post/reply/media publishing paths do not establish a general server-side objectionable-content filter. GIPHY's browser picker rating is not equivalent to server enforcement of every submitted image or GIF URL. This remains a concrete App Review readiness gap under Guideline 1.2; the report/block controls should not be represented as a complete filtering system.

## Owner review and verification

Before final App Review, confirm the complete content questionnaire and the actual data types/purposes/linkage in App Privacy against the submitted binary and deployed backend. Confirm the public privacy text reflects the service providers actually in use. No declarations were changed by this worksheet.

## Official references

- [Age-rating questionnaire social-media questions](https://developer.apple.com/news/?id=tlur8uvi)
- [Age-rating values and definitions](https://developer.apple.com/help/app-store-connect/reference/app-information/age-ratings-values-and-definitions/)
- [App Review Guidelines, including 1.2 and 5.1.1](https://developer.apple.com/app-store/review/guidelines/)
- [Offering account deletion in your app](https://developer.apple.com/support/offering-account-deletion-in-your-app/)
- [App privacy details](https://developer.apple.com/app-store/app-privacy-details/)
