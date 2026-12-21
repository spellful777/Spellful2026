import Foundation

// Compile with Shared/Almanac.swift using the command in COMPANIONS.md.
@main
struct AlmanacSmoke {
    static func main() {
        let local = Calendar(identifier: .gregorian)
        func cardName(_ year: Int, _ month: Int, _ day: Int, _ hour: Int) -> String {
            let parts = DateComponents(year: year, month: month, day: day, hour: hour)
            return DailyCard.on(local.date(from: parts)!).name
        }

        // Includes the US spring clock change and a year boundary.
        precondition(cardName(2026, 3, 8, 0) == "Three of Wands")
        precondition(cardName(2026, 3, 8, 23) == "Three of Wands")
        precondition(cardName(2026, 3, 9, 0) == "Six of Cups")
        precondition(cardName(2026, 12, 31, 23) == "Judgement")
        precondition(cardName(2027, 1, 1, 0) == "Two of Cups")
        let first = local.date(from: DateComponents(year: 2026, month: 1, day: 1, hour: 12))!
        let cycle = (0..<78).map { DailyCard.on(local.date(byAdding: .day, value: $0, to: first)!).name }
        precondition(Set(cycle).count == 78)

        let iso = ISO8601DateFormatter()
        let eclipse = MoonPhase(date: iso.date(from: "2024-04-08T18:17:00Z")!)
        let full = MoonPhase(date: iso.date(from: "2024-03-25T07:00:00Z")!)
        precondition(eclipse.name == "New Moon" && eclipse.illumination == 0)
        precondition(full.name == "Full Moon" && full.illumination == 100)
        print("78 cards, local date rollover and moon phases passed")
    }
}
