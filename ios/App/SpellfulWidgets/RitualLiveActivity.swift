import ActivityKit
import SwiftUI
import WidgetKit

struct RitualLiveActivity: Widget {
    private let practice = URL(string: "spellful://practice")

    var body: some WidgetConfiguration {
        ActivityConfiguration(for: RitualAttributes.self) { context in
            HStack(spacing: 16) {
                Image(systemName: "wind").font(.title).foregroundStyle(.mint)
                VStack(alignment: .leading) {
                    Text("Spellful").font(.caption).foregroundStyle(.secondary)
                    Text(context.isStale ? "Ritual complete" : (context.attributes.quiet ? "Meditation" : "Guided breathing")).font(.headline)
                }
                Spacer(minLength: 4)
                Countdown(context: context).font(.title2).frame(width: 80)
            }
            .padding()
            .activityBackgroundTint(Color(red: 0.09, green: 0.07, blue: 0.16))
            .foregroundStyle(.white)
            .widgetURL(practice)
        } dynamicIsland: { context in
            DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    Label("Spellful", systemImage: "wind").foregroundStyle(.mint)
                }
                DynamicIslandExpandedRegion(.trailing) {
                    Countdown(context: context).frame(width: 74)
                }
                DynamicIslandExpandedRegion(.bottom) {
                    VStack(spacing: 6) {
                        Text(context.isStale ? "Ritual complete" : (context.attributes.quiet ? "Quiet meditation" : "Breathe in for 4 · Out for 6"))
                        ProgressView(timerInterval: context.attributes.start...context.state.end, countsDown: false)
                            .labelsHidden().tint(.mint)
                    }
                }
            } compactLeading: {
                Image(systemName: "wind").foregroundStyle(.mint)
            } compactTrailing: {
                Countdown(context: context).frame(width: 46)
            } minimal: {
                Image(systemName: context.isStale ? "checkmark" : "wind").foregroundStyle(.mint)
            }
            .widgetURL(practice)
            .keylineTint(.mint)
        }
    }
}

private struct Countdown: View {
    let context: ActivityViewContext<RitualAttributes>
    var body: some View {
        if context.isStale {
            Image(systemName: "checkmark.circle").accessibilityLabel("Complete")
        } else {
            Text(timerInterval: context.attributes.start...context.state.end, countsDown: true)
                .monospacedDigit().lineLimit(1).minimumScaleFactor(0.7)
        }
    }
}
