#if DEBUG && targetEnvironment(simulator)
import AVFoundation
import UIKit

private final class ChatPreviewTable: UITableView {
    var afterLayout: (() -> Void)?

    override func layoutSubviews() {
        super.layoutSubviews()
        afterLayout?()
    }
}

private final class ArabicChatComposer: UITextView {
    private static var opened = false
    private var choosingInitialKeyboard = false

    override var textInputContextIdentifier: String? { "wudayn.comparison.message" }

    override var textInputMode: UITextInputMode? {
        if choosingInitialKeyboard,
           let arabic = UITextInputMode.activeInputModes.first(where: { $0.primaryLanguage?.hasPrefix("ar") == true }) {
            return arabic
        }
        return super.textInputMode
    }

    override func becomeFirstResponder() -> Bool {
        choosingInitialKeyboard = !Self.opened
        let focused = super.becomeFirstResponder()
        if focused { Self.opened = true }
        DispatchQueue.main.async { [weak self] in self?.choosingInitialKeyboard = false }
        return focused
    }
}

/// The simulator comparison loads only bundled, fictional content. Its state lives for this app launch.
private final class NativeChatPreviewSession {
    let fixture: ChatPreviewFixture
    var messages: [ChatPreviewMessage]
    var draft = ""
    var replyID: String?
    var anchor: (id: String, distance: CGFloat)?
    var unread = 0

    init(_ fixture: ChatPreviewFixture) {
        self.fixture = fixture
        messages = fixture.messages
    }
}

