# Wudayn design standards

Wudayn is a serious Saudi marriage app. Use its established paper canvas, dark ink, burgundy for primary actions, muted rose for secondary states, and subtle separators. Establish hierarchy through Arabic typography, spacing, and alignment. Preserve the distinct patterns for editorial entry, grouped choices, review, and conversation. Keep profile facts and member writing on the page surface.

## Native iOS and Arabic RTL

- Keep safe-area ownership singular. Verify the action above the keyboard and home indicator, including scrolling to the last required control. Keep shared chrome steady during transitions. Verify rapid repeats, back, interruption, and system/app Reduce Motion.
- Give primary controls usable targets of at least 44pt where applicable. Verify press, selection, focus, disabled, pending, and error. A drag that becomes scrolling must not activate a control. Keep useful copying and editing while eliminating unintended WKWebView UI.
- Start with `iphone/src/design.css`, `typography.css`, and `arrivalSurfaces.css`. UI uses Tajawal with system fallbacks and chat uses the system stack. Use logical start/end, persistent labels, readable Arabic line height, and natural Saudi wording. Check mixed-direction numbers and Latin references, long names, larger type and caret placement. Never shrink critical type to fit.

## Artwork, privacy and performance

The Circle informs tactile matte ceramic, fabric folds, soft shadows and architectural negative space. Use original Wudayn art. Human scenes support identity and conversation, abstract objects support intentions and Luna, and architectural motifs support entrance and motion. Give dense questions and keyboard states the space they need. Reserve asset dimensions and compress raster illustrations. Avoid repeated generic hero compositions, oversized textures and continuous decorative animation.

Use fictional or approved redacted data. Preserve consent, private storage, RLS, access gates and fixture/live separation. Keep screenshots and reports outside public assets. Audit image decode, font swaps, late layout shifts, stale screens and rendering cost. Mobile Chromium cannot prove WKWebView keyboard behavior, haptics, VoiceOver or system gestures. Use a physical iPhone or simulator where appropriate and label what was exercised.
