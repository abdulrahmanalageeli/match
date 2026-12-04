import Capacitor
import QuartzCore
import UIKit

// iOS has no public screenshot-prevention flag for arbitrary images. The secure
// text canvas excludes its contents from system capture on supported iOS builds.
// This is an undocumented UIKit layout detail: fail closed if it changes, and
// verify screenshots on devices for every supported OS before releasing.
final class PhotoSecureField: UITextField {
    weak var interactiveContent: UIView?
    override var canBecomeFirstResponder: Bool { false }
    override func hitTest(_ point: CGPoint, with event: UIEvent?) -> UIView? {
        if let interactiveContent, bounds.contains(point) {
            return interactiveContent.hitTest(convert(point, to: interactiveContent), with: event)
        }
        return super.hitTest(point, with: event)
    }
    override func textRect(forBounds bounds: CGRect) -> CGRect { bounds }
    override func editingRect(forBounds bounds: CGRect) -> CGRect { bounds }
    override func layoutSubviews() {
        super.layoutSubviews()
        // A text field normally sizes its canvas for one line of text.
        secureCanvas?.frame = bounds
    }
    private var secureCanvas: UIView? {
        subviews.first { String(describing: type(of: $0)).contains("CanvasView") }
    }
    func canvas() -> UIView? {
        layoutIfNeeded()
        return secureCanvas
    }
}

@objc(PrivatePhotoPlugin)
final class PrivatePhotoPlugin: CAPPlugin, CAPBridgedPlugin {
    let identifier = "PrivatePhotoPlugin"
    let jsName = "PrivatePhoto"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "available", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "show", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "close", returnType: CAPPluginReturnPromise)
    ]
    private var photo: PrivatePhotoController?

    @MainActor
    private func unavailableReason(_ presenter: UIViewController?) -> String? {
        guard NisfaynPrivacy.shared.mayOpen, let presenter,
              let window = presenter.viewIfLoaded?.window, window.isKeyWindow,
              window.windowScene?.activationState == .foregroundActive,
              !window.screen.isCaptured else { return "inactive" }
        guard photo == nil, presenter.presentedViewController == nil,
              presenter.transitionCoordinator == nil else { return "busy" }
        return nil
    }

    @objc func available(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            if let reason = self.unavailableReason(self.bridge?.viewController) {
                call.resolve(["available": false, "reason": reason])
                return
            }
            let probe = PhotoSecureField(frame: CGRect(x: 0, y: 0, width: 100, height: 100))
            probe.isSecureTextEntry = true
            probe.text = " "
            probe.setNeedsLayout()
            guard let canvas = probe.canvas(), !canvas.bounds.isEmpty else {
                call.resolve(["available": false, "reason": "unsupported"])
                return
            }
            call.resolve(["available": true])
        }
    }

    @objc func show(_ call: CAPPluginCall) {
        DispatchQueue.main.async { [self] in
            guard let parent = self.bridge?.viewController, self.unavailableReason(parent) == nil else {
                call.reject("تعذّر عرض الصورة بأمان الآن.")
                return
            }
            guard let encoded = call.getString("data"), encoded.count <= 12 * 1024 * 1024,
                  let data = Data(base64Encoded: encoded), data.count <= 8 * 1024 * 1024,
                  let image = UIImage(data: data) else {
                call.reject("تعذّر قراءة الصورة.")
                return
            }
            let controller = PrivatePhotoController(image: image)
            controller.loadViewIfNeeded()
            guard controller.protected else { call.reject("عرض الصور المحمية غير متاح على هذا الإصدار."); return }
            controller.finished = { [weak self] displayed in self?.photo = nil; call.resolve(["displayed": displayed]) }
            self.photo = controller
            parent.present(controller, animated: false)
            // UIKit may decline a presentation without invoking its completion.
            DispatchQueue.main.async { [weak controller] in
                if let controller, controller.presentingViewController == nil { controller.finish() }
            }
        }
    }
    @objc func close(_ call: CAPPluginCall) {
        DispatchQueue.main.async { self.photo?.finish(); call.resolve() }
    }
}

