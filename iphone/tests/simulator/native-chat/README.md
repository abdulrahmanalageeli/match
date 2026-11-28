# Wudayn iPhone chat comparison

Open the two conversations from the preview menu. Both start with the same fictional Arabic thread, portrait, photo and voice note. The first opens Wudayn’s React chat inside Capacitor. The second uses a UIKit message list and a growing text view attached to the iPhone keyboard.

Try quoting the last message, writing two lines, and dragging the keyboard down. Scroll back in the thread and tap the incoming-message control in the header. Leave through Back and reopen the same conversation to check your draft, quote and reading position. The native screen supports swiping a message to reply. Reset from the menu to repeat a comparison.

The preview uses local data and a separate bundle identifier. The native prototype covers text and quoted replies, photo display, voice playback and in-session draft recovery. Recording and uploading attachments, live delivery, cross-launch persistence, privacy enforcement and relationship permissions need their own integration and verification before a member rollout.

## Try the recorded build

Download the `wudayn-chat-comparison` artifact from the QA branch’s GitHub Actions run. Unzip `Wudayn-Chat-Preview.zip`, boot a compatible iPhone Simulator on an Apple silicon Mac, and drag `App.app` onto it. The raw recordings, screenshots and XCTest observations are alongside the app. The `watch-chat-iPhone-17` and `watch-chat-iPhone-16e` artifacts contain the real-speed comparisons and the two full conversations trimmed to the recorded trial.

## Run locally on a Mac

Run these commands from `iphone/` with Node 22, Xcode and the `xcodeproj` gem installed.

```sh
npm ci
node tests/simulator/native-chat/build-web.mjs
ruby tests/simulator/native-chat/prepare-project.rb
ruby tests/simulator/native-chat/add-comparison-ui-tests.rb
open .tmp/chat-comparison/App.xcodeproj
```

Select an iPhone simulator and the **App** scheme, then run the Debug build. The branch workflow also enables the software keyboard and runs each XCTest with a fresh recording.
