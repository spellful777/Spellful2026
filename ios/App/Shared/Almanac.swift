import Foundation

/// Public, deterministic content. The widget and watch never read a personal tarot draw.
struct DailyCard {
    let name: String
    let keyword: String

    static func on(_ date: Date) -> DailyCard {
        // Match the web reading. Turn today's Gregorian date into an ordinal independent of DST.
        var local = Calendar(identifier: .gregorian)
        local.timeZone = .autoupdatingCurrent
        var utc = Calendar(identifier: .gregorian)
        utc.timeZone = TimeZone(secondsFromGMT: 0)!
        let day = local.dateComponents([.year, .month, .day], from: date)
        let ordinal = Int((utc.date(from: day) ?? date).timeIntervalSince1970 / 86_400)
        let index = ((ordinal * 17) % deck.count + deck.count) % deck.count
        return deck[index]
    }

    // src/lib/tarot-data.ts in ID order, upright keyword only.
    private static let deck: [DailyCard] = [
        .init(name: "The Fool", keyword: "beginnings"),
        .init(name: "The Magician", keyword: "manifestation"),
        .init(name: "The High Priestess", keyword: "intuition"),
        .init(name: "The Empress", keyword: "fertility"),
        .init(name: "The Emperor", keyword: "authority"),
        .init(name: "The Hierophant", keyword: "tradition"),
        .init(name: "The Lovers", keyword: "love"),
        .init(name: "The Chariot", keyword: "control"),
        .init(name: "Strength", keyword: "courage"),
        .init(name: "The Hermit", keyword: "soul-searching"),
        .init(name: "Wheel of Fortune", keyword: "good luck"),
        .init(name: "Justice", keyword: "justice"),
        .init(name: "The Hanged Man", keyword: "pause"),
        .init(name: "Death", keyword: "endings"),
        .init(name: "Temperance", keyword: "balance"),
        .init(name: "The Devil", keyword: "shadow self"),
        .init(name: "The Tower", keyword: "sudden change"),
        .init(name: "The Star", keyword: "hope"),
        .init(name: "The Moon", keyword: "illusion"),
        .init(name: "The Sun", keyword: "positivity"),
        .init(name: "Judgement", keyword: "reflection"),
        .init(name: "The World", keyword: "completion"),
        .init(name: "Ace of Wands", keyword: "inspiration"),
        .init(name: "Two of Wands", keyword: "future planning"),
        .init(name: "Three of Wands", keyword: "expansion"),
        .init(name: "Four of Wands", keyword: "celebration"),
        .init(name: "Five of Wands", keyword: "conflict"),
        .init(name: "Six of Wands", keyword: "success"),
        .init(name: "Seven of Wands", keyword: "challenge"),
        .init(name: "Eight of Wands", keyword: "speed"),
        .init(name: "Nine of Wands", keyword: "resilience"),
        .init(name: "Ten of Wands", keyword: "burden"),
        .init(name: "Page of Wands", keyword: "exploration"),
        .init(name: "Knight of Wands", keyword: "energy"),
        .init(name: "Queen of Wands", keyword: "courage"),
        .init(name: "King of Wands", keyword: "natural-born leader"),
        .init(name: "Ace of Cups", keyword: "love"),
        .init(name: "Two of Cups", keyword: "unified love"),
        .init(name: "Three of Cups", keyword: "celebration"),
        .init(name: "Four of Cups", keyword: "meditation"),
        .init(name: "Five of Cups", keyword: "regret"),
        .init(name: "Six of Cups", keyword: "revisiting the past"),
        .init(name: "Seven of Cups", keyword: "opportunities"),
        .init(name: "Eight of Cups", keyword: "disappointment"),
        .init(name: "Nine of Cups", keyword: "contentment"),
        .init(name: "Ten of Cups", keyword: "divine love"),
        .init(name: "Page of Cups", keyword: "creative opportunities"),
        .init(name: "Knight of Cups", keyword: "creativity"),
        .init(name: "Queen of Cups", keyword: "compassionate"),
        .init(name: "King of Cups", keyword: "emotionally balanced"),
        .init(name: "Ace of Swords", keyword: "breakthroughs"),
        .init(name: "Two of Swords", keyword: "difficult decisions"),
        .init(name: "Three of Swords", keyword: "heartbreak"),
        .init(name: "Four of Swords", keyword: "rest"),
        .init(name: "Five of Swords", keyword: "conflict"),
        .init(name: "Six of Swords", keyword: "transition"),
        .init(name: "Seven of Swords", keyword: "betrayal"),
        .init(name: "Eight of Swords", keyword: "negative thoughts"),
        .init(name: "Nine of Swords", keyword: "anxiety"),
        .init(name: "Ten of Swords", keyword: "painful endings"),
        .init(name: "Page of Swords", keyword: "new ideas"),
        .init(name: "Knight of Swords", keyword: "ambitious"),
        .init(name: "Queen of Swords", keyword: "independent"),
        .init(name: "King of Swords", keyword: "mental clarity"),
        .init(name: "Ace of Pentacles", keyword: "new financial opportunity"),
        .init(name: "Two of Pentacles", keyword: "multiple priorities"),
        .init(name: "Three of Pentacles", keyword: "teamwork"),
        .init(name: "Four of Pentacles", keyword: "saving money"),
        .init(name: "Five of Pentacles", keyword: "financial loss"),
        .init(name: "Six of Pentacles", keyword: "giving"),
        .init(name: "Seven of Pentacles", keyword: "long-term view"),
        .init(name: "Eight of Pentacles", keyword: "apprenticeship"),
        .init(name: "Nine of Pentacles", keyword: "abundance"),
        .init(name: "Ten of Pentacles", keyword: "wealth"),
        .init(name: "Page of Pentacles", keyword: "manifestation"),
        .init(name: "Knight of Pentacles", keyword: "hard work"),
        .init(name: "Queen of Pentacles", keyword: "nurturing"),
        .init(name: "King of Pentacles", keyword: "wealth"),
    ]
}

