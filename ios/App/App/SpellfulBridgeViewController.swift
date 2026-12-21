import Capacitor
import CoreHaptics
import LocalAuthentication
import UIKit
import UserNotifications
import WebKit

final class SpellfulBridgeViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        super.capacitorDidLoad()
        guard let bridge = bridge as? CapacitorBridge else { return }
        let handler = bridge.webViewDelegationHandler

        // CAPPluginCall does not carry a frame's security origin. Check it at
        // WebKit's delivery boundary, before Capacitor dispatches the message.
        let controller = handler.contentController
        controller.removeScriptMessageHandler(forName: "bridge")
        controller.add(LocalBridge(handler: handler, origin: bridge.config.localURL), name: "bridge")

        let plugin = SpellfulNativePlugin()
        bridge.registerPluginInstance(plugin)
        bridge.notificationRouter.localNotificationHandler = plugin
        bridge.notificationRouter.pushNotificationHandler = plugin
        plugin.start()
        RitualSurface.bridgeReady()
    }
}

private final class LocalBridge: NSObject, WKScriptMessageHandler {
    private weak var handler: WKScriptMessageHandler?
    private let origin: URL

    init(handler: WKScriptMessageHandler, origin: URL) {
        self.handler = handler
        self.origin = origin
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        let body = message.body as? [String: Any]
        let target = (body?["pluginId"] as? String) ?? (body?["service"] as? String)
        if target == "SpellfulNative" || target == "SpellfulNativePlugin" {
            let frame = message.frameInfo
            let source = frame.securityOrigin
            guard frame.isMainFrame, source.protocol == origin.scheme, source.host == origin.host,
                  source.port == (origin.port ?? 0) else { return }
        }
        handler?.userContentController(controller, didReceive: message)
    }
}

@objc(SpellfulNativePlugin)
final class SpellfulNativePlugin: CAPPlugin, CAPBridgedPlugin, NotificationHandlerProtocol {
    let identifier = "SpellfulNativePlugin"
    let jsName = "SpellfulNative"
    let pluginMethods: [CAPPluginMethod] = [
        "haptic", "privacyStatus", "setPrivacy", "setPrivateScreen", "lock",
        "notificationStatus", "requestNotifications", "scheduleReminders", "registerPush",
        "updateTimer", "syncRituals"
    ].map { CAPPluginMethod(name: $0, returnType: CAPPluginReturnPromise) }

    @MainActor private lazy var curtain = PrivacyCurtain()
    @MainActor private lazy var feedback = RitualFeedback()
    @MainActor private var registration: [CAPPluginCall] = []
    @MainActor private var reminderTask: Task<Void, Never>?

