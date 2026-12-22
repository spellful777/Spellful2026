# Spellful sensory release

Go to Account → Sensory experience (`/account/sensory`). Sound effects, ambient playback, motion sensing, the device privacy lock and all notification permissions start off. Light haptics and animations are initially enabled on supported devices. The accessibility preference and the system's Reduce Motion setting take priority over tilt, shake and animation. Ambient scenes are generated locally. Choosing a scene does not start playback. Leaving the app or switching accounts stops the audio. Sensory preferences belong to this installation.

## Test the experience

- On a supported iPhone, try each intensity and toggle haptics off. A successful like has a paired pulse. Try an offline like and a declined save to check that neither gives confirmation. Pull down at the top of the feed to refresh. The post menu gives an accessible alternative to holding a post. The heart uses existing likes. Choosing another symbol prepares an editable reply and still requires sending.
- Check a Coven invitation, message, post, save and tab change. Enter a private screen and switch apps while locked. Enable and disable the lock with the device owner. Test successful authentication, cancellation, retry, returning to a public ritual and activity snapshots. The lock protects these screens on this installation, not other clients or the contents of the database. Never substitute it for authorization.
- Open Tarot or Runes and explicitly allow motion. Swipe to scroll, tilt a card and shake twice in opposite directions. Confirm a single bump does nothing, the app never redraws over a completed reading and touch-only use still works. Check the calendar swipe and arrow buttons, Grimoire swiping and keyboard navigation.
- Open the weekly ritual at `/circles?view=practice`. Hold the candle or use Light now, then try the one-minute guided breathing and five-minute quiet meditation separately. Check pause, resume, early finish and background return. Enable Rain, Fireplace and Night one at a time and confirm audio pauses when hidden. Turn Reduce Motion on and repeat.
- Follow [the companion build and test instructions](../ios/App/COMPANIONS.md) for WidgetKit, Live Activities, Siri, the Dynamic Island and Apple Watch. Test both iPhone and iPad. Check the matching app and backend in an isolated environment before release. Recreate the hosted package from the final source, then explicitly archive the new scheme with a fresh build number. The TestFlight workflow is manual and checks the packaged source and three signing profiles.

## Optional Apple push delivery

The signed iPhone app with the Push Notifications capability can receive generic invitation and reply alerts. No social alert registrations occur without the member opting in. Daily and lunar reminders use iOS local scheduling, separate from server delivery. Reminders follow the device, including after logout. The watch has its own reminder controls.

Configure these variables only in the hosting secret manager for the intended environment. Never put signing material in Git, Vite client variables, app assets or CI logs.

- `SPELLFUL_APNS_ENV` — `sandbox` for development-signed testing, `production` for TestFlight and App Store builds. Use separate registrations and databases per environment.
- `SPELLFUL_APNS_TEAM_ID`, `SPELLFUL_APNS_KEY_ID`, `SPELLFUL_APNS_PRIVATE_KEY` — the team's APNs provider credentials. Use credentials scoped to the intended app/environment. App Store Connect upload credentials are unrelated.

The API needs outbound HTTP/2 access to Apple's push service. The startup migration creates `spellful_apple_devices`. A device token is associated with a single authenticated session, checked against session expiry, and deleted on session removal or explicit opt-out. Expired registrations rejected with APNs 410 are removed. The server sends generic alerts only after the normal Coven invitation or reply checks succeed. No message content or actor details appear in alerts. A push failure does not roll back the original action. Delivery is best effort. The app still has its normal inbox if push is unavailable.

With two consenting test accounts, verify registration, sign-out, an account change, a muted thread, a blocked account, and disabled community preferences. Confirm that tapping the alert opens Activity and no private names or messages appear on the Lock Screen. Verify privacy disclosures against actual deployment before distributing the build.
