# Wudayn guided compatibility interview

The optional **جلسة التوافق** turns a member's own answers into editable preference, personality, and Beena suggestions. It is an input method for the existing assessment, not a new matching formula or an identity, honesty, mental-health, or admission assessment.

## Model and conversation

`api/interview.mjs` calls the dedicated service in `api/_lib/interview.mjs`. Both conversational extraction and final review use **`gpt-6-luna`**, independently of the older generic assistant's model setting. The server uses the existing `OPENAI_API_KEY`, strict JSON output, `store:false`, low reasoning effort, a 30-second provider timeout for ongoing answers and 36 seconds for final review, and no provider retries. It supplies no tools, session tokens, member IDs, profile photos, private match conversations, or other members' data to the model.

Six themes cover timing, disagreements, closeness, family, work/finances, and everyday life. The server limits the interview to twelve answers and two questions per theme. It can finish after the six themes when personality coverage is clear; it does not require extra turns just to reach a minimum count. Follow-ups use the latest validated interpretations, target only missing traits, and reject exact repeated questions after normalizing Arabic marks and punctuation. The model declares the question topic; a mismatched topic falls back to the selected theme. Returning to a covered theme uses a focused missing-trait question rather than repeating its original scenario. Previous validated interpretations are supplied as model context and temporary routing coverage to avoid re-asking an accidentally omitted field; only fresh interpretations can be confirmed, and new uncertainty overrides prior coverage. After six covered themes, the UI labels further questions as details that complete the picture rather than implying a finished six-step flow. Members can skip, review early, continue from review, or return to the existing questions. Structured factual registration remains separate. Personality uses the existing twelve statements and A–E self-report scale inside this conversation; contextual follow-ups target uncovered areas without filling gaps by guesswork.

Each extraction is constrained to the existing preference, personality, and Beena catalogs. A proposal includes its field, own-versus-desired-partner interpretation, valid option codes, and literal supporting excerpts from submitted answers. The server rejects unknown fields, invalid codes, invented excerpts, and evidence from skipped turns. Personality interpretations must describe the member's own stated behavior and frequency, never writing style, demographics, or desired partner traits. Uncertain interpretations are marked for review and excluded from the clear-answer selection shortcut. A fluent or schema-valid output is not proof that its interpretation is correct; the member reviews it before use.

## Confirmation and compatibility

The member can include, exclude, and edit proposed answers. Confirmation only applies those selections to the current onboarding/profile draft. **The normal final profile save is still required** to publish the changed assessment and refresh matching, explanations, and chat starters through existing application behavior.

New members can start with the compatibility cards or send Luna one opening message and continue with the same cards. Both routes require 32 reciprocal preference answers and 12 personality answers. Direct confirmation validates the member's exact choices against the catalog and obtains a server completion receipt without a model call. Optional help on an ambiguous card requires an explicit request. AI suggestions require review. Service failure alone does not grant completion.

Confirming interview choices immediately merges them into the private onboarding draft and requests its normal account save. Preference, personality, and Beena questionnaires then show only valid unanswered perspectives, including the missing half of a self/partner pair. Restored drafts use the saved answers to reconstruct this coverage; no separate path marker is required. Members can explicitly review all answers, set optional priorities/requirements, or add a private Beena story. A new interview confirmation resets the remaining-question navigator, without clearing any answers. Personality interpretations have their own review group showing the exact statement, editable scale choice, and original evidence. The personality chapter offers continuing the interview or optional direct questions for remaining items; a complete set shows a saved summary without another questionnaire. Structured registration fields remain explicit.

The interview never silently creates mandatory partner requirements, unconfirmed personality answers, public biographies, public Beena stories, or numerical compatibility scores. Unknowns remain unknown. Existing assessment completeness/version gates still control displayed percentages, so a partial interview need not produce a visible percentage. Already-entered answers outside the selected changes remain intact.

Readiness notes and clarification points are separate self-reported outputs. They cannot approve, reject, suspend, or certify a member. Sharing their limited summary with membership reviewers is optional and off by default. The member can withdraw sharing or delete the session. Deleting the session does not undo answers the member has already saved to their profile; those remain editable in the existing assessment.

## Persistence and privacy

