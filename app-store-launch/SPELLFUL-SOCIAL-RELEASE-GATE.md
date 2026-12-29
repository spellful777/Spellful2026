# Spellful Social submission release gate

This checklist is intentionally strict. A green code workflow does not prove that the App Store archive, deployed API, moderation operations, App Store Connect metadata or privacy answers are ready.

## Completed in this branch

- App Store listing draft renamed to **Spellful Social**.
- Social Networking is proposed as the primary category; Lifestyle is proposed as secondary.
- Listing copy leads with member discovery, posts, follows, mutual connections, forums, messaging, groups and gatherings.
- iOS app, widget and Watch display names are set to **Spellful Social**.
- App Review guide and TestFlight plan lead with the social experience.
- TestFlight plan requires photo/video uploads to be disabled until pre-publication media moderation is implemented and verified.

## Required before the next archive

1. In the deployed backend environment for the exact App Review build, set `SPARK_MEDIA_UPLOADS_ENABLED=false` and `AVATAR_UPLOADS_ENABLED=false`. The first turns off post media. The second turns off new profile and gallery photos.
2. Restart/redeploy the backend and verify `GET /api/community/spark-media/config` returns `enabled: false`.
3. Verify the Post composer hides or disables photo/video attachment when that config is false.
4. Verify an authenticated direct `PUT /api/community/spark-media/:id?kind=photo` and video upload is rejected with HTTP 503 and no media row or file is created.
5. Verify existing media reads still follow the post audience and block/restriction rules. If previously uploaded unmoderated media remains visible, remove or review it before review.
6. Test the exact release archive on supported iPhones and iPads: signup, sign-in, guest browsing, feed, discovery, follows, mutual Coven, text posts, replies, forums, DMs, group messages, gatherings, RSVP, report, block, restricted members and account deletion.
7. Verify the report queue is staffed, response and escalation procedures are active, prohibited content can be removed, and a public support contact responds.
8. Verify age rating, privacy nutrition labels, tracking answers, permissions, Terms, Privacy Policy, Community Rules, subscription disclosures and App Store screenshots against the production build and all integrated SDKs.
9. Confirm the app display name in the archived binary is **Spellful Social**, the App Store Connect listing is named **Spellful Social**, and the bundle identifier remains the intended existing app identity.
10. Record the exact source commit, version, build number, archive scheme, backend release, tested devices and demo account. Provide reviewer notes and a reachable support contact in App Store Connect.

## Not yet verified

- The GoDaddy/backend environment variable has not been changed from this repository workflow.
- No live endpoint check has been performed.
- No release archive has been built or installed for this branch.
- No TestFlight upload or App Store Connect submission has been performed.
- App Review acceptance, age rating and privacy answers have not been confirmed.

Do not submit until every required item above is checked against the exact candidate binary and production backend.
