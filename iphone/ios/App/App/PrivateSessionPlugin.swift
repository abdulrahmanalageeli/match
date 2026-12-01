import Capacitor
import Foundation
import Security
import UIKit
import WebKit
import LocalAuthentication

@objc(PrivateSessionPlugin)
final class PrivateSessionPlugin: CAPPlugin, CAPBridgedPlugin {
    let identifier = "PrivateSessionPlugin"
    let jsName = "PrivateSession"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "read", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "save", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "clear", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "appearance", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setAppearance", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "privacyStatus", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "privacyConfigure", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setCaptureScope", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setScreenshotContext", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "showScreenshotGlow", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "discoveryPortrait", returnType: CAPPluginReturnPromise)
    ]

    private var screenshotContext: UUID?
    private weak var activeGlow: UIImageView?
    private lazy var glowImage = UIImage(named: "ScreenshotGlow")?.resizableImage(
        withCapInsets: UIEdgeInsets(top: 60, left: 60, bottom: 60, right: 60), resizingMode: .stretch)

    override func load() {
        NotificationCenter.default.addObserver(self, selector: #selector(didTakeScreenshot),
                                               name: UIApplication.userDidTakeScreenshotNotification, object: nil)
    }

    @objc func setScreenshotContext(_ call: CAPPluginCall) {
        guard let raw = call.getString("context"), let token = UUID(uuidString: raw) else {
            call.reject("Invalid chat context")
            return
        }
        DispatchQueue.main.async {
            if call.getBool("active") == true {
                self.screenshotContext = token
            } else if self.screenshotContext == token {
                self.screenshotContext = nil
            }
            call.resolve()
        }
    }

    @objc private func didTakeScreenshot() {
        guard NisfaynPrivacy.shared.mayOpen, let controller = bridge?.viewController,
              let window = controller.viewIfLoaded?.window, window.isKeyWindow,
              window.windowScene?.activationState == .foregroundActive
        else { return }
        bridge?.webView?.evaluateJavaScript("document.documentElement.dataset.nfMotion === 'reduced'") { [weak self] value, _ in
            self?.pulseEdge(reducedMotion: value as? Bool ?? true)
        }
        guard let context = screenshotContext, NisfaynPrivacy.shared.mayReportChatScreenshot,
              controller.presentedViewController == nil else { return }
        notifyListeners("chatScreenshot", data: ["context": context.uuidString.lowercased(),
                                                  "eventId": UUID().uuidString.lowercased()])
    }

    @objc func showScreenshotGlow(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.pulseEdge(reducedMotion: call.getBool("reducedMotion") ?? false)
            call.resolve()
        }
    }

    private func pulseEdge(reducedMotion: Bool) {
        guard activeGlow == nil, NisfaynPrivacy.shared.mayOpen,
              let window = bridge?.viewController?.viewIfLoaded?.window, window.isKeyWindow,
              window.windowScene?.activationState == .foregroundActive, let image = glowImage else { return }
        let glow = UIImageView(image: image)
        glow.frame = window.bounds
        glow.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        glow.isUserInteractionEnabled = false
        glow.accessibilityElementsHidden = true
        glow.alpha = 0
        window.addSubview(glow)
        activeGlow = glow
        let quiet = reducedMotion || UIAccessibility.isReduceMotionEnabled
        UIView.animateKeyframes(withDuration: quiet ? 0.5 : 0.85, delay: 0, options: [.calculationModeCubic], animations: {
            UIView.addKeyframe(withRelativeStartTime: 0, relativeDuration: 0.22) { glow.alpha = quiet ? 0.32 : 0.95 }
            UIView.addKeyframe(withRelativeStartTime: 0.28, relativeDuration: 0.72) { glow.alpha = 0 }
        }, completion: { _ in glow.removeFromSuperview() })
    }

    @objc func appearance(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            call.resolve(["icon":UIApplication.shared.alternateIconName ?? "default", "supported":UIApplication.shared.supportsAlternateIcons, "callerName":UserDefaults.standard.bool(forKey:"nisfayn.calls.showName")])
        }
    }
    @objc func setAppearance(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard NisfaynPrivacy.shared.mayOpen else { call.reject("افتح قفل وُدَين أولًا.");return }
            if let show = call.getBool("callerName") { UserDefaults.standard.set(show,forKey:"nisfayn.calls.showName") }
            guard let icon = call.getString("icon") else { self.appearance(call);return }
            guard ["default","Quiet","Horizon"].contains(icon),UIApplication.shared.supportsAlternateIcons else { call.reject("هذه الأيقونة غير متاحة.");return }
            UIApplication.shared.setAlternateIconName(icon == "default" ? nil : icon) { error in
                DispatchQueue.main.async { if error != nil { call.reject("تعذّر تغيير الأيقونة. حاول مجددًا.") } else { self.appearance(call) } }
            }
        }
    }

    @objc func privacyStatus(_ call: CAPPluginCall) {
        DispatchQueue.main.async { call.resolve(NisfaynPrivacy.shared.status) }
    }

    @objc func setCaptureScope(_ call: CAPPluginCall) {
        guard let value = call.getString("scope"), let scope = CaptureScope(rawValue: value) else {
            call.reject("نطاق الخصوصية غير صالح.")
            return
        }
        DispatchQueue.main.async {
            (self.bridge?.viewController as? MarriageBridgeController)?.setProtectedContent(scope: scope, portraitOnly: call.getBool("portraitOnly") == true)
            NisfaynPrivacy.shared.setCaptureScope(scope)
            call.resolve()
        }
    }

    @objc func discoveryPortrait(_ call: CAPPluginCall) {
        guard let id = call.getString("id"), id.count <= 80 else { call.reject("Invalid portrait"); return }
        DispatchQueue.main.async {
            guard let host = self.bridge?.viewController as? MarriageBridgeController else {
                call.resolve(["placed": false]); return
            }
            guard let box = call.getArray("box", Double.self), box.count == 4,
                  box.allSatisfy({ $0.isFinite }), box[2] > 0, box[3] > 0,
                  box[2] <= 2000, box[3] <= 2000 else {
                host.removePortrait(id); call.resolve(["placed": false]); return
            }
            guard host.protectedPortraitsEnabled, NisfaynPrivacy.shared.mayOpen else {
                host.removePortrait(id); call.resolve(["placed": false]); return
            }
            let cutouts = (call.getArray("cutouts") ?? []).compactMap { entry -> CGRect? in
                guard let rect = entry as? [Double], rect.count == 4 else { return nil }
                return CGRect(x: rect[0], y: rect[1], width: rect[2], height: rect[3])
            }
            let frame = CGRect(x: box[0], y: box[1], width: box[2], height: box[3])
            let origin = call.getArray("scrollOrigin", Double.self)
            let measuredOffset: CGPoint?
            if let origin, origin.count == 2, origin.allSatisfy({ $0.isFinite }) {
                measuredOffset = CGPoint(x: origin[0], y: origin[1])
            } else {
                measuredOffset = nil
            }
            let footerHeight = call.getDouble("footerHeight") ?? 0
            host.updatePortrait(id, frame: frame, measuredOffset: measuredOffset, radius: CGFloat(call.getDouble("radius") ?? 0),
                                encoded: call.getString("image"), cutouts: cutouts,
                                footerHeight: footerHeight.isFinite ? CGFloat(max(0, footerHeight)) : 0) { placed in
                call.resolve(["placed": placed])
            }
        }
    }

    @objc func privacyConfigure(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard let enabled = call.getBool("enabled"), let delay = call.getInt("delay"), [0, 60, 300].contains(delay) else {
                call.reject("اختر إعدادًا صالحًا."); return
            }
            NisfaynPrivacy.shared.configure(enabled: enabled, delay: delay) { success in
                if success { call.resolve(NisfaynPrivacy.shared.status) }
                else { call.reject("لم يتم التحقق. بقي إعداد الخصوصية كما هو.") }
            }
        }
    }

    private func entry(for call: CAPPluginCall) -> [String: Any] {
        [kSecClass as String: kSecClassGenericPassword,
         kSecAttrService as String: "com.blindmatch.marriage.session",
         kSecAttrAccount as String: call.getString("key") ?? "account"]
    }

    @objc func read(_ call: CAPPluginCall) {
        var query = entry(for: call)
        query[kSecReturnData as String] = true
        query[kSecMatchLimit as String] = kSecMatchLimitOne
        var result: CFTypeRef?
        let status = SecItemCopyMatching(query as CFDictionary, &result)
        if status == errSecItemNotFound {
            call.resolve(["token": NSNull()])
        } else if status == errSecSuccess, let data = result as? Data,
                  let token = String(data: data, encoding: .utf8) {
            call.resolve(["token": token])
        } else {
            call.reject("تعذّرت قراءة جلسة الدخول من جهازك.", "SESSION_READ")
        }
    }

    @objc func save(_ call: CAPPluginCall) {
        guard let token = call.getString("token"), !token.isEmpty else {
            call.reject("جلسة الدخول غير صالحة.", "SESSION_INVALID")
            return
        }
        let values: [String: Any] = [
            kSecValueData as String: Data(token.utf8),
            kSecAttrAccessible as String: kSecAttrAccessibleWhenUnlockedThisDeviceOnly
        ]
        let entry = entry(for: call)
        let record = entry.merging(values) { _, value in value }
        var status = SecItemAdd(record as CFDictionary, nil)
        if status == errSecDuplicateItem {
            status = SecItemUpdate(entry as CFDictionary, values as CFDictionary)
        }
        if status == errSecSuccess {
            call.resolve()
        } else {
            call.reject("تعذّر حفظ جلسة الدخول على جهازك.", "SESSION_SAVE")
        }
    }

    @objc func clear(_ call: CAPPluginCall) {
        let status = SecItemDelete(entry(for: call) as CFDictionary)
        if status == errSecSuccess || status == errSecItemNotFound {
            call.resolve()
        } else {
            call.reject("تعذّر حذف جلسة الدخول من جهازك.", "SESSION_CLEAR")
        }
    }
}

