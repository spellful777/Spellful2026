# Native App Store screenshots

The manual `Capture Spellful App Store screenshots` workflow also runs on a
`release/app-store-20261130` push that changes this directory or its workflow and
includes `[screenshots]` in the commit message.

It builds the actual bundled app from that exact commit, explicitly using
`https://spellful.com`. A separate, CI-only XCUI test target opens Home, Tarot,
Moon Calendar and Spell Library through the app's visible navigation controls.
Each device is a newly created, signed-out simulator. There is no account
provisioning, test content injection or modification of shipped product code.

These are captures of a **simulator candidate**, currently numbered 14. They
are not extracted from a signed TestFlight binary. The capture manifest's
source SHA is authoritative for the screenshot candidate, even when its UI
source is equivalent to an earlier uploaded build. Check that source evidence
and the visible UI when associating the images with a submission.

The macOS 26 runner captures iPhone 17 (1206 × 2622) and iPad Pro 13-inch
(2064 × 2752) in portrait. It selects an installed iOS 26.2+ runtime supported by
the selected Xcode SDK; these screenshot tests do not use StoreKit's runtime
workaround or purchase fixtures.

Each device runs one public-navigation journey in one app process. The workflow
does not terminate and relaunch the app between screenshots: the previous native
run captured Home on both devices but stalled or failed during that unnecessary
termination. The fresh simulator is shut down after its complete test run.

Readiness preserves a 45-second deadline, inspects error and loading text from
one immutable accessibility snapshot, and requires two successful heading/loading observations
at least two seconds apart. A hidden heading or visible loading state resets
that stable period; any visible error still fails the test immediately. This
reduces repeated accessibility IPC while retaining the heading's actual hit-point
check. Every route receives its own complete readiness check immediately before
capture. Visible errors still fail; no timeout or failed test is relabeled as a
passing screenshot.

Fresh simulator boot is limited to ten minutes. Each device's build/test command
is limited to 35 minutes, followed by at most two minutes after SIGINT to let
Xcode finalize its native result bundle. Unresponsive commands are terminated,
then killed after ten more seconds. A timed-out command always returns failure,
even if it finishes its result bundle or exits zero during interruption. The
workflow's two-hour cap leaves time for both device budgets and artifact uploads.

The native screenshots are attached to the XCTest result with `keepAlways`.
The original full-screen PNGs remain in the exported attachments. The named
App Store PNGs contain the same screenshot at its original dimensions, serialized
without an alpha channel. No captions, device frames, crops or invented content
are added. Native readiness checks reject visible errors/loading states, and
the export check rejects missing evidence, wrong sizes, transparency, corrupted,
nearly blank or duplicate images.

## Artifacts

`Spellful-App-Store-Screenshots` contains:

- `iphone/01-home.png` through `04-spell-library.png`
- `ipad/01-home.png` through `04-spell-library.png`
- `capture-manifest.json` with source SHA, backend, bundled web-asset digest,
  Xcode/runtime/device, capture time, pixel counts and image SHA-256 values
- Original screenshots, readiness evidence and failure captures under `attachments/`
- Build/test/export logs and native test summaries

`Spellful-App-Store-Screenshot-Test-Results` contains the native `.xcresult`
bundles for deeper diagnosis. Both artifacts upload even when a capture fails.
Only images from a successful workflow and passing manifest should be considered
for submission, after visual review for layout, loaded artwork and readable text.

The GitHub connector can list a run's artifacts and download either artifact by
ID as a ZIP. The primary artifact can be downloaded without the larger native
result bundle. This workflow does not upload images to App Store Connect.

Reference: <https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications/>

Run the export-validator and real subprocess timeout tests with:

```sh
python3 -m unittest discover -s qa/ios/screenshots -p '*_test.py'
```

On a machine with Swift, also run the readiness timing regression checks (CI
runs these before building the app):

```sh
swiftc qa/ios/screenshots/ReadinessWindow.swift qa/ios/screenshots/ReadinessWindowTests.swift -o /tmp/spellful-readiness-tests
/tmp/spellful-readiness-tests
```
