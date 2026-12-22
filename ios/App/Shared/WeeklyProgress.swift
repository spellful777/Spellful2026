import Foundation

/// Only the Monday-based UTC week and a bounded count cross the app sandbox.
struct WeeklyProgress: Codable, Equatable {
    static let kind = "SpellfulWeekly"
    let week: Int
    let count: Int

    static func weekIndex(_ date: Date) -> Int {
        // 1970-01-05 was Monday. Match weekly-practice.ts, including across year boundaries.
        Int(floor((date.timeIntervalSince1970 / 86_400 - 4) / 7))
    }

    private static var url: URL? {
        let group = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: "group.com.spellful.app")
        return group?.appendingPathComponent("weekly-progress.json")
    }

    static func read(at date: Date) -> Int? {
        guard let url = url,
              let bytes = try? Data(contentsOf: url),
              let record = try? JSONDecoder().decode(Self.self, from: bytes),
              record.week == weekIndex(date), (0...7).contains(record.count)
        else { return nil }
        return record.count
    }

    static func sync(count: Int?, at date: Date) throws -> Bool {
        guard let url = url else { return false }
        guard let count = count, (0...7).contains(count) else {
            guard FileManager.default.fileExists(atPath: url.path) else { return false }
            try FileManager.default.removeItem(at: url)
            return true
        }
        guard read(at: date) != count else { return false }
        let bytes = try JSONEncoder().encode(Self(week: weekIndex(date), count: count))
        try bytes.write(to: url, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
        return true
    }
}