private final class PrivatePhotoController: UIViewController {
    private var image: UIImage?
    private let picture = UIImageView()
    private let field = PhotoSecureField()
    private var observers: [NSObjectProtocol] = []
    private var ended = false
    private(set) var protected = false
    private var displayed = false
    private var displayLink: CADisplayLink?
    private var passedFirstDisplayTick = false
    var finished: ((Bool) -> Void)?
    init(image: UIImage) {
        self.image = image
        super.init(nibName: nil, bundle: nil)
        // Keep the chat's WKWebView attached to avoid triggering its
        // visibility-based cleanup during presentation.
        modalPresentationStyle = .overFullScreen
        isModalInPresentation = true
    }
    required init?(coder: NSCoder) { fatalError("init(coder:) has not been implemented") }
    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .black
        view.accessibilityViewIsModal = true
        let note = WudaynPrivacyNote(frame: view.bounds)
        note.setArtwork(for: .profile)
        note.accessibilityViewIsModal = false
        note.accessibilityElementsHidden = true
        note.isUserInteractionEnabled = false
        view.addSubview(note)
        field.frame = view.bounds
        field.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        field.isSecureTextEntry = true; field.text = " "
        field.backgroundColor = .clear; field.textColor = .clear; field.tintColor = .clear
        field.isUserInteractionEnabled = false; field.isAccessibilityElement = false
        view.addSubview(field)
        guard let canvas = field.canvas() else { image = nil; return }
        picture.frame = canvas.bounds; picture.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        picture.backgroundColor = .black
        picture.contentMode = .scaleAspectFit; picture.image = image; image = nil
        picture.accessibilityLabel = "صورة لمرة واحدة"; picture.isAccessibilityElement = true
        canvas.addSubview(picture); protected = true
        let close = UIButton(type: .system)
        close.setTitle("إغلاق الصورة", for: .normal); close.tintColor = .white
        close.backgroundColor = .black
        close.layer.cornerRadius = 12
        close.titleLabel?.font = .preferredFont(forTextStyle: .body)
        close.titleLabel?.adjustsFontForContentSizeCategory = true
        close.titleLabel?.numberOfLines = 0
        close.translatesAutoresizingMaskIntoConstraints = false
        close.addTarget(self, action: #selector(finish), for: .touchUpInside)
        view.addSubview(close)
        // The footer remains visible even on iOS versions that replace protected
        // layers with black instead of compositing the art underneath.
        let footer = UILabel()
        footer.text = "وُدَين  ·  صورة خاصة"
        footer.font = .preferredFont(forTextStyle: .footnote)
        footer.adjustsFontForContentSizeCategory = true
        footer.textColor = .white
        footer.textAlignment = .center
        footer.backgroundColor = UIColor(red: 0.267, green: 0.075, blue: 0.153, alpha: 1)
        footer.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(footer)
        field.translatesAutoresizingMaskIntoConstraints = false
        NSLayoutConstraint.activate([
            footer.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            footer.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            footer.bottomAnchor.constraint(equalTo: view.safeAreaLayoutGuide.bottomAnchor),
            footer.heightAnchor.constraint(greaterThanOrEqualToConstant: 32),
            field.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            field.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            field.topAnchor.constraint(equalTo: view.topAnchor),
            field.bottomAnchor.constraint(equalTo: footer.topAnchor),
            close.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor, constant: 8),
            close.trailingAnchor.constraint(equalTo: view.safeAreaLayoutGuide.trailingAnchor, constant: -16),
            close.leadingAnchor.constraint(greaterThanOrEqualTo: view.safeAreaLayoutGuide.leadingAnchor, constant: 16),
            close.heightAnchor.constraint(greaterThanOrEqualToConstant: 44),
            close.widthAnchor.constraint(greaterThanOrEqualToConstant: 120)
        ])
        for event in [UIApplication.willResignActiveNotification, UIScene.willDeactivateNotification,
                      UIScreen.capturedDidChangeNotification, UIApplication.userDidTakeScreenshotNotification] {
            observers.append(NotificationCenter.default.addObserver(forName: event, object: nil, queue: .main) { [weak self] notification in
                guard let self else { return }
                if let scene = notification.object as? UIScene, scene !== self.viewIfLoaded?.window?.windowScene { return }
                self.finish()
            })
        }
    }
    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        guard !ended, !displayed, displayLink == nil else { return }
        view.layoutIfNeeded()
        guard canDisplayPicture else { finish(); return }
        let link = CADisplayLink(target: self, selector: #selector(onDisplayTick(_:)))
        displayLink = link
        link.add(to: .main, forMode: .common)
    }

    private var canDisplayPicture: Bool {
        guard protected, NisfaynPrivacy.shared.mayOpen,
              let window = view.window, window.isKeyWindow,
              window.windowScene?.activationState == .foregroundActive, !window.screen.isCaptured,
              let canvas = field.canvas(), canvas.window === window, !canvas.isHidden, canvas.alpha > 0,
              picture.superview === canvas, picture.image != nil, !picture.isHidden,
              !picture.bounds.isEmpty else { return false }
        return picture.convert(picture.bounds, to: view).intersects(view.bounds)
    }

    @objc private func onDisplayTick(_ link: CADisplayLink) {
        guard canDisplayPicture else { finish(); return }
        // A refresh callback precedes drawing. Wait for the next callback
        // so a close during presentation cannot confirm a view.
        guard passedFirstDisplayTick else { passedFirstDisplayTick = true; return }
        displayed = true
        link.invalidate()
        displayLink = nil
    }

    @objc func finish() {
        guard !ended else { return }; ended = true
        clearPicture()
        if presentingViewController != nil { dismiss(animated: false) { self.complete() } }
        else { complete() }
    }

    override func viewWillDisappear(_ animated: Bool) {
        super.viewWillDisappear(animated)
        if isBeingDismissed || presentingViewController?.isBeingDismissed == true { clearPicture() }
    }

    override func viewDidDisappear(_ animated: Bool) {
        super.viewDidDisappear(animated)
        guard !ended, picture.image == nil || presentingViewController == nil else { return }
        ended = true
        clearPicture()
        complete()
    }

    private func clearPicture() {
        displayLink?.invalidate()
        displayLink = nil
        // Clear synchronously before dismissal, background snapshots or recording.
        picture.image = nil; image = nil; picture.isHidden = true
    }

    private func complete() {
        let completion = finished
        finished = nil
        completion?(displayed)
    }
    deinit { observers.forEach { NotificationCenter.default.removeObserver($0) } }
}
