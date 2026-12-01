"""Run genuine App UI screenshots on two fresh, signed-out iOS simulators."""
from __future__ import annotations

from datetime import datetime, timezone
import json
import os
from pathlib import Path
import re
import subprocess
import sys

from export_screenshots import collect


OUTPUT = Path(os.environ["SCREENSHOT_OUTPUT"])
RESULTS = Path(os.environ["SCREENSHOT_RESULTS"])
DERIVED = RESULTS.parent / "SpellfulScreenshotsDerivedData"
LOGS = OUTPUT / "logs"


def command(args: list[str], logfile: Path, timeout: int = 1800) -> int:
    logfile.parent.mkdir(parents=True, exist_ok=True)
    print("Running:", " ".join(args), flush=True)
    with logfile.open("w") as log:
        try:
            completed = subprocess.run(args, stdout=log, stderr=subprocess.STDOUT, timeout=timeout)
            code = completed.returncode
        except subprocess.TimeoutExpired:
            log.write("\nCapture command exceeded its timeout.\n")
            code = 124
    if code:
        print("\n".join(logfile.read_text(errors="replace").splitlines()[-100:]), flush=True)
    return code


def read(args: list[str]) -> str:
    return subprocess.check_output(args, text=True).strip()


def version(value: str) -> tuple[int, ...]:
    return tuple(int(part) for part in value.split("."))


