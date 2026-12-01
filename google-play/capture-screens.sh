#!/usr/bin/env bash
set -euo pipefail
adb shell wm size 1080x1920
adb shell wm density 420
adb shell input keyevent KEYCODE_WAKEUP
adb shell wm dismiss-keyguard
(cd android && ./gradlew :app:connectedDebugAndroidTest)
mkdir -p play-screens
for screen in 01-welcome 02-academy; do
  adb exec-out run-as com.spellful.app cat "files/play-screens/$screen.png" > "play-screens/$screen.png"
done