enum CaptureScope: String {
    case publicScreen = "public"
    case discovery, profile, chat

}

// A solid, member-independent background also serves as the underlay behind
// the existing protected one-time photo renderer. It is drawn as the back of
// an invitation card: a wine field, a mashrabiya screen set inside a double
// rose-gold frame, the gold emblem at the centre and a "no capture" camera.
final class WudaynPrivacyNote: UIView {
    private let ivory = UIColor(red: 1, green: 0.97, blue: 0.94, alpha: 1)
    private static let fieldTop = UIColor(red: 0.361, green: 0.106, blue: 0.200, alpha: 1)
    private static let fieldBottom = UIColor(red: 0.290, green: 0.071, blue: 0.161, alpha: 1)
    private static let gold = UIColor(red: 0.886, green: 0.769, blue: 0.588, alpha: 1)
    // The lockup artwork is 208 x 268 pt; the emblem's centre sits 104 pt from its top.
    private static let lockupSize = CGSize(width: 208, height: 268)
    private static let markCentre: CGFloat = 104
    let heading = UILabel()
    let detail = UILabel()
    let button = UIButton(type: .system)
    private let camera = UIImageView()
    private let lockup = UIImageView()
    private let topStack = UIStackView()

    func setArtwork(for scope: CaptureScope, isScreenshotBacking: Bool = false) {
        let profileNote = isScreenshotBacking && scope == .profile
        let showsText = profileNote || scope == .publicScreen
        camera.isHidden = scope == .publicScreen
        heading.isHidden = !showsText
        detail.isHidden = !showsText
        if profileNote {
            heading.text = "خصوصيتنا أمانة"
            detail.text = "استأذن قبل مشاركة ما تراه هنا."
        }
    }

