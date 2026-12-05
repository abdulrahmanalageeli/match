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

## Interview rubric worker

Since 5 December the rubric runs from the member app's project: `api/registration-screening.ts` reuses `admin/server/registration-screening.ts` with that project's `OPENAI_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY` and model `gpt-5.4-mini` (override with `WUDAYN_SCREENING_MODEL`). The app calls it right after a new application with the record agreement is sent (`src/screening/requestScreening.ts`, fire-and-forget); the endpoint accepts a signed-in member's session (confirmed with Supabase Auth) or, if one is set, the project's `CRON_SECRET`. Each call rates one waiting interview, first come first served. It is on unless `WUDAYN_REGISTRATION_SCREENING_ENABLED=false`. A dated snapshot of the model name in the reply is accepted.

The admin copy, `admin/api/registration-screening.ts`, runs every ten minutes and does nothing unless `WUDAYN_REGISTRATION_SCREENING_ENABLED=true` and the model variables (`WUDAYN_SCREENING_MODEL_ENDPOINT`, `WUDAYN_SCREENING_APPROVED_MODEL`, `WUDAYN_SCREENING_MODEL_KEY`) are set. It is a separate pass after submission; Luna's conversation never judges the member.

Each run claims one agreed applicant with a confirmed, unexpired interview, sends the question and answer turns with a short form summary, and stores four ratings (`strong`, `mixed`, `weak`, `unclear`) and any red flags. `server/registration-screening.ts` keeps a quote only when it appears word for word in the applicant's answers; a rating left without a quote becomes `unclear` (agreement between form and conversation needs none). The policy tells the model that a short clear answer is complete, that length, polish and formal Arabic earn nothing, and that gender, age, city, tribe, income, health and family status are not evidence. Three failed attempts leave the interview unrated.

## Staff panel

`admin/src/RegistrationScreening.tsx` adds «فحص الطلب» to the member sheet, above the interview review, for owners and reviewers. It loads when opened. `admin/src/screening.ts` turns the stored signals into lines grouped by stage, readiness first, and one of three labels: «يحتاج نظرة قبل القرار», «مراجعة عادية مع ملاحظات», «لا ملاحظات من الفحص». The label orders the reviewer's attention; the decision controls are unchanged.

## Known gaps

- There is no "rejected" application status, so the linked-account signal covers suspended accounts only.
- Member data export does not include the screening rows.
- Screening is computed when an application is saved. Applications saved before the migration are computed the first time a reviewer opens the panel.
