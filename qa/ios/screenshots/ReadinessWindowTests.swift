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
        print("Passed five readiness timing scenarios")
    }
}
