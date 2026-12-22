import Foundation

struct ScreenshotText {
    let label: String
    let frame: CGRect
}

/// Uses a single immutable accessibility snapshot for content-state checks.
/// The caller separately verifies the heading's real hit point.
struct ScreenshotReadinessContent {
    let visibleError: String?
    let hasVisibleLoading: Bool

    init(texts: [ScreenshotText], viewport: CGRect) {
        let visible = texts.filter {
            !$0.frame.isNull && !$0.frame.isEmpty &&
            !$0.frame.intersection(viewport).isNull && !$0.frame.intersection(viewport).isEmpty
        }
        let errors = [
            "We couldn’t check your session", "Session check timed out",
            "Something went wrong", "Application error", "Failed to load",
            "Unable to load", "This page could not be found", "404 Not Found"
        ]
        visibleError = visible.first { item in
            errors.contains { item.label.range(of: $0, options: .caseInsensitive) != nil }
        }?.label
        hasVisibleLoading = visible.contains { $0.label.lowercased().hasPrefix("loading") }
    }
}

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
