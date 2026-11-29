# Wudayn native performance candidate

Directory rows open the profile on the activating click. The recommendation card keeps its shared-portrait entrance and Back still returns to the selected directory row. A live profile opens its navigation shell while the existing access check runs. The profile component owns heading focus when access is granted. The relationship action keeps its existing placement.

The Conversations list draws its two existing decorative curves as SVG, including their stroke animation, easing, parallax and reduced-motion state. This removes the work of mounting and releasing a Skia canvas on every visit to this tab. Tab navigation still unmounts the outgoing screen. This change applies to the conversation list header. The message thread has its plain background.

## What the measurements cover

The comparison baseline is local Git commit `e337126b132398f5b54a47b86707fdba56789d08`, built on main `3e4537dc` with the reviewed audit fixes integrated. Each build used the same production-bundled demo fixtures, mobile Chromium 158.0.8127.89, a 390 × 844 touch viewport, fictional member `wp01`, local assets and a blocked external network. Runs used the order baseline, candidate, candidate, baseline. Each started a fresh browser with one excluded warm-up per interaction series and 24 recorded interactions. The mixed tab series alternated destinations. The evidence package contains the candidate Git revision, four raw JSON files, and pooled and per-run summaries.

Each cell below gives **median / p95 / maximum**, in milliseconds. DOM time ends when script can observe the requested state. Frame time ends at the first animation-frame callback that sees it. Both start from a trusted input event timestamp within the browser. The display, native touch delivery, actual navigation on a live account and WKWebView compositing require separate device measurements.

| Interaction | Samples per build | Baseline DOM | Candidate DOM | Baseline frame | Candidate frame |
| --- | ---: | ---: | ---: | ---: | ---: |
| Profile handoff starts | 48 | 32 / 57.1 / 88.3 | 63.6 / 105.4 / 149.8 | 54.8 / 98.8 / 120.4 | 67.2 / 111.8 / 160.5 |
| Directory profile appears | 48 | 86.6 / 153.6 / 176.1 | 63.6 / 105.4 / 149.8 | 93.6 / 162.7 / 188.2 | 67.2 / 111.8 / 160.5 |
| Tab content and selection | 48 | 14.6 / 25.7 / 28.3 | 18 / 28.9 / 38.8 | 32.3 / 65.9 / 83.8 | 24.6 / 38.3 / 47.8 |
| Chats → Notifications | 24 | 14.6 / 25.7 / 28.3 | 20.1 / 32.3 / 38.8 | 25.4 / 49.3 / 58.5 | 29.1 / 47.4 / 47.8 |
| Notifications → Chats | 24 | 14.3 / 22.2 / 25.9 | 11.9 / 22.7 / 23 | 39.8 / 66 / 83.8 | 15.2 / 28.7 / 29.8 |
| Pressed state | 48 | 7.3 / 9.7 / 10.9 | 7.4 / 10.9 / 11.2 | 10.2 / 12.7 / 13.7 | 10.6 / 13.9 / 14.2 |
| Questionnaire selection | 48 | 9 / 13.8 / 20.4 | 10 / 14.1 / 16.6 | 10.8 / 16.6 / 25.1 | 12.8 / 17.6 / 20.8 |
| Sheet presented | 48 | 13.2 / 18.1 / 19.8 | 13.5 / 17.4 / 20 | 14.3 / 19.1 / 20.9 | 14.7 / 18.7 / 21 |
| Optimistic message | 48 | 18.8 / 25.9 / 29 | 18.2 / 25.7 / 26.8 | 19.8 / 27 / 30.5 | 19.1 / 26.7 / 27.9 |

## Interpretation

- The profile was visible to the frame observer earlier in both candidate runs. Baseline run medians were 96.2 and 91.7 ms. Candidate medians were 84.1 and 58.6 ms. The measured profile was the same public fictional portrait on every visit.
- The historical handoff probe accepted either a transition flag on the old directory or a mounted profile. Its baseline median of 54.8 ms included the outgoing directory. On the candidate both probes resolve to the actual destination, at 67.2 ms. Press feedback is measured independently.
- Three separately instrumented baseline visits waited 47.9–52.8 ms between registering the browser view transition and entering its update callback. Synchronous callback work took a further 38.7–57.1 ms. The candidate opens the same profile directly. Its heading, shell and available portrait appeared in the same DOM update. The fixture supplied the image locally. The trace cannot attribute all remaining mount cost to React, image decoding or compatibility computation.
- Opening Chats improved in both runs. Notifications had a mixed result. Its pooled frame median rose from 25.4 to 29.1 ms, while p95 fell from 49.3 to 47.4 ms. Rapid tab retargets ended on the requested destination with one selection marker and zero dock drift. The results support changing the Chats artwork renderer and keeping the navigation architecture.
- Browser regressions covered delayed or denied authorization, protected portraits, focus restoration, history, queued updates and lost acknowledgements. Sheet interruption produced zero initial position and opacity jump in all four runs. With 250 mounted messages the page had one document pointer-down, 15 visibility and two window-blur listeners, the same as with 50 messages. Five closes returned to zero mounted rows.
- The 149 original targeted regressions and all 919 member unit tests passed with zero skips. The latter includes the focused cases. Two stale test harnesses were updated for current hooks and startup modules. The Arabic SMS and support test preserved a leading zero and issued a single request across a simulated 65-second suspension.

## TestFlight handoff

The production member build passed TypeScript, icon validation, Vite bundling and Capacitor iOS sync. All 184 built assets matched their copies in the native project by SHA-256. The evidence package contains their manifest and the exact Git source delta from main.

Use the manual `nisfayn-testflight` workflow on the recorded candidate revision. Its Mac signing step assigns the actual build number and signs the app and MessageReceipt extension. The candidate targets `com.blindmatch.marriage`, marketing version 1.0, iOS 16 minimum. Record the assigned build number and tester devices before running [the 14 TestFlight journeys](testflight-native-acceptance.md). All device journeys are pending. Priorities include actual touch-to-display timing, protected screenshots and app switcher, Arabic keyboard and AutoFill, accessibility, background notification delivery, CallKit and StoreKit recovery.

## Reproduce the timing

From each revision's `iphone/` directory, run `node tests/interaction-latency.browser.mjs` with its locked frontend dependencies, Chrome, and an installed Playwright module. Point `NISFAYN_PLAYWRIGHT_MODULE` to the module when it lives outside the project. `WUDAYN_METRIC_BUILD` names the bundle directory under `.tmp/native-edge-audit`. Set `WUDAYN_METRIC_BUILD_ONLY=1` to build it first. For repeated sampling, unset that variable, set `WUDAYN_METRIC_REUSE_BUILD=1` and choose a separate `WUDAYN_METRIC_OUTPUT` JSON filename per run. Run the two builds serially under the same conditions.
