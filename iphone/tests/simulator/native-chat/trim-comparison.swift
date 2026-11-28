import AVFoundation
import Foundation

// Only trim the simulator launcher and test-runner teardown. Preserve the recorded timing.
let args = CommandLine.arguments
let input = URL(fileURLWithPath: args[1])
let output = URL(fileURLWithPath: args[2])
let observed = try JSONSerialization.jsonObject(with: Data(contentsOf: URL(fileURLWithPath: args[3]))) as? [String: Any]
guard let recordingStarted = Double(args[4]), let marks = observed?["marks"] as? [String: Double],
      let first = marks["start"], let last = marks["end"], last > first else { exit(1) }
let asset = AVURLAsset(url: input)
let start = max(0, first - recordingStarted - 0.4)
let end = min(asset.duration.seconds, last - recordingStarted + 0.25)
guard end > start, let session = AVAssetExportSession(asset: asset, presetName: AVAssetExportPresetHighestQuality) else { exit(1) }
session.outputURL = output
session.outputFileType = .mp4
session.timeRange = CMTimeRange(start: CMTime(seconds: start, preferredTimescale: 600),
                                duration: CMTime(seconds: end - start, preferredTimescale: 600))
let done = DispatchSemaphore(value: 0)
session.exportAsynchronously { done.signal() }
done.wait()
if session.status != .completed {
    fputs("Clip export failed: \(String(describing: session.error))\n", stderr)
    exit(1)
}
