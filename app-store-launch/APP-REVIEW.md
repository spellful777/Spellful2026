# Spellful App Review guide

Use the walkthrough below after testing the selected archive against its deployed backend. The release checklist and shot list are for the team. Keep demo credentials in the private App Review Information fields in App Store Connect.

## Suggested reviewer notes

Spellful connects people who study witchcraft and spiritual traditions. Members share short posts called Sparks, choose who can respond, organize gatherings in Coven Circles and practice together. The same weekly prompt connects a personal exercise to a public discussion. Members control whether to share a reflection. Tarot and astrology are optional tools for entertainment and reflection.

On the welcome page, **Browse the public community** opens guest discussions. Sign in with the demo login in App Review Information. On iPhone, **Profile** opens sign-in when signed out. The following actions use a free account.

1. Open **Coven → Coven Circles → Weekly ritual**. Choose **Light now → Start breathing**. Watch the four-second inhale and six-second exhale prompts. Pause and resume, or use **Finish** to see the reflection question. Mark any checklist step and observe the total out of seven. Return to the page to see the saved checkmark.
2. Select **Jump to the discussion**. This opens the public conversation for that week. Checking a step or completing the timer does not publish a reply. Choose **Open my Grimoire** to visit your personal collection.
3. In **Coven → Coven Circles**, open a scheduled gathering with **Discuss & RSVP**. **Host** opens the form where a gathering time adds an RSVP poll. You can inspect the form without publishing a circle.
4. In **Home**, open a Spark from another member. Use the bookmark button and tap **View** on the save confirmation to see the post in your Grimoire. The heart is a separate reaction. Use **Post** to try composing a Spark. Open the audience control, choose **Coven only** and inspect the reply settings before deciding whether to publish.
5. In **Coven**, use **Find people** to discover members, **Forums** for topic discussions, **Messages** for private conversations and **Activity** for replies and mentions.
6. On another member’s Spark, use the three-dot menu → **Report post**. Open that member’s profile menu → **Block** to inspect blocking. **Profile → Privacy → Restricted Members** lists restricted accounts. **Profile → Security → Delete account** opens the account deletion controls. Tap **Request account deletion** to inspect the confirmation. Members with a password enter it. Members who joined with an email code or a sign-in provider receive an emailed code. Confirmed requests allow 30 days to cancel.
7. In **Profile → Quick links → My Grimoire → Offline guides**, tap **Save offline** beside **Major Arcana**. Turn off the network and expand a card under **Saved offline**. Only selected public guides appear here. Anyone using this device can see the guide choices. Tap **Remove** to clear the selection and reconnect.
8. **Profile → Quick links → Sensory experience** controls touch feedback, sound and motion. The optional monthly Spellful Plus subscription offers profile customization. To review the optional purchase flow, start on the signed-out welcome page and select **About Spellful Plus → Sign in to subscribe or restore purchases**. Sign in with the free demo account. The iOS offer displays **Restore Purchases** and shows the monthly price when the store product loads.

Support is available at https://spellful.com/about#support and the privacy policy is at https://spellful.com/privacy.

## Guideline 4.3(b) context

If Apple asks about differentiation, demonstrate the weekly ritual first. A member can practice privately, see progress without publishing personal information, then visit the same week’s discussion and choose what to share. A host can bring people together with a scheduled gathering and RSVP poll. A participant can save a community post to their own Grimoire and return to it later. These connected activities can be evaluated without opening a horoscope or drawing a card.

## Before using the notes

- Record the version, build, source revision, backend and tested devices privately. Confirm the selected build contains each described flow. Keep the backend and a verified, non-expiring demo login available throughout review. Test a clean sign-in without dependence on staff to deliver codes. Supply a reachable contact privately.
- Prepare fictional profiles, one accepted Coven connection, an accessible Spark with a reply, a future gathering with an open RSVP poll, a weekly discussion and a test conversation. Recheck dates at submission and after a weekly rollover. Confirm messaging works on a fresh device with newly sent messages. Use a separate disposable account for blocking and deletion tests.
- Verify filtering, reports reaching a staffed moderation queue, blocking, unblocking, data export and the cancellation and purge process. Check the [support page](https://spellful.com/about#support), [privacy policy](https://spellful.com/privacy), [community safety](https://spellful.com/community/help/safety) and [Plus offer](https://spellful.com/plus) from outside a logged-in session. Confirm the in-app purchase and restoration in sandbox, current subscription terms and an accurate subscription review screenshot.
- Match the public listing, categories, age rating, privacy answers and permissions to the selected build. Use [en-US.json](metadata/en-US.json) for the proposed listing and [What to Test](testflight-what-to-test.txt) for TestFlight. Verify offline guides with airplane mode in the installed app. If the storefront name stays Spellful, use the alternate keyword field alone. No listing or submission status is implied here.
- For native extras, check [the scheme and device instructions](../ios/App/COMPANIONS.md). Only describe widgets, the Live Activity and the Watch app if the submitted archive includes those targets and they passed device tests. In that case, add instructions to start breathing and lock the phone, add the weekly Home Screen widget and reopen the practice, or open Spellful on Apple Watch and choose **Breathe · 1 min**. Explain any hardware and OS requirements in the notes. The weekly widget can show the total completed count after it is added.

## Capture plan

Capture the running release app with fictional account data. Recreate each scene separately on iPhone and iPad. The earlier web mockups are design references. These are route references for the capture team, with no assertion that public web pages match the binary.

| Order | Entry | Show in the actual capture |
| --- | --- | --- |
| 01 | [Home](https://spellful.com/) after sign-in | A demo Spark with a meaningful discussion and visible reactions |
| 02 | [Coven → Find people](https://spellful.com/community/discover) | Fictional profiles with overlapping interests |
| 03 | [Post](https://spellful.com/?compose=1) | A short draft with the audience selector open |
| 04 | [Coven Circles](https://spellful.com/circles) | A future gathering and its Discuss & RSVP action |
| 05 | [Weekly ritual](https://spellful.com/circles?view=practice) | The candle, active timer and progress count |
| 06 | [Grimoire](https://spellful.com/grimoire?saved=posts) | The saved Spark from the first scene |

Check [Apple’s current screenshot specifications](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications/) for every supported device family. If distributing the Watch app, capture its breathing prompt and reminder controls on watchOS. Exclude test logins, personal data, private messages and notification banners. Review the actual screenshots against [Guideline 2.3.3](https://developer.apple.com/help/app-review/guideline-reference/2-3-3-screenshots) and check [App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/) sections 1.2, 2.1, 2.3, 4.3(b) and 5.1.1 before submission.
