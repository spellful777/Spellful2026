import UIKit
import Capacitor
import UserNotifications

class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }

        window = UIWindow(windowScene: windowScene)
        window?.rootViewController = SpellfulRootViewController()
        window?.makeKeyAndVisible()
        openSpellfulURL(connectionOptions.urlContexts)
        if let response = connectionOptions.notificationResponse, response.actionIdentifier == UNNotificationDefaultActionIdentifier {
            let request = response.notification.request
            if request.trigger is UNPushNotificationTrigger {
                RitualSurface.open("/community/notifications")
            } else if let route = request.content.userInfo["route"] as? String {
                RitualSurface.open(route)
            }
        }

        SceneDelegateProxy.shared.scene(scene, willConnectTo: session, options: connectionOptions)
    }

    private func openSpellfulURL(_ contexts: Set<UIOpenURLContext>) {
        for context in contexts {
            let url = context.url
            guard url.scheme == "spellful", let route = url.host,
                  ["practice", "moon", "tarot", "grimoire"].contains(route),
                  url.user == nil, url.password == nil, url.port == nil,
                  url.query == nil, url.fragment == nil, url.path.isEmpty || url.path == "/" else { continue }
            RitualSurface.open(route)
            return
        }
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        openSpellfulURL(URLContexts)
        SceneDelegateProxy.shared.scene(scene, openURLContexts: URLContexts)
    }

    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
        SceneDelegateProxy.shared.scene(scene, continue: userActivity)
    }
}

// WKWebView viewport metadata does not move the native view away from the
// status bar. Constrain the bridge itself to the window's safe area.
private final class SpellfulRootViewController: UIViewController {
    private let bridgeController = SpellfulBridgeViewController()

    override var childForStatusBarStyle: UIViewController? { bridgeController }
    override var childForStatusBarHidden: UIViewController? { bridgeController }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = UIColor(red: 14/255, green: 13/255, blue: 26/255, alpha: 1)
        addChild(bridgeController)
        let bridgeView = bridgeController.view!
        bridgeView.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(bridgeView)
        let safeArea = view.safeAreaLayoutGuide
        NSLayoutConstraint.activate([
            bridgeView.topAnchor.constraint(equalTo: safeArea.topAnchor),
            bridgeView.bottomAnchor.constraint(equalTo: safeArea.bottomAnchor),
            bridgeView.leadingAnchor.constraint(equalTo: safeArea.leadingAnchor),
            bridgeView.trailingAnchor.constraint(equalTo: safeArea.trailingAnchor),
        ])
        bridgeController.didMove(toParent: self)
    }
}
