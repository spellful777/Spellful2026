import XCTest
import UIKit

/// Uses the unmodified app's accessible controls. No accounts, web fixtures,
/// injected content, alternate server URL, or screenshot-only product UI.
@MainActor
final class SpellfulScreenshots: XCTestCase {
    private let app = XCUIApplication(bundleIdentifier: "com.spellful.app")
    private var web: XCUIElement { app.webViews.firstMatch }
    private let homeHeading = "Find your magic. Find your people."

    override func setUpWithError() throws {
        continueAfterFailure = false
        XCUIDevice.shared.orientation = .portrait
        app.launchArguments = ["-AppleLanguages", "(en)", "-AppleLocale", "en_US"]
        app.launch()
        XCTAssertTrue(web.waitForExistence(timeout: 60), "The bundled WKWebView did not appear")
        // A normal launch starts at Home. If WebKit restores a previous route
        // or scroll position, return using the real, visible brand navigation.
        let home = text(homeHeading).firstMatch
        if !home.waitForExistence(timeout: 12) || !home.isHittable {
            // The main logo is an image-link named "Spellful"; the open
            // mobile panel's logo explicitly uses "Spellful home".
            let logos = web.descendants(matching: .any).matching(
                NSPredicate(format: "label ==[c] %@ OR label ==[c] %@", "Spellful", "Spellful home"))
            if let logo = visible(logos) { logo.tap() }
        }
        // Each capture performs its own complete readiness check. Avoid a
        // second identical check here before the first capture.
    }

    override func tearDownWithError() throws {
        // hasSucceeded is false while tearDown is still in progress, even for
        // a passing test. Read the recorded failures instead.
        if (testRun?.failureCount ?? 0) > 0 {
            let image = XCTAttachment(screenshot: XCUIScreen.main.screenshot(), quality: .original)
            image.name = "failure-native-screen"
            image.lifetime = .keepAlways
            add(image)
            let tree = XCTAttachment(string: app.debugDescription)
            tree.name = "failure-accessibility-tree"
            tree.lifetime = .keepAlways
            add(tree)
        }
        // Keep one app process for the public navigation journey. Explicit
        // per-screen termination stalled CoreSimulator on both device types.
        // capture.py shuts down and removes this fresh simulator afterwards.
    }

    private func visible(_ query: XCUIElementQuery) -> XCUIElement? {
        query.allElementsBoundByIndex.first { $0.exists && $0.isHittable }
    }

    private func text(_ value: String) -> XCUIElementQuery {
        web.staticTexts.matching(NSPredicate(format: "label CONTAINS[c] %@", value))
    }

    private func staticTextSnapshots(in snapshot: any XCUIElementSnapshot) -> [ScreenshotText] {
        var result: [ScreenshotText] = []
        if snapshot.elementType == .staticText {
            result.append(ScreenshotText(label: snapshot.label, frame: snapshot.frame))
        }
        for child in snapshot.children {
            result.append(contentsOf: staticTextSnapshots(in: child))
        }
        return result
    }

    private func ready(heading: String) throws {
        let title = text(heading).firstMatch
        XCTAssertTrue(title.waitForExistence(timeout: 60), "Expected page heading: \(heading)")
        var readiness = ScreenshotReadinessWindow(startedAt: ProcessInfo.processInfo.systemUptime)
        repeat {
            // One immutable hierarchy supplies both error and loading state.
            // Separate queries repeatedly waited for accessibility IPC and
            // exhausted the deadline even when the page had visibly settled.
            let snapshot = try web.snapshot()
            XCTAssertFalse(snapshot.frame.isNull || snapshot.frame.isEmpty || snapshot.frame.isInfinite,
                           "The native web viewport is not visible")
            let content = ScreenshotReadinessContent(
                texts: staticTextSnapshots(in: snapshot), viewport: snapshot.frame)
            XCTAssertNil(content.visibleError, "Visible error state: \(content.visibleError ?? "unknown")")
            // Keep the real hit-point check for the heading. Text intersecting
            // the viewport counts as an error/loading state conservatively,
            // even if another element covers it.
            let isReady = content.visibleError == nil && title.isHittable && !content.hasVisibleLoading
            if readiness.observe(isReady, at: ProcessInfo.processInfo.systemUptime) { return }
            // Allow the genuine page's entrance animations and assets to settle.
            RunLoop.current.run(until: Date().addingTimeInterval(0.5))
        } while !readiness.hasExpired(at: ProcessInfo.processInfo.systemUptime)
        XCTFail("The page remained hidden, loading, or unsettled: \(heading)")
    }