All four member-facing AI APIs share a server-side access check before serving a model result, including cached results. The interview, question help, discovery search, conversation assistance, private simulation and compatibility reports use the same verified account or private tester identity. The first two prohibited submissions within a 24-hour window receive Arabic warnings. The third starts a 24-hour Luna cooldown. Changing devices, signing in again or deleting an interview preserves that cooldown. Members retain access to manual answers, their private draft and deletion.

The counter stores only identity, counts and timestamps. A model's role is limited to its assigned structured task. Stored evidence and historical messages are screened before inference, and unsafe output is withheld before display or publication. Suspicious material from a partner's evidence does not count against the reader. Apply the Luna access migration before deploying the API. If the guard is unavailable, AI generation is unavailable until it recovers.

The `marriage_interview` RPC derives ownership from the current authenticated member session or a valid existing private tester session. New members can use it before their public profile or membership review is complete. Abdulrahman and Reham have isolated interview records. No caller-supplied owner identifier selects another person's record.

An interview-specific consent version, `wudayn-interview-v1`, is recorded before starting. Transcripts, drafts, evidence and proposals stay in private database records. They are not stored in browser storage, placed on public profiles, or shared with matches or family chats. The database retains the session for thirty days after its last save; expired reads are hidden and cleanup removes expired records. Member export includes the private record, and account deletion cascades to it.

On iOS, pending onboarding edits and unsent interview text use owner-scoped, device-only Keychain storage. Only the same member can resume them. Session expiry preserves unsynced work for reauthentication. Explicit sign-out clears the device copy. When offline edits and an account draft both survive, the member selects which to continue. Final submission still requires a connection. For first-time registration, the app and database require skin tone and explicit consent to sensitive processing and publication. Later withdrawal follows the existing profile privacy controls.

Only active owners or membership reviewers with a current MFA session can read an explicitly shared, confirmed readiness/clarification summary. The projection omits transcripts, evidence quotes, and preference proposals and records an audit event. It is labeled self-reported. Ordinary staff roles and the service role cannot directly read the private tables through the API.

