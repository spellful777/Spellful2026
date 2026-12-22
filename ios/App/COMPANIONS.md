# iOS widgets, Live Activities and Apple Watch

The existing `App` target retains the single-profile iOS build and includes both Siri shortcuts. Use **SpellfulWithCompanions** for widgets, Live Activities, watchOS and APNs. Both phone targets use the same bundle ID and replace one another on installation.

## Build and check

Use Xcode with the iOS and watchOS platforms installed. Install the repository dependencies and select the intended iOS API origin as for the standard release. From the repository root run

```sh
npm run cap:sync:ios
xcodebuild -project ios/App/App.xcodeproj -scheme SpellfulWithCompanions \
  -destination 'generic/platform=iOS Simulator' -configuration Debug \
  CODE_SIGNING_ALLOWED=NO build
```

For interactive testing select a paired simulator and run the scheme in Xcode. The phone app supports iOS 15, Siri shortcuts require iOS 16, the widget bundle and Live Activity require iOS 16.2, and the watch app requires watchOS 9. Choose a Dynamic Island device for its compact, minimal and expanded views. Use a physical watch for wrist taps and notification delivery.

Run this small Foundation test from the repository root to check local dates, the 78-card cycle and moon calculations independently of Capacitor.

```sh
binary=$(mktemp -d)/AlmanacSmoke
xcrun swiftc ios/App/Shared/Almanac.swift ios/App/Tests/AlmanacSmoke.swift -o "$binary"
TZ=America/Los_Angeles "$binary"
TZ=Pacific/Auckland "$binary"
```

## Sign the full app

Use the same Apple Developer team for the following three targets. Register their bundle IDs and configure automatic signing or provide a distinct matching profile for each. Keep build and marketing versions aligned on all targets.

| Target | Identifier | Capabilities |
| --- | --- | --- |
| SpellfulWithCompanions | com.spellful.app | Push Notifications and App Groups |
| SpellfulWidgets | com.spellful.app.widgets | App Groups |
| SpellfulWatch | com.spellful.app.watchkitapp | Local notifications only |

Register `group.com.spellful.app` for the two iOS targets. The phone entitlement uses development APNs for debug. Verify Xcode exports production APNs when distributing. Do not pass a single provisioning profile or bundle ID to all targets. Archive the full scheme when distributing these features. The manual TestFlight workflow on the GoDaddy production branch checks the packaged source and all three distribution profiles before using the full scheme. Its three profile inputs are `IOS_APP_STORE_PROFILE_BASE64`, `IOS_WIDGET_STORE_PROFILE_BASE64` and `IOS_WATCH_STORE_PROFILE_BASE64` in the protected TestFlight environment. Pulling and publishing the web build does not trigger an Apple upload. No APNs key is part of the client.

## Device checks

- Add the moon, daily intention and daily card to Home and Lock Screens. Tap through to the calendar and daily reading. Compare the card after local midnight. The Moon uses the same phase octants as the web calendar and updates hourly, subject to the system refresh budget.
- Add the weekly widget, then open the weekly practice. Mark or clear a step. The group file contains only a 0–7 count and a Monday UTC week index. The widget hides old weeks. Removing it clears the file on the next practice sync. Without a shared count it shows a daily suggestion. It never receives checklist details or journal content.
- Say “Open my daily reading in Spellful” or “Open my ritual in Spellful” when the app is terminated and again while it is open. The native bridge queues a cold-start route until it can notify the web app.
- Start guided breathing and a quiet five-minute meditation separately with Live Activities allowed. Lock the phone and check the countdown. Stop it early, repeat, and let it finish. A suspended app may only dismiss the activity when iOS resumes execution. The timer reaches zero and reports completion through the activity stale date. Only the start time, end time and practice mode are supplied.
- On the watch, start six cycles, toggle wrist taps, stop, and complete a session. Try Reduce Motion. Enable, change, and remove a daily reminder. Deny permission once to check recovery instructions. The watch schedules its own local reminder and works offline. iOS reminder settings are separate.