    @MainActor func start() {
        let center = NotificationCenter.default
        center.addObserver(self, selector: #selector(routeReceived), name: .init("SpellfulOpenRoute"), object: nil)
        center.addObserver(self, selector: #selector(pushReceived), name: .init("SpellfulPushToken"), object: nil)
        center.addObserver(self, selector: #selector(pushReceived), name: .init("SpellfulPushFailed"), object: nil)
        curtain.webView = webView
    }

    @objc func haptic(_ call: CAPPluginCall) {
        guard let cue = call.getString("cue") else { return call.reject("Choose a haptic cue.") }
        let intensity = call.getString("intensity", "medium")
        DispatchQueue.main.async {
            self.feedback.play(cue, intensity: intensity)
            call.resolve()
        }
    }

    @objc func privacyStatus(_ call: CAPPluginCall) {
        DispatchQueue.main.async { self.curtain.status(call) }
    }

    @objc func setPrivacy(_ call: CAPPluginCall) {
        guard let enabled = call.getBool("enabled") else { return call.reject("Missing lock setting.") }
        DispatchQueue.main.async { self.curtain.set(enabled: enabled, call: call) }
    }

    @objc func setPrivateScreen(_ call: CAPPluginCall) {
        guard let active = call.getBool("active") else { return call.reject("Missing screen state.") }
        DispatchQueue.main.async {
            self.curtain.visit(active)
            call.resolve()
        }
    }

    @objc func lock(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.curtain.lock()
            call.resolve()
        }
    }

    @objc func updateTimer(_ call: CAPPluginCall) {
        let end = call.getDouble("endMilliseconds")
        let quiet = call.getBool("quiet") ?? false
        if let end, !end.isFinite || end > Date().addingTimeInterval(8 * 3600).timeIntervalSince1970 * 1000 {
            return call.reject("Choose an end time within eight hours.")
        }
        DispatchQueue.main.async {
            RitualSurface.update(endMilliseconds: end, quiet: quiet)
            call.resolve()
        }
    }

    @objc func syncRituals(_ call: CAPPluginCall) {
        guard let count = call.getInt("count"), (0...7).contains(count) else { return call.reject("Invalid ritual count.") }
        DispatchQueue.main.async {
            RitualSurface.sync(count: count)
            call.resolve()
        }
    }

    @objc private func routeReceived(_ note: Notification) {
        if let value = note.object as? String {
            DispatchQueue.main.async { self.open(value) }
        }
    }

    @MainActor private func open(_ value: String) {
        let path: String
        switch value {
        case "practice", "/circles?view=practice": path = "/circles?view=practice"
        case "tarot", "/tarot?daily=1": path = "/tarot?daily=1"
        case "grimoire", "/grimoire": path = "/grimoire"
        case "moon", "/moon-calendar": path = "/moon-calendar"
        case "/community/notifications", "/community?view=friends", "/messages", "/dream-journal", "/shadow-work":
            path = value
        default: return
        }
        notifyListeners("openRoute", data: ["path": path], retainUntilConsumed: true)
    }

    func willPresent(notification: UNNotification) -> UNNotificationPresentationOptions {
        [.banner, .list, .sound]
    }

    func didReceive(response: UNNotificationResponse) {
        guard response.actionIdentifier == UNNotificationDefaultActionIdentifier else { return }
        let request = response.notification.request
        let route = request.trigger is UNPushNotificationTrigger
            ? "/community/notifications" : request.content.userInfo["route"] as? String
        if let route { DispatchQueue.main.async { self.open(route) } }
    }

    private static func permission() async -> String {
        let settings = await UNUserNotificationCenter.current().notificationSettings()
        switch settings.authorizationStatus {
        case .authorized, .provisional, .ephemeral: return "granted"
        case .notDetermined: return "prompt"
        default: return "denied"
        }
    }

    @objc func notificationStatus(_ call: CAPPluginCall) {
        Task { call.resolve(["status": await Self.permission()]) }
    }

    @objc func requestNotifications(_ call: CAPPluginCall) {
        Task {
            do {
                _ = try await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound])
                call.resolve(["status": await Self.permission()])
            } catch {
                call.reject("Could not request notifications.", "PERMISSION_FAILED", error)
            }
        }
    }

    @objc func registerPush(_ call: CAPPluginCall) {
        Task { @MainActor in
            guard await Self.permission() == "granted" else {
                return call.reject("Enable notifications in Settings first.", "PERMISSION_REQUIRED")
            }
            registration.append(call)
            guard registration.count == 1 else { return }
            UIApplication.shared.registerForRemoteNotifications()
            DispatchQueue.main.asyncAfter(deadline: .now() + 25) { [weak self] in
                guard let self, self.registration.first === call else { return }
                self.finishRegistration(nil)
            }
        }
    }

    @objc private func pushReceived(_ note: Notification) {
        let token = note.object as? String
        DispatchQueue.main.async { self.finishRegistration(token) }
    }

    @MainActor private func finishRegistration(_ token: String?) {
        let waiting = registration
        registration.removeAll()
        guard let token, !token.isEmpty else {
            waiting.forEach { $0.reject("Unable to register for notifications. Try again.", "PUSH_FAILED") }
            return
        }
        notifyListeners("pushRegistered", data: ["token": token], retainUntilConsumed: true)
        waiting.forEach { $0.resolve(["token": token]) }
    }