    override init(frame: CGRect) {
        super.init(frame: frame)
        autoresizingMask = [.flexibleWidth, .flexibleHeight]
        backgroundColor = Self.fieldBottom
        isOpaque = true
        contentMode = .redraw
        accessibilityViewIsModal = true
        semanticContentAttribute = .forceRightToLeft
        maximumContentSizeCategory = .accessibilityMedium

        heading.font = UIFontMetrics(forTextStyle: .title3).scaledFont(for: .systemFont(ofSize: 20, weight: .bold))
        detail.font = UIFontMetrics(forTextStyle: .subheadline).scaledFont(for: .systemFont(ofSize: 15))
        for label in [heading, detail] {
            label.textAlignment = .center
            label.numberOfLines = 0
            label.adjustsFontForContentSizeCategory = true
            label.layer.shadowColor = UIColor(red: 0.08, green: 0.01, blue: 0.04, alpha: 1).cgColor
            label.layer.shadowOpacity = 0.55
            label.layer.shadowRadius = 5
            label.layer.shadowOffset = CGSize(width: 0, height: 2)
        }
        heading.textColor = ivory
        detail.textColor = UIColor(red: 0.92, green: 0.84, blue: 0.87, alpha: 1)
        heading.accessibilityTraits.insert(.header)

        camera.image = Self.brandImage("wudayn-privacy-camera")
        camera.contentMode = .scaleAspectFit
        camera.isAccessibilityElement = true
        camera.accessibilityLabel = "ممنوع تصوير الشاشة"
        lockup.image = Self.brandImage("wudayn-privacy-lockup")
        lockup.contentMode = .scaleAspectFit
        lockup.isAccessibilityElement = true
        lockup.accessibilityLabel = "وُدَين"

        var configuration = UIButton.Configuration.tinted()
        configuration.baseForegroundColor = ivory
        configuration.baseBackgroundColor = ivory
        configuration.cornerStyle = .capsule
        button.configuration = configuration
        button.isHidden = true
        let touchHeight = button.heightAnchor.constraint(greaterThanOrEqualToConstant: 44)
        touchHeight.priority = .defaultHigh
        touchHeight.isActive = true

        for view in [camera, heading, detail] as [UIView] { topStack.addArrangedSubview(view) }
        topStack.axis = .vertical
        topStack.spacing = 6
        topStack.alignment = .center
        topStack.setCustomSpacing(8, after: camera)
        for view in [topStack, lockup, button] as [UIView] {
            view.translatesAutoresizingMaskIntoConstraints = false
            addSubview(view)
        }
        // The emblem sits at the exact centre; large text pushes it down rather than overlapping.
        let centred = lockup.centerYAnchor.constraint(equalTo: centerYAnchor, constant: Self.lockupSize.height / 2 - Self.markCentre)
        centred.priority = .defaultHigh
        NSLayoutConstraint.activate([
            camera.widthAnchor.constraint(equalToConstant: 52),
            camera.heightAnchor.constraint(equalToConstant: 52),
            lockup.widthAnchor.constraint(equalToConstant: Self.lockupSize.width),
            lockup.heightAnchor.constraint(equalToConstant: Self.lockupSize.height),
            lockup.centerXAnchor.constraint(equalTo: centerXAnchor),
            centred,
            topStack.topAnchor.constraint(equalTo: safeAreaLayoutGuide.topAnchor, constant: 28),
            topStack.leadingAnchor.constraint(equalTo: leadingAnchor, constant: 40),
            topStack.trailingAnchor.constraint(equalTo: trailingAnchor, constant: -40),
            topStack.bottomAnchor.constraint(lessThanOrEqualTo: lockup.topAnchor, constant: 8),
            button.topAnchor.constraint(equalTo: lockup.bottomAnchor, constant: -8),
            button.centerXAnchor.constraint(equalTo: centerXAnchor),
            button.leadingAnchor.constraint(greaterThanOrEqualTo: leadingAnchor, constant: 40)
        ])
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) has not been implemented") }

