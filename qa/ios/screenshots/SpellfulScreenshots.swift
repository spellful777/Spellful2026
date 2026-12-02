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
        try ready(heading: homeHeading)
    }

    override func tearDownWithError() throws {
        if testRun?.hasSucceeded == false {
            let image = XCTAttachment(screenshot: XCUIScreen.main.screenshot(), quality: .original)
            image.name = "failure-native-screen"
            image.lifetime = .keepAlways
            add(image)
            let tree = XCTAttachment(string: app.debugDescription)
            tree.name = "failure-accessibility-tree"
            tree.lifetime = .keepAlways
            add(tree)
        }
        // XCTest owns process teardown. Explicit termination can time out on a busy simulator.
    }

    private func visible(_ query: XCUIElementQuery) -> XCUIElement? {
        query.allElementsBoundByIndex.first { $0.exists && $0.isHittable }
    }

    private func text(_ value: String) -> XCUIElementQuery {
        web.staticTexts.matching(NSPredicate(format: "label CONTAINS[c] %@", value))
    }

    private func ready(heading: String) throws {
        let title = text(heading).firstMatch
        XCTAssertTrue(title.waitForExistence(timeout: 60), "Expected page heading: \(heading)")
        let errors = [
            "We couldn’t check your session", "Session check timed out",
            "Something went wrong", "Application error", "Failed to load",
            "Unable to load", "This page could not be found", "404 Not Found"
        ]
        // One accessibility query per observation: separate queries for each
        // message can consume the entire readiness window on a slow simulator.
        let errorQuery = web.staticTexts.matching(NSCompoundPredicate(orPredicateWithSubpredicates:
            errors.map { NSPredicate(format: "label CONTAINS[c] %@", $0) }))
        let loading = NSPredicate(format: "label BEGINSWITH[c] %@", "Loading")
        var readiness = ScreenshotReadinessWindow(startedAt: ProcessInfo.processInfo.systemUptime)
        repeat {
            let error = visible(errorQuery)
            XCTAssertNil(error, "Visible error state: \(error?.label ?? "unknown")")
            let isReady = error == nil && title.isHittable && visible(web.staticTexts.matching(loading)) == nil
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

    private func navigate(_ label: String, heading: String) throws {
        // The header can hide its controls when a previous screen has scrolled.
        web.swipeDown()
        let open = web.buttons.matching(NSPredicate(format: "label ==[c] %@", "Open navigation"))
        if let button = visible(open) { button.tap() }
        let explore = web.descendants(matching: .any).matching(
            NSPredicate(format: "label ==[c] %@ OR label BEGINSWITH[c] %@", "Explore", "Explore,"))
        try tapVisible(explore, label: "Explore")
        // Desktop links have role="menuitem"; mobile links retain link roles.
        // Match their visible label without assuming one XCUI element subtype.
        try tapVisible(web.descendants(matching: .any).matching(NSPredicate(format: "label ==[c] %@", label)), label: label, scroll: true)
        try ready(heading: heading)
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
        XCTAssertTrue([(1320, 2868), (1206, 2622), (1179, 2556), (2064, 2752), (2048, 2732)].contains { $0.0 == width && $0.1 == height },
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

    func testCaptureStoreScreens() throws {
        try capture("01-home", route: "/", heading: homeHeading)

        try navigate("Tarot", heading: "Your free tarot reading")
        try capture("02-tarot", route: "/tarot", heading: "Your free tarot reading")

        try navigate("Moon Calendar", heading: "Discover Your Moon")
        try capture("03-moon-calendar", route: "/moon-calendar", heading: "Discover Your Moon")


        let heading = "What Are You Calling Into Your Life?"
        try navigate("Spell Library", heading: heading)
        try capture("04-spell-library", route: "/spells", heading: heading)
    }
}
