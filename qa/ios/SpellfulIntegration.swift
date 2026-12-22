import XCTest
import StoreKitTest
import UIKit
import WebKit

@MainActor
final class SpellfulIntegration: XCTestCase {
    private func webView(in view: UIView) -> WKWebView? {
        if let browser = view as? WKWebView { return browser }
        for child in view.subviews {
            if let browser = webView(in: child) { return browser }
        }
        return nil
    }

    private func appWebView() async throws -> WKWebView {
        let window = try XCTUnwrap(UIApplication.shared.connectedScenes.compactMap { ($0 as? UIWindowScene)?.keyWindow }.first)
        let web = try XCTUnwrap(webView(in: window))
        for _ in 0..<120 {
            if let ready = try? await web.evaluateJavaScript("Boolean(document.querySelector('#app')?.childElementCount && window.Capacitor?.isNativePlatform())") as? Bool, ready { break }
            try await Task.sleep(nanoseconds: 500_000_000)
        }
        return web
    }

    func testMonthlyPurchaseAndRestoreInXcode() async throws {
        let resource = try XCTUnwrap(Bundle(for: Self.self).url(forResource: "Spellful", withExtension: "storekit"))
        let store = try SKTestSession(contentsOf: resource)
        store.resetToDefaultState()
        store.disableDialogs = true
        guard store.disableDialogs else {
            XCTFail("The simulator could not configure its local StoreKit session.")
            return
        }
        store.clearTransactions()
        defer { store.clearTransactions() }
        let web = try await appWebView()
        let script = try XCTUnwrap(Bundle(for: Self.self).url(forResource: "purchases", withExtension: "js"))
        let result = try await web.callAsyncJavaScript(String(contentsOf: script, encoding: .utf8) + "\nreturn await runSpellfulCheck();", arguments: [:], in: nil, contentWorld: .page)
        XCTAssertEqual(result as? String, "passed")
    }

    func testCapturePlusReviewScreen() async throws {
        let catalog = try XCTUnwrap(Bundle(for: Self.self).url(forResource: "Spellful", withExtension: "storekit"))
        let store = try SKTestSession(contentsOf: catalog)
        store.resetToDefaultState()
        store.disableDialogs = true
        let web = try await appWebView()
        defer { withExtendedLifetime(store) {} }
        let ready = try await web.callAsyncJavaScript("""
            const wait = () => new Promise(resolve => setTimeout(resolve, 250));
            // Visitors reach Plus through the Command Center on the social Home.
            let openedCenter = false;
            for (let attempt = 0; attempt < 200; attempt++) {
              const link = document.querySelector('a[href="/plus"]');
              if (link) { link.click(); break; }
              const center = document.querySelector('a[href="/command-center"]');
              if (center && !openedCenter) {
                openedCenter = true;
                center.click();
              }
              await wait();
            }
            for (let attempt = 0; attempt < 200; attempt++) {
              const button = document.querySelector('button[aria-label="Subscribe to Spellful Plus"]');
              if (location.pathname === '/plus' && button && !button.disabled &&
                  button.textContent.includes('4.99') && button.textContent.includes('/month')) {
                button.scrollIntoView({ block: 'center', behavior: 'instant' });
                await new Promise(resolve => setTimeout(resolve, 1200));
                return true;
              }
              await wait();
            }
            return false;
            """, arguments: [:], in: nil, contentWorld: .page)
        guard ready as? Bool == true else {
            XCTFail("The native Plus page must show the localized monthly subscription price.")
            return
        }
        let window = try XCTUnwrap(web.window)
        let scene = try XCTUnwrap(window.windowScene)
        let format = UIGraphicsImageRendererFormat()
        format.scale = scene.screen.scale
        format.opaque = true
        format.preferredRange = .standard
        var rendered = false
        let bytes = UIGraphicsImageRenderer(bounds: window.bounds, format: format).pngData { _ in
            rendered = window.drawHierarchy(in: window.bounds, afterScreenUpdates: true)
        }
        XCTAssertTrue(rendered, "The app window must finish rendering its purchase screen.")
        let attachment = XCTAttachment(data: bytes, uniformTypeIdentifier: "public.png")
        attachment.name = "Spellful-Plus-monthly-review"
        attachment.lifetime = .keepAlways
        add(attachment)
    }

    func testAuthenticatedMessaging() async throws {
        let fixtures = try XCTUnwrap(Bundle(for: Self.self).url(forResource: "accounts", withExtension: "json"))
        let accounts = try JSONSerialization.jsonObject(with: Data(contentsOf: fixtures))
        let script = try XCTUnwrap(Bundle(for: Self.self).url(forResource: "messaging", withExtension: "js"))
        let web = try await appWebView()
        let result = try await web.callAsyncJavaScript(String(contentsOf: script, encoding: .utf8) + "\nreturn await runSpellfulCheck();", arguments: ["accounts": accounts], in: nil, contentWorld: .page)
        XCTAssertEqual(result as? String, "passed")
    }
}