final class NativeChatPreviewController: UIViewController, UITableViewDataSource, UITableViewDelegate,
                                         UITextViewDelegate, AVAudioPlayerDelegate {
    private static var saved: NativeChatPreviewSession?
    static func resetPreview() { saved = nil }

    private var session: NativeChatPreviewSession!
    private let list = ChatPreviewTable(frame: .zero, style: .plain)
    private let composer = ArabicChatComposer()
    private let placeholder = ChatPreviewStyle.label(16, .body)
    private let send = UIButton(type: .system)
    private let quoteRow = UIStackView()
    private let quote = ChatPreviewStyle.label(13, .subheadline)
    private let jump = UIButton(type: .system)
    private var composerHeight: NSLayoutConstraint!
    private var followEnd = true
    private var positionUpdateQueued = false
    private var readingAnchor: (id: String, distance: CGFloat)?
    private var photo: UIImage?
    private var audio: AVAudioPlayer?
    private var playingID: String?
    private let iso = ISO8601DateFormatter()
    private let clock: DateFormatter = {
        let clock = DateFormatter()
        clock.locale = Locale(identifier: "ar_SA")
        clock.timeZone = .autoupdatingCurrent
        clock.dateFormat = "hh:mm a"
        return clock
    }()

    private func resource(_ filename: String) -> URL? {
        Bundle.main.url(forResource: filename, withExtension: nil)
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .white
        view.tintColor = ChatPreviewStyle.burgundy
        view.semanticContentAttribute = .forceRightToLeft
        navigationItem.largeTitleDisplayMode = .never
        do {
            if Self.saved == nil {
                guard let url = resource("chat-comparison.json") else { throw CocoaError(.fileNoSuchFile) }
                let fixture = try JSONDecoder().decode(ChatPreviewFixture.self, from: Data(contentsOf: url))
                Self.saved = NativeChatPreviewSession(fixture)
            }
        } catch {
            let errorLabel = ChatPreviewStyle.label(16, .body)
            errorLabel.text = "تعذّر تحميل محادثة المعاينة."
            errorLabel.accessibilityIdentifier = "nativeChat.fixtureError"
            errorLabel.translatesAutoresizingMaskIntoConstraints = false
            view.addSubview(errorLabel)
            NSLayoutConstraint.activate([errorLabel.centerXAnchor.constraint(equalTo: view.centerXAnchor),
                                         errorLabel.centerYAnchor.constraint(equalTo: view.centerYAnchor)])
            return
        }
        session = Self.saved
        photo = resource(session.fixture.photoAsset).flatMap { UIImage(contentsOfFile: $0.path) }
        configureNavigation()
        configureChat()
        composer.text = session.draft
        followEnd = session.anchor == nil
        readingAnchor = session.anchor
        list.afterLayout = { [weak self] in self?.schedulePositionUpdate() }
        refreshComposer()
        refreshJump()
    }

    private func configureNavigation() {
        if let appearance = navigationController?.navigationBar.standardAppearance.copy() as? UINavigationBarAppearance,
           let back = UIImage(systemName: "chevron.right", withConfiguration: UIImage.SymbolConfiguration(weight: .semibold)) {
            appearance.setBackIndicatorImage(back, transitionMaskImage: back)
            navigationItem.standardAppearance = appearance
            navigationItem.scrollEdgeAppearance = appearance
            navigationItem.compactAppearance = appearance
        }
        let name = ChatPreviewStyle.label(16, .headline, weight: .medium)
        name.text = session.fixture.peerName
        let subtitle = ChatPreviewStyle.label(12, .caption1)
        subtitle.textColor = ChatPreviewStyle.muted
        subtitle.text = "الملف الشخصي"
        let labels = UIStackView(arrangedSubviews: [name, subtitle])
        labels.axis = .vertical
        labels.alignment = .leading
        labels.semanticContentAttribute = .forceRightToLeft
        let avatar = UIImageView(image: resource(session.fixture.avatarAsset).flatMap { UIImage(contentsOfFile: $0.path) })
        avatar.layer.cornerRadius = 10
        avatar.layer.cornerCurve = .continuous
        avatar.clipsToBounds = true
        avatar.contentMode = .scaleAspectFill
        avatar.backgroundColor = ChatPreviewStyle.blush
        NSLayoutConstraint.activate([avatar.widthAnchor.constraint(equalToConstant: 40), avatar.heightAnchor.constraint(equalToConstant: 40)])
        let identity = UIStackView(arrangedSubviews: [avatar, labels])
        identity.semanticContentAttribute = .forceRightToLeft
        identity.alignment = .center
        identity.spacing = 7
        navigationItem.titleView = identity
        let incoming = UIBarButtonItem(image: UIImage(systemName: "tray.and.arrow.down"),
                                        style: .plain, target: self, action: #selector(receivePreviewMessage))
        incoming.accessibilityIdentifier = "nativeChat.incoming"
        incoming.accessibilityLabel = "محاكاة رسالة واردة"
        navigationItem.rightBarButtonItem = incoming
    }

    override func viewWillAppear(_ animated: Bool) {
        super.viewWillAppear(animated)
        navigationController?.setNavigationBarHidden(false, animated: animated)
    }

    private func configureChat() {
        list.dataSource = self
        list.delegate = self
        list.accessibilityIdentifier = "nativeChat.list"
        list.separatorStyle = .none
        list.backgroundColor = .white
        list.keyboardDismissMode = .interactive
        list.rowHeight = UITableView.automaticDimension
        list.estimatedRowHeight = 58
        list.contentInsetAdjustmentBehavior = .never
        list.contentInset = UIEdgeInsets(top: 7, left: 0, bottom: 8, right: 0)
        list.register(NativeChatMessageCell.self, forCellReuseIdentifier: "bubble")
        let day = ChatPreviewStyle.label(12, .caption1, weight: .medium)
        day.text = session.fixture.titleDay
        day.textAlignment = .center
        day.textColor = ChatPreviewStyle.muted
        day.frame.size.height = 32
        list.tableHeaderView = day

        composer.delegate = self
        composer.font = ChatPreviewStyle.font(16, .body)
        composer.adjustsFontForContentSizeCategory = true
        composer.textAlignment = .natural
        composer.semanticContentAttribute = .forceRightToLeft
        let paragraph = NSMutableParagraphStyle()
        paragraph.baseWritingDirection = .natural
        paragraph.alignment = .natural
        composer.typingAttributes[.paragraphStyle] = paragraph
        composer.backgroundColor = .clear
        composer.textColor = ChatPreviewStyle.ink
        composer.accessibilityIdentifier = "nativeChat.composer"
        composer.accessibilityLabel = "رسالتك"
        composer.textContainerInset = .init(top: 9, left: 5, bottom: 9, right: 5)
        composer.returnKeyType = .default
        composerHeight = composer.heightAnchor.constraint(equalToConstant: 44)
        composerHeight.isActive = true
        placeholder.text = "اكتب رسالة…"
        placeholder.textColor = ChatPreviewStyle.muted
        placeholder.isAccessibilityElement = false
        placeholder.isUserInteractionEnabled = false
        placeholder.translatesAutoresizingMaskIntoConstraints = false
        composer.addSubview(placeholder)
        NSLayoutConstraint.activate([placeholder.rightAnchor.constraint(equalTo: composer.frameLayoutGuide.rightAnchor, constant: -10),
                                     placeholder.topAnchor.constraint(equalTo: composer.frameLayoutGuide.topAnchor, constant: 9)])
        send.accessibilityIdentifier = "nativeChat.send"
        send.accessibilityLabel = "إرسال الرسالة"
        send.setImage(UIImage(systemName: "arrow.up.circle.fill", withConfiguration: UIImage.SymbolConfiguration(pointSize: 28, weight: .medium)), for: .normal)
        send.addTarget(self, action: #selector(sendDraft), for: .touchUpInside)
        send.widthAnchor.constraint(equalToConstant: 44).isActive = true
        send.heightAnchor.constraint(equalToConstant: 44).isActive = true
        let field = UIStackView(arrangedSubviews: [composer, send])
        field.semanticContentAttribute = .forceRightToLeft
        field.alignment = .bottom
        field.backgroundColor = UIColor(white: 0.966, alpha: 1)
        field.layer.cornerRadius = 20
        field.layer.cornerCurve = .continuous

        quote.numberOfLines = 2
        quote.accessibilityIdentifier = "nativeChat.quote"
        quote.setContentCompressionResistancePriority(.defaultLow, for: .horizontal)
        let cancel = UIButton(type: .system)
        cancel.accessibilityIdentifier = "nativeChat.cancelReply"
        cancel.accessibilityLabel = "إلغاء الرد"
        cancel.setImage(UIImage(systemName: "xmark.circle.fill"), for: .normal)
        cancel.tintColor = ChatPreviewStyle.muted
        cancel.addTarget(self, action: #selector(cancelReply), for: .touchUpInside)
        cancel.widthAnchor.constraint(equalToConstant: 44).isActive = true
        cancel.heightAnchor.constraint(equalToConstant: 44).isActive = true
        quoteRow.addArrangedSubview(quote)
        quoteRow.addArrangedSubview(cancel)
        quoteRow.alignment = .center
        let input = UIStackView(arrangedSubviews: [quoteRow, field])
        input.axis = .vertical
        input.isLayoutMarginsRelativeArrangement = true
        input.directionalLayoutMargins = .init(top: 5, leading: 9, bottom: 4, trailing: 9)
        input.backgroundColor = .white

        jump.accessibilityIdentifier = "nativeChat.jump"
        jump.addTarget(self, action: #selector(jumpToLatest), for: .touchUpInside)
        var jumpStyle = UIButton.Configuration.tinted()
        jumpStyle.cornerStyle = .capsule
        jumpStyle.baseBackgroundColor = ChatPreviewStyle.blush
        jumpStyle.baseForegroundColor = ChatPreviewStyle.burgundy
        jumpStyle.image = UIImage(systemName: "arrow.down")
        jumpStyle.imagePadding = 5
        jump.configuration = jumpStyle

        [list, input, jump].forEach { $0.translatesAutoresizingMaskIntoConstraints = false; view.addSubview($0) }
        let safe = view.safeAreaLayoutGuide
        NSLayoutConstraint.activate([
            list.topAnchor.constraint(equalTo: safe.topAnchor),
            list.leadingAnchor.constraint(equalTo: safe.leadingAnchor),
            list.trailingAnchor.constraint(equalTo: safe.trailingAnchor),
            list.bottomAnchor.constraint(equalTo: input.topAnchor),
            input.leadingAnchor.constraint(equalTo: safe.leadingAnchor),
            input.trailingAnchor.constraint(equalTo: safe.trailingAnchor),
            input.bottomAnchor.constraint(equalTo: view.keyboardLayoutGuide.topAnchor),
            jump.centerXAnchor.constraint(equalTo: safe.centerXAnchor),
            jump.bottomAnchor.constraint(equalTo: input.topAnchor, constant: -8)
        ])
    }

    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        guard session != nil, list.bounds.height > 1 else { return }
        sizeComposer()
        schedulePositionUpdate()
    }

    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        schedulePositionUpdate()
    }

    // Measuring newly visible bubbles can change the table extent after the controller's
    // layout pass. Reconcile against that measured extent without interrupting a drag.
    private func schedulePositionUpdate() {
        guard !positionUpdateQueued, followEnd || readingAnchor != nil else { return }
        positionUpdateQueued = true
        DispatchQueue.main.async { [weak self] in
            guard let self else { return }
            positionUpdateQueued = false
            guard session != nil, view.window != nil, list.bounds.height > 1,
                  !list.isTracking, !list.isDragging, !list.isDecelerating else { return }
            if followEnd { scrollToLatest() }
            else if let readingAnchor { restore(readingAnchor) }
        }
    }

    override func viewWillDisappear(_ animated: Bool) {
        super.viewWillDisappear(animated)
        guard session != nil else { return }
        session.anchor = followEnd ? nil : visibleAnchor()
        stopAudio()
    }

    func tableView(_ tableView: UITableView, numberOfRowsInSection section: Int) -> Int { session.messages.count }

    func tableView(_ tableView: UITableView, cellForRowAt indexPath: IndexPath) -> UITableViewCell {
        let cell = tableView.dequeueReusableCell(withIdentifier: "bubble", for: indexPath) as! NativeChatMessageCell
        let message = session.messages[indexPath.row]
        let time = iso.date(from: message.time).map { clock.string(from: $0) } ?? message.time
        let seconds = Int(session.fixture.voiceDuration.rounded())
        let duration = String(format: "%d:%02d", seconds / 60, seconds % 60)
        cell.show(message, author: message.mine ? session.fixture.memberName : session.fixture.peerName,
                  time: time, photoImage: photo, duration: duration, playing: playingID == message.id,
                  reply: { [weak self] in self?.reply(to: message.id) },
                  play: { [weak self] in self?.toggleVoice(id: message.id) })
        return cell
    }

    private func replyActions(_ indexPath: IndexPath) -> UISwipeActionsConfiguration {
        let id = session.messages[indexPath.row].id
        let action = UIContextualAction(style: .normal, title: "رد") { [weak self] _, _, done in
            done(true)
            self?.reply(to: id)
        }
        action.backgroundColor = ChatPreviewStyle.burgundy
        action.image = UIImage(systemName: "arrowshape.turn.up.left")
        return UISwipeActionsConfiguration(actions: [action])
    }

    func tableView(_ tableView: UITableView, trailingSwipeActionsConfigurationForRowAt indexPath: IndexPath) -> UISwipeActionsConfiguration? {
        replyActions(indexPath)
    }
    func tableView(_ tableView: UITableView, leadingSwipeActionsConfigurationForRowAt indexPath: IndexPath) -> UISwipeActionsConfiguration? {
        replyActions(indexPath)
    }

    private func reply(to id: String) {
        session.replyID = id
        refreshComposer()
        composer.becomeFirstResponder()
    }

    @objc private func cancelReply() {
        session.replyID = nil
        refreshComposer()
    }

    private func sizeComposer() {
        guard composer.bounds.width > 1 else { return }
        let lineHeight = composer.font?.lineHeight ?? 21
        let maximum = max(90, lineHeight * 4 + 18)
        let needed = ceil(composer.sizeThatFits(CGSize(width: composer.bounds.width, height: .greatestFiniteMagnitude)).height)
        let height = min(maximum, max(44, needed))
        composer.isScrollEnabled = needed > maximum
        if composerHeight.constant != height { composerHeight.constant = height }
    }

    private func refreshComposer() {
        placeholder.isHidden = !composer.text.isEmpty
        send.isEnabled = !session.draft.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
        let target = session.messages.first { $0.id == session.replyID }
        quoteRow.isHidden = target == nil
        quote.text = target.map { "رد على " + ($0.mine ? session.fixture.memberName : session.fixture.peerName) + " · " + $0.text }
        sizeComposer()
    }

    func textViewDidChange(_ textView: UITextView) {
        session.draft = textView.text
        refreshComposer()
    }

    @objc private func sendDraft() {
        let text = session.draft.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !text.isEmpty else { return }
        let quotedText = session.messages.first { $0.id == session.replyID }?.text
        session.replyID = nil
        session.draft = ""
        composer.text = ""
        refreshComposer()
        append(text: text, mine: true, quotedText: quotedText)
    }

    @objc func receivePreviewMessage() { append(text: session.fixture.incomingText, mine: false) }

    private func append(text: String, mine: Bool, quotedText: String? = nil) {
        let keepAtEnd = mine || nearEnd
        let anchor = keepAtEnd ? nil : visibleAnchor()
        let previous = session.messages.last.flatMap { iso.date(from: $0.time) } ?? Date()
        let message = ChatPreviewMessage(id: UUID().uuidString, mine: mine, text: text, kind: "text",
                                         time: iso.string(from: previous.addingTimeInterval(60)), quotedText: quotedText)
        let row = IndexPath(row: session.messages.count, section: 0)
        followEnd = keepAtEnd
        readingAnchor = anchor
        session.messages.append(message)
        UIView.performWithoutAnimation { list.insertRows(at: [row], with: .none); list.layoutIfNeeded() }
        if let anchor {
            session.unread += 1
            restore(anchor)
        } else {
            session.unread = 0
            scrollToLatest()
        }
        refreshJump()
    }

    private var nearEnd: Bool {
        list.contentSize.height + list.adjustedContentInset.bottom - (list.contentOffset.y + list.bounds.height) <= 20
    }

    private func visibleAnchor() -> (id: String, distance: CGFloat)? {
        guard let first = list.indexPathsForVisibleRows?.min() else { return nil }
        return (session.messages[first.row].id, list.contentOffset.y - list.rectForRow(at: first).minY)
    }

    private func restore(_ anchor: (id: String, distance: CGFloat)) {
        guard let row = session.messages.firstIndex(where: { $0.id == anchor.id }) else { return }
        let path = IndexPath(row: row, section: 0)
        if list.cellForRow(at: path) == nil { list.scrollToRow(at: path, at: .top, animated: false) }
        list.layoutIfNeeded()
        let desired = list.rectForRow(at: path).minY + anchor.distance
        let maximum = list.contentSize.height - list.bounds.height + list.adjustedContentInset.bottom
        moveList(to: max(-list.adjustedContentInset.top, min(maximum, desired)))
    }

    private func scrollToLatest() {
        let maximum = list.contentSize.height - list.bounds.height + list.adjustedContentInset.bottom
        moveList(to: max(-list.adjustedContentInset.top, maximum))
    }

    private func moveList(to y: CGFloat) {
        guard abs(list.contentOffset.y - y) > 0.5 else { return }
        list.setContentOffset(CGPoint(x: list.contentOffset.x, y: y), animated: false)
    }

    func scrollViewWillBeginDragging(_ scrollView: UIScrollView) {
        guard scrollView === list else { return }
        readingAnchor = nil
        followEnd = false
    }

    func scrollViewDidScroll(_ scrollView: UIScrollView) {
        guard scrollView === list, list.isDragging || list.isDecelerating else { return }
        followEnd = nearEnd
        if followEnd && session.unread > 0 { session.unread = 0; refreshJump() }
    }

    func scrollViewDidEndDragging(_ scrollView: UIScrollView, willDecelerate decelerate: Bool) {
        if scrollView === list && !decelerate { rememberReadingPosition() }
    }

    func scrollViewDidEndDecelerating(_ scrollView: UIScrollView) {
        if scrollView === list { rememberReadingPosition() }
    }

    private func rememberReadingPosition() {
        followEnd = nearEnd
        readingAnchor = followEnd ? nil : visibleAnchor()
        schedulePositionUpdate()
    }

    private func refreshJump() {
        jump.isHidden = session.unread == 0
        jump.configuration?.title = "رسائل جديدة"
    }

    @objc private func jumpToLatest() {
        followEnd = true
        readingAnchor = nil
        session.unread = 0
        refreshJump()
        scrollToLatest()
    }

    private func stopAudio() {
        audio?.stop()
        playingID = nil
        audio = nil
    }

    private func toggleVoice(id: String) {
        if playingID == id {
            audio?.pause()
            playingID = nil
        } else if let url = resource(session.fixture.voiceAsset) {
            if audio == nil { audio = try? AVAudioPlayer(contentsOf: url); audio?.delegate = self }
            if audio?.play() == true { playingID = id }
        }
        refreshVoiceCells()
    }

    private func refreshVoiceCells() {
        let paths = (list.indexPathsForVisibleRows ?? []).filter { session.messages[$0.row].kind == "voice" }
        if !paths.isEmpty { UIView.performWithoutAnimation { list.reloadRows(at: paths, with: .none) } }
    }

    func audioPlayerDidFinishPlaying(_ player: AVAudioPlayer, successfully flag: Bool) {
        stopAudio()
        refreshVoiceCells()
    }
}
#endif