    private static func brandImage(_ name: String) -> UIImage? {
        guard let url = Bundle.main.url(forResource: name, withExtension: "png", subdirectory: "public/brand") else { return nil }
        return UIImage(contentsOfFile: url.path)
    }

    override func draw(_ rect: CGRect) {
        guard let context = UIGraphicsGetCurrentContext() else { return }
        let space = CGColorSpaceCreateDeviceRGB()
        if let wash = CGGradient(colorsSpace: space, colors: [Self.fieldTop.cgColor, Self.fieldBottom.cgColor] as CFArray, locations: [0, 1]) {
            context.drawLinearGradient(wash, start: CGPoint(x: bounds.midX, y: bounds.minY), end: CGPoint(x: bounds.midX, y: bounds.maxY), options: [])
        }
        let glow = UIColor(red: 0.478, green: 0.180, blue: 0.290, alpha: 0.55)
        if let light = CGGradient(colorsSpace: space, colors: [glow.cgColor, glow.withAlphaComponent(0).cgColor] as CFArray, locations: [0, 1]) {
            let top = CGPoint(x: bounds.midX, y: bounds.minY)
            context.drawRadialGradient(light, startCenter: top, startRadius: 0, endCenter: top, endRadius: bounds.width * 0.9, options: [])
        }

        let card = bounds.insetBy(dx: 16, dy: 16)
        guard card.width > 80, card.height > 80 else { return }
        let radius: CGFloat = 34
        let outline = UIBezierPath(roundedRect: card, cornerRadius: radius)
        context.saveGState()
        outline.addClip()
        drawLattice(in: card)
        context.restoreGState()

        Self.gold.withAlphaComponent(0.78).setStroke()
        outline.lineWidth = 1
        outline.stroke()
        let inner = UIBezierPath(roundedRect: card.insetBy(dx: 5, dy: 5), cornerRadius: radius - 5)
        Self.gold.withAlphaComponent(0.3).setStroke()
        inner.lineWidth = 1
        inner.stroke()
        // A small gold diamond breaks the frame at the top and bottom, as on engraved stationery.
        for (y, field) in [(card.minY, Self.fieldTop), (card.maxY, Self.fieldBottom)] {
            let centre = CGPoint(x: card.midX, y: y)
            field.setFill()
            Self.diamond(centre, 10.6).fill()
            UIColor(red: 0.914, green: 0.812, blue: 0.647, alpha: 1).setFill()
            Self.diamond(centre, 4.95).fill()
        }
    }

