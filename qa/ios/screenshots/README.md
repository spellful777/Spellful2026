# Native App Store screenshots

The manual `Capture Spellful App Store screenshots` workflow also runs on a
`release/app-store-20261130` push that changes this directory or its workflow and
includes `[screenshots]` in the commit message.

It builds the actual bundled app from that exact commit, explicitly using
`https://spellful.com`. A separate, CI-only XCUI test target opens Home, Tarot,
Moon Calendar and Spell Library through the app's visible navigation controls.
Each device is a newly created, signed-out simulator. There is no account
provisioning, test content injection or modification of shipped product code.

These are captures of a **simulator candidate**, currently numbered 12. They
are not extracted from the signed TestFlight build 12. The capture manifest's
source SHA is authoritative for the screenshot candidate, even when its UI
source is equivalent to an earlier uploaded build. Check that source evidence
and the visible UI when associating the images with a submission.

The Intel macOS runner captures iPhone 17 (1206 × 2622) and iPad Pro 13-inch
(2064 × 2752) in portrait. It selects an installed iOS 26.2+ runtime supported by
the selected Xcode SDK; these screenshot tests do not use StoreKit's runtime
workaround or purchase fixtures.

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

Run the small, synthetic export-validator tests with:

```sh
python3 -m unittest discover -s qa/ios/screenshots -p '*_test.py'
```
