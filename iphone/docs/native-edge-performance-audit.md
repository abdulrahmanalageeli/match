# Wudayn native experience and performance audit

This pass exercised the existing React/Capacitor member app under interruption, delayed delivery and repeated use. It found defects in sheet dismissal, long conversation handling, network recovery, notification routing, authentication and checkout. The slowest measured journey was opening a member profile. Native-device acceptance remains open.

## Individual interaction latency

| Interaction | Median | p95 |
| --- | ---: | ---: |
| Touch down to visible press state | 9.8 ms | 12.8 ms |
| Release to selected personality answer | 14.3 ms | 16.7 ms |
| Open sheet to visible presentation state | 11.8 ms | 16.2 ms |
| Switch member tab, content and marker | 39.0 ms | 73.9 ms |
| Start the profile handoff | 58.6 ms | 79.9 ms |
| Arrive at the destination profile | 100.5 ms | 128.7 ms |
| Send to optimistic chat bubble | 18.7 ms | 27.8 ms |

The table is the final rerun after the discovery fixes. Each row has 24 trusted-input samples after one excluded warm-up. The fixture used production-bundled member components, mobile Chromium at 390 × 844, the iOS touch policy and local fictional data. The endpoint is the first animation-frame callback observing the expected state. Physical display timing, OS input delivery and native protected-photo drawing require a device. The optimistic send used an 800 ms acknowledgement delay. Tab DOM state changed in 19.8 ms at the median and 25.2 ms at p95. In both runs tab and profile presentation were slower than selection or sheet opening. The first run measured 150.1 ms at p95 to reach the profile. Run-to-run variation precludes attributing that difference to the directory fix. [Final raw samples](native-experience-evidence/interaction-metrics.json) · [First run](native-experience-evidence/interaction-metrics-first-run.json)

## Defects verified and corrected

| Priority | Reproduction and effect | Implemented correction |
| --- | --- | --- |
| High · StoreKit delivery | Return a purchase or restore callback after changing accounts, or invalidate the active account while the verification response is pending. The foreground handler could submit through the new session or proceed to finish and navigate after the update returned no accepted state. Both regression cases failed before the fix. | The handler checks the initiating session before delivery and the confirmed member after delivery. A stale result leaves the transaction recoverable. A settled transaction respects a newer navigation destination. User cancellation returns to checkout quietly, and a pending purchase displays a waiting notice. |
| High · Chat recovery | Send eight additional change signals for a message while the first read is held. The original thread dropped the subsequent invalidations and kept a deleted message visible. A successful read arriving after the offline event could also re-enable Send. | The thread coalesces the burst into one follow-up read and checks current connectivity before publishing success. The rendered test showed the deletion, kept the next draft, and reconciled a lost acknowledgement with one send attempt and one visible message. [Chat recovery evidence](native-experience-evidence/recovery-browser.json) |
| High · Sheet interruption | Close a sheet 48 ms into its entrance. Opacity jumped from 0.683 to 1 and the surface jumped 5.62 CSS pixels. Two rapid Escape presses could leave the sheet invisible, mounted and impossible to reopen. | The exit takes its initial values from the current rendered sheet and backdrop. Native dialog close events reconcile the mounted state. The same test measured zero initial opacity and position discontinuity, and the sheet reopened. [Original measurements](native-experience-evidence/sheet-before.json) |
| High · Discovery mode change | Switch from recommendations to All profiles while holding the directory response for 450 ms. The directory initially displayed the two recommendations. Its results container then jumped 536 CSS pixels as the new list arrived. | Changes of mode or filter clear the old result scope before paint. The loading state occupies the result list itself, and a same-scope refresh can retain its authorized results. The first directory state held zero old rows, followed by 18 current rows. The largest shift entry on directory data arrival fell from 0.654 to 0.049. |
| Medium · Conversation memory and input dispatch | Each mounted message with actions attached three global listeners. At 250 messages the page had 251 document pointer-down listeners, 265 document visibility listeners and 252 window blur listeners. Every new pointer had to go through the redundant handlers. | A message observes cancellation only while its gesture is active and releases the listeners on interruption, completion or unmount. The three page counts at 250 messages were 1, 15 and 2. Five close cycles returned to zero mounted message rows and the original idle listener counts. [Before and after measurements](native-experience-evidence/render-memory.json) |
| Medium · Queued notifications | An unsupported queued event could keep the next valid notification action from being processed. | Unknown entries are consumed without routing. A supported action behind one is then delivered through its existing scoped path. Pending sends keep their retry and acknowledgement rules. |
| Medium · Authentication interruption | Apple and Google sheet cancellation reached the generic sign-in error path. The registration SMS screen counted timer callbacks, so time spent suspended while reading the message was effectively added to the resend delay. | The bridges distinguish user cancellation from provider errors. Authentication stops before requesting onboarding status on cancel. Four resend flows share an absolute deadline, pause timer work while hidden, and recompute on resume. A simulated 65-second interruption enabled resend without sending a second SMS. |
| Medium · Native form metadata and Arabic digits | The login identifier advertised a contact email, the support verification field lacked the one-time-code hint, and pasted Eastern Arabic digits were stripped on the registration code path. | Login now pairs a username hint with its email keyboard and password role. Support identifies the phone and code fields independently. Registration and support accept both Arabic digit sets. A browser test submitted a mixed-script code with its leading zero intact. Actual QuickType and password-manager suggestions still require iOS. |

