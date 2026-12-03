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
    let pluginMethods = ["inspectPhoto", "transcribe", "speak"].map { CAPPluginMethod(name: $0, returnType: CAPPluginReturnPromise) }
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
        DispatchQueue.main.async {
            guard self.recognition == nil,
                  let recognizer = SFSpeechRecognizer(locale: Locale(identifier: "ar-SA")),
                  recognizer.isAvailable, recognizer.supportsOnDeviceRecognition,
                  let audio = self.bytes(call) else { call.resolve(); return }
            let begin = { (status: SFSpeechRecognizerAuthorizationStatus) in
                DispatchQueue.main.async {
                    guard status == .authorized, self.recognition == nil, UIApplication.shared.applicationState == .active,
                          recognizer.supportsOnDeviceRecognition else { call.resolve(); return }
                    let url = self.folder.appendingPathComponent(UUID().uuidString + ".m4a")
                    do { try audio.write(to: url, options: [.atomic, .completeFileProtection]) }
                    catch { call.resolve(); return }
                    let request = SFSpeechURLRecognitionRequest(url: url)
                    request.requiresOnDeviceRecognition = true
                    request.shouldReportPartialResults = false
                    var done = false
                    func finish(_ text: String?) {
                        guard !done else { return }
                        done = true
                        self.recognition?.cancel()
                        self.recognition = nil
                        try? FileManager.default.removeItem(at: url)
                        if let text, UIApplication.shared.applicationState == .active { call.resolve(["transcript": String(text.prefix(1000))]) }
                        else { call.resolve() }
                    }
                    self.recognition = recognizer.recognitionTask(with: request) { result, error in
                        guard result?.isFinal == true || error != nil else { return }
                        DispatchQueue.main.async { finish(error == nil ? result?.bestTranscription.formattedString : nil) }
                    }
                    DispatchQueue.main.asyncAfter(deadline: .now() + 18) { finish(nil) }
                }
            }
            if SFSpeechRecognizer.authorizationStatus() == .notDetermined { SFSpeechRecognizer.requestAuthorization(begin) }
            else { begin(SFSpeechRecognizer.authorizationStatus()) }
        }
    }

    @objc func speak(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard self.recording == nil, let text = call.getString("text"), !text.isEmpty, text.count <= 450 else { call.resolve(); return }
            let gender: AVSpeechSynthesisVoiceGender = call.getBool("female") == true ? .female : .male
            let voices = AVSpeechSynthesisVoice.speechVoices().filter { $0.language.hasPrefix("ar") && $0.gender == gender }
            let local = voices.filter { $0.language == "ar-SA" }
            guard let voice = (local.isEmpty ? voices : local).max(by: { $0.quality.rawValue < $1.quality.rawValue }) else { call.resolve(); return }
            let synth = AVSpeechSynthesizer()
            self.recording = synth
            let utterance = AVSpeechUtterance(string: text)
            utterance.voice = voice
            let url = self.folder.appendingPathComponent(UUID().uuidString + ".wav")
            var writer: AVAudioFile?
            var done = false
            let lock = NSLock()
            func finish(_ success: Bool) {
                let duration = writer.map { Double($0.length) / $0.processingFormat.sampleRate } ?? 0
                writer = nil
                let data = success && duration > 0 && duration <= 65 ? try? Data(contentsOf: url) : nil
                try? FileManager.default.removeItem(at: url)
                DispatchQueue.main.async {
                    if self.recording === synth { self.recording = nil }
                    if !success { synth.stopSpeaking(at: .immediate) }
                    if let data, data.count <= 8_388_608 { call.resolve(["data": data.base64EncodedString(), "duration": duration]) }
                    else { call.resolve() }
                }
            }
            synth.write(utterance) { buffer in
                lock.lock(); defer { lock.unlock() }
                guard !done, let pcm = buffer as? AVAudioPCMBuffer else { return }
                guard pcm.frameLength > 0 else { done = true; finish(true); return }
                do {
                    if writer == nil {
                        writer = try AVAudioFile(forWriting: url, settings: pcm.format.settings, commonFormat: pcm.format.commonFormat, interleaved: pcm.format.isInterleaved)
                    }
                    try writer?.write(from: pcm)
                } catch { done = true; finish(false) }
            }
            DispatchQueue.main.asyncAfter(deadline: .now() + 12) {
                lock.lock(); defer { lock.unlock() }
                if !done { done = true; finish(false) }
            }
        }
    }
}