def main() -> int:
    OUTPUT.mkdir(parents=True, exist_ok=True)
    RESULTS.mkdir(parents=True, exist_ok=True)
    LOGS.mkdir(parents=True, exist_ok=True)
    source = read(["git", "rev-parse", "HEAD"])
    if not re.fullmatch(r"[a-f0-9]{40}", source) or source != os.environ.get("GITHUB_SHA"):
        raise ValueError("The checked-out source must be the triggering immutable commit")
    release = json.loads((OUTPUT / "ios-release.json").read_text())
    if release.get("sourceCommit") != source or release.get("apiOrigin") != "https://spellful.com":
        raise ValueError("The bundled production release identity does not match")
    sdk = read(["xcrun", "--sdk", "iphonesimulator", "--show-sdk-version"])
    if version(sdk)[0] < 26:
        raise ValueError("Xcode 26 or later is required")
    runtimes = json.loads(read(["xcrun", "simctl", "list", "runtimes", "--json"]))["runtimes"]
    runtimes = [item for item in runtimes if item.get("isAvailable") and ".iOS-" in item["identifier"]
                and (26, 2) <= version(item["version"]) <= version(sdk)]
    if not runtimes:
        raise ValueError("No available iOS 26.2+ runtime supported by this Xcode SDK")
    runtime = max(runtimes, key=lambda item: version(item["version"]))
    types = json.loads(read(["xcrun", "simctl", "list", "devicetypes", "--json"]))["devicetypes"]
    phone = next((item for item in types if item["name"] == "iPhone 17"), None)
    pads = [item for item in types if item["name"].startswith("iPad Pro 13-inch")]
    pad = next((item for item in pads if "M5" in item["name"]), None) or next((item for item in pads if "M4" in item["name"]), None)
    if phone is None or pad is None:
        raise ValueError("iPhone 17 and iPad Pro 13-inch (M4/M5) simulator types are required")
    manifest = {
        "schemaVersion": 1, "sourceSha": source, "release": release,
        "binaryKind": "Release iOS simulator candidate; not the signed TestFlight binary",
        "candidateBuildNumber": release["build"],
        "createdAt": datetime.now(timezone.utc).isoformat(),
        "captureMethod": "XCUIScreen.main.screenshot via a separate UI test target",
        "imageProcessing": "Opaque PNG serialization at original native dimensions; original captures retained in attachments",
        "backend": "https://spellful.com", "account": "signed out; no test accounts provisioned",
        "sdk": sdk, "xcode": read(["xcodebuild", "-version"]),
        "runtime": {key: runtime[key] for key in ("identifier", "version", "name")},
        "locale": "en_US", "orientation": "portrait", "statusBarTime": "09:41", "devices": [],
    }
    manifest_file = OUTPUT / "capture-manifest.json"
    manifest_file.write_text(json.dumps(manifest, indent=2) + "\n")
    failed = False
    for key, device_type, size in (("iphone", phone, (1206, 2622)), ("ipad", pad, (2064, 2752))):
        device = None
        record = {"key": key, "name": device_type["name"], "deviceType": device_type["identifier"],
                  "expectedWidth": size[0], "expectedHeight": size[1], "screenshots": [], "passed": False}
        manifest["devices"].append(record)
        bundle = RESULTS / (key + ".xcresult")
        exported = OUTPUT / "attachments" / key
        try:
            device = read(["xcrun", "simctl", "create", "Spellful screenshots " + key, device_type["identifier"], runtime["identifier"]])
            record["simulatorId"] = device
            if command(["xcrun", "simctl", "bootstatus", device, "-b"], LOGS / (key + "-boot.log"), 300):
                raise RuntimeError("Simulator boot failed")
            subprocess.run(["xcrun", "simctl", "status_bar", device, "override", "--time", "9:41", "--dataNetwork", "wifi", "--wifiMode", "active", "--wifiBars", "3", "--batteryState", "charged", "--batteryLevel", "100"], check=True)
            subprocess.run(["xcrun", "simctl", "ui", device, "appearance", "dark"], check=True)
            args = [
                "xcodebuild", "test", "-project", "ios/App/App.xcodeproj", "-scheme", "SpellfulScreenshots",
                "-configuration", "Release", "-destination", "platform=iOS Simulator,id=" + device,
                "-derivedDataPath", str(DERIVED), "-resultBundlePath", str(bundle),
                "-parallel-testing-enabled", "NO", "-testLanguage", "en", "-testRegion", "US",
                "-only-testing:SpellfulScreenshots", "CODE_SIGN_IDENTITY=-", "CURRENT_PROJECT_VERSION=" + release["build"],
            ]
            record["xcodebuildExitCode"] = command(args, LOGS / (key + "-xcodebuild.log"), 2100)
            if not bundle.exists():
                raise RuntimeError("xcodebuild did not produce a native result bundle")
            record["attachmentExportExitCode"] = command(
                ["xcrun", "xcresulttool", "export", "attachments", "--path", str(bundle), "--output-path", str(exported)],
                LOGS / (key + "-export.log"), 120)
            if record["attachmentExportExitCode"]:
                raise RuntimeError("Native attachment export failed")
            command(["xcrun", "xcresulttool", "get", "test-results", "summary", "--path", str(bundle)],
                    OUTPUT / (key + "-test-summary.json"), 120)
            record["screenshots"] = collect(exported, OUTPUT / key, size)
            if record["xcodebuildExitCode"]:
                raise RuntimeError("Native UI tests failed; exported images are diagnostic only")
            record["passed"] = True
            print(f"Validated four {key} PNGs at {size[0]}x{size[1]}", flush=True)
        except (ValueError, RuntimeError, OSError, subprocess.SubprocessError) as error:
            record["error"] = str(error)
            failed = True
            print(f"{key} capture failed: {error}", flush=True)
        finally:
            if device:
                subprocess.run(["xcrun", "simctl", "shutdown", device], capture_output=True)
                subprocess.run(["xcrun", "simctl", "delete", device], capture_output=True)
            manifest_file.write_text(json.dumps(manifest, indent=2) + "\n")
    return 1 if failed else 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception as error:
        OUTPUT.mkdir(parents=True, exist_ok=True)
        (OUTPUT / "capture-error.txt").write_text(str(error) + "\n")
        print(f"Capture could not start: {error}", file=sys.stderr)
        sys.exit(1)
