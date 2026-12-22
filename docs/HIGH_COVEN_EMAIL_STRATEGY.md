# High Coven lifecycle email strategy

Updated December 1, 2026. Evidence informs the starting policy; it does not establish an optimal send time or guarantee performance for Spellful.

## Evidence
- Sahni, Wheeler & Chintagunta (2018), Marketing Science: randomized field experiments found a recipient's name in a subject increased opens from 9.05% to 10.80%, leads from 0.39% to 0.51% and reduced unsubscribe from 1.2% to 1.0% in the main experiment. https://pubsonline.informs.org/doi/10.1287/mksc.2017.1066
- Omnisend 2026 ecommerce report, observational 2025 data (27 billion emails): triggered automations made up 2% of sends and 30% of email-driven revenue. Ecommerce benchmarks are not causal estimates for a spiritual community. https://www.omnisend.com/resources/reports/2026-ecommerce-marketing-report/
- MailerLite 2025 benchmark, 3.6 million campaigns: median click rate 2.09%, median unsubscribe rate 0.22%; software/web apps click rate 1.15%. Cross-industry benchmarks are context, not minimum quotas. https://www.mailerlite.com/blog/compare-your-email-performance-metrics-industry-benchmarks
- Apple Mail Privacy Protection hides open activity. Do not use opens to infer interest or inactivity. https://support.apple.com/guide/icloud/use-mail-privacy-protection-mm90f7d05c96/icloud

## Starting policy in this branch
- Relevant, specific subject/preheader combinations; first-name personalization when a member name exists, friendly fallback otherwise. No email-local-part personalization.
- Useful free-tool action, responsive high-contrast layouts, plain-text parity for lifecycle campaigns, and clearly visible preference/unsubscribe links.
- Preserve date-specific birthday, lunar, seasonal and anniversary greetings and all category-level consent checks. No sales pitch in personal/seasonal or re-engagement mail. Optional Plus copy is confined to feature discovery for consenting free members.
- Defer optional discovery and re-engagement if any lifecycle email was queued or sent on the preceding six calendar days or today. Birthday and other date-specific occasions are not suppressed by this rule. Discovery is for recently active members after day 35; re-engagement requires known login inactivity exceeding 30 days and an account older than 30 days. Missing login history is not proof of inactivity.
- Keep authentication delivery separate. Do not change domain sender addresses, transaction schedules or opt-outs.

## Measurement and next experiment
Current send logs and consent records provide gateway acceptance, failures, volume, variant breakdowns and opt-in status. Gateway acceptance is not verified inbox delivery. Existing deterministic creative variants are not a causal experiment; do not call one a winner from send counts alone.
After launch, compare aggregate, consent-respecting return-to-app and meaningful actions (e.g. opening a free tool or contributing to community), 7/30-day retention, voluntary opt-outs and verified delivery/complaint data when available. Do not inspect private journal, message, or spiritual content, add tracking pixels, or send data to ad platforms. Design randomized holdout tests and subject-line tests in advance with an adequate sample, a defined measurement window and opt-out guardrails. Avoid selecting winners on small samples. Frequency cap is a conservative design hypothesis, not an empirically proven optimum. Local send-time optimization requires explicit time-zone data and testing; it is not implemented.
Actual click, conversion, retention, and provider complaint attribution are not instrumented in this change. Live client previews, banner availability and delivered inbox checks are required before deployment.

## Expanded campaign journey (December 1)
- Welcome remains the existing one-time verified-account message. Marketing consent is not inferred from registration.
- Day 8–20: first-practice tarot message, once per account, discovery opt-in required. Day 22–35: find-your-Coven invitation, once per account, both discovery and community opt-ins required. Both are free-tool first and contain no upsell. Windows are deliberately broad so a seven-day quiet period can defer them; missed windows expire instead of sending a backlog.
- After day 35: quarterly feature discovery for known recently active members, rotating Grimoire, Moon Calendar, Academy and Birth Chart. Optional Plus mention requires both discovery and Plus consent and verified free entitlement. A missing entitlement suppresses the promotion.
- Re-engagement after day 35 requires a known login more than 30 days ago, community opt-in, a seven-day quiet window and no re-engagement accepted/queued in the preceding 89 calendar days (90-day spacing). No sales pitch. Session history is imperfect; unknown history is not a reason to chase members.
- The owner dashboard now separates campaign and creative-variant accepted/failed counts and excludes skipped sends from acceptance rate. These figures are operational, not open, click, conversion or retention outcomes. Historical variant labels can span different copy revisions; do not infer a causal creative winner.
- The stage windows, quiet period and rotation are starting hypotheses. No new tracking pixels, member-level attribution, ad integrations or data migrations were added. Real client rendering, staging scheduler/consent/dedup behavior and provider acceptance remain deployment gates.

## Research verification
- https://www.gsb.stanford.edu/faculty-research/publications/personalization-email-marketing-role-non-informative-advertising — randomized personalization experiments; relative lead lift and opt-out reduction are context, not a Spellful guarantee.
- https://www.omnisend.com/blog/email-marketing-benchmarks/ — May 2026 analysis of 2025 ecommerce data reports 4.66% automation click rate versus 0.74% general campaign click rate; observational, not a community-app prediction. Automation opt-outs were also higher (0.59% vs 0.20%), supporting careful cadence.
- https://mailchimp.com/help/apple-privacy-faq/ — privacy-protected opens cannot establish true activity; prefer actual opt-outs and meaningful engagement when reliable measurement becomes available.
