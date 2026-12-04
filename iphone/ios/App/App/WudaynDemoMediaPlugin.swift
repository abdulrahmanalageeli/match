import Capacitor
import AVFoundation
import Speech
import Vision
import ImageIO
import UIKit

/// Called only by fictional conversations. No network service receives attachments.
@objc(WudaynDemoMediaPlugin)
final class WudaynDemoMediaPlugin: CAPPlugin, CAPBridgedPlugin {
    let identifier = "WudaynDemoMediaPlugin"
    let jsName = "WudaynDemoMedia"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "inspectPhoto", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "transcribe", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "speak", returnType: CAPPluginReturnPromise)
    ]
    private var recording: AVSpeechSynthesizer?
    private var recognition: SFSpeechRecognitionTask?
    private let folder = FileManager.default.temporaryDirectory.appendingPathComponent("wudayn-demo-replies", isDirectory: true)

    override func load() {
        try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true, attributes: [.protectionKey: FileProtectionType.complete])
        for url in (try? FileManager.default.contentsOfDirectory(at: folder, includingPropertiesForKeys: nil)) ?? [] {
            try? FileManager.default.removeItem(at: url)
        }
    }

    private func bytes(_ call: CAPPluginCall) -> Data? {
        guard let raw = call.getString("data"), raw.utf8.count <= 11_184_812,
              let data = Data(base64Encoded: raw), !data.isEmpty, data.count <= 8_388_608 else { return nil }
        return data
    }

    @objc func inspectPhoto(_ call: CAPPluginCall) {
        guard let data = bytes(call) else { call.resolve(); return }
        DispatchQueue.global(qos: .userInitiated).async {
            guard let source = CGImageSourceCreateWithData(data as CFData, nil),
                  let image = CGImageSourceCreateThumbnailAtIndex(source, 0, [
                    kCGImageSourceCreateThumbnailFromImageAlways: true,
                    kCGImageSourceCreateThumbnailWithTransform: true,
                    kCGImageSourceThumbnailMaxPixelSize: 500
                  ] as CFDictionary) else { call.resolve(); return }
            let request = VNClassifyImageRequest()
            do {
                try VNImageRequestHandler(cgImage: image).perform([request])
                let labels = (request.results ?? []).filter { $0.confidence >= 0.72 }.prefix(6).map { $0.identifier.lowercased() }
                call.resolve(["labels": Array(labels)])
            } catch { call.resolve() }
        }
    }

    @objc func transcribe(_ call: CAPPluginCall) {
        DispatchQueue.main.async { [self] in
            guard self.recognition == nil,
                  let recognizer = SFSpeechRecognizer(locale: Locale(identifier: "ar-SA")),
                  recognizer.isAvailable, recognizer.supportsOnDeviceRecognition,
                  let audio = self.bytes(call) else { call.resolve(); return }
            let status = SFSpeechRecognizer.authorizationStatus()
            if status == .notDetermined {
                SFSpeechRecognizer.requestAuthorization { [weak self] granted in
                    DispatchQueue.main.async { self?.recognize(audio, with: recognizer, status: granted, call: call) }
                }
            } else {
                self.recognize(audio, with: recognizer, status: status, call: call)
            }
        }
    }

    /// Main thread only. Writes the clip to a protected temporary file and transcribes it on the device.
    private func recognize(_ audio: Data, with recognizer: SFSpeechRecognizer, status: SFSpeechRecognizerAuthorizationStatus, call: CAPPluginCall) {
        guard status == .authorized, recognition == nil, UIApplication.shared.applicationState == .active,
              recognizer.supportsOnDeviceRecognition else { call.resolve(); return }
        let url = folder.appendingPathComponent(UUID().uuidString + ".m4a")
        do { try audio.write(to: url, options: [.atomic, .completeFileProtection]) }
        catch { call.resolve(); return }
        let request = SFSpeechURLRecognitionRequest(url: url)
        request.requiresOnDeviceRecognition = true
        request.shouldReportPartialResults = false
        let job = DemoTranscriptionJob(call: call, url: url)
        job.onFinish = { [weak self] in
            self?.recognition?.cancel()
            self?.recognition = nil
        }
        recognition = recognizer.recognitionTask(with: request) { result, error in
            guard result?.isFinal == true || error != nil else { return }
            let text = error == nil ? result?.bestTranscription.formattedString : nil
            DispatchQueue.main.async { job.finish(text) }
        }
        DispatchQueue.main.asyncAfter(deadline: .now() + 18) { job.finish(nil) }
    }

    @objc func speak(_ call: CAPPluginCall) {
        DispatchQueue.main.async { [self] in
            guard self.recording == nil, let text = call.getString("text"), !text.isEmpty, text.count <= 450 else { call.resolve(); return }
            let gender: AVSpeechSynthesisVoiceGender = call.getBool("female") == true ? .female : .male
            let voices = AVSpeechSynthesisVoice.speechVoices().filter { $0.language.hasPrefix("ar") && $0.gender == gender }
            let local = voices.filter { $0.language == "ar-SA" }
            guard let voice = (local.isEmpty ? voices : local).max(by: { $0.quality.rawValue < $1.quality.rawValue }) else { call.resolve(); return }
            let synth = AVSpeechSynthesizer()
            self.recording = synth
            let utterance = AVSpeechUtterance(string: text)
            utterance.voice = voice
            let job = DemoSpeechJob(call: call, synth: synth, url: self.folder.appendingPathComponent(UUID().uuidString + ".wav"))
            job.onFinish = { [weak self] in
                if self?.recording === synth { self?.recording = nil }
            }
            synth.write(utterance) { buffer in job.append(buffer) }
            DispatchQueue.main.asyncAfter(deadline: .now() + 12) { job.timeout() }
        }
    }
}

