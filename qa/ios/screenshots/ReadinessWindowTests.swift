import Foundation

@main
enum ReadinessWindowTests {
    static func expect(_ value: Bool, _ message: String) {
        precondition(value, message)
    }

    static func main() {
        var slow = ScreenshotReadinessWindow(startedAt: 100)
        expect(!slow.observe(true, at: 120), "One slow observation cannot establish readiness")
        expect(slow.observe(true, at: 132), "Two stable slow observations must not require four polls")

        var fast = ScreenshotReadinessWindow(startedAt: 0)
        expect(!fast.observe(true, at: 1), "First observation must wait")
        expect(!fast.observe(true, at: 2.9), "Stable period must last at least two seconds")
        expect(fast.observe(true, at: 3), "Fast observations pass after the stable period")

        var loading = ScreenshotReadinessWindow(startedAt: 0)
        expect(!loading.observe(true, at: 1), "Start settling")
        expect(!loading.observe(false, at: 5), "Loading or a hidden heading resets stability")
        expect(!loading.observe(true, at: 8), "Old stable time must not survive loading")
        expect(loading.observe(true, at: 10), "A new stable period can pass")

        var deadline = ScreenshotReadinessWindow(startedAt: 0)
        expect(!deadline.observe(true, at: 44), "Late first observation still cannot pass")
        expect(!deadline.observe(true, at: 46), "An observation after the deadline must fail")
        expect(deadline.hasExpired(at: 45), "The original 45-second deadline remains bounded")

        var neverReady = ScreenshotReadinessWindow(startedAt: 0)
        for time in [0.0, 10.0, 20.0, 44.0, 45.0] {
            expect(!neverReady.observe(false, at: time), "Loading or hidden pages must never pass")
        }
        let viewport = CGRect(x: 0, y: 50, width: 400, height: 800)
        let visibleFrame = CGRect(x: 20, y: 100, width: 200, height: 30)
        let loaded = ScreenshotReadinessContent(texts: [
            ScreenshotText(label: "Discover Your Moon", frame: visibleFrame),
            ScreenshotText(label: "Loading older content", frame: CGRect(x: 0, y: 1000, width: 200, height: 30)),
            ScreenshotText(label: "Failed to load", frame: .zero)
        ], viewport: viewport)
        expect(loaded.visibleError == nil && !loaded.hasVisibleLoading,
               "Offscreen and zero-sized text must not describe the visible page")

        let loadingContent = ScreenshotReadinessContent(texts: [
            ScreenshotText(label: "Loading the page…", frame: visibleFrame)
        ], viewport: viewport)
        expect(loadingContent.hasVisibleLoading, "Visible loading must block capture")

        let errorContent = ScreenshotReadinessContent(texts: [
            ScreenshotText(label: "FAILED TO LOAD the moon calendar", frame: visibleFrame)
        ], viewport: viewport)
        expect(errorContent.visibleError != nil, "Visible errors remain case-insensitive failures")

        let partialContent = ScreenshotReadinessContent(texts: [
            ScreenshotText(label: "Something went wrong", frame: CGRect(x: 0, y: 840, width: 200, height: 30))
        ], viewport: viewport)
        expect(partialContent.visibleError != nil, "Partly visible errors must also fail")
        print("Passed five readiness timing and four content-state scenarios")
    }
}
