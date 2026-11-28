#if DEBUG && targetEnvironment(simulator)
import UIKit

enum ChatPreviewStyle {
    static let burgundy = UIColor(red: 84/255, green: 21/255, blue: 42/255, alpha: 1)
    static let ink = UIColor(red: 36/255, green: 35/255, blue: 38/255, alpha: 1)
    static let muted = UIColor(red: 113/255, green: 107/255, blue: 112/255, alpha: 1)
    static let line = UIColor(red: 229/255, green: 226/255, blue: 222/255, alpha: 1)
    static let blush = UIColor(red: 241/255, green: 234/255, blue: 237/255, alpha: 1)

    static func font(_ size: CGFloat, _ style: UIFont.TextStyle, weight: UIFont.Weight = .regular) -> UIFont {
        UIFontMetrics(forTextStyle: style).scaledFont(for: .systemFont(ofSize: size, weight: weight))
    }

    static func label(_ size: CGFloat, _ style: UIFont.TextStyle, weight: UIFont.Weight = .regular) -> UILabel {
        let label = UILabel()
        label.font = font(size, style, weight: weight)
        label.adjustsFontForContentSizeCategory = true
        label.textAlignment = .natural
        label.textColor = ink
        return label
    }
}

struct ChatPreviewMessage: Decodable {
    let id: String
    let mine: Bool
    let text: String
    let kind: String
    let time: String
    var quotedText: String?
}

struct ChatPreviewFixture: Decodable {
    let peerName: String
    let memberName: String
    let messages: [ChatPreviewMessage]
    let photoAsset: String
    let avatarAsset: String
    let voiceAsset: String
    let voiceDuration: Double
    let incomingText: String
    let titleDay: String
}

final class NativeChatMessageCell: UITableViewCell {
    private let bubble = UIStackView()
    private let body = ChatPreviewStyle.label(15.5, .body)
    private let quote = ChatPreviewStyle.label(13, .subheadline)
    private let timestamp = ChatPreviewStyle.label(10, .caption2)
    private let photo = UIImageView()
    private let photoTime = ChatPreviewStyle.label(11, .caption2, weight: .medium)
    private lazy var photoWidth = photo.widthAnchor.constraint(equalToConstant: 145)
    private lazy var photoHeight = photo.heightAnchor.constraint(equalToConstant: 0)
    private let voice = UIButton(type: .system)
    private var peerEdge: NSLayoutConstraint!
    private var memberEdge: NSLayoutConstraint!
    private var play: (() -> Void)?

