import Foundation

/// Measures elapsed stable time, without assuming accessibility queries are fast.
/// Callers must reject visible errors and supply the real heading/loading state.
struct ScreenshotReadinessWindow {
    private let deadline: TimeInterval
    private var stableSince: TimeInterval?
    private var observations = 0

    init(startedAt: TimeInterval) {
        deadline = startedAt + 45
    }

    func hasExpired(at now: TimeInterval) -> Bool {
        now >= deadline
    }

    mutating func observe(_ isReady: Bool, at now: TimeInterval) -> Bool {
        guard !hasExpired(at: now) else { return false }
        guard isReady else {
            stableSince = nil
            observations = 0
            return false
        }
        if stableSince == nil { stableSince = now }
        observations += 1
        // A slow first snapshot alone cannot prove stability. Require another
        // successful observation, at least two seconds after the first one.
        return observations >= 2 && now - (stableSince ?? now) >= 2
    }
}
