# Wudayn member app interaction audit

The pass covered the React member app, its Capacitor iOS shell and the website that shares its markup. The recordings use fictional profiles and messages. [Touch regression](../tests/native-touch.browser.mjs)

## Findings and implementation

| Priority | Surface and observed cause | Change |
| --- | --- | --- |
| High | Selection, callouts and tap feedback were suppressed in shared `src/design.css`. The rules applied to the website as well as the app. | `src/main.tsx` now installs the policy in `src/mobile/nativeTouch.ts` and `nativeTouch.css` only when Capacitor reports native iOS. Website text selection and link behavior keep browser defaults. |
| High | The chat stylesheet excluded every bubble from selection. The hold handler also took over the browser context menu on message text. | On iOS, holding an eligible message opens Wudayn actions. Members can select a passage in the focused bubble or copy its full text. On the website, ordinary selection and the browser menu work on that text. `Community.tsx`, `SwipeReply.tsx` and `MessageFocus.tsx` use existing message permissions. Quoted controls and media previews stay inert while the menu is open. |
| High | The directory profile button covers the name and avatar but is visually empty. Painting the button alone gives no visible acknowledgement. Individual controls also had different press-cancellation behavior. | The shared press state paints the visible profile group. Movement, scrolling, pointer cancellation, a second finger and loss of window focus clear the press. A compatibility click from a canceled gesture cannot open the row. Keyboard and assistive activation stay available. |
| High | Guided and manual personality questions used separate controls. Numeric manual targets and guided choices conveyed the same answer using different visual languages. | Both use `src/interview/AnswerScale.tsx`. The five verbal choices share a surface, the chosen response fills burgundy, and each target is at least 44 CSS pixels on both tested widths. The control announces each full catalog label and its pressed state. RTL arrows move focus, Home and End reach the endpoints, and Space or Enter commits. |
| Medium | Twenty-one unguarded hover rules could retain a mouse-style highlight on touch surfaces. Touch focus, default dragging, callouts and small editing fonts also varied across screens. | Hover styles now check pointer capabilities. The native policy suppresses browser chrome on controls, provides visible keyboard focus, preserves editing menus, and applies a 16-pixel floor to small text inputs. Native link previews are disabled in `MarriageBridgeController.swift`. |
| Medium | Scrollable sheets and the chat log can meet the outer document at an edge. A help preview allowed a vertical pan but excluded pinch zoom. | Shared sheets and the chat log declare their scroll ownership. The native root contains overscroll and declared nested regions contain chaining. The help preview permits pinch. The viewport permits zoom. Deliberately owned gestures such as the crop handle and recording button retain their own policies. |
| Medium | Member-authored profile prose was caught by the same selection rule as buttons and tabs. | The visible biography and published prompt answers explicitly permit selection. Profile actions, headings and tabs keep the app touch policy. |

Shared press feedback uses ordinary button activation. Focus and editability survive touch input, reduced motion omits press compression, and the existing haptic bridge observes the member’s preference. Haptics acknowledge committed choices through `src/feedback/haptics.ts` and `NisfaynFeedbackPlugin.swift`.

## Personality control

Three directions used the same real Arabic statement and answer set.

| Direction | Interaction | Decision |
| --- | --- | --- |
| Connected verbal segments | Compare all five answers together and tap once. | Implemented. It leaves room for adjacent statements and shows the current answer without reopening anything. |
| Disclosure list | Open the current answer to read five full descriptions. | Gives longer wording room. Reopening the list adds a step for each statement. |
| Stepped slider | Drag a thumb or use keyboard steps. | Compact, but members must explore the track to discover the intermediate labels. |

Current statements ask how closely the statement resembles the member. Earlier versions used frequency wording for the middle responses. Each renderer uses the appropriate catalog. Existing A–E answer codes still resolve to the same five ordered scores, including reverse-scored items. This work changes presentation and preserves stored answers and matching weights.

## Verification

| Surface | Evidence |
| --- | --- |
| Website entry and reload | The built app rendered its Arabic opening controls, with no page error or horizontal overflow at 390 pixels. The browser kept its own interaction policy through reload. |
| Registration and Luna | Recorded text selection and replacement, RTL composition, keyboard focus and forward navigation. Verification checked the computed input size. |
| Personality and sheets | Matched screenshots at 320 × 568 and 390 × 844 cover grouped Luna questions, current manual questions and earlier questionnaires. At 200% text size, the control reflows vertically on the narrow phone. The recording shows changing selection, RTL keyboard operation and both an interrupted and a completed sheet dismissal. The full hybrid browser test also checked the 46-answer and conditional or historical 44-answer paths, revision and resuming. |
| Discovery and profile | Recorded a scroll beginning on a profile control, followed by a deliberate tap, selection of published prose and return to the directory. A separate profile recording exercises two-finger pinch zoom. |
| Compatibility report | Recorded scrolling inside the report index, opening a reading and switching to its methodology. |
| Member chat | Recorded holding a bubble, selecting a word in the focused version, copying the whole message, pasting into the composer and tapping Send twice. The fixture received one message. The separate website recording exercises normal selection and context-menu behavior. |
| Notifications and settings | Recorded canceling an interaction and then following a notification to the right chat. Recorded opening a settings section, closing it by keyboard and holding its label. |
| Navigation and recovery | Browser edge-back regressions passed at 375 and 393 pixels, including canceled gestures, modal ownership and protection of an unsent draft. Automated checks cover notification routing, onboarding drafts, keyboard viewport, chunk and read recovery, account recovery, call retry cancellation, and membership billing and restoration logic. |

The shared touch regression ran in Chromium and desktop Playwright WebKit at 320 × 568. It exercises interrupted and repeated input, virtual activation, focus, editing, text selection, dragging, and the separate web policy. Chromium also exposes the computed nested overscroll rule. The recordings use actual browser input against application components with local fixtures. They enable the iOS policy explicitly where indicated.

One fresh local Chromium load reached an observed actionable control in 249 ms and a reload in 125 ms. These are fixture-hosted website observations from one run, including the test observer. They do not measure native startup or establish a before-and-after speed improvement.

## Device acceptance still open

An installed Capacitor build and a connected iPhone or iOS Simulator were unavailable on this Windows host. The remaining release check is to repeat the recorded journeys on iOS with VoiceOver and larger accessibility text, feel the haptics, and observe the real keyboard, selection handles, pinch and elastic scrolling in WKWebView. Also check background and foreground transitions, real notifications, CallKit, StoreKit and permission prompts on a test account. Those OS interactions cannot be signed off from a desktop recording.
