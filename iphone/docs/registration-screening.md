# Registration screening

Added 2026-12-04. Screening helps the staff reviewer look at the right applications first. It does not admit or reject anyone: the only automatic effect is that contact details in profile text send the application to a person.

## What the applicant agrees to

The review step of a new registration has a second required box, after the honesty statement:

> **أوافق على حفظ بيانات طلبي لمراجعته** — يحفظ وُدَين كل ما أدخلته في التسجيل وحواري مع لونا، وطريقة تعبئتي للطلب، ليراجع الفريق الطلب ويدقّقه ويحسّن الخدمة. لا يظهر هذا لأي عضو.

Everyone sees it, flagged or not. The app sends `_registrationRecord: { agreement: 'registration-record-v1', signals }` with the application, and the server stores the agreement in `marriage.registration_record_consents`. The box appears only where the database provides screening (`user.registrationRecord` in the member state), so an app build that reaches a database without the migration behaves as before. An older app build that does not send the agreement can still submit; its applicant has no agreement on record, so staff see the server-computed signals only (no device counters, no interview analysis).

The entry agreement version (`wudayn-entry-2026-11-23-v3`) is unchanged. The privacy notice text is also unchanged and still needs a sentence about screening, worded by whoever handles legal (PDPL).

## Signals

| Stage | Signal | Source | Effect |
| --- | --- | --- | --- |
| Basics | Name is a placeholder, has digits, symbols or repeated letters | Server, from the private name | Shown to staff |
| Basics | Throwaway email domain | Server | Shown to staff |
| Basics | Phone or device linked to a suspended account | Server (`marriage.repeat_registration`) | Shown to staff as important; the existing `repeat_registration` follow-up is unchanged |
| Basics | Birth date or marital status changed three times or more | Device counter | Shown to staff |
| Criteria and cards | 60% or more of the cards answered in under a second (at least 8 cards, or 4 criteria) | Device counter | Shown to staff |
| Criteria and cards | The same answer on every personality statement | Server | Shown to staff |
| Criteria and cards | Three or more required criteria | Server | A neutral narrow-pool note; never counted against the applicant |
| Readiness | Next step, family involvement, a stated timeline, a next step in their own words | Server, from the readiness receipt and profile | Listed first in the panel; a positive signal |
| Profile writing | A number, link, handle, platform name or an invitation to talk elsewhere | Server (`marriage.screening_contact`) | **Holds the application**: adds `profile_contact_details` to the review reasons, so it goes to manual review |
| Profile writing | Text identical to another member's profile text | Server, exact fingerprint of normalized text of 40 characters or more; no AI | Shown to staff |
| Profile writing | A block of 300 characters or more pasted at once | Device counter | A neutral note |
| Interview | Intent, concreteness, consistency with the form, effort, red flags, each with the applicant's exact words | Worker, see below | Shown to staff; a quoted red flag marks the panel "needs a look first" |

Device counters are whole numbers kept in the browser's local storage for the draft owner and sent once with the application. No text, keystrokes or timings of individual answers leave the device. They are indications a person can weigh, and can be absent or wrong.

## Database

Migration `20261204150000_registration_screening.sql`:

- `marriage.registration_record_consents`, `marriage.registration_screenings`, `marriage.profile_text_fingerprints`. Row level security is on and every grant is revoked; rows are removed with the member.
- `marriage.apply_profile` is wrapped. The base function runs first and unchanged; the agreement, counters and computed signals are written afterwards, and a failure in screening never fails a save.
- `marriage.registration_review_reasons` is wrapped to append `profile_contact_details`.
- `marriage.member_state` is wrapped to add `user.registrationRecord`.
- `public.marriage_admin_registration_screening(member_id)` for owners and reviewers; each view is written to `marriage.staff_audit` as `registration_screening_viewed`.
- `public.marriage_registration_screening_worker(command, ticket, model_version, result)` for the service role only.

## One account per person and the screening hold

Migration `20261205140000_one_account_per_person.sql` (5 December):

