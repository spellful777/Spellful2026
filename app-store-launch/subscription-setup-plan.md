# Spellful Plus: Apple subscription draft and release plan

Prepared November 30, 2026 (America/Phoenix). This package implements the previously chosen single monthly product. It separates draft configuration for Sandbox testing from customer sale availability and production billing activation.

## Exact offering

| Setting | Value |
| --- | --- |
| Existing app bundle | `com.spellful.app` |
| Subscription group reference name | `Spellful Plus` |
| Group display name, English (US) | `Spellful Plus` |
| Subscription reference name | `Spellful Plus` |
| **Permanent product ID** | **`com.spellful.plus.monthly`** |
| Product type | Auto-renewable subscription |
| Duration | One month; API `ONE_MONTH` |
| Price anchor | United States (`USA`), US dollar (`USD`), customer price **`4.99`** |
| Price plan type | `UPFRONT`, paid at the start of each one-month period |
| Group level | `1`, the only subscription in the only group |
| Family Sharing | Disabled |
| Product display name, English (US) | `Spellful Plus` |
| Product description, English (US) | `Custom avatars, premium banners, accents and a badge.` |
| Description length | 53 characters |
| Annual plans, other tiers, trials, offers | None in this setup |
| Customer sale territories | **Unselected.** The US price anchor does not select a launch market. |
| App availability | Read and preserve its existing configuration. |

The description matches `src/content/pages/plus.json` and `src/lib/storekit.ts`: Plus supplies a photo uploaded from the member's device, selection from curated profile banners, profile accents, and an optional supporter badge. Core learning, Library, tarot, moon information, community, basic journaling, and safety/account tools remain free. Banner uploads, gifting, annual plans, marketplace access and commissions are not included in this product's promise.

Apple's current `SubscriptionPlanType.MONTHLY` means monthly installments of a **12-month commitment**. That is a different offering. This plan uses `ONE_MONTH` duration with `UPFRONT` pricing. [Apple pricing workflow](https://developer.apple.com/documentation/appstoreconnectapi/configuring-subscription-prices-across-territories).

## Authenticated execution result

