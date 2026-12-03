# Family Bridge — جسر الأهل

Status, 3 December 2026: simplified. A member invites a relative with a link from inside an accepted introduction; the relative types a name and is in. There are no family accounts to create, no usernames, passwords, recovery keys or connection codes, no member approval of a link, no staff approval, and no roster vote. Migration `20261203170000_family_bridge_simple.sql`, Edge Function `family-join`.

Family Bridge is separate from family-managed registration (`family-managed-registration.md`), where a relative registers and runs the profile.

## How it works

1. **Member, inside the introduction.** The chat's journey or tools open «جسر الأهل». The screen shows the room as a majlis: «أهلك» on one side and «أهل {name}» on the other, three places each. Tapping «ادعُ» asks who («أبي، أمي، أخي، أختي، قريب آخر») and sends a link through the iPhone share sheet (WhatsApp, Messages). Without a share sheet the link is shown to copy.
2. **Relative, on the web.** The link opens `/?family=1#invite=<token>` on the public web app. The page says who sent it and asks for a name as the family should see it. One tap joins. The Edge Function creates a private sign-in for that browser (internal alias, random password never shown) and returns a session.
3. **The room.** One room per introduction, «غرفة الأهل». It opens once both members have invited at least one relative; inviting your own family is your consent. Both members are always in it. Relatives see the room's messages and the names in it, never the couple's chat, photos, passport or answers.

Places waiting on a link show «لم يفتح الرابط بعد» with «رابط جديد» (replaces the old link) and «إلغاء». A link is valid for 7 days and one person.

## Leaving and stopping

- A member removes someone they invited: that person leaves the room; their messages stay for everyone else; their sign-in ends.
- A relative leaves for themselves, or deletes their data («حذف بياناتي»).
- Staff can stop one relative from Admin → جسر الأهل (owner or reviewer, with MFA). Only that person leaves; the room stays.
- «إيقاف مشاركة الأهل» closes the room for everyone and cancels unused links. Ending the introduction or a block closes it too. A new invitation starts a new room with no old history. Closed rooms and their messages are purged after 30 days.

A relative who changes phone or loses the session asks for a new link; there is nothing to recover.

## Server

| Part | Where |
| --- | --- |
| Commands `match_state`, `invite`, `remove_relative`, and `consent:false` cleanup | `marriage.family_command` (wraps `family_command_before_simple`) |
| Joining (service role only) | `public.family_join(account_id, invite_token, display_name)` |
| Who sent a link (anon) | `public.marriage_family_invite(invite_token)` — inviter's display name and relation only |
| One person leaves instead of the room closing | `family_close_link_rooms`, `family_close_reviewed_link` now mark that participant as left |
| Sign-in creation and session | `supabase/functions/family-join`, `_shared/family-join.ts` |

The retired commands (`register`, `invite_link`, `claim_link`, `approve_link`, `create_room`, `approve_room`, `accept_room`) return «تغيّرت طريقة إشراك الأهل». Existing tables, the chat (`messages`, `send`, `read`), `leave_room`, `export` and `delete_family`, push notifications and the 30-day purge are unchanged. `guardian-access` and its tables remain deployed but no screen uses them.

Rate limits: joining reuses `family_access_limit('register', …)` scoped to a hash of the invitation (3 per link per hour), 8 per network and 50 globally per hour.

## Client

| Part | Where |
| --- | --- |
| Member screen (majlis, invite sheet, link fallback, room) | `src/family/FamilyBridge.tsx`, `family-seats.css` |
| Relative's page | `src/family/GuardianPortal.tsx` (route `?family=1`) |
| Types, labels, link and share text | `src/family/model.ts` |
| Relative session, preview and join | `src/family/client.ts` |

Native builds have no web origin, so links use `familyPublicOrigin` (`https://nisfayn-preview.vercel.app`) unless `VITE_MARRIAGE_FAMILY_PUBLIC_URL` is set. Set it when a custom domain exists. The secret stays in the URL fragment.

## Checks

- `supabase/tests/family-bridge.test.mjs` (with `family-fixture.mjs`): invite and join, single-use and expiry, three per side, replace and cancel, removal and staff stop keep the room, stop and block close it, relative deletion and purge, tester pair, grants.
- `tests/family-join.test.mjs`: input rules, fresh sign-in bound to the invitation, fail-closed limits, cleanup on a rejected invitation.
- `tests/family-client.test.mjs`: link and share text, payload limits, local demo, relative session isolation.
- `tests/family-bridge.browser.mjs` on `tests/fixtures/family-bridge-qa.html`: member invite to open room, removal, stop control, relative join, expired link, 320–430 px with no sideways scroll. Screens land in `.tmp/family/after`.

Not yet verified: the iPhone share sheet from the native app, and a real relative joining against the live project.
