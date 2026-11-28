import Capacitor
import UIKit
import WebKit

// This target has its own bundle identifier and only exists in the comparison project.
@main
final class ComparisonAppDelegate: UIResponder, UIApplicationDelegate {
    var window: UIWindow?

    func application(_ application: UIApplication, didFinishLaunchingWithOptions options: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        let window = UIWindow(frame: UIScreen.main.bounds)
        let navigation = UINavigationController(rootViewController: ComparisonMenu())
        navigation.view.semanticContentAttribute = .forceRightToLeft
        navigation.navigationBar.semanticContentAttribute = .forceRightToLeft
        if let backSwipe = navigation.interactivePopGestureRecognizer as? UIScreenEdgePanGestureRecognizer {
            backSwipe.edges = .right
        }
        navigation.navigationBar.tintColor = UIColor(red: 0.33, green: 0.08, blue: 0.16, alpha: 1)
        window.overrideUserInterfaceStyle = .light
        window.rootViewController = navigation
        window.makeKeyAndVisible()
        self.window = window
        return true
    }
}

private final class ComparisonMenu: UIViewController {
    private var webStore = WKWebsiteDataStore.nonPersistent()

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .systemBackground
        view.semanticContentAttribute = .forceRightToLeft
        let back = UIBarButtonItem(title: "رجوع", style: .plain, target: nil, action: nil)
        back.accessibilityIdentifier = "comparison-back"
        navigationItem.backBarButtonItem = back
        let stack = UIStackView()
        stack.axis = .vertical
        stack.spacing = 12
        stack.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(stack)
        NSLayoutConstraint.activate([
            stack.leadingAnchor.constraint(equalTo: view.safeAreaLayoutGuide.leadingAnchor, constant: 24),
            stack.trailingAnchor.constraint(equalTo: view.safeAreaLayoutGuide.trailingAnchor, constant: -24),
            stack.centerYAnchor.constraint(equalTo: view.safeAreaLayoutGuide.centerYAnchor)
        ])
        let heading = UILabel()
        heading.text = "معاينة المحادثة"
        heading.font = .preferredFont(forTextStyle: .title1)
        heading.adjustsFontForContentSizeCategory = true
        heading.accessibilityTraits = .header
        heading.textAlignment = .right
        stack.addArrangedSubview(heading)
        for (id, title) in [("current", "المحادثة الحالية"), ("native", "محادثة iPhone"), ("reset", "إعادة ضبط المحادثتين")] {
            var config: UIButton.Configuration = id == "reset" ? .plain() : .tinted()
            config.title = title
            config.cornerStyle = .medium
            config.baseForegroundColor = navigationController?.navigationBar.tintColor
            let button = UIButton(configuration: config, primaryAction: UIAction { [weak self] _ in
                guard let self else { return }
                switch id {
                case "current":
                    navigationController?.pushViewController(ComparisonWebChat(store: webStore), animated: true)
                case "native":
                    navigationController?.pushViewController(NativeChatPreviewController(), animated: true)
                default:
                    webStore = .nonPersistent()
                    NativeChatPreviewController.resetPreview()
                    UIAccessibility.post(notification: .announcement, argument: "أُعيد ضبط المحادثتين")
                }
            })
            button.accessibilityIdentifier = "comparison-" + id
            button.heightAnchor.constraint(greaterThanOrEqualToConstant: 48).isActive = true
            stack.addArrangedSubview(button)
        }
    }

    override func viewWillAppear(_ animated: Bool) {
        super.viewWillAppear(animated)
        navigationController?.setNavigationBarHidden(true, animated: animated)
    }
}

// Wudayn's web chat uses a WKWebView without the form accessory above the keyboard.
private final class ComparisonChatWebView: WKWebView {
    override var inputAccessoryView: UIView? { nil }
}

private final class ComparisonBackHandler: NSObject, WKScriptMessageHandler {
    weak var controller: UIViewController?
    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame, message.frameInfo.securityOrigin.protocol == "capacitor",
              message.frameInfo.securityOrigin.host == "localhost", message.body as? String == "back" else { return }
        controller?.navigationController?.popViewController(animated: true)
    }
}

private final class ComparisonWebChat: CAPBridgeViewController {
    private let store: WKWebsiteDataStore
    private let backHandler = ComparisonBackHandler()
    private var pageLoad: NSKeyValueObservation?
    init(store: WKWebsiteDataStore) {
        self.store = store
        super.init(nibName: nil, bundle: nil)
    }
    required init?(coder: NSCoder) { fatalError("Use init(store:)") }

    override func webViewConfiguration(for instanceConfiguration: InstanceConfiguration) -> WKWebViewConfiguration {
        let config = super.webViewConfiguration(for: instanceConfiguration)
        config.websiteDataStore = store
        return config
    }
    override func capacitorDidLoad() {
        backHandler.controller = self
        webView?.configuration.userContentController.add(backHandler, name: "chatComparison")
        pageLoad = webView?.observe(\.isLoading, options: [.new]) { [weak self] view, _ in
            guard !view.isLoading else { return }
            DispatchQueue.main.async { self?.reportInsets() }
        }
    }
    override func webView(with frame: CGRect, configuration: WKWebViewConfiguration) -> WKWebView {
        ComparisonChatWebView(frame: frame, configuration: configuration)
    }
    override func viewWillAppear(_ animated: Bool) {
        super.viewWillAppear(animated)
        navigationController?.setNavigationBarHidden(true, animated: animated)
    }
    override func viewSafeAreaInsetsDidChange() {
        super.viewSafeAreaInsetsDidChange()
        reportInsets()
    }
    private func reportInsets() {
        guard let webView else { return }
        let top = Int(ceil(view.safeAreaInsets.top)), bottom = Int(ceil(view.safeAreaInsets.bottom))
        webView.evaluateJavaScript("document.documentElement.style.setProperty('--nf-native-safe-top','\(top)px');document.documentElement.style.setProperty('--nf-native-safe-bottom','\(bottom)px')")
    }
}
