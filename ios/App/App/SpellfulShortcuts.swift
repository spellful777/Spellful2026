import AppIntents

@available(iOS 16.0, *)
struct DailyReadingIntent: AppIntent {
    static var title: LocalizedStringResource = "Open my daily reading"
    static var openAppWhenRun = true

    @MainActor
    func perform() async throws -> some IntentResult {
        RitualSurface.open("tarot")
        return .result()
    }
}

@available(iOS 16.0, *)
struct OpenPracticeIntent: AppIntent {
    static var title: LocalizedStringResource = "Open my ritual"
    static var openAppWhenRun = true

    @MainActor
    func perform() async throws -> some IntentResult {
        RitualSurface.open("practice")
        return .result()
    }
}

@available(iOS 16.0, *)
struct SpellfulShortcuts: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(
            intent: DailyReadingIntent(),
            phrases: ["Open my daily reading in \(.applicationName)", "Show my \(.applicationName) daily card"],
            shortTitle: "Daily reading",
            systemImageName: "sparkles"
        )
        AppShortcut(
            intent: OpenPracticeIntent(),
            phrases: ["Open my ritual in \(.applicationName)"],
            shortTitle: "Ritual",
            systemImageName: "wind"
        )
    }
}
