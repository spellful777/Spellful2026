import SwiftUI
import WidgetKit

@main
struct SpellfulWidgets: WidgetBundle {
    var body: some Widget {
        MoonWidget()
        CardWidget()
        WeekWidget()
        IntentionWidget()
        RitualLiveActivity()
    }
}

private enum Tile {
    case moon, card, week, intention

    var kind: String {
        switch self {
        case .moon: return "SpellfulMoon"
        case .card: return "SpellfulDailyCard"
        case .intention: return "SpellfulDailyIntention"
        case .week: return WeeklyProgress.kind
        }
    }

    var url: URL? {
        switch self {
        case .moon: return URL(string: "spellful://moon")
        case .card: return URL(string: "spellful://tarot")
        case .week, .intention: return URL(string: "spellful://practice")
        }
    }

    var title: String {
        switch self {
        case .moon: return "Moon phase"
        case .card: return "Daily card"
        case .intention: return "Daily intention"
        case .week: return "Weekly ritual"
        }
    }

    var description: String {
        switch self {
        case .moon: return "See the current phase and how much of the Moon is lit."
        case .card: return "A new tarot card at local midnight. Tap for the upright reading."
        case .intention: return "A moment of reflection each day. Tap to open your practice."
        case .week: return "Add to share your completed step count. Open your practice to refresh it."
        }
    }

    var families: [WidgetFamily] {
        var sizes: [WidgetFamily] = [.systemSmall, .systemMedium]
        if self != .week { sizes += [.accessoryInline, .accessoryRectangular] }
        if self == .moon { sizes.append(.accessoryCircular) }
        return sizes
    }
}

private struct MoonWidget: Widget {
    var body: some WidgetConfiguration { Tile.moon.configuration }
}
private struct CardWidget: Widget {
    var body: some WidgetConfiguration { Tile.card.configuration }
}
private struct WeekWidget: Widget {
    var body: some WidgetConfiguration { Tile.week.configuration }
}
private struct IntentionWidget: Widget {
    var body: some WidgetConfiguration { Tile.intention.configuration }
}

private extension Tile {
    @MainActor var configuration: some WidgetConfiguration {
        let tile = self
        return StaticConfiguration(kind: tile.kind, provider: AlmanacProvider(tile: tile)) { entry in
            AlmanacView(entry: entry)
                .widgetURL(tile.url)
        }
        .configurationDisplayName(Text(tile.title))
        .description(Text(tile.description))
        .supportedFamilies(tile.families)
    }
}

private struct AlmanacEntry: TimelineEntry {
    let date: Date
    let tile: Tile
    let symbol: String
    let heading: String
    let detail: String
    var count: Int?

    init(date: Date, tile: Tile, showProgress: Bool = false) {
        self.date = date
        self.tile = tile
        switch tile {
        case .moon:
            let moon = MoonPhase(date: date)
            symbol = moon.symbol
            heading = moon.name
            detail = "\(moon.illumination)% illuminated"
        case .card:
            let card = DailyCard.on(date)
            symbol = "sparkles"
            heading = card.name
            detail = card.keyword.capitalized
        case .intention:
            let intentions = ["I will make space for rest", "I will take one small step",
                              "I will listen with care", "I will leave room for wonder",
                              "I will ask for what I need", "I will notice a small joy",
                              "I will let one thing go"]
            let day = Calendar(identifier: .gregorian).component(.weekday, from: date)
            symbol = "sunrise"
            heading = intentions[day - 1]
            detail = "Pause and reflect"
        case .week:
            symbol = "leaf"
            let prompts = ["Begin your moon practice", "Note what you noticed", "Read a reflection",
                           "Repeat the practice", "Offer a kind reply", "Make it your own", "Look back"]
            let day = Int(floor(date.timeIntervalSince1970 / 86_400))
            let index = ((day - 4) % 7 + 7) % 7
            heading = prompts[index]
            detail = "Today’s invitation"
            if showProgress { count = WeeklyProgress.read(at: date) }
        }
    }
}

