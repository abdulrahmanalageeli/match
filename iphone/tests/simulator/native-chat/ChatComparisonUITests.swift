import XCTest

@MainActor
final class ChatComparisonUITests: XCTestCase {
    private struct Sample: Decodable {
        struct Message: Decodable {
            let id: String
            let text: String
            let kind: String
        }
        let messages: [Message]
        let incomingText: String
    }

    private let app = XCUIApplication(bundleIdentifier: "com.blindmatch.marriage.chatcomparison")
    private var native = false
    private var variant: String { native ? "native" : "current" }
    private var marks = [String: Double]()
    private var observed = [String: Any]()

    private func mark(_ name: String) { marks[name] = Date().timeIntervalSince1970 }

    private func capture(_ state: String) {
        let shot = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        shot.name = "\(variant)-\(state)"
        shot.lifetime = .keepAlways
        add(shot)
    }

    private func saveObservations() {
        mark("end")
        let data = try! JSONSerialization.data(withJSONObject: ["marks": marks, "observed": observed], options: .prettyPrinted)
        let file = XCTAttachment(data: data, uniformTypeIdentifier: "public.json")
        file.name = "\(variant)-observations"
        file.lifetime = .keepAlways
        add(file)
    }

    private var composer: XCUIElement {
        if native { return app.textViews["nativeChat.composer"] }
        return app.webViews.descendants(matching: .any).matching(NSPredicate(format: "label == %@", "رسالتك")).firstMatch
    }

    private var quote: XCUIElement {
        native ? app.descendants(matching: .any)["nativeChat.quote"] : app.webViews.buttons["إلغاء الرد"]
    }

    private func message(_ sample: Sample.Message) -> XCUIElement {
        if native { return app.descendants(matching: .any)["nativeChat.message." + sample.id] }
        return app.webViews.staticTexts.matching(NSPredicate(format: "label == %@", sample.text)).firstMatch
    }

    private func point(x: CGFloat, y: CGFloat) -> XCUICoordinate {
        app.coordinate(withNormalizedOffset: CGVector(dx: 0, dy: 0)).withOffset(CGVector(dx: x, dy: y))
    }

    private func moveFinger(from start: CGFloat, to end: CGFloat, hold: TimeInterval = 0) {
        let x = app.frame.midX
        point(x: x, y: start).press(forDuration: 0.08, thenDragTo: point(x: x, y: end), withVelocity: .slow, thenHoldForDuration: hold)
    }

    private func openThread() {
        let button = app.buttons["comparison-" + variant]
        XCTAssertTrue(button.waitForExistence(timeout: 12))
        button.tap()
        XCTAssertTrue(composer.waitForExistence(timeout: 20))
    }

    private func openReply(_ target: XCUIElement) {
        XCTAssertTrue(target.waitForExistence(timeout: 12))
        if native {
            target.swipeLeft()
            let action = app.buttons["رد"].firstMatch
            if !quote.exists && !action.exists { target.swipeRight() }
            if !quote.exists {
                XCTAssertTrue(action.waitForExistence(timeout: 3))
                action.tap()
            }
        } else {
            target.press(forDuration: 0.8)
            let reply = app.webViews.buttons["الرد على الرسالة"]
            XCTAssertTrue(reply.waitForExistence(timeout: 5))
            reply.tap()
        }
        XCTAssertTrue(quote.waitForExistence(timeout: 3))
    }

    private func goBack() {
        if !native {
            let webBack = app.webViews.buttons["رجوع"]
            if webBack.exists && webBack.isHittable { webBack.tap(); return }
        }
        let screen = app.frame
        // Drive the public system edge interaction. Preserve the visible Back action as fallback.
        let leading = app.navigationBars.buttons.firstMatch
        let fromLeft = !leading.exists || leading.frame.midX < screen.midX
        let x = fromLeft ? screen.minX + 2 : screen.maxX - 2
        point(x: x, y: screen.midY).press(forDuration: 0.05, thenDragTo: point(x: screen.midX, y: screen.midY))
        if !app.buttons["comparison-" + variant].waitForExistence(timeout: 2) {
            XCTAssertTrue(leading.exists && leading.isHittable)
            leading.tap()
            observed["returnedUsingEdgeGesture"] = false
        } else {
            observed["returnedUsingEdgeGesture"] = true
        }
    }

    private func visibleAnchor(_ sample: Sample, upper: CGFloat, lower: CGFloat) -> (Sample.Message, CGFloat)? {
        // Choose an actual visible text message halfway through the reading viewport.
        let labels = sample.messages.filter { $0.kind == "text" }
        let candidates: [XCUIElement]
        if native {
            candidates = app.tables.cells.allElementsBoundByIndex
        } else {
            candidates = app.webViews.staticTexts.matching(NSPredicate(format: "label IN %@", labels.map(\.text))).allElementsBoundByIndex
        }
        let center = (upper + lower) / 2
        return candidates.compactMap { element -> (Sample.Message, CGFloat)? in
            let rect = element.frame
            guard rect.height > 0, rect.minY >= upper, rect.maxY <= lower,
                  let row = labels.first(where: { native ? element.identifier == "nativeChat.message." + $0.id : element.label == $0.text })
                else { return nil }
            return (row, rect.midY)
        }.min { abs($0.1 - center) < abs($1.1 - center) }
    }

