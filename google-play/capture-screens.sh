#!/usr/bin/env bash
set -euo pipefail
adb shell wm size 1080x1920
adb shell wm density 420
adb shell input keyevent KEYCODE_WAKEUP
adb shell wm dismiss-keyguard
# The app and its test APK are built before the emulator starts.
adb install -t -r android/app/build/outputs/apk/debug/app-debug.apk
adb install -t -r android/app/build/outputs/apk/androidTest/debug/app-debug-androidTest.apk
report=$(adb shell am instrument -w -r com.spellful.app.test/androidx.test.runner.AndroidJUnitRunner)
printf '%s\n' "$report"
if ! grep -Fq 'OK (1 test)' <<< "$report"; then
  adb logcat -d -s AndroidRuntime:E TestRunner:E Capacitor/Console:E | tail -80
  exit 1
fi
mkdir -p play-screens
for screen in 01-welcome 02-academy 03-tarot; do
  adb exec-out run-as com.spellful.app cat "files/play-screens/$screen.png" > "play-screens/$screen.png"
done
python3 - <<'PY'
from pathlib import Path
from PIL import Image

for name in ("01-welcome", "02-academy", "03-tarot"):
    with Image.open(Path("play-screens") / (name + ".png")) as image:
        assert image.format == "PNG" and image.size == (1080, 1920), name
        image.verify()
PY