    @objc func scheduleReminders(_ call: CAPPluginCall) {
        guard let settings = try? call.decode(ReminderSettings.self),
              let requests = settings.requests() else { return call.reject("Invalid reminder settings.") }
        Task { @MainActor in
            // Serialize rescheduling so a delayed write cannot restore an alert after opt-out.
            let previous = reminderTask
            reminderTask = Task {
                await previous?.value
                let center = UNUserNotificationCenter.current()
                let old = await center.pendingNotificationRequests()
                    .filter { $0.identifier.hasPrefix(ReminderSettings.prefix) }
                center.removePendingNotificationRequests(withIdentifiers: old.map(\.identifier))
                if !requests.isEmpty, await Self.permission() != "granted" {
                    return call.reject("Notification permission required.", "PERMISSION_REQUIRED")
                }
                do {
                    for request in requests { try await center.add(request) }
                    call.resolve(["scheduled": requests.count])
                } catch {
                    center.removePendingNotificationRequests(withIdentifiers: requests.map(\.identifier))
                    call.reject("Could not schedule reminders.", "SCHEDULE_FAILED", error)
                }
            }
        }
    }
}

private struct ReminderSettings: Decodable {
    static let prefix = "spellful.ritual."
    struct Daily: Decodable { let hour, minute: Int }
    struct Lunar: Decodable {
        let at: Double
        let title: String
    }
    let daily: Daily?
    let lunar: [Lunar]?

    func requests() -> [UNNotificationRequest]? {
        var result = [UNNotificationRequest]()
        func add(_ id: String, _ title: String, _ body: String, _ route: String, _ trigger: UNNotificationTrigger) {
            let content = UNMutableNotificationContent()
            content.title = title
            content.body = body
            content.userInfo = ["route": route]
            content.sound = .default
            result.append(UNNotificationRequest(identifier: Self.prefix + id, content: content, trigger: trigger))
        }
        if let daily {
            guard (0..<24).contains(daily.hour), (0..<60).contains(daily.minute) else { return nil }
            let time = DateComponents(hour: daily.hour, minute: daily.minute)
            add("daily", "Spellful", "Your daily practice is ready when you are.", "/circles?view=practice",
                UNCalendarNotificationTrigger(dateMatching: time, repeats: true))
        }
        let now = Date().timeIntervalSince1970 * 1000
        for (index, event) in (lunar ?? []).filter({ $0.at > now }).sorted(by: { $0.at < $1.at }).prefix(48).enumerated() {
            guard event.at.isFinite, event.at < 253402300800000 else { return nil }
            let trigger = UNTimeIntervalNotificationTrigger(timeInterval: max(1, (event.at - now) / 1000), repeats: false)
            add("moon.\(index)", String(event.title.prefix(80)), "Open your moon calendar in Spellful.",
                "/moon-calendar", trigger)
        }
        return result
    }
}

// A local screen lock. Journal entries and messages remain in their existing stores.
@MainActor private final class PrivacyCurtain: NSObject {
    weak var webView: WKWebView?
    private let key = "spellful.privateScreens.locked"
    private var enabled: Bool { UserDefaults.standard.bool(forKey: key) }
    private var active = false
    private var unlocked = false
    private var promptOnActivation = false
    private var context: LAContext?
    private var settingCall: CAPPluginCall?
    private let cover = UIView()
    private let retry = UIButton(type: .system)
    private let message = UILabel()