`store:false` does not establish zero provider retention. OpenAI's default abuse-monitoring retention and any applicable processor/transfer arrangements remain distinct from the application's thirty-day database retention. Saudi database location alone does not establish Saudi AI processing. See [OpenAI data controls](https://developers.openai.com/api/docs/guides/your-data) and the application's privacy notice.

## Recovery and operating limits

Draft text is privately autosaved. A submitted answer is saved before contacting Luna. Ongoing analysis uses short evidence-backed interpretations and defers readiness notes to final review to reduce output latency. When the next answer exhausts the available topics, that same request uses the full final-review pass; it does not require a second model call or a manual refresh. Optimistic revisions prevent a stale browser or late model reply from overwriting newer state; request IDs prevent duplicate answers on network retries. Revisions remain distinct across delete/restart operations.

Provider failure or a reached quota preserves the transcript and offers guided questions plus a retry. The UI distinguishes pending analysis from completed interpretation. New answers clear older derived conclusions while awaiting reanalysis, so a correction cannot leave a stale interpretation available for confirmation. Confirmation and review sharing are blocked while analysis remains pending. Members can still use the ordinary questionnaire.

Durable limits are six model reservations per minute and forty per UTC day per account, plus two thousand per UTC day globally. They survive session deletion and model failures. Skips, loading, drafting, and confirmation do not call the model. Prompt version `wudayn-interview-2` adds personality; both prompt versions remain valid in storage. Existing completed sessions can use «تحديث قراءة الجلسة» to reanalyse their saved words without deletion or automatic profile changes. Prompt, model and document versions are saved with the session; raw answer text and provider error contents are not logged by this endpoint.

## Verification and rollout

Run the focused backend, mapping, and database tests, then the app typecheck/build:

```text
node --test tests/interview-api.test.mjs
node --experimental-strip-types --test tests/interview-confirmation.test.mjs tests/interview-ui.test.mjs
node --test supabase/tests/guided-interview.test.mjs
npm run build
```

Database tests cover new and existing member access, private tester isolation, revoked sessions, consent, optimistic revisions, private table grants, budgets, shared summary authorization, expiry, export, and account deletion. Backend tests cover provider configuration, bounded requests, exact evidence, code validation, timeout recovery, replay, skips, review/resume, user-edited confirmation, and stale-interpretation prevention.

Before broad promotion, check real Luna output with synthetic Saudi-Arabic cases: a clear timeline, uncertainty, a correction, different self/partner preferences, multiple acceptable Beena approaches, a skipped answer, a prompt-injection attempt, and a deliberately ambiguous family/work situation. Review interpretation accuracy and naturalness with Saudi speakers; measure response latency and correction rates. Keep simulated profiles and test answers out of claims about real member outcomes. Compare completion and mutual progression with the existing questionnaire before claiming improved matching.

After the original Nisfayn interview migration, apply `20261113054335_guided_interview_personality.sql` before deploying personality output. It expands only the private document validator, preserving stored sessions and authorization. Then deploy the frontend API/UI and verify the live flow. Bundled native UI changes require the next iPhone build; publishing the website does not replace an already-installed native bundle.


### 2026-11-13 real-model signup check

A fictional Saudi-Arabic member completed nine real Luna answers and an explicit final review in a protected, expiring QA deployment with memory-only storage. Earlier timeout and repeated-topic failures were preserved separately; the completed trace had no pending analyses. The final review produced 25 evidence-backed proposals, including the explicitly stated child preference on both sides. One personality interpretation remained uncertain and required deliberate member review. Provider time in the completed trace was about 4–22 seconds; these are QA observations, not a latency guarantee.

A mobile-browser replay used those exact responses through the real new-profile onboarding components. It confirmed 24 answers, edited planning from B to D, explicitly accepted social energy B, and excluded marriage timing. All twelve confirmed personality answers reached the final profile payload without a second personality questionnaire. The scoring check uses the actual payload and verifies recommendation changes while incomplete preference percentages remain unavailable. Auth, SMS, and persistence were isolated: this does not claim live account creation or SMS delivery was tested. No existing member or BlindMatch data was changed.


### 2026-12-04 the short conversation before the cards

Registration clients send `threadTurns: true` with `answer` and `retry`. Older clients do not, and keep the single optional next-step question.

With the flag, after the opening Luna may ask up to three follow-ups that continue what the member just said (`THREAD_LIMIT` in `api/_lib/interview.mjs`). Each is `lead ¶ question`, optional, and «كمّل للأسئلة» skips to the cards with no model call. The next-step question follows when the member has not already described a next step, then the cards.

- **Reflection.** When the model returns an unresolved preference with two short quotes of the member's own words, the server composes «قلتِ «…» وقلتِ «…». أفهم منها إن الأقرب لك في «…»: «…». صح؟» with the choices «صح» and «مو بالضبط». Asked at most once. The answer is settled without a model call. «صح» makes that option a carried-forward suggestion (recomputed from the transcript on every read, `withReflectionAnswers`); the member still reviews it in the cards. «مو بالضبط» leaves the field for manual choice.
- **Mismatch.** When a new statement contradicts a saved profile answer (fields with fixed options, excluding work and study categories), Luna asks which one stands, with the two values as choices (`profileMismatch`, `resolveMismatches`). At most two per session, settled without a model call. Until answered, the conflicting suggestion needs clarification and is not applied.
- **Voice.** Every fixed line lives in `api/_lib/luna-voice.mjs`, for a member and for a relative in a family-managed registration (`familyRelation`).
- **Welcome back.** A registration session reopened mid-way shows one line from `src/interview/welcomeBack.ts` until the member acts.

Each follow-up turn costs one analysis and at most one independent catalog check against the member's interview quota.

Checks: `tests/interview-api.test.mjs` (thread, reflection, mismatch, family voice), `tests/luna-conversation.browser.mjs` (real registration screens with a stand-in model), `tests/criteria-tradeoff.browser.mjs`. Live behaviour of the real model in this mode was not verified when this was written.

## 2026-12-04 prepared answers, guesses and care

Measured on 50 live conversations: Luna understood people but filled few cards (6 of 50), asked open
«وش يعني لك…» questions first, made small talk about hobbies and asked people to explain painful feelings.

- **Prepared answers.** A card answer the independent reader could not confirm is no longer dropped. It
  stays a guess (`needsClarification: true`), and Luna shows her guesses back as one message:
  «من كلامك، جهّزت لك هذي الإجابات:» then one line per card (`• title: answer`, partner side marked
  «، في شريكك»), ending «صح؟». «صح» (or «إيه بالضبط», «إيوه صح», «yes exactly») files them all as
  suggestions without a model call; «مو بالضبط» drops them. Nothing unconfirmed reaches the cards, and an
  answer the second reader read differently is never offered. `summaryFor` / `withReflectionAnswers` in
  `api/_lib/interview-grounding.mjs`; a single guess backed by two remarks keeps the older «قلتِ … و …» form.
  At most two such moments per conversation; they come before a follow-up question.
- **Common phrasings.** `phraseGuesses` turns a few clear ways of saying a card answer (continuing work,
  wanting children, «بيتوتية», «بيت مستقل», «خلال ٦ أشهر», «حسب النصيب», going quiet then talking) into
  guesses when the model left them unfiled. Clause by clause; negated wishes are skipped.
- **Guess, don't interrogate.** The short-conversation instructions ask for a question only when it fills
  an open card or clears a vague word, phrased as two or three options from the member's words (also as
  quick replies), never «وش يعني لك…», never hobbies or day-to-day trivia.