/// One on-device transcription; resolves its call exactly once and removes its temporary clip.
private final class DemoTranscriptionJob {
    private let call: CAPPluginCall
    private let url: URL
    private var done = false
    var onFinish: (() -> Void)?

    init(call: CAPPluginCall, url: URL) {
        self.call = call
        self.url = url
    }

    /// Main thread only.
    func finish(_ text: String?) {
        guard !done else { return }
        done = true
        onFinish?()
        onFinish = nil
        try? FileManager.default.removeItem(at: url)
        if let text = text, UIApplication.shared.applicationState == .active {
            call.resolve(["transcript": String(text.prefix(1000))])
        } else {
            call.resolve()
        }
    }
}

/// One spoken reply written to a temporary audio file; resolves its call exactly once.
private final class DemoSpeechJob {
    private let call: CAPPluginCall
    private let synth: AVSpeechSynthesizer
    private let url: URL
    private let lock = NSLock()
    private var writer: AVAudioFile?
    private var done = false
    var onFinish: (() -> Void)?

    init(call: CAPPluginCall, synth: AVSpeechSynthesizer, url: URL) {
        self.call = call
        self.synth = synth
        self.url = url
    }

    func append(_ buffer: AVAudioBuffer) {
        lock.lock(); defer { lock.unlock() }
        guard !done, let pcm = buffer as? AVAudioPCMBuffer else { return }
        guard pcm.frameLength > 0 else { done = true; complete(true); return }
        do {
            if writer == nil {
                writer = try AVAudioFile(forWriting: url, settings: pcm.format.settings, commonFormat: pcm.format.commonFormat, interleaved: pcm.format.isInterleaved)
            }
            try writer?.write(from: pcm)
        } catch { done = true; complete(false) }
    }

    func timeout() {
        lock.lock(); defer { lock.unlock() }
        if !done { done = true; complete(false) }
    }

    /// Called with the lock held, once.
    private func complete(_ success: Bool) {
        var duration = 0.0
        if let file = writer { duration = Double(file.length) / file.processingFormat.sampleRate }
        writer = nil
        let data = success && duration > 0 && duration <= 65 ? try? Data(contentsOf: url) : nil
        try? FileManager.default.removeItem(at: url)
        let call = self.call
        let synth = self.synth
        let onFinish = self.onFinish
        self.onFinish = nil
        DispatchQueue.main.async {
            onFinish?()
            if !success { synth.stopSpeaking(at: .immediate) }
            if let data = data, data.count <= 8_388_608 { call.resolve(["data": data.base64EncodedString(), "duration": duration]) }
            else { call.resolve() }
        }
    }
}