The [draft preparation run 46551816748](https://github.com/spellful777/Spellful2026/actions/runs/46551816748) stopped before any write: the app-availability read returned HTTP 403, and the preflight guard refused incomplete inspection. No group, product, metadata version, localization or price was created. The final safe read-back still showed zero groups. This is an access blocker, not the hypothetical price/territory gate described below. The exact credential role or cause of Apple's denial is unverified. Resume with an authorized App Store Connect account/key that has the necessary access; do not remove the guard or blindly retry mutations.

## Observed state and what remains unknown

The successful [read-only metadata run 46548826456](https://github.com/spellful777/Spellful2026/actions/runs/46548826456) reported **zero subscription groups**. Consequently no subscription resource ID or canonical US$4.99 price-point ID has been verified. The same run found no App Store screenshots and unset inspected age-rating answers; subscription setup does not resolve those separate submission gates.

Apple's price-point endpoint is scoped to an **existing Apple subscription resource ID**. It cannot resolve the intended product before that record exists. The helper never synthesizes an opaque price-point ID or substitutes the developer-facing product ID for Apple's resource ID. After a draft exists, it reads all pages for `USA` and `UPFRONT`, checks `USD`, and requires exactly one price point whose customer price is precisely `4.99`. [Price-point endpoint](https://developer.apple.com/documentation/appstoreconnectapi/get-v1-subscriptions-_id_-pricepoints).

The read-only helper also enumerates current app territory availability, existing subscription products, draft versions and localized metadata, configured prices, and subscription plan availability. It logs a restricted projection, without reviewer credentials, contacts, review notes, private keys, or raw API errors. A failed or incomplete read is reported as unavailable, never zero.

## Draft setup that existing authorization covers

The user's earlier chosen group, product ID and monthly price authorize configuring this exact draft for testing. Apple explicitly states that Sandbox testing does not require submitting an In-App Purchase for review. TestFlight purchases run in Sandbox and incur no real charge. Draft creation is therefore separate from approving customer billing. [Apple TN3186](https://developer.apple.com/documentation/technotes/tn3186-troubleshooting-in-app-purchases-availability-in-the-sandbox) · [Sandbox testing requirements](https://developer.apple.com/documentation/storekit/testing-in-app-purchases-with-sandbox).

**Product-ID permanence still applies to a draft.** After saving the product, its identifier cannot be edited or reused within the app even after deleting the original record. The spelling above is the existing identifier embedded in Spellful. Do not create a temporary identifier, duplicate monthly product, or replacement group. [Apple product identity rules](https://developer.apple.com/help/app-store-connect/reference/in-app-purchases-and-subscriptions/in-app-purchase-information/).

The local apply helper can make only these operations, in order where needed:

| Operation | Exact endpoint and content | Required verification |
| --- | --- | --- |
| Resolve the app and inspect existing resources | GET requests only; bundle must equal `com.spellful.app` | Exactly one app; no conflicting group or product |
| Create the missing group | `POST /v1/subscriptionGroups`; reference name `Spellful Plus`, relationship to the resolved app | Re-list app groups and verify the returned ID and name |
| Create the missing product | `POST /v1/subscriptions`; ID `com.spellful.plus.monthly`, name `Spellful Plus`, period `ONE_MONTH`, level `1`, `familySharable: false`, `availableInAllTerritories: false`, relationship to the verified group | Re-list products; verify ID, period, draft state and empty sale availability |
| Fill an existing unset duration | `PATCH /v1/subscriptions/{id}` with only `subscriptionPeriod: ONE_MONTH` | Allowed only on the matching unsubmitted draft with no existing duration; re-read afterward |
| Create missing group metadata draft | `POST /v1/subscriptionGroupVersions`; relationship to the verified group | Version is `PREPARE_FOR_SUBMISSION` |
| Add missing group localization | `POST /v2/subscriptionGroupLocalizations`; `en-US`, name `Spellful Plus`, relationship to the draft version | Read back exact locale/name; use the default app name |
| Create missing product metadata draft | `POST /v1/subscriptionVersions`; relationship to the verified subscription | Version is `PREPARE_FOR_SUBMISSION` |
| Add missing product localization | `POST /v2/subscriptionLocalizations`; `en-US`, name and 53-character description above | Read back exact locale/name/description |
| Resolve the US price point | `GET /v1/subscriptions/{id}/pricePoints?filter[territory]=USA&filter[planType]=UPFRONT&include=territory` | Exactly one canonical ID matching `USA`, `USD`, `4.99` |
| Attempt the initial draft price | `POST /v1/subscriptionPrices`; `startDate: null`, `planType: UPFRONT`, relationships to the verified subscription and canonical price point | Read back exactly the intended US$4.99 price, or stop with the availability gate below |
| Verify the complete draft | Repeat the restricted read-only inspection | Exact identity and copy, no review submission, no sale territories, app availability unchanged |

The version and localization operations follow Apple's current version-based API. Older parent-localization creation endpoints are deprecated. Existing legacy localizations cause this helper to stop for inspection rather than overwrite them. [Group version workflow](https://developer.apple.com/documentation/appstoreconnectapi/working-with-subscription-group-versions) · [Subscription version workflow](https://developer.apple.com/documentation/appstoreconnectapi/working-with-subscription-versions) · [API migration](https://developer.apple.com/documentation/appstoreconnectapi/migrating-in-app-purchase-metadata-to-v2).

### Concrete price limitation

Apple's current pricing guide says a subscription must be available in a territory before the price-create request will succeed; otherwise it can return `UNSUPPORTED_TERRITORY`. The helper **cannot enable a territory**. If Apple rejects the initial US price for this reason, it preserves the verified draft metadata, reports `DRAFT_METADATA_VERIFIED_PRICE_BLOCKED`, and exits with code `2`. Price configuration and real Sandbox purchase testing are then still incomplete. It does not work around that response by changing availability. [Apple's "Set prices per territory" section](https://developer.apple.com/documentation/appstoreconnectapi/configuring-subscription-prices-across-territories).

No launch markets are inferred from the existing app availability, US currency, or English localization. Any later availability change must specify its exact territory list and how it fits the separately approved production billing/release decision.

## Execution and safeguards

Read-only inspection, using the existing protected App Store Connect environment:

```sh
node scripts/app-store-subscription-plan.mjs
```

The draft helper also defaults to read-only. Only its explicit apply mode performs the operations above:

```sh
node scripts/app-store-subscription-draft.mjs --apply-draft
```

The writer constructs fixed payloads from named operations. It has no arbitrary HTTP request mode and no availability, review submission, release, agreement, offer, or price-deletion operation. Existing resources are reused only when they match. Extra products/groups, different prices or copy, reviewed/live products, active sale markets, ambiguous price points, or unreadable metadata stop execution. Every write has a separate read-back check. Writes are not automatically retried; after an uncertain response, run the read-only inspector before resuming.

Eight fixture tests pass for exact-price matching, pagination and incomplete reads, secret/error redaction, idempotent reruns, conflicts, endpoint restrictions, and the price/availability gate. These validate local control flow; they do not establish that Apple accepted a live draft or that an on-device purchase succeeded. **No Apple mutation was performed while preparing these files.**

## Gates before review and customer sale

1. Verify the draft and canonical price using the authenticated helper. Resolve the specific availability/pricing gate if Apple requires it; keep the selected markets explicit.
2. Verify an active Paid Apps Agreement and complete required business information through the account holder's existing setup. The helpers neither sign agreements nor change tax or banking information. Apple's Sandbox prerequisites require this account state; its current state has not been verified here.
3. Allow for Apple's documented metadata propagation delay of up to one hour, then verify real TestFlight product loading, purchase, restore, cancellation/expiry, and backend entitlements. Configure the server's dedicated normal-member Sandbox review allowlist and numeric Apple app ID as described in the release package. A local StoreKit fixture is not evidence of server-backed Sandbox success. [Sandbox requirements](https://developer.apple.com/documentation/storekit/testing-in-app-purchases-with-sandbox).
4. Add an authentic subscription review screenshot and accurate review instructions, then include the first subscription and group in the app version's review submission. The draft helper never adds or submits them for review. [Apple subscription setup and first-submission rule](https://developer.apple.com/help/app-store-connect/manage-subscriptions/offer-auto-renewable-subscriptions/).
5. Before production billing activation, review and approve the concrete customer storefront list, localized prices for those storefronts, readiness evidence, and app release action. A completed draft is not a completed App Review or a live paid product. [Subscription availability](https://developer.apple.com/help/app-store-connect/manage-subscriptions/set-availability-for-an-auto-renewable-subscription/) · [Apple purchase statuses](https://developer.apple.com/help/app-store-connect/reference/in-app-purchases-and-subscriptions/in-app-purchase-statuses/).