    override init(style: UITableViewCell.CellStyle, reuseIdentifier: String?) {
        super.init(style: style, reuseIdentifier: reuseIdentifier)
        selectionStyle = .none
        backgroundColor = .clear
        contentView.backgroundColor = .clear
        isAccessibilityElement = true
        bubble.axis = .vertical
        bubble.spacing = 2
        bubble.isLayoutMarginsRelativeArrangement = true
        bubble.directionalLayoutMargins = .init(top: 6, leading: 11, bottom: 5, trailing: 11)
        bubble.layer.cornerRadius = 14
        bubble.layer.cornerCurve = .continuous
        bubble.translatesAutoresizingMaskIntoConstraints = false
        contentView.addSubview(bubble)

        body.numberOfLines = 0
        quote.numberOfLines = 2
        timestamp.textAlignment = .left
        photo.contentMode = .scaleAspectFit
        photo.clipsToBounds = true
        photo.layer.cornerRadius = 15
        photo.layer.cornerCurve = .continuous
        photoTime.textColor = .white
        photoTime.layer.shadowColor = UIColor.black.cgColor
        photoTime.layer.shadowOpacity = 0.8
        photoTime.layer.shadowRadius = 2
        photoTime.layer.shadowOffset = .init(width: 0, height: 1)
        photoTime.translatesAutoresizingMaskIntoConstraints = false
        photo.addSubview(photoTime)
        NSLayoutConstraint.activate([photoTime.leftAnchor.constraint(equalTo: photo.leftAnchor, constant: 9),
                                     photoTime.bottomAnchor.constraint(equalTo: photo.bottomAnchor, constant: -5)])
        var audioStyle = UIButton.Configuration.plain()
        audioStyle.imagePadding = 8
        audioStyle.imagePlacement = .leading
        audioStyle.contentInsets = .zero
        audioStyle.preferredSymbolConfigurationForImage = .init(pointSize: 29, weight: .regular)
        voice.configuration = audioStyle
        voice.semanticContentAttribute = .forceRightToLeft
        voice.addTarget(self, action: #selector(playVoice), for: .touchUpInside)
        [quote, photo, voice, body, timestamp].forEach { bubble.addArrangedSubview($0) }

        let voiceHeight = voice.heightAnchor.constraint(greaterThanOrEqualToConstant: 44)
        voiceHeight.priority = .init(999)
        voiceHeight.isActive = true
        photoWidth.priority = .init(999)
        photoHeight.priority = .init(999)
        peerEdge = bubble.leftAnchor.constraint(equalTo: contentView.leftAnchor, constant: 14)
        memberEdge = bubble.rightAnchor.constraint(equalTo: contentView.rightAnchor, constant: -14)
        NSLayoutConstraint.activate([
            bubble.topAnchor.constraint(equalTo: contentView.topAnchor, constant: 3),
            bubble.bottomAnchor.constraint(equalTo: contentView.bottomAnchor, constant: -3),
            bubble.widthAnchor.constraint(lessThanOrEqualTo: contentView.widthAnchor, multiplier: 0.80)
        ])
    }

    required init?(coder: NSCoder) { fatalError("Programmatic preview cell") }
    @objc private func playVoice() { play?() }

    func show(_ message: ChatPreviewMessage, author: String, time: String, photoImage: UIImage?,
              duration: String, playing: Bool, reply: @escaping () -> Void, play: @escaping () -> Void) {
        self.play = play
        peerEdge.isActive = false
        memberEdge.isActive = false
        (message.mine ? memberEdge : peerEdge)?.isActive = true
        let displaysPhoto = message.kind == "photo" && photoImage != nil
        bubble.directionalLayoutMargins = displaysPhoto ? .zero : .init(top: 6, leading: 11, bottom: 5, trailing: 11)
        bubble.backgroundColor = displaysPhoto ? .clear : (message.mine ? ChatPreviewStyle.burgundy : .white)
        bubble.layer.borderWidth = message.mine || displaysPhoto ? 0 : 1
        bubble.layer.borderColor = ChatPreviewStyle.line.cgColor
        bubble.layer.maskedCorners = message.mine
            ? [.layerMinXMinYCorner, .layerMaxXMinYCorner, .layerMinXMaxYCorner]
            : [.layerMinXMinYCorner, .layerMaxXMinYCorner, .layerMaxXMaxYCorner]
        body.text = message.text
        body.isHidden = displaysPhoto || message.kind == "voice"
        body.textColor = message.mine ? .white : ChatPreviewStyle.ink
        timestamp.textColor = message.mine ? UIColor.white.withAlphaComponent(0.82) : ChatPreviewStyle.muted
        timestamp.text = message.mine ? time + "  ✓" : time
        timestamp.isHidden = displaysPhoto
        quote.textColor = timestamp.textColor
        quote.text = message.quotedText.map { "«" + $0 + "»" }
        quote.isHidden = message.quotedText == nil
        photo.image = message.kind == "photo" ? photoImage : nil
        photo.isHidden = !displaysPhoto
        if let size = photo.image?.size, size.width > 0 {
            photoHeight.constant = photoWidth.constant * size.height / size.width
        }
        photoWidth.isActive = displaysPhoto
        photoHeight.isActive = displaysPhoto
        photoTime.text = timestamp.text
        voice.isHidden = message.kind != "voice"
        voice.configuration?.baseForegroundColor = message.mine ? .white : ChatPreviewStyle.burgundy
        voice.configuration?.image = UIImage(systemName: playing ? "pause.circle.fill" : "play.circle.fill")
        voice.configuration?.title = "رسالة صوتية"
        voice.configuration?.subtitle = duration
        accessibilityIdentifier = "nativeChat.message." + message.id
        accessibilityLabel = [author, quote.text, message.text, time].compactMap { $0 }.joined(separator: "، ")
        accessibilityCustomActions = [UIAccessibilityCustomAction(name: "رد") { _ in reply(); return true }]
        if message.kind == "voice" {
            accessibilityCustomActions?.append(UIAccessibilityCustomAction(name: playing ? "إيقاف مؤقت" : "تشغيل") { _ in play(); return true })
        }
    }
}
#endif
