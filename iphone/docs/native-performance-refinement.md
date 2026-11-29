# Wudayn native performance candidate

Directory rows open the profile on the activating click. The recommendation card keeps its shared-portrait entrance and Back still returns to the selected directory row. A live profile opens its navigation shell while the existing access check runs. The profile component owns heading focus when access is granted. The relationship action keeps its existing placement.

The Conversations list draws its two existing decorative curves as SVG, including their stroke animation, easing, parallax and reduced-motion state. This removes the work of mounting and releasing a Skia canvas on every visit to this tab. Tab navigation still unmounts the outgoing screen. This change applies to the conversation list header. The message thread has its plain background.

## What the measurements cover

The baseline is published main `3212a6d40d731c0aa5ce28dc353657e81d6616c1`, which independently integrated the native audit fixes and updated Discovery and Luna. The candidate changes two application components. Both builds used the candidate’s benchmark driver. Each build used the same production-bundled demo fixtures, mobile Chromium 158.0.8127.89, a 390 × 844 touch viewport, fictional member `wp01`, local assets and a blocked external network. Runs used the order baseline, candidate, candidate, baseline. Each started a fresh browser with one excluded warm-up per interaction series and 24 recorded interactions. The mixed tab series alternated destinations. The evidence package contains the candidate Git revision, four raw JSON files, and pooled and per-run summaries.

Each cell below gives **median / p95 / maximum**, in milliseconds. DOM time ends when script can observe the requested state. Frame time ends at the first animation-frame callback that sees it. Both start from a trusted input event timestamp within the browser. The display, native touch delivery, actual navigation on a live account and WKWebView compositing require separate device measurements.

| Interaction | Samples per build | Baseline DOM | Candidate DOM | Baseline frame | Candidate frame |
| --- | ---: | ---: | ---: | ---: | ---: |
| Profile handoff starts | 48 | 28.6 / 44.2 / 47.3 | 54.1 / 74.4 / 117.7 | 48.9 / 72 / 81.8 | 59.5 / 79.3 / 122.5 |
| Directory profile appears | 48 | 74.7 / 110.3 / 127 | 54.1 / 74.4 / 117.7 | 80.5 / 119.2 / 134.8 | 59.5 / 79.3 / 122.5 |
| Tab content and selection | 48 | 11.5 / 16.9 / 25.1 | 16.9 / 27 / 27.1 | 26.9 / 41.5 / 52.8 | 23 / 35.2 / 42.6 |
| Chats → Notifications | 24 | 12.2 / 15.1 / 25.1 | 17.5 / 27 / 27.1 | 18.4 / 26.1 / 41.5 | 26.1 / 39 / 42.6 |
| Notifications → Chats | 24 | 11.3 / 16.9 / 18.6 | 14.9 / 26.3 / 27 | 31.6 / 42.8 / 52.8 | 19.7 / 31.8 / 31.8 |
| Pressed state | 48 | 7 / 9.7 / 10.2 | 7 / 9.4 / 9.7 | 10 / 12.5 / 12.6 | 9.9 / 12.4 / 13 |
| Questionnaire selection | 48 | 9.1 / 11.7 / 14.6 | 9.5 / 12.8 / 13.8 | 10.7 / 14.1 / 17.9 | 12 / 16.1 / 16.6 |
| Sheet presented | 48 | 10.8 / 19 / 23 | 12.7 / 17.8 / 19.9 | 11.5 / 19.8 / 24.2 | 13.6 / 19.2 / 20.9 |
| Optimistic message | 48 | 13 / 20.5 / 24.1 | 14.2 / 25.3 / 32.8 | 13.7 / 21.3 / 25.7 | 15.2 / 26.4 / 34.5 |

## Interpretation

- The profile frame medians per baseline run were 83.1 ms and 79.8 ms. Candidate medians were 69.9 ms and 47.2 ms. The measured profile was the same public fictional portrait on every visit.
- The historical handoff probe accepted either a transition flag on the old directory or a mounted profile. The old marker could fire while the directory was still on screen. Both candidate probes now resolve to the actual destination. Press feedback is measured independently.
- Three separately instrumented baseline visits waited 26.0–27.6 ms between registering the browser view transition and entering its update callback. The synchronous update callback took 18.2–35.7 ms. The candidate opens the same profile directly. Its heading, shell and available portrait appeared in the same DOM update. The fixture supplied the image locally. The trace cannot attribute all remaining mount cost to React, image decoding or compatibility computation.
- Opening Chats took 31.6 ms at the pooled frame median on main and 19.7 ms on the candidate. In the reverse direction, the median moved from 18.4 to 26.1 ms and p95 from 26.1 to 39 ms. Per-run data in the CSV shows the variation. Rapid tab retargets ended on the requested destination with one selection marker and zero dock drift. The results support changing the Chats artwork renderer and keeping the navigation architecture.
- Browser regressions covered delayed or denied authorization, protected portraits, focus restoration, history, queued updates and lost acknowledgements. Sheet interruption produced zero initial position and opacity jump in all four runs. With 250 mounted messages the page had one document pointer-down, 15 visibility and two window-blur listeners, the same as with 50 messages. Five closes returned to zero mounted rows.
- The 149 original targeted regressions and all 942 member unit tests passed with zero skips. The latter includes the focused cases. The Arabic SMS and support test preserved a leading zero and issued a single request across a simulated 65-second suspension.
- Desktop WebKit 18.2 opened the profile, focused its heading, and returned focus to the same directory row. The Chats artwork settled on its two curves, respected Reduce Motion, and allowed an immediate switch to Notifications. The timing table uses Chromium only.

## TestFlight handoff

The production member build passed TypeScript, icon validation, Vite bundling and Capacitor iOS sync. All 184 built assets matched their copies in the native project by SHA-256. The evidence package contains their manifest and the exact Git source delta from main.

Use the manual `nisfayn-testflight` workflow on the recorded candidate revision. Its Mac signing step assigns the actual build number and signs the app and MessageReceipt extension. The candidate targets `com.blindmatch.marriage`, marketing version 1.0, iOS 16 minimum. Record the assigned build number and tester devices before running [the 14 TestFlight journeys](testflight-native-acceptance.md). All device journeys are pending. Priorities include actual touch-to-display timing, protected screenshots and app switcher, Arabic keyboard and AutoFill, accessibility, background notification delivery, CallKit and StoreKit recovery.

## Reproduce the timing

Using the candidate's benchmark driver on each revision, from the `iphone/` directory, run `node tests/interaction-latency.browser.mjs` with its locked frontend dependencies, Chrome, and an installed Playwright module. Point `NISFAYN_PLAYWRIGHT_MODULE` to the module when it lives outside the project. `WUDAYN_METRIC_BUILD` names the bundle directory under `.tmp/native-edge-audit`. Set `WUDAYN_METRIC_BUILD_ONLY=1` to build it first. For repeated sampling, unset that variable, set `WUDAYN_METRIC_REUSE_BUILD=1` and choose a separate `WUDAYN_METRIC_OUTPUT` JSON filename per run. Run the two builds serially under the same conditions.