- **Phone:** `signup_phone_verifications.phone` is unique. `public.marriage_signup_sms('start')` refuses a number that belongs to another account with `phone_in_use` (the owner may confirm it again). `admin/api/signup-sms.ts` answers 409 and the app says the number is already registered. This holds on the email, Apple and Google paths because all of them verify through the same challenges.
- **Device:** the iPhone installation ID now lives in the Keychain (`NisfaynPushPlugin.swift`; the earlier UserDefaults value moves over), so deleting and reinstalling the app keeps it. A second account from a known device is held, not refused, because families share phones. The web ID is in localStorage and can be cleared; the phone and the checks below cover that.
- **Same person:** the same plain first name, last name and birth date as another account.
- **Photo:** the app computes a 64-bit difference hash of the clear portrait on the device (`src/screening/photoHash.ts`) and sends only those 16 hex digits as `_registrationRecord.photoHash`. Hashes within 6 bits of another account's count as the same photo. No photo is sent to any model.
- **Network:** the hashed sign-up network and the two-letter country code from `x-vercel-ip-country` are kept per account (`marriage.registration_networks`). Four or more other accounts from one network within a day is a warning; a non-Saudi country is only a note.
- **Total time:** `registration_screenings.registration_seconds` is the time from account creation to the first application. Under six minutes is a warning.
- **Chats:** `marriage.screening_conduct` counts, for the member's first week of messages, contact details and the same opener sent to three or more people. Staff see counts only.
- **Family-managed profiles:** the rubric worker receives `form.familyRelation` and checks that the interview is about the member.

`marriage.screening_hold_reasons(member)` returns `shared_device`, `same_person`, `photo_reused`, `suspended_link`, `interview_red_flag` and `warning_pattern` (three or more independent warnings: rushed cards or criteria, repeated age or status edits, under six minutes, a network burst, a placeholder name, a throwaway email, noise text, copied text, identical personality answers). Any reason adds `screening_hold` to `registration_review_reasons`, so the application waits for staff instead of approving itself. A red flag that arrives from the rubric after an automatic approval returns the member to review if the approval is under two days old and no introduction has been accepted. `member_state` reports `user.screeningHold`, and the pending screen then says «تم تعليم حسابك للمراجعة» and that the account waits for the team's approval. The sign-up screen states the one-account rule before the agreements.

Not enabled: an AI check for stock or generated photos. The current consent sends only Luna conversations to OpenAI; sending photos would need a privacy-notice change first.

## Interview rubric worker

Since 5 December the rubric runs from the member app's project: `api/registration-screening.ts` reuses `admin/server/registration-screening.ts` with that project's `OPENAI_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY` and model `gpt-5.4-mini` (override with `WUDAYN_SCREENING_MODEL`). The app calls it right after a new application with the record agreement is sent (`src/screening/requestScreening.ts`, fire-and-forget); the endpoint accepts a signed-in member's session (confirmed with Supabase Auth) or, if one is set, the project's `CRON_SECRET`. Each call rates one waiting interview, first come first served. It is on unless `WUDAYN_REGISTRATION_SCREENING_ENABLED=false`. A dated snapshot of the model name in the reply is accepted.

The admin copy, `admin/api/registration-screening.ts`, runs every ten minutes and does nothing unless `WUDAYN_REGISTRATION_SCREENING_ENABLED=true` and the model variables (`WUDAYN_SCREENING_MODEL_ENDPOINT`, `WUDAYN_SCREENING_APPROVED_MODEL`, `WUDAYN_SCREENING_MODEL_KEY`) are set. It is a separate pass after submission; Luna's conversation never judges the member.

Each run claims one agreed applicant with a confirmed, unexpired interview, sends the question and answer turns with a short form summary, and stores four ratings (`strong`, `mixed`, `weak`, `unclear`) and any red flags. `server/registration-screening.ts` keeps a quote only when it appears word for word in the applicant's answers; a rating left without a quote becomes `unclear` (agreement between form and conversation needs none). The policy tells the model that a short clear answer is complete, that length, polish and formal Arabic earn nothing, and that gender, age, city, tribe, income, health and family status are not evidence. Three failed attempts leave the interview unrated.

## Staff panel

`admin/src/RegistrationScreening.tsx` adds «فحص الطلب» to the member sheet, above the interview review, for owners and reviewers. It loads when opened. `admin/src/screening.ts` turns the stored signals into lines grouped by stage, readiness first, and one of four labels: «يحتاج نظرة قبل القرار», «مراجعة عادية مع ملاحظات», «الفحص غير مكتمل: راجع الطلب بنفسك», «لا ملاحظات من الفحص». It also shows the hold reasons, a «حساب واحد لكل شخص» section and, once the member chats, «أول أسبوع في المحادثات». The label orders the reviewer's attention; the decision controls are unchanged.

## Known gaps

- There is no "rejected" application status, so the linked-account signal covers suspended accounts only.
- Member data export does not include the screening rows.
- Screening is computed when an application is saved. Applications saved before the migration are computed the first time a reviewer opens the panel.
