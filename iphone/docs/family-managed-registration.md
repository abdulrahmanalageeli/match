# Family-managed registration

Status, 2 December 2026: on main, and the migration is applied to the live marriage project (`wupkifqbwhhebwrgvwai`). The live account state now reports `user.familyRegistration`, so the entry shows on the first registration step once the web or app build that contains it is running.

A relative (father, mother, brother, sister or another relative) can register an adult family member and manage the profile for them. These are the profiles shown as «حساب عائلي · بإدارة والدته» in Discovery rows, the profile sheet and chat. This is separate from «جسر الأهل» (`family-bridge.md`), which invites a guardian into an existing member's conversation.

## What the relative sees

1. On the first registration step, under «رجل» and «امرأة»: «وليّ أمر أو أحد الأهل؟ · سجّل لابنك أو ابنتك أو أحد أقاربك.»
2. «تسجّل لمن؟» with «رجل من أهلي» and «امرأة من أهلي». «أسجّل لنفسي» returns to the personal registration and keeps nothing.
3. «وش صلتك به؟ / بها؟» with five relations and one required attestation: «أسجّل بعلمه وموافقته، وعمره ١٨ عامًا أو أكثر.»
4. The normal registration follows, including Luna's session. The identity steps are reworded about the family member («وش اسمه؟», «عمرها وإقامتها»). Later chapters keep their wording and carry one line at the top: «تجيب عن سارة · أجب بما يمثّلها هي.»
5. The adult consent reads «أسجّل عن قريبي البالغ بعلمه وموافقته» instead of «أستخدم الحساب لنفسي».
6. The final review previews the card with the family line exactly as members will see it.

## Rules

- The relation is chosen once, at the first submission, with attestation `family-managed-v1`. It cannot be changed or removed in the app.
- A personal account cannot be converted into a family-managed one. Both cases point the member to support.
- Every family-managed registration goes to manual staff review with the reason `family_managed`. Staff see: «حساب عائلي سجّله أحد الأقارب. تحقّق من علم صاحب الملف وموافقته قبل القبول.»
- Matching, scoring, answer IDs, consent records and privacy rules are unchanged. The relative's identity is not stored; only the relation is.
- A man's profile still requires his own photo, as in a personal registration.
- A withheld or redacted card says nothing about the account being family-managed.

## Where it lives

| Part | Location |
| --- | --- |
| Wording and relation labels | `src/family/managed.ts` |
| Entry, who and relation steps | `src/onboarding/SignupBasicsSlides.tsx`, `src/family/family-registration.css` |
| Family line in later chapters | `src/onboarding/GuidedApplication.tsx` |
| Draft fields and profile mapping | `src/onboarding/draft.ts`, `src/onboarding/persistence.ts` |
| Server | `supabase/migrations/20261202130000_family_managed_profiles.sql` |
| Staff label | `admin/src/Dashboard.tsx` |

## Deployment order

Done on the live project on 2 December 2026; the order matters for any other environment.

1. Review and apply the migration. It adds `marriage.member_family_managers` and wraps `apply_profile`, `profile_json`, `member_card`, `registration_review_reasons`, `member_state` and the draft allowlist in `onboarding_draft`.
2. `marriage_state()` then returns `user.familyRegistration: true`. The app shows the entry only when it sees this flag (always in demo and fixtures), so an older database never receives a draft or application it would reject.
3. Ship the app and admin builds in either order after step 1.

## Checks

- `supabase/tests/family-managed.test.mjs`: attestation required, relation immutable, no conversion of personal accounts, card wording for both genders, redacted card untouched, manual review, draft fields, table closed to every role.
- `src/onboarding/family-managed.test.mjs`: wording, relation labels matching the server, profile mapping.
- `tests/family-registration.browser.mjs`: gating, the two family steps, validation, reworded identity, Back, and the family line at 390 and 375 pixels.

## Open decisions

- Manual review for every family-managed registration is a product choice and can be relaxed in `registration_review_reasons`.
- Luna's prompts, the compatibility questions and the personality statements still address the reader in the second person. The family line tells the relative whose answers these are; a full third-person rewrite was not done.
- The Arabic wording has not been reviewed by a native editor.
- Live checks so far are read-only: every existing member card is unchanged by the wrapper, the new functions match the repository byte for byte, and no family account exists yet. No family registration has been submitted against the live backend, and nothing was tested on a device.
