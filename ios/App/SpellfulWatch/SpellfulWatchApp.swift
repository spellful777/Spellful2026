import SwiftUI
import UserNotifications
import WatchKit

@main
struct SpellfulWatchApp: App {
    var body: some Scene {
        WindowGroup {
            NavigationStack {
                List {
                    NavigationLink(destination: BreathingView()) {
                        Label("Breathe · 1 min", systemImage: "wind")
                    }
                    NavigationLink(destination: ReminderView()) {
                        Label("Daily reminder", systemImage: "bell")
                    }
                    TimelineView(.periodic(from: Date(), by: 900)) { timeline in
                        let moon = MoonPhase(date: timeline.date)
                        let card = DailyCard.on(timeline.date)
                        VStack(alignment: .leading, spacing: 5) {
                            Label(moon.name, systemImage: moon.symbol).font(.caption).foregroundStyle(.mint)
                            Text(card.name).font(.headline)
                            Text(card.keyword.capitalized).font(.caption2).foregroundStyle(.secondary)
                        }
                    }
                }
                .navigationTitle("Spellful")
            }
        }
    }
}

private struct BreathingView: View {
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var start: Date?
    @State private var finished = false
    @State private var haptics = true

    var body: some View {
        if let start {
            TimelineView(.periodic(from: start, by: reduceMotion ? 1 : 0.25)) { tick in
                let elapsed = min(60, max(0, tick.date.timeIntervalSince(start)))
                let phase = elapsed.truncatingRemainder(dividingBy: 10)
                let amount = phase < 4 ? phase / 4 : (10 - phase) / 6
                VStack(spacing: 4) {
                    ZStack {
                        Circle().fill(.mint.opacity(0.2)).scaleEffect(reduceMotion ? 1 : 0.45 + 0.55 * amount)
                        Circle().trim(from: 0, to: elapsed / 60)
                            .stroke(.mint, lineWidth: 3).rotationEffect(.degrees(-90))
                        VStack(spacing: 0) {
                            Text(phase < 4 ? "Inhale" : "Exhale").font(.headline)
                            Text("\(60 - Int(elapsed))s").font(.caption).monospacedDigit()
                        }
                    }
                    .padding(3)
                    Button("Stop", role: .cancel) { self.start = nil }
                }
            }
            .task(id: start) {
                // Base each transition on elapsed time, so dimming the screen never queues old taps.
                while !Task.isCancelled {
                    let seconds = max(0, Date().timeIntervalSince(start))
                    if seconds >= 60 {
                        if haptics { WKInterfaceDevice.current().play(.success) }
                        finished = true
                        self.start = nil
                        return
                    }
                    let phase = seconds.truncatingRemainder(dividingBy: 10)
                    if haptics { WKInterfaceDevice.current().play(phase < 4 ? .directionUp : .directionDown) }
                    let delay = (phase < 4 ? 4 : 10) - phase
                    do { try await Task.sleep(nanoseconds: UInt64(delay * 1_000_000_000)) }
                    catch { return }
                }
            }
        } else {
            ScrollView {
                VStack(spacing: 8) {
                    Text(finished ? "Minute complete" : "Six breaths").font(.headline)
                    Text("In for 4 seconds, out for 6. Go at your own pace.")
                        .font(.caption).multilineTextAlignment(.center)
                    Toggle("Wrist taps", isOn: $haptics)
                    Button(finished ? "Again" : "Begin") {
                        finished = false
                        start = Date()
                    }.tint(.mint)
                }
            }
        }
    }
}

private struct ReminderView: View {
    private let id = "spellful.watch.daily"
    private let center = UNUserNotificationCenter.current()
    @State private var minutes = 20 * 60
    @State private var scheduled: Int?
    @State private var busy = false
    @State private var error: String?

    private func time(_ minute: Int) -> String {
        let date = Calendar.current.date(from: DateComponents(hour: minute / 60, minute: minute % 60))
        return date?.formatted(date: .omitted, time: .shortened) ?? "—"
    }

    var body: some View {
        ScrollView {
            VStack(spacing: 7) {
                if let current = scheduled {
                    Text("Daily at \(time(current))").font(.caption).foregroundStyle(.mint)
                } else {
                    Text("A daily nudge on this watch").font(.caption)
                }
                Text(time(minutes)).font(.title2).monospacedDigit()
                HStack {
                    Button { minutes = (minutes + 1440 - 15) % 1440 } label: {
                        Image(systemName: "minus")
                    }.accessibilityLabel("15 minutes earlier")
                    Button { minutes = (minutes + 15) % 1440 } label: {
                        Image(systemName: "plus")
                    }.accessibilityLabel("15 minutes later")
                }
                if let error { Text(error).font(.caption).foregroundStyle(.orange) }
                Button(scheduled == nil ? "Enable" : "Save time") {
                    busy = true
                    Task { await schedule() }
                }.tint(.mint).disabled(minutes == scheduled)
                if scheduled != nil {
                    Button("Turn off", role: .destructive) {
                        center.removePendingNotificationRequests(withIdentifiers: [id])
                        center.removeDeliveredNotifications(withIdentifiers: [id])
                        scheduled = nil
                        error = nil
                    }
                }
            }
            .disabled(busy)
        }
        .task {
            let requests = await center.pendingNotificationRequests()
            if let trigger = requests.first(where: { $0.identifier == id })?.trigger as? UNCalendarNotificationTrigger,
               let hour = trigger.dateComponents.hour, let minute = trigger.dateComponents.minute {
                minutes = hour * 60 + minute
                scheduled = minutes
            }
        }
    }

    @MainActor private func schedule() async {
        defer { busy = false }
        do {
            guard try await center.requestAuthorization(options: [.alert, .sound]) else {
                error = "Allow Spellful notifications in Settings to turn on reminders."
                return
            }
            let content = UNMutableNotificationContent()
            content.title = "A moment for yourself"
            content.body = "Take a minute for six gentle breaths."
            content.sound = .default
            let date = DateComponents(hour: minutes / 60, minute: minutes % 60)
            let trigger = UNCalendarNotificationTrigger(dateMatching: date, repeats: true)
            try await center.add(UNNotificationRequest(identifier: id, content: content, trigger: trigger))
            scheduled = minutes
            error = nil
        } catch {
            self.error = "Couldn’t save this reminder. Try again."
        }
    }
}
