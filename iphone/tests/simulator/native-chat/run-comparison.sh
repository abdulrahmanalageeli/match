#!/usr/bin/env bash
# Run from iphone/. Each mode has an independent result bundle, movie, and XCTest observations.
set -euo pipefail
: "${SIMULATOR_UDID:?}" "${COMPARISON_RESULTS:?}" "${COMPARISON_DERIVED_DATA:?}"
project=${COMPARISON_PROJECT:-.tmp/chat-comparison/App.xcodeproj}
out=$COMPARISON_RESULTS
scripts=tests/simulator/native-chat
mkdir -p "$out"
build=( -project "$project" -scheme App -configuration Debug -destination "platform=iOS Simulator,id=$SIMULATOR_UDID"
        -parallel-testing-enabled NO -derivedDataPath "$COMPARISON_DERIVED_DATA" CODE_SIGNING_ALLOWED=NO )
xcodebuild build-for-testing "${build[@]}" > "$out/build.log" 2>&1 || { tail -100 "$out/build.log"; exit 1; }

clock_now() { python3 -c 'import time; print(time.time())'; }
recorder=
stop_recording() {
  if [[ -n "$recorder" ]]; then
    kill -INT "$recorder" 2>/dev/null || true
    wait "$recorder" || true
    recorder=
  fi
}
trap stop_recording EXIT
failed=0
for mode in current native; do
  if [[ "$mode" == native ]]; then method=testNative; else method=testCurrent; fi
  printf '%s\n%s' 'يسعدني أن نتعرف أكثر.' 'وش أكثر شيء يهمك؟' | xcrun simctl pbcopy "$SIMULATOR_UDID"
  raw="$out/$mode-screen.mov"
  started=$(clock_now)
  xcrun simctl io "$SIMULATOR_UDID" recordVideo --codec=h264 "$raw" > "$out/$mode-recorder.log" 2>&1 &
  recorder=$!
  if ! xcodebuild test-without-building "${build[@]}" "-only-testing:ChatComparisonUITests/ChatComparisonUITests/$method" \
      -resultBundlePath "$out/$mode.xcresult" > "$out/$mode.log" 2>&1; then
    tail -100 "$out/$mode.log"
    failed=1
  fi
  stop_recording
  if [[ -d "$out/$mode.xcresult" ]]; then
    xcrun xcresulttool get test-results summary --path "$out/$mode.xcresult" > "$out/$mode-result.json" || true
    if xcrun xcresulttool export attachments --path "$out/$mode.xcresult" --output-path "$out/$mode-attachments"; then
      python3 "$scripts/export-comparison.py" "$mode" "$out" "$out/$mode-attachments"
    fi
  fi
  if [[ -s "$raw" && -s "$out/$mode-observations.json" ]]; then
    if ! swift "$scripts/trim-comparison.swift" "$raw" "$out/$mode.mp4" "$out/$mode-observations.json" "$started"; then
      failed=1
    fi
  else
    echo "$mode recording or observations missing" >&2
    failed=1
  fi
done
exit "$failed"