    private func tapVisible(_ query: XCUIElementQuery, label: String, scroll: Bool = false) throws {
        for attempt in 0..<10 {
            if let element = visible(query) {
                element.tap()
                return
            }
            if scroll && attempt >= 3 {
                // This gesture scrolls the open navigation panel on a phone.
                web.swipeUp()
            }
            RunLoop.current.run(until: Date().addingTimeInterval(0.4))
        }
        XCTFail("No visible navigation control: \(label)")
    }

    private func navigate(_ label: String) throws {
        let open = web.buttons.matching(NSPredicate(format: "label ==[c] %@", "Open navigation"))
        if let button = visible(open) { button.tap() }
        try tapVisible(web.buttons.matching(NSPredicate(format: "label ==[c] %@", "Explore")), label: "Explore")
        // Desktop links have role="menuitem"; mobile links retain link roles.
        // Match their visible label without assuming one XCUI element subtype.
        try tapVisible(web.descendants(matching: .any).matching(NSPredicate(format: "label ==[c] %@", label)), label: label, scroll: true)
        // capture() verifies the destination before producing any PNG.
    }

    private func capture(_ stem: String, route: String, heading: String) throws {
        try ready(heading: heading)
        XCTAssertEqual(app.state, .runningForeground)
        XCTAssertFalse(app.keyboards.firstMatch.exists, "A keyboard obscures the screenshot")
        XCTAssertFalse(app.alerts.firstMatch.exists, "An alert obscures the screenshot")

        let screenshot = XCUIScreen.main.screenshot()
        let original = XCTAttachment(data: screenshot.pngRepresentation, uniformTypeIdentifier: "public.png")
        original.name = "native-original-\(stem)"
        original.lifetime = .keepAlways
        add(original)

        let cgImage = try XCTUnwrap(screenshot.image.cgImage)
        let width = cgImage.width
        let height = cgImage.height
        XCTAssertTrue([(1206, 2622), (1179, 2556), (2064, 2752), (2048, 2732)].contains { $0.0 == width && $0.1 == height },
                      "Unexpected native portrait dimensions: \(width)x\(height)")

        // Serialize the captured pixels as an opaque PNG at their ORIGINAL pixel
        // dimensions. This satisfies Apple's no-alpha rule; no layout, cropping,
        // captions, frames, or content are added. The original remains attached.
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        format.opaque = true
        format.preferredRange = .standard
        let size = CGSize(width: CGFloat(width), height: CGFloat(height))
        let png = UIGraphicsImageRenderer(size: size, format: format).pngData { context in
            context.cgContext.interpolationQuality = .none
            screenshot.image.draw(in: CGRect(origin: .zero, size: size))
        }
        let image = XCTAttachment(data: png, uniformTypeIdentifier: "public.png")
        image.name = "app-store-\(stem)"
        image.lifetime = .keepAlways
        add(image)

        let evidence: [String: Any] = [
            "route": route, "expectedHeading": heading, "assertionsPassed": true,
            "navigation": "XCUIAutomation visible controls", "signedIn": false,
            "capture": "XCUIScreen.main.screenshot", "width": width, "height": height,
            "capturedAt": ISO8601DateFormatter().string(from: Date())
        ]
        let metadata = XCTAttachment(data: try JSONSerialization.data(withJSONObject: evidence, options: [.sortedKeys]),
                                     uniformTypeIdentifier: "public.json")
        metadata.name = "readiness-\(stem)"
        metadata.lifetime = .keepAlways
        add(metadata)
    }

    func testCapturePublicScreens() throws {
        try capture("01-home", route: "/", heading: homeHeading)

        try navigate("Tarot")
        try capture("02-tarot", route: "/tarot", heading: "The Cards Are Waiting.")

        try navigate("Moon Calendar")
        try capture("03-moon-calendar", route: "/moon-calendar", heading: "Discover Your Moon")

        try navigate("Spell Library")
        try capture("04-spell-library", route: "/spells", heading: "What Are You Calling Into Your Life?")
    }
}