private struct AlmanacProvider: TimelineProvider {
    let tile: Tile

    func placeholder(in context: Context) -> AlmanacEntry {
        AlmanacEntry(date: Date(), tile: tile)
    }

    func getSnapshot(in context: Context, completion: @escaping (AlmanacEntry) -> Void) {
        completion(AlmanacEntry(date: Date(), tile: tile, showProgress: !context.isPreview))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<AlmanacEntry>) -> Void) {
        let now = Date()
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = tile == .week ? TimeZone(secondsFromGMT: 0)! : .autoupdatingCurrent
        let start = calendar.startOfDay(for: now)
        var dates = [now]
        if tile == .moon {
            // Hourly data without waking the provider for every entry.
            dates += (1...36).map { now.addingTimeInterval(Double($0) * 3600) }
        } else {
            dates += (1...3).compactMap { calendar.date(byAdding: .day, value: $0, to: start) }
        }
        let entries = dates.map { AlmanacEntry(date: $0, tile: tile, showProgress: true) }
        completion(Timeline(entries: entries, policy: .after(now.addingTimeInterval(86_400))))
    }
}

private struct AlmanacView: View {
    @Environment(\.widgetFamily) private var family
    let entry: AlmanacEntry

    private let glow = Color(red: 0.98, green: 0.84, blue: 0.57)
    private let night = LinearGradient(
        colors: [Color(red: 0.22, green: 0.16, blue: 0.32), Color(red: 0.06, green: 0.05, blue: 0.11)],
        startPoint: .topLeading, endPoint: .bottomTrailing
    )

    var body: some View {
        if #available(iOSApplicationExtension 17.0, *) {
            content.containerBackground(for: .widget) { night }
        } else if family == .systemSmall || family == .systemMedium {
            content.padding(14).background(night)
        } else {
            content
        }
    }

    @ViewBuilder private var content: some View {
        switch family {
        case .accessoryInline:
            Label(entry.heading, systemImage: entry.symbol)
        case .accessoryCircular:
            VStack(spacing: 1) {
                Image(systemName: entry.symbol).font(.title2)
                Text(entry.detail.split(separator: " ").first.map(String.init) ?? "")
                    .font(.caption2).monospacedDigit()
            }
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(Text("\(entry.heading), \(entry.detail)"))
        case .accessoryRectangular:
            VStack(alignment: .leading, spacing: 2) {
                Label(entry.heading, systemImage: entry.symbol).font(.headline)
                    .minimumScaleFactor(0.7).lineLimit(2)
                Text(entry.detail).font(.caption).lineLimit(1)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        default:
            VStack(alignment: .leading, spacing: 4) {
                HStack {
                    Image(systemName: entry.symbol).font(.title2).accessibilityHidden(true)
                    Spacer(minLength: 4)
                    Text(entry.tile.title).font(.caption.bold()).lineLimit(1).minimumScaleFactor(0.75)
                }
                .foregroundStyle(glow)
                .widgetAccentable()
                Spacer(minLength: 4)
                Text(entry.heading)
                    .font(.system(family == .systemMedium ? .title : .title3, design: .serif, weight: .medium))
                    .lineLimit(3).minimumScaleFactor(0.7)
                if let count = entry.count {
                    HStack(spacing: 3) {
                        ForEach(0..<7, id: \.self) { step in
                            Capsule().fill(step < count ? glow : Color.white.opacity(0.25)).frame(height: 4)
                        }
                    }
                    .accessibilityHidden(true)
                    .privacySensitive()
                    Text("\(count) of 7 completed").font(.caption).privacySensitive()
                } else {
                    Text(entry.detail).font(.caption).lineLimit(1).minimumScaleFactor(0.8)
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
            .foregroundStyle(.white)
        }
    }
}