    private func runComparison(native: Bool) throws {
        self.native = native
        continueAfterFailure = false
        let file = try XCTUnwrap(Bundle(for: ChatComparisonUITests.self).url(forResource: "chat-comparison", withExtension: "json"))
        let sample = try JSONDecoder().decode(Sample.self, from: Data(contentsOf: file))
        let last = try XCTUnwrap(sample.messages.last(where: { $0.kind == "text" }))
        app.launchArguments = ["-wudayn-chat-comparison"]
        app.launch()
        defer { saveObservations() }
        let reset = app.buttons["comparison-reset"]
        XCTAssertTrue(reset.waitForExistence(timeout: 15))
        reset.tap()
        openThread()
        let latest = message(last)
        XCTAssertTrue(latest.waitForExistence(timeout: 20))
        mark("start")
        capture("initial")

        mark("compose")
        openReply(latest)
        composer.tap()
        let keyboard = app.keyboards.firstMatch
        XCTAssertTrue(keyboard.waitForExistence(timeout: 5), "Simulator software keyboard must be enabled")
        let draft = "يسعدني أن نتعرف أكثر.\nوش أكثر شيء يهمك؟"
        // simctl pbcopy supplies the identical Arabic text in both trials. Real user paste keeps
        // the real keyboard up and avoids depending on the runner's installed keyboard layouts.
        composer.press(forDuration: 0.9)
        let paste = app.descendants(matching: .any).matching(NSPredicate(format: "label IN %@", ["Paste", "لصق"])).firstMatch
        if paste.waitForExistence(timeout: 2), paste.isHittable { paste.tap() }
        if !(composer.value as? String ?? "").contains("يسعدني") { composer.typeText(draft) }
        XCTAssertEqual(composer.value as? String, draft)
        capture("keyboard")
        mark("keyboardDrag")
        let top = keyboard.frame.minY
        let listBottom = native ? app.tables["nativeChat.list"].frame.maxY : composer.frame.minY - 60
        moveFinger(from: listBottom - 12, to: top + keyboard.frame.height * 0.38, hold: 0.35)
        observed["keyboardVisibleAfterPartialPull"] = keyboard.exists && keyboard.isHittable
        if keyboard.exists && keyboard.isHittable {
            moveFinger(from: listBottom - 12, to: app.frame.maxY - 14)
        }
        observed["keyboardVisibleAfterFullPull"] = keyboard.exists && keyboard.isHittable
        capture("after-drag")

        mark("read")
        let upper = app.frame.minY + app.frame.height * 0.2
        let lower = composer.frame.minY - 16
        XCTAssertGreaterThan(lower - upper, 100)
        for _ in 0..<2 { moveFinger(from: upper + 8, to: lower - 8) }
        let (anchor, y) = try XCTUnwrap(visibleAnchor(sample, upper: upper, lower: lower), "No visible earlier text message")
        XCTAssertNotEqual(anchor.id, last.id)
        let peerEvent = native ? app.buttons["nativeChat.incoming"] : app.webViews.buttons["محاكاة رسالة واردة"]
        XCTAssertTrue(peerEvent.exists && peerEvent.isHittable)
        mark("incomingTap")
        peerEvent.tap()
        if native {
            XCTAssertTrue(app.buttons["nativeChat.jump"].waitForExistence(timeout: 4), "Incoming message should offer a jump to the latest message")
        }
        let tracked = message(anchor)
        let staysVisible = tracked.exists && tracked.frame.midY >= upper && tracked.frame.midY <= lower
        let drift = staysVisible ? abs(tracked.frame.midY - y) : nil
        observed["readingMessage"] = anchor.id
        observed["readingMessageStayedVisible"] = staysVisible
        if let drift { observed["incomingDriftPoints"] = Double(drift) }
        capture("incoming")
        if native { XCTAssertTrue(staysVisible && (drift ?? .infinity) <= 8, "Incoming message displaced the reader") }

        mark("return")
        goBack()
        openThread()
        let draftRestored = composer.value as? String == draft
        let quoteRestored = quote.exists
        let anchorRestored = tracked.exists && tracked.frame.midY >= upper && tracked.frame.midY <= composer.frame.minY
        observed["multilineDraftRestored"] = draftRestored
        observed["quoteRestored"] = quoteRestored
        observed["readingAnchorRestored"] = anchorRestored
        capture("reopened")
        if native {
            XCTAssertTrue(draftRestored && quoteRestored, "Native pop and reopen lost the draft or quoted reply")
            XCTAssertTrue(anchorRestored, "Reopening lost the previous reading position")
        }
        if draftRestored {
            mark("send")
            let send = native ? app.buttons["nativeChat.send"] : app.webViews.buttons["إرسال الرسالة"]
            XCTAssertTrue(send.exists && send.isEnabled)
            send.tap()
            let delivered = native
                ? app.tables.cells.matching(NSPredicate(format: "label CONTAINS %@", "يسعدني أن نتعرف أكثر")).firstMatch
                : app.webViews.staticTexts.matching(NSPredicate(format: "label CONTAINS %@", "يسعدني أن نتعرف أكثر")).firstMatch
            XCTAssertTrue(delivered.waitForExistence(timeout: 6), "Sent reply must appear in the message list")
            let incoming = native
                ? app.tables.cells.matching(NSPredicate(format: "label CONTAINS %@", sample.incomingText)).firstMatch
                : app.webViews.staticTexts.matching(NSPredicate(format: "label CONTAINS %@", sample.incomingText)).firstMatch
            XCTAssertTrue(incoming.waitForExistence(timeout: 6), "The preview incoming message must exist in the thread")
            observed["sentRestoredDraft"] = true
            capture("sent")
        }
    }

    func testCurrent() throws { try runComparison(native: false) }
    func testNative() throws { try runComparison(native: true) }
}