    private static func diamond(_ centre: CGPoint, _ reach: CGFloat) -> UIBezierPath {
        let path = UIBezierPath()
        path.move(to: CGPoint(x: centre.x, y: centre.y - reach))
        path.addLine(to: CGPoint(x: centre.x + reach, y: centre.y))
        path.addLine(to: CGPoint(x: centre.x, y: centre.y + reach))
        path.addLine(to: CGPoint(x: centre.x - reach, y: centre.y))
        path.close()
        return path
    }

    // Beads and turned bars on a diagonal grid, strongest along the frame and
    // clearing toward the centre so the emblem and text sit on plain wine.
    private func drawLattice(in card: CGRect) {
        let tile: CGFloat = 26
        let bead = tile * 0.12
        let half = tile / 2
        let radiusX = card.width * 0.78
        let radiusY = card.height * 0.62
        let centre = CGPoint(x: card.midX, y: card.midY)
        let reach = Int(hypot(card.width, card.height) / 2 / tile) + 2
        let turn = CGFloat(cos(Double.pi / 4))
        let reachable = card.insetBy(dx: -tile, dy: -tile)
        let bands = (0..<6).map { _ in UIBezierPath() }
        for i in -reach...reach {
            for j in -reach...reach {
                let u = CGFloat(i) * tile
                let v = CGFloat(j) * tile
                let point = CGPoint(x: centre.x + (u - v) * turn, y: centre.y + (u + v) * turn)
                guard reachable.contains(point) else { continue }
                let distance = hypot((point.x - centre.x) / radiusX, (point.y - centre.y) / radiusY)
                let strength = min(max((distance - 0.45) / 0.55, 0), 1)
                guard strength > 0.02 else { continue }
                let path = bands[min(5, Int(strength * 6))]
                path.move(to: CGPoint(x: point.x + bead, y: point.y))
                path.addArc(withCenter: point, radius: bead, startAngle: 0, endAngle: 2 * CGFloat.pi, clockwise: true)
                for step in 0..<4 {
                    let angle = CGFloat.pi / 4 + CGFloat(step) * CGFloat.pi / 2
                    let dx = cos(angle)
                    let dy = sin(angle)
                    path.move(to: CGPoint(x: point.x + dx * bead, y: point.y + dy * bead))
                    path.addLine(to: CGPoint(x: point.x + dx * half, y: point.y + dy * half))
                }
            }
        }
        let line = UIColor(red: 0.863, green: 0.733, blue: 0.557, alpha: 1)
        for (index, path) in bands.enumerated() {
            line.withAlphaComponent(0.32 * (CGFloat(index) + 0.5) / 6).setStroke()
            path.lineWidth = 0.6
            path.stroke()
        }
    }
}