    override init() {
        super.init()
        cover.backgroundColor = UIColor(red: 14/255, green: 13/255, blue: 26/255, alpha: 1)
        cover.accessibilityViewIsModal = true
        cover.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        message.text = "Spellful is locked"
        message.numberOfLines = 0
        message.font = .preferredFont(forTextStyle: .headline)
        message.adjustsFontForContentSizeCategory = true
        message.textColor = .white
        message.textAlignment = .center
        retry.configuration = .tinted()
        retry.configuration?.title = "Unlock"
        retry.configuration?.image = UIImage(systemName: "lock.fill")
        retry.configuration?.imagePadding = 8
        retry.configuration?.buttonSize = .large
        retry.tintColor = UIColor(red: 0.86, green: 0.79, blue: 1, alpha: 1)
        retry.addTarget(self, action: #selector(unlock), for: .touchUpInside)
        let leave = UIButton(type: .system)
        leave.configuration = .plain()
        leave.configuration?.title = "Go to daily practice"
        leave.tintColor = retry.tintColor
        leave.addTarget(self, action: #selector(leavePrivateScreen), for: .touchUpInside)
        let stack = UIStackView(arrangedSubviews: [message, retry, leave])
        stack.axis = .vertical
        stack.spacing = 18
        stack.alignment = .center
        stack.translatesAutoresizingMaskIntoConstraints = false
        cover.addSubview(stack)
        NSLayoutConstraint.activate([
            stack.centerXAnchor.constraint(equalTo: cover.centerXAnchor),
            stack.centerYAnchor.constraint(equalTo: cover.centerYAnchor),
            stack.widthAnchor.constraint(lessThanOrEqualTo: cover.widthAnchor, multiplier: 0.85)
        ])
        let center = NotificationCenter.default
        center.addObserver(self, selector: #selector(deactivate), name: UIScene.willDeactivateNotification, object: nil)
        center.addObserver(self, selector: #selector(background), name: UIScene.didEnterBackgroundNotification, object: nil)
        center.addObserver(self, selector: #selector(background), name: UIApplication.protectedDataWillBecomeUnavailableNotification, object: nil)
        center.addObserver(self, selector: #selector(activate), name: UIScene.didActivateNotification, object: nil)
    }

    func status(_ call: CAPPluginCall) {
        let owner = LAContext()
        let available = owner.canEvaluatePolicy(.deviceOwnerAuthentication, error: nil)
        let biometrics = owner.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: nil)
        var method = available ? "passcode" : "none"
        if biometrics {
            if owner.biometryType == .faceID { method = "face" }
            if owner.biometryType == .touchID { method = "touch" }
        }
        call.resolve(["enabled": enabled, "available": available, "biometry": method])
    }

    func set(enabled value: Bool, call: CAPPluginCall) {
        guard context == nil else { return call.reject("Authentication in progress.") }
        guard value != enabled else { return call.resolve(["enabled": enabled]) }
        authenticate(setting: value, call: call)
    }

    func visit(_ isPrivate: Bool) {
        if active != isPrivate {
            if settingCall == nil { cancelAuthentication() }
            active = isPrivate
            unlocked = false
            promptOnActivation = isPrivate && enabled
        }
        refresh()
    }

    @objc private func deactivate() {
        if enabled { conceal() }
    }

    @objc private func background() {
        lock()
        promptOnActivation = active && enabled
    }

    func lock() {
        cancelAuthentication()
        unlocked = false
        promptOnActivation = false
        if enabled && active { conceal() }
    }

    private func cancelAuthentication() {
        let old = context
        context = nil
        old?.invalidate()
        settingCall?.reject("Authentication interrupted.", "AUTH_INTERRUPTED")
        settingCall = nil
        retry.isEnabled = true
    }

    @objc private func activate() { refresh() }

    @objc private func leavePrivateScreen() {
        // Keep the lock in place until the router has mounted a public page.
        guard active, context == nil else { return }
        RitualSurface.open("practice")
    }

    private var visible: Bool { webView?.window?.windowScene?.activationState == .foregroundActive }

    private func conceal() {
        guard let webView else { return }
        webView.endEditing(true)
        webView.accessibilityElementsHidden = true
        webView.isUserInteractionEnabled = false
        // A sibling covers the WebKit view independently of scrolling or zoom.
        guard let root = webView.superview else {
            webView.isHidden = true
            return
        }
        cover.frame = root.bounds
        if cover.superview !== root { root.addSubview(cover) }
        root.bringSubviewToFront(cover)
    }

    private func refresh() {
        if enabled && (!visible || (active && !unlocked)) {
            conceal()
            if visible && promptOnActivation && context == nil { unlock() }
        } else {
            webView?.isHidden = false
            webView?.isUserInteractionEnabled = true
            webView?.accessibilityElementsHidden = false
            cover.removeFromSuperview()
        }
    }

    @objc private func unlock() {
        guard enabled, active, !unlocked, context == nil, visible else { return }
        promptOnActivation = false
        authenticate(setting: nil, call: nil)
    }

    private func authenticate(setting: Bool?, call: CAPPluginCall?) {
        let owner = LAContext()
        guard owner.canEvaluatePolicy(.deviceOwnerAuthentication, error: nil) else {
            message.text = "Set a device passcode in Settings to unlock Spellful."
            call?.reject("Set a device passcode in Settings first.", "AUTH_UNAVAILABLE")
            return
        }
        context = owner
        settingCall = call
        retry.isEnabled = false
        let reason = setting == nil ? "Unlock your private screens in Spellful." : "Change your Spellful privacy lock."
        owner.evaluatePolicy(.deviceOwnerAuthentication, localizedReason: reason) { [weak self] success, _ in
            DispatchQueue.main.async {
                guard let self, self.context === owner else { return }
                self.context = nil
                self.settingCall = nil
                self.retry.isEnabled = true
                if success {
                    if let setting { UserDefaults.standard.set(setting, forKey: self.key) }
                    self.unlocked = self.active && self.enabled
                    self.message.text = "Spellful is locked"
                    call?.resolve(["enabled": self.enabled])
                } else {
                    self.message.text = "Spellful is locked. Try again to continue."
                    call?.reject("Authentication canceled or unsuccessful.", "AUTH_FAILED")
                }
                self.refresh()
            }
        }
    }
}

@MainActor private final class RitualFeedback {
    private var engine: CHHapticEngine?
    private typealias Pulse = (time: TimeInterval, strength: Float, sharpness: Float)

    func play(_ cue: String, intensity: String) {
        guard UIApplication.shared.applicationState == .active else { return }
        let scale: Float = intensity == "light" ? 0.42 : intensity == "strong" ? 1 : 0.72
        let pulses: [Pulse]
        switch cue {
        case "select": pulses = [(0, 0.48, 0.72)]
        case "shuffle": pulses = (0..<5).map { (Double($0) * 0.045, $0.isMultiple(of: 2) ? 0.55 : 0.38, 0.88) }
        case "reveal": pulses = [(0, 0.44, 0.1), (0.12, 1, 0.68)]
        case "runes": pulses = [(0, 0.72, 0.52), (0.065, 0.94, 0.85), (0.17, 0.5, 0.36)]
        case "like": pulses = [(0, 0.88, 0.24), (0.09, 0.52, 0.15)]
        case "save": pulses = [(0, 0.55, 0.62), (0.06, 0.86, 0.36)]
        case "invite": pulses = [(0, 0.64, 0.38), (0.14, 0.76, 0.59)]
        case "complete": pulses = [(0, 0.86, 0.34), (0.11, 0.56, 0.22), (0.24, 0.28, 0.12)]
        case "message": pulses = [(0, 0.68, 0.52)]
        case "refresh": pulses = [(0, 0.54, 0.22), (0.09, 0.66, 0.52)]
        case "breathIn": pulses = [(0, 0.24, 0.1), (0.17, 0.45, 0.12), (0.34, 0.68, 0.14)]
        case "breathOut": pulses = [(0, 0.68, 0.14), (0.17, 0.45, 0.12), (0.34, 0.24, 0.1)]
        case "page": pulses = [(0, 0.42, 0.9), (0.04, 0.25, 0.72)]
        case "light": pulses = [(0, 0.35, 0.18)]
        case "post": pulses = [(0, 0.82, 0.65), (0.07, 0.58, 0.76)]
        default: return
        }

        func fallback() {
            let style: UIImpactFeedbackGenerator.FeedbackStyle = scale > 0.8 ? .heavy : scale < 0.5 ? .light : .medium
            UIImpactFeedbackGenerator(style: style).impactOccurred(intensity: CGFloat(scale))
        }
        guard CHHapticEngine.capabilitiesForHardware().supportsHaptics else { return fallback() }
        do {
            if engine == nil {
                let newEngine = try CHHapticEngine()
                newEngine.playsHapticsOnly = true
                newEngine.isAutoShutdownEnabled = true
                engine = newEngine
            }
            guard let engine else { return fallback() }
            let events = pulses.map { pulse in
                CHHapticEvent(eventType: .hapticTransient, parameters: [
                    CHHapticEventParameter(parameterID: .hapticIntensity, value: pulse.strength * scale),
                    CHHapticEventParameter(parameterID: .hapticSharpness, value: pulse.sharpness)
                ], relativeTime: pulse.time)
            }
            let pattern = try CHHapticPattern(events: events, parameters: [])
            engine.start { [weak self] error in
                DispatchQueue.main.async {
                    guard UIApplication.shared.applicationState == .active else { return }
                    do {
                        if let error { throw error }
                        let player = try engine.makePlayer(with: pattern)
                        try player.start(atTime: CHHapticTimeImmediate)
                    } catch {
                        self?.engine = nil
                        fallback()
                    }
                }
            }
        } catch {
            engine = nil
            fallback()
        }
    }
}
