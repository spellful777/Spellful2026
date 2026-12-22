import ActivityKit
import Foundation

@available(iOS 16.2, *)
struct RitualAttributes: ActivityAttributes {
    struct ContentState: Codable, Hashable {
        let end: Date
    }

    let start: Date
    let quiet: Bool
}