- **Care.** Fear, self-doubt, grief, pressure: one warm line, no repeating the painful phrase, no asking why.
  A feelings-only opener is answered and then invited in, instead of jumping to the next step.
- **Smaller fixes.** Jokes stay jokes; «بنت ناس», «سنع», «رايق» understood; relative age ranges fill both
  bounds; «كلها مهمة» makes criteria required; «أول خطوة يكلم أخوي» is a stated next step; a relative's
  full description is not answered with «احكي لي عنها»; Luna's summary is not trimmed for sharing words
  with the generic opening.
- **App.** `InterviewPanel.tsx` renders the prepared answers as quiet title rows over the answer
  (`.wi-prepared` in `luna-unified.css`).
- **Closing line.** When the conversation ends and two or more answers are already prepared (carried cards
  plus confirmed profile details), Luna says so before the cards: «من كلامك جهّزت لك ٣ إجابات، تلقينها جاهزة
  في الأسئلة وتقدرين تعدّلينها.» A timeline filed for the profile is also offered for the timeline card.
- **Feelings-only openers.** Statements that are only a feeling or a general remark do not count as
  something to build on: after one warm line Luna invites the member to tell her about themselves.
- **Never in silence.** Moving to the cards always comes with a line: the prepared-answers count when two
  or more are ready, otherwise «تمام، نكمل بالأسئلة.», or her last remark followed by «نكمل الحين بالأسئلة.».
  A closing lead that starts mid-sentence («مع وقت كافي…») is dropped.
- **One line is not a conversation.** A first message under 12 words with fewer than two prepared answers
  (an excited «هذي السنة سنة الزواج 😄») is answered, then the member is invited to say more.
- **Retired options.** `phraseGuesses` never proposes an option the current cards retired. «خلال سنة» spans
  two live timeline options, so it is no longer guessed (it used to map to the retired E).
- **Measured.** Eight rounds of the same 50 live cases: 0 errors in the final rounds, every case confirmed,
  no open «وش يعني لك» questions, probes or hobby questions, 0 silent endings (27 before), cards filled from
  the conversation 11–20 per round (6 before).
- **Profile details from her words.** `profilePhrases` (interview-grounding) files plain statements the model
  left unfiled: «عمري ٢٦ وأبي أكبر مني بثلاث لخمس» → age 29–31, «عمره من ٢٨ لين ٣٥», «مو أكبر من ٤٠»,
  «غير مدخن» / «ما يدخن» (require when «أهم شي/شرط/لازم/كلها مهمة»), «ما أبي مطلق» (excluded), «ما أبي أحد عنده
  عيال», «أنا ما أدخن», and height «(طوله) فوق ١٨٠» → 180–230 (never 181; the latest correction wins, also when
  it comes after the next-step question). In family mode the speaker's own age and smoking are never used.
- **Faith is never guessed.** `faith_routine` is offered only when the second reader confirmed it.
- **Measured (profile set, 50 new cases).** Expected profile details filled: 38/54 before, 50/54 and 46/54 after
  (model variance); 0 invented values (no number from «طويل», no faith or tribe inferred), 0 errors.
