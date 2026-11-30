# Evidence, scoring and automation

Default widths are 320×568, 375×667, 390×844 and 430×932. Exercise relevant safe insets instead of assuming desktop viewport edges equal device boundaries. Open both screenshots at each significant width. Capture default, filled, invalid and keyboard states for forms, loading/empty/error for live lists, and open/selected/back states for interactions. Verify long Arabic, text scaling, focus order, keyboard activation, contrast, screen reader names, touch targets, scrolling, and reduced motion. For unstable or animated work, use actual interactions and timed captures or recordings with a stable anchor. Verify system behaviors on device or simulator where available and identify the gap explicitly.

## Rubric

| Key | Weight | Evidence to inspect |
| --- | ---: | --- |
| native | 20 | Native hierarchy, anchored chrome, safe insets, intentional transitions, keyboard and touch feedback |
| composition | 15 | Focal point, visual weight, whitespace serving the task, compact relation to next action |
| typography | 15 | Arabic hierarchy, legibility, RTL, weights, spacing, mixed direction |
| controls | 10 | Hit area, focus, selection, error ownership, disabled and pending state |
| artwork | 10 | Originality, resolution, cultural fit, scale and supporting role |
| usability | 10 | Clear task, meaningful grouping, discoverable exit and recovery, reachable CTA |
| brand | 10 | Existing identifiers, color, tone, premium Saudi context |
| responsive | 5 | Narrow and wide layouts, keyboard, accessibility and large text checks |
| consistency | 5 | Cohesion with adjacent shipped Wudayn screens |

Calibrate 6–7 as recognizable but visibly compromised, 8 as polished with a specific material weakness, 8.5 as strong with only small issues, 9 as consistently excellent under matched comparison, and 10 as exemplary across tested states. Cite the exact image, region and observed behavior for every score. Only genuinely irrelevant categories may be marked not applicable with a reason. Untested applicable criteria are unverified. Normalize scores over rated applicable weights and show that coverage when incomplete. Never round up across the gate. Treat blocked consent or progression, clipped required inputs, broken RTL entry, inaccessible actions and privacy violations as critical.

## Tools

Start the local demo from the clean commit or worktree you intend to review. Existing test fixtures use real app components and fictional inputs. Use `iphone/tests/fixtures/{registration,explore,profile,chat-privacy,settings,edge-assessment}-qa.html` for common surfaces. Read the relevant existing browser test for stable selectors and routes first.

- `node <skill>/scripts/capture.mjs <scenario.mjs> <new-iteration-dir>` uses the installed Playwright driver (`NISFAYN_PLAYWRIGHT_MODULE` or a module resolvable from the scenario). See `scripts/identity.scenario.mjs` for route, ready selector, optional init/prepare and required controls. Add scenario actions for the actual interaction. Record anchors that must remain fixed. Geometry checks catch viewport overflow, hidden/edge-clipped required controls and delayed anchor drift. They do not detect all ancestor clipping or prove usability. Scroll and inspect real results.
- `node <skill>/scripts/evidence.mjs pair <baseline-dir> <iteration-dir> <new.html>` pairs the same state and viewport. Keep the HTML near the original captures and open the full images as well.
- `node <skill>/scripts/evidence.mjs regress tests/registration-layout.browser.mjs tests/registration-keyboard.browser.mjs` runs existing focused checks from `iphone/`. Pick the nearest suite. Examples include `discovery-refinement`, `chat-composer`, `signup-slides`, `settings-subpages`, and `interview-hybrid`. Run `npm run typecheck` where relevant. Do not treat a broad suite as a substitute for the requested states.
- `node <skill>/scripts/evidence.mjs validate <report.json>` checks files, iteration history, evidence coverage, weighted score and required checks. Exit 2 means incomplete, exit 1 means invalid evidence. It cannot verify that a person really opened or judged a screenshot.

## Report contract

Keep each candidate and its raw captures in an immutable iteration folder in an appropriate non-public location. Paths in the report are relative to the report file. Record `scope`, benchmark and finding as `benchmark`, `baseline` directory, `baselineInspection`, `requiredStates`, `requiredWidths`, and `selected` iteration ID. If a new state did not exist in baseline, describe that in the comparison. Each item in `iterations` has:

- `id`, `directory`, and `observations` with `weaknesses`, `changes`, `improvements`, `regressions`.
- `review` with `inspection` and `independence` (include the blind review or why unavailable), and `criticalDefects` as a list.
- `scores` keyed by the nine IDs above. Each rating uses `{ "score": 8, "reason": "...", "images": ["name-empty-390x844.png"] }` or `{ "status": "unverified", "reason": "..." }`. Use `not-applicable` only with a justification.
- `functional` and `accessibility` each with `status` and `evidence`. Use pass only after performing the relevant checks. Save individual reviewer scores and prior images outside public build paths.
