import Capacitor
import UIKit

/// The game's screen. The page stays clear of the notch, the home bar and the rounded corners; the edges show the game's own dark
/// colour, as on Android.
class RiftViewController: UIViewController {

    private let game = GameViewController()

    override var preferredStatusBarStyle: UIStatusBarStyle { return .lightContent }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = UIColor(red: 14 / 255, green: 19 / 255, blue: 35 / 255, alpha: 1)

        addChild(game)
        guard let page = game.view else { return }
        page.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(page)
        let safe = view.safeAreaLayoutGuide
        NSLayoutConstraint.activate([
            page.topAnchor.constraint(equalTo: safe.topAnchor),
            page.bottomAnchor.constraint(equalTo: safe.bottomAnchor),
            page.leadingAnchor.constraint(equalTo: safe.leadingAnchor),
            page.trailingAnchor.constraint(equalTo: safe.trailingAnchor)
        ])
        game.didMove(toParent: self)

        // An iPhone has no Back button: a swipe from the left edge does what Back does on Android.
        let swipe = UIScreenEdgePanGestureRecognizer(target: self, action: #selector(goBack(_:)))
        swipe.edges = .left
        view.addGestureRecognizer(swipe)
    }

    @objc private func goBack(_ swipe: UIScreenEdgePanGestureRecognizer) {
        if swipe.state == .recognized {
            game.webView?.evaluateJavaScript("!!(window.riftBack&&riftBack())", completionHandler: nil)
        }
    }
}

/// Capacitor's page, with the game's own plugin added.
class GameViewController: CAPBridgeViewController {

    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(NearbyPlugin())
    }
}