struct MoonPhase {
    let name: String
    let symbol: String
    let illumination: Int

    // Same 15-term longitude series and octants as src/lib/moon-phase-engine.ts.
    init(date: Date) {
        let t = (date.timeIntervalSince1970 / 86_400 + 2440587.5 - 2451545) / 36525
        func radians(_ degrees: Double) -> Double { degrees * .pi / 180 }
        let solar = radians(357.52911 + 35999.05029 * t)
        var sun = 280.46646 + 36000.76983 * t
        sun += (1.914602 - 0.004817 * t) * sin(solar)
        sun += 0.019993 * sin(2 * solar) + 0.000289 * sin(3 * solar)

        let m = radians(357.5291 + 35999.0503 * t)
        let p = radians(134.9634 + 477198.8676 * t)
        let d = radians(297.8502 + 445267.1115 * t)
        let f = radians(93.2721 + 483202.0175 * t)
        var moon = 218.3165 + 481267.8813 * t
        moon += 6.2888 * sin(p) + 1.2740 * sin(2 * d - p)
        moon += 0.6583 * sin(2 * d) + 0.2136 * sin(2 * p)
        moon -= 0.1851 * sin(m) + 0.1143 * sin(2 * f)
        moon += 0.0588 * sin(2 * d - 2 * p) + 0.0533 * sin(2 * d + p)
        moon += 0.0458 * sin(2 * d - m) + 0.0409 * sin(p - m)
        moon += 0.0347 * sin(p + m) - 0.0306 * sin(d)
        moon += 0.0222 * sin(2 * f + p) - 0.0195 * sin(2 * f - p)
        moon += 0.0150 * sin(2 * d + m)

        let angle = (moon - sun).truncatingRemainder(dividingBy: 360) + 360
        let index = Int((angle + 22.5) / 45) % 8
        name = ["New Moon", "Waxing Crescent", "First Quarter", "Waxing Gibbous",
                "Full Moon", "Waning Gibbous", "Last Quarter", "Waning Crescent"][index]
        symbol = "moonphase." + name.lowercased().replacingOccurrences(of: " ", with: ".")
        illumination = Int(((1 - cos(radians(angle))) * 50).rounded())
    }
}