## Rendering, memory and services

- **Cold discovery opening.** The original relationship action inserted a row above the feed and moved it down 52 CSS pixels. The action now appears in the existing header once the relationship reads finish. In mobile Chrome at 320 × 568 and 390 × 844, a 1.5-second delayed invitation moved the tabs, Luna and first profile by 0 CSS pixels. An empty response kept the same positions and created no action. The invitation opened the expected member’s pending request. Physical iPhone verification remains open. [Delayed invitation recording](native-experience-evidence/discovery-invitation-comparison.mp4) · [No-action recording](native-experience-evidence/discovery-none-comparison.mp4) · [Regression test](../tests/discovery-relationship-layout.browser.mjs)
- **Rendering under delayed assets.** Holding six fonts and four images kept the measured portrait at 44 × 44 CSS pixels and at the same coordinates through decode. The font-release window had a layout-shift sum of 0.00011. The portrait-release window had zero. These figures apply to the asset-release windows only. Two warm chat reopens showed current messages on the first sampled frame. A separately delayed reopen progressed from the existing loading skeleton to current messages, without an observed old message or false empty state.
- **Long histories.** Five pages contained 250 messages and 3,393 mounted elements. After explicit garbage collection, JavaScript heap measurements were 20.46 MB before the change and 20.25 MB after. Variation between runs exceeded this difference. Five close cycles ended with 87 live elements, zero conversation rows and approximately 13 MB of JavaScript heap. The confirmed improvement is the listener count. iOS resident memory, image textures, rendering hitches and a benefit from virtualizing the list remain unmeasured.
- **Navigation choreography.** Four rapid tab changes retained the same dock, one final selection marker, zero vertical drift and no remaining chrome animation. The profile handoff fixture used a fictional unprotected portrait. Device compositing, sensitive-image overlays and background snapshots need their own pass.
- **System integration.** Source inspection identified native date and file pickers, system keyboard hints, Apple and Google sign-in, device authentication, notification authorization, microphone permission, app-switcher shielding, CallKit and StoreKit. Installed Capacitor's external navigation delegate hands external top-level links to the OS. The checked-in entitlements include push and Sign in with Apple. Website-to-app credential association and third-party password-manager behavior were not demonstrated by this audit.
- **Adverse recovery.** The checks cover duplicate realtime invalidations, ambiguous send success, offline transitions, pending notification actions, revoked thread access, canceled voice retries, recorded account drafts and signed-purchase verification failure. They use controlled adapters and browser events. Real APNs ordering, device suspension and StoreKit approvals remain open. [Recovery scenarios](native-experience-evidence/recovery.md)

## Verification and handoff

The final TypeScript check and optimized demo build passed. All 149 tests in the final focused run passed with zero skips. The browser runs separately exercised real input against the member components with fictional data and controlled service responses. [Focused test output](native-experience-evidence/focused-tests.tap)

Run the following from `iphone/` with the project’s installed Node and browser dependencies. The browser scripts use local fixtures. Set `NISFAYN_PLAYWRIGHT_MODULE` and `PLAYWRIGHT_MODULE` to the installed Playwright module when it is outside the project.

```sh
npm run typecheck
node --experimental-strip-types --experimental-vm-modules --test tests/native-system-interruptions.test.mjs tests/membership-recovery.test.mjs tests/message-reaction-thread.test.mjs tests/notification-reply.test.mjs tests/swipe-reply.test.cjs
node tests/interaction-latency.browser.mjs
node tests/render-memory.browser.mjs
node tests/chat-interruption.browser.mjs
node tests/native-auth-inputs.browser.mjs
```

The TestFlight protocol covers device setup, reproduction, pass criteria, evidence capture and release-blocking outcomes. No signed build or physical iOS test was available on this Windows host. The local browser bundle uses demo mode. [SMS and input results](native-experience-evidence/auth-inputs.json) · [TestFlight device acceptance protocol](testflight-native-acceptance.md)
