import ActivityKit
import Foundation
import WidgetKit

@MainActor
enum RitualSurface {
    private static var ready = false
    private static var pending: String?

    static func open(_ route: String) {
        guard ready else {
            pending = route
            return
        }
        NotificationCenter.default.post(name: .init("SpellfulOpenRoute"), object: route)
    }

    static func bridgeReady() {
        ready = true
        if let route = pending {
            pending = nil
            open(route)
        }
        #if SPELLFUL_COMPANIONS
        if #available(iOS 16.2, *) {
            for activity in Activity<RitualAttributes>.activities where activity.content.state.end <= Date() {
                Task { await activity.end(nil, dismissalPolicy: .immediate) }
            }
        }
        #endif
    }

    static func update(endMilliseconds: Double?, quiet: Bool) {
        #if SPELLFUL_COMPANIONS
        if #available(iOS 16.2, *) {
            RitualCountdown.set(endMilliseconds: endMilliseconds, quiet: quiet)
        }
        #endif
    }

    #if SPELLFUL_COMPANIONS
    private static var revision = 0
    #endif

    static func sync(count: Int) {
        #if SPELLFUL_COMPANIONS
        revision &+= 1
        let request = revision
        let now = Date()
        // Placing a weekly widget on the Home Screen opts in. A missing widget clears its file.
        WidgetCenter.shared.getCurrentConfigurations { result in
            guard case let .success(widgets) = result else { return }
            let enabled = widgets.contains { $0.kind == WeeklyProgress.kind }
            Task { @MainActor in
                guard request == revision else { return }
                if (try? WeeklyProgress.sync(count: enabled ? count : nil, at: now)) == true {
                    WidgetCenter.shared.reloadTimelines(ofKind: WeeklyProgress.kind)
                }
            }
        }
        #endif
    }
}

#if SPELLFUL_COMPANIONS
@available(iOS 16.2, *)
@MainActor
private enum RitualCountdown {
    private static var expiry: Task<Void, Never>?

    static func set(endMilliseconds: Double?, quiet: Bool) {
        let now = Date()
        let finish = endMilliseconds.flatMap { value -> Date? in
            guard value.isFinite else { return nil }
            let end = Date(timeIntervalSince1970: value / 1000)
            guard end > now, end.timeIntervalSince(now) <= 8 * 3600 else { return nil }
            return end
        }
        expiry?.cancel()
        var current: Activity<RitualAttributes>?
        for activity in Activity<RitualAttributes>.activities {
            if activity.content.state.end == finish, activity.attributes.quiet == quiet, current == nil {
                current = activity
            } else {
                Task { await activity.end(nil, dismissalPolicy: .immediate) }
            }
        }
        guard let end = finish, ActivityAuthorizationInfo().areActivitiesEnabled else { return }
        if current == nil {
            let state = RitualAttributes.ContentState(end: end)
            current = try? Activity.request(
                attributes: RitualAttributes(start: now, quiet: quiet),
                content: ActivityContent(state: state, staleDate: end),
                pushType: nil
            )
        }
        guard let active = current else { return }
        expiry = Task {
            // While suspended, the system timer stops at zero and staleDate updates the UI.
            let interval = max(0, end.timeIntervalSinceNow)
            do { try await Task.sleep(nanoseconds: UInt64(interval * 1_000_000_000)) }
            catch { return }
            guard !Task.isCancelled else { return }
            await active.end(nil, dismissalPolicy: .immediate)
        }
    }
}
#endif