final class NisfaynPrivacy: NSObject {
    static let shared = NisfaynPrivacy()
    private weak var window: UIWindow?
    private var cover: WudaynPrivacyNote?
    private enum Reason: Equatable {
        case inactive, locked, recording(CaptureScope)
    }
    private var visibleReason: Reason?
    private var inactive = true
    // Start covered during capture until the web app declares its first scope.
    // The separate SwiftUI target uses this conservative default across its sheets.
    private var scope: CaptureScope = .profile
    private var context: LAContext?
    private var unlocked = false
    private var backgroundAt: Date?
    private var attempt = UUID()
    private var autoUnlock = true
    private var enabled: Bool { UserDefaults.standard.bool(forKey: "nisfayn.privacy.lock") }
    private var delay: Int { UserDefaults.standard.integer(forKey: "nisfayn.privacy.delay") }
    var mayOpen: Bool { UIApplication.shared.applicationState == .active && visibleReason == nil && (!enabled || unlocked) }
    var mayReportChatScreenshot: Bool { scope == .chat && mayOpen }
    var status: [String: Any] {
        let ctx = LAContext()
        var biometry = "none"
        if ctx.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: nil) {
            switch ctx.biometryType {
            case .faceID: biometry = "Face ID"
            case .touchID: biometry = "Touch ID"
            default: break
            }
        }
        return ["enabled": enabled, "delay": delay, "biometry": biometry,
                "available": ctx.canEvaluatePolicy(.deviceOwnerAuthentication, error: nil)]
    }
    @MainActor
    func attach(_ window: UIWindow) {
        guard self.window !== window else { return }
        NotificationCenter.default.removeObserver(self)
        cover?.removeFromSuperview()
        cover = nil
        visibleReason = nil
        self.window = window
        if #available(iOS 17.0, *) {
            window.registerForTraitChanges([UITraitSceneCaptureState.self]) { [weak self] (source: UIWindow, _: UITraitCollection) in
                guard let self, self.window === source else { return }
                self.refreshCover()
            }
        }
        NotificationCenter.default.addObserver(self, selector: #selector(refreshCover), name: UIScreen.capturedDidChangeNotification, object: window.screen)
        // An inactive foreground scene is normal during a cold launch. The
        // switcher shield belongs to actual interruptions and background entry.
        inactive = window.windowScene?.activationState == .background
        refreshCover()
    }

    func setCaptureScope(_ next: CaptureScope) {
        scope = next
        refreshCover()
    }

    private var recording: Bool {
        guard let window else { return false }
        if #available(iOS 17.0, *), window.traitCollection.sceneCaptureState == .active { return true }
        return window.screen.isCaptured
    }

    @objc private func coverAction() {
        if visibleReason == .locked { unlock() }
    }

    @objc private func refreshCover() {
        guard let window else { return }
        #if canImport(Capacitor)
        defer {
            // A UIKit cover is invisible to WebKit's document.hidden flag.
            let event = cover == nil ? "wudayn:privacy-visible" : "wudayn:privacy-covered"
            (window.rootViewController as? MarriageBridgeController)?.bridge?.triggerWindowJSEvent(eventName: event)
        }
        #endif
        let reason: Reason
        if inactive { reason = .inactive }
        else if enabled && !unlocked { reason = .locked }
        else if scope != .publicScreen && recording { reason = .recording(scope) }
        else {
            guard cover != nil else { return }
            cover?.removeFromSuperview()
            cover = nil
            visibleReason = nil
            UIAccessibility.post(notification: .screenChanged, argument: nil)
            NotificationCenter.default.post(name: NisfaynPushCenter.openEvent, object: nil)
            return
        }

        if let cover, reason == visibleReason {
            window.bringSubviewToFront(cover)
            return
        }
        let note = cover ?? WudaynPrivacyNote(frame: window.bounds)
        if cover == nil {
            window.endEditing(true)
            note.button.addTarget(self, action: #selector(coverAction), for: .touchUpInside)
            window.addSubview(note)
            cover = note
        }
        visibleReason = reason
        note.button.isHidden = true
        switch reason {
        case .inactive, .locked:
            note.setArtwork(for: .publicScreen)
            note.heading.text = "مساحتك الخاصة"
            note.detail.text = nil
            note.button.configuration?.title = "فتح وُدَين"
            note.button.isHidden = reason != .locked
        case .recording(let scope):
            note.setArtwork(for: scope)
        }
        window.bringSubviewToFront(note)
        if !inactive { UIAccessibility.post(notification: .screenChanged, argument: note.heading) }
    }

    func shield() {
        inactive = true
        refreshCover()
    }
    func background() {
        backgroundAt = Date(); autoUnlock = true; attempt = UUID(); context?.invalidate(); context = nil; shield()
    }
    func active() {
        inactive = false
        if let backgroundAt, Date().timeIntervalSince(backgroundAt) >= Double(delay) { unlocked = false }
        backgroundAt = nil
        refreshCover()
        if enabled && !unlocked && autoUnlock && context == nil {
            autoUnlock = false
            unlock()
        }
    }
    @objc private func unlock() {
        guard UIApplication.shared.applicationState == .active, context == nil else { return }
        if !enabled { refreshCover(); return }
        authenticate { [weak self] ok in
            guard let self, ok else { return }
            self.unlocked = true
            if UIApplication.shared.applicationState == .active { self.refreshCover() }
        }
    }
    private func authenticate(_ completion: @escaping (Bool) -> Void) {
        guard context == nil else { completion(false); return }
        let ctx = LAContext(); ctx.localizedCancelTitle = "إلغاء"
        guard ctx.canEvaluatePolicy(.deviceOwnerAuthentication, error: nil) else { completion(false); return }
        let id = UUID(); attempt = id; context = ctx
        ctx.evaluatePolicy(.deviceOwnerAuthentication, localizedReason: "للحفاظ على خصوصية حسابك ومحادثاتك في وُدَين") { [weak self] ok, _ in
            DispatchQueue.main.async {
                guard let self, self.attempt == id else { completion(false); return }
                self.context = nil; completion(ok)
            }
        }
    }
    func configure(enabled: Bool, delay: Int, completion: @escaping (Bool) -> Void) {
        authenticate { [weak self] ok in
            guard let self, ok else { completion(false); return }
            UserDefaults.standard.set(enabled, forKey: "nisfayn.privacy.lock")
            UserDefaults.standard.set(delay, forKey: "nisfayn.privacy.delay")
            self.unlocked = true
            if UIApplication.shared.applicationState == .active { self.refreshCover() }
            completion(true)
        }
    }
}
