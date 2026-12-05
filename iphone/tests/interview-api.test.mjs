import priorTraits from '../src/compatibility/personality-catalog-v1.json' with {type:'json'};
import priorPractical from '../src/compatibility/catalog-v3.json' with {type:'json'};
import test from 'node:test';
import assert from 'node:assert/strict';
import { explicitPolygyny } from '../api/_lib/interview-grounding.mjs';
import { lunaVoice, writesForRelative } from '../api/_lib/luna-voice.mjs';
import { randomUUID } from 'node:crypto';
import { createInterviewService, initialInterviewDocument, MINOR_REPLY, NEXT_STEP_MEANING, asksMeaning, asksWhy, asksLater, repeats, cleanLead, statesMinorAge, parseInterviewInput, interviewCompletionRequest,
  applyInterviewCompletion, confirmInterviewChoices, validateProposal, interviewCoverage, INTERVIEW_MODEL, CONSENT_VERSION, MAX_BODY } from '../api/_lib/interview.mjs';
import handler from '../api/interview.mjs';
import preferenceCatalog from '../src/compatibility/catalog.json' with { type: 'json' };
import personalityCatalog from '../src/compatibility/personality-catalog.json' with { type: 'json' };
import openingScenarios from '../src/interview/opening-scenarios.json' with { type: 'json' };
import openingPrompts from '../src/interview/opening-prompts.json' with { type: 'json' };

const headers = { authorization: 'Bearer header.' + Buffer.from(JSON.stringify({sub:'11111111-1111-4111-8111-111111111111'})).toString('base64url') + '.signature' };
const answer = 'إذا اتفقنا، أبغى الخطوة الرسمية خلال ستة أشهر.';
const turn = { id: randomUUID(), topic: 'intent', question: 'متى يناسبك الزواج؟', answer, skipped: false };
const candidate = { kind: 'preference', fieldId: 'marriage_timeline', side: 'self', values: ['A'], summary: 'تفضّل الخطوة الرسمية خلال ستة أشهر.',
  evidence: [{ turnId: turn.id, quote: 'خلال ستة أشهر' }], needsClarification: false };
const result = { followUp: false, questionTopic: 'communication', question: 'إذا اختلفتم، وش يساعدك على العودة للحوار؟', proposals: [candidate], readiness: [], clarifications: [] };
const completion = value => ({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify({reply:'',answerDisposition:'answered',...value}) } }] });
const document = () => ({ ...initialInterviewDocument(), turns: [turn] });

function harness(options = {}) {
  let state = structuredClone(options.initial ?? { document: null, revision: 0 }), counter = state.revision, revoked = false;
  const calls = [], modelCalls = [];
  const fingerprint = () => JSON.stringify([state.document?.turns, state.document?.proposals]);
  let analyzedFingerprint;
  const service = createInterviewService({ env: { SUPABASE_SERVICE_ROLE_KEY: 'service-secret', ...(options.noKey ? {} : { OPENAI_API_KEY: 'server-secret', NISFAYN_AI_MODEL: 'do-not-use' }) },
    fetcher: async (url, init) => {
      const input = JSON.parse(init.body); calls.push({ url, init, ...input });
      if(url.endsWith('wudayn_record_luna_help'))return new Response(null,{status:204});
      if (revoked) return Response.json({ code: '42501' }, { status: 403 });
      if (url.endsWith('marriage_interview_attest')) {
        if (options.attestationFailure || (input.event === 'complete' && options.completionAttestationFailure)) return Response.json({code:'unavailable'},{status:503});
        if (options.attestationConflict || input.expected_revision !== state.revision) return Response.json({code:'40001'},{status:409});
        if (input.event === 'analyzed') analyzedFingerprint = fingerprint();
        if (input.event === 'complete' && options.checkFingerprint && analyzedFingerprint !== fingerprint()) return Response.json({code:'unverified'},{status:400});
        if (input.event === 'fallback') state.fallbackAvailable = true;
        return Response.json({ok:true});
      }
      const { command, payload } = input;
      if (['save', 'delete', 'reserve'].includes(command) && payload.expectedRevision !== state.revision) return Response.json({ code: '40001' }, { status: 409 });
      if (command === 'start' && !state.document) state = { ...state, document: structuredClone(payload.document), revision: ++counter };
      if (command === 'save') state = { ...state, document: structuredClone(payload.document), revision: ++counter };
      if (command === 'delete') state = { document: null, revision: 0 };
      if (command === 'reserve') return Response.json({ status: options.limited ? 'limited' : 'allowed', revision: state.revision, reviewSession:options.reviewSession });
      return Response.json({ ...state, ...(options.memberGender ? { memberGender: options.memberGender } : {}) });
    },
    clientFactory: config => {
      assert.equal(config.apiKey, 'server-secret');
      assert.equal(config.maxRetries, 0);
      return { chat: { completions: { create: async (request, runtime) => {
        modelCalls.push({ request, runtime, config });
        if (request.response_format.json_schema.name === 'wudayn_check_choices') {
          const data = JSON.parse(request.messages[1].content);
          return completion({answers:options.checkChoices?.(data) ?? []});
        }
        if (options.failure) throw new Error('PRIVATE PROVIDER ERROR');
        if (request.response_format.json_schema.name === 'wudayn_choice_help') return {
          choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(options.choiceResult) } }],
        };
        const transcript = JSON.parse(request.messages[1].content).transcript;
        const source = transcript.find(turn => !turn.skipped);
        return completion({ ...result, proposals: options.proposals ? options.proposals(transcript) : source ? [{ ...candidate, evidence: [{ turnId: source.id, quote: 'خلال ستة أشهر' }] }] : [], ...(options.response ? options.response(transcript) : {}) });
      } } } };
    },
  });
  return { service, calls, modelCalls, get state() { return structuredClone(state); }, revoke: () => { revoked = true; }, options };
}
async function start(h) { return h.service({ action: 'start', consentVersion: CONSENT_VERSION }, headers); }
async function send(h, revision, text = answer, requestId = randomUUID()) { return h.service({ action: 'answer', revision, requestId, answer: text }, headers); }

const structuredChoices = () => [
  ...preferenceCatalog.dimensions.flatMap(dimension => (dimension.id==='residence_plan' ? ['self'] : ['self','partner']).map(side => ({id:`preference:${dimension.id}:${side}`,values:[dimension.options[side === 'self' ? 0 : 1].code]}))),
  ...personalityCatalog.map(question => ({id:`personality:${question.id}:self`,values:['D']})),
];

test('the optional next step preserves grounded answers and allows confirmation after a skip', async () => {
  const reflection = 'يناسبك تاخذ الخطوة الرسمية خلال ستة أشهر.';
  const h = harness({checkFingerprint:true,response:()=>({reply:reflection,replyEvidence:'خلال ستة أشهر'})});
  const first = await start(h);
  const intro = await h.service({action:'answer',revision:first.revision,requestId:randomUUID(),answer,hybrid:true,openingFlow:true},headers);
  assert.equal(intro.document.currentQuestion.text.split('\u2029')[0],reflection); assert.ok(openingPrompts.nextStepVariants.man.includes(intro.document.currentQuestion.text.split('\u2029')[1]));
  assert.deepEqual(intro.document.currentQuestion.suggestions,[]);
  assert.ok(intro.carryForwardIds.includes('preference:marriage_timeline:self'));
  const draft = await h.service({action:'draft',revision:intro.revision,answer:'ودي نتفاهم أول.'},headers);
  const reloaded = await h.service({action:'load'},headers);
  assert.equal(reloaded.document.currentQuestion.text,intro.document.currentQuestion.text);
  assert.equal(reloaded.document.draftAnswer,'ودي نتفاهم أول.');
  const skip = {action:'answer',revision:draft.revision,requestId:randomUUID(),answer:'',skip:true,hybrid:true,openingFlow:true};
  const skipped = await h.service(skip,headers);
  assert.equal(skipped.document.currentQuestion,null);
  assert.equal(skipped.document.draftAnswer,'');
  assert.deepEqual(skipped.carryForwardIds,intro.carryForwardIds);
  assert.equal((await h.service(skip,headers)).revision,skipped.revision);
  assert.equal(h.modelCalls.length,1);
  const confirmed = await h.service({action:'structuredConfirm',revision:skipped.revision,choices:structuredChoices()},headers);
  assert.equal(confirmed.structuredConfirmation,true);
});

test('the independent reader can attest every timing choice offered by the questionnaire', async () => {
  const phrase = 'يناسبني أي موعد تحدده للخطوة الرسمية';
  const id = 'preference:marriage_timeline:self';
  const h = harness({
    proposals: turns => [{ ...candidate, values:['F'], evidence:[{turnId:turns[0].id, quote:phrase}] }],
    checkChoices: ({turns}) => [{id, code:'F', turnId:turns[0].id, quote:phrase}],
  });
  const first = await start(h);
  const result = await h.service({action:'answer', revision:first.revision, requestId:randomUUID(), answer:phrase, hybrid:true, openingFlow:true}, headers);
  const checker = h.modelCalls.find(({request}) => request.response_format.json_schema.name === 'wudayn_check_choices');
  assert.deepEqual(checker.request.response_format.json_schema.schema.properties.answers.items.properties.code.enum,
    preferenceCatalog.dimensions.find(topic => topic.id === 'marriage_timeline').options.filter(option => !option.retired).map(option => option.code));
  assert.deepEqual(checker.request.response_format.json_schema.schema.properties.answers.items.properties.code.enum, ['A','B','C','F']);
  assert.deepEqual(result.carryForwardIds, [id]);
});

test('the optional follow-up retains independently verified decisions without another catalog check', async () => {
  const fieldId = 'housing_arrangement';
  const id = 'preference:' + fieldId + ':partner';
  const phrase = 'أبي شريكة تفضّل بيت مستقل عن الأهل';
  const h = harness({
    proposals: turns => turns.length === 1 ? [{
      kind:'preference',fieldId,side:'partner',values:['A'],summary:'السكن',needsClarification:false,
      evidence:[{turnId:turns[0].id,quote:phrase}],
    }] : [],
    checkChoices: ({turns}) => [{id,code:'A',turnId:turns[0].id,quote:phrase}],
  });
  const startState = await start(h);
  const intro = await h.service({action:'answer',revision:startState.revision,requestId:randomUUID(),answer:phrase,hybrid:true,openingFlow:true},headers);
  assert.deepEqual(intro.carryForwardIds,[id]);
  const after = await h.service({action:'answer',revision:intro.revision,requestId:randomUUID(),answer:'أكلم أهلي بعد ما نتفاهم.',hybrid:true,openingFlow:true},headers);
  assert.deepEqual(after.carryForwardIds,[id]);
  assert.equal(h.modelCalls.length,3);
});

test('an omitted exact catalog declaration carries through the optional follow-up without an extra model call', async () => {
  const h = harness({proposals:()=>[]});
  const session = await start(h);
  const written = await h.service({action:'answer',revision:session.revision,requestId:randomUUID(),
    answer:'لا أرغب في الإنجاب',hybrid:true,openingFlow:true},headers);
  const id = 'preference:children_plan:self';
  assert.deepEqual(written.carryForwardIds,[id]);
  assert.deepEqual(written.document.proposals.find(p=>p.id===id).values,['B']);
  const skipped = await h.service({action:'answer',revision:written.revision,requestId:randomUUID(),
    answer:'',skip:true,hybrid:true,openingFlow:true},headers);
  assert.deepEqual(skipped.carryForwardIds,[id]);
  assert.equal(h.modelCalls.length,1);
});

test('a grounded next step avoids a second prompt and remains editable', async () => {
  const step = 'أبي نتفاهم عن السكن والعمل أول، وإذا اتفقنا نرتّب كيف يدخل الأهل.';
  const edited = 'أرتاح إذا الأهل كانوا بالصورة من بدري.';
  const h = harness({proposals:()=>[],response:turns=>({readiness:[{id:'nextStep',text:turns.at(-1).answer,
    evidence:[{turnId:turns.at(-1).id,quote:turns.at(-1).answer}]}]})});
  const first = await start(h);
  const intro = await h.service({action:'answer',revision:first.revision,requestId:randomUUID(),answer:step,hybrid:true,openingFlow:true},headers);
  assert.equal(intro.document.status,'review');
  assert.equal(intro.document.readiness[0].text,step);
  assert.equal(h.modelCalls.length,1);
  const updated = await h.service({action:'clarify',editNextStep:true,revision:intro.revision,requestId:randomUUID(),answer:edited},headers);
  assert.equal(updated.document.status,'review');
  assert.ok(openingPrompts.nextStepVariants.man.includes(updated.document.turns.at(-1).question));
  assert.equal(updated.document.readiness[0].text,edited);
  assert.equal(updated.coverage.answered,0);
});

test('Luna choice help is authorized, question-scoped, and never changes the interview or saved choice', async () => {
  const options = { memberGender: 'woman' };
  const h = harness(options), first = await start(h);
  const fieldId = 'preference:wife_work:self';
  await assert.rejects(h.service({ action: 'choiceHelp', revision: first.revision + 1, fieldId }, headers), { status: 409 });
  const analyzed = await send(h, first.revision);
  const state = h.state;
  const request = payload => h.service({ action: 'choiceHelp', revision: analyzed.revision, fieldId, ...payload }, headers);
  options.choiceResult = { message: 'تختلف بحسب خطتك بعد الزواج.', explanations: { A: 'خطة واضحة لمواصلة العمل.', B: 'تفضلين التفرغ.', C: 'تتركين القرار للظروف والاتفاق.' } };
  assert.deepEqual((await request({})).choiceHelp, options.choiceResult);
  assert.equal(h.calls.filter(c=>c.url.endsWith('wudayn_record_luna_help')).length,0);
  options.reviewSession='2026-11-23T00:00:00Z';
  options.choiceResult = { message: 'تبين تكملين عملك بعد الزواج.', code: 'A', closest: 'A', alternate: null };
  assert.deepEqual((await request({ answer: 'أبي أستمر بشغلي. رقمي ٠٥٥١٢٣٤٥٦٧', gender: 'man' })).choiceHelp, { message: 'تبين تكملين عملك بعد الزواج.', code: 'A', nearest: ['A'] });
  const record=h.calls.find(c=>c.url.endsWith('wudayn_record_luna_help'));
  assert.equal(record.session_started,options.reviewSession);
  assert.equal(record.question,'هل ترغبين في العمل بعد الزواج؟');
  assert.equal(record.member_message,'أبي أستمر بشغلي. رقمي ٠٥٥١٢٣٤٥٦٧');
  assert.match(record.reply,/تبين تكملين/);
  const { request: sent } = h.modelCalls.at(-1);
  const data = JSON.parse(sent.messages[1].content);
  assert.deepEqual(Object.keys(data), ['question', 'options', 'answer']);
  assert.equal(sent.model, INTERVIEW_MODEL);
  assert.equal(sent.store, false);
  assert.equal(data.question, 'هل ترغبين في العمل بعد الزواج؟');
  assert.equal(data.answer, 'أبي أستمر بشغلي. رقمي [تفصيل حساس محجوب]');
  // Torn between two options: both come back to tap, with the difference stated instead of a question.
  options.choiceResult = { message: 'إذا عندك خطة للعمل فالأقرب الاستمرار، وإذا تنتظرين الاتفاق فالأقرب ترك القرار للظروف.', code: null, closest: 'C', alternate: 'A' };
  assert.deepEqual((await request({ answer: 'ما أدري.' })).choiceHelp, { message: options.choiceResult.message, code: null, nearest: ['C', 'A'] });
  // A model that still asks back never leaves the member with only a question.
  options.choiceResult = { message: 'هل تميلين للعمل أو تفضلين تتركين القرار للظروف؟', code: null, closest: 'C', alternate: 'A' };
  assert.deepEqual((await request({ answer: 'ما أدري.' })).choiceHelp, { message: 'وصفك قريب من هذين الخيارين. اختاري الأقرب لك.', code: null, nearest: ['C', 'A'] });
  // The second description of the same question is always decided.
  assert.deepEqual((await request({ answer: 'يمكن.', priorAnswer: 'ما أدري. رقمي ٠٥٥١٢٣٤٥٦٧' })).choiceHelp, { message: 'هذا أقرب خيار لوصفك. راجعيه واعتمديه إذا يناسبك.', code: 'C', nearest: ['C', 'A'] });
  assert.match(JSON.parse(h.modelCalls.at(-1).request.messages[1].content).priorAnswer, /تفصيل حساس محجوب/);
  assert.match(h.modelCalls.at(-1).request.messages[0].content, /لا أن تستجوبه/);
  assert.deepEqual(h.modelCalls.at(-1).request.response_format.json_schema.schema.required, ['message', 'code', 'closest', 'alternate']);
  // One near option and no proposal: it becomes the proposal.
  options.choiceResult = { message: 'تفضلين ترك القرار للظروف.', code: null, closest: 'C', alternate: null };
  assert.deepEqual((await request({ answer: 'على حسب الاتفاق.' })).choiceHelp, { message: 'تفضلين ترك القرار للظروف.', code: 'C', nearest: ['C'] });
  options.choiceResult = { message: 'code = C.', code: 'C', closest: 'C', alternate: null };
  assert.deepEqual((await request({ answer: 'على حسب الاتفاق.' })).choiceHelp, {
    code: 'C', nearest: ['C'], message: 'هذا أقرب خيار لوصفك. راجعيه واعتمديه إذا يناسبك.',
  });
  // Off-topic words get a plain reply and no invented option.
  options.choiceResult = { message: 'كلامك عن موضوع ثاني. اقرئي شرح الخيارات واختاري الأقرب.', code: null, closest: null, alternate: null };
  assert.deepEqual((await request({ answer: 'الجو حلو اليوم.' })).choiceHelp, { message: options.choiceResult.message, code: null, nearest: [] });
  await assert.rejects(request({ priorAnswer: 'ما أدري.' }), { status: 400 });
  options.choiceResult = { message: 'رمز غير مسموح', code: 'Z', closest: null, alternate: null };
  await assert.rejects(request({ answer: 'أبي أستمر بشغلي.' }), { status: 503 });
  await assert.rejects(request({ fieldId: 'profile:city', answer: 'الرياض' }), { status: 400 });
  options.limited = true;
  await assert.rejects(request({ answer: 'أبي أستمر بشغلي.' }), { status: 429 });
  assert.deepEqual(h.state, state);
});

test('direct onboarding validates exactly the same catalog, with no AI calls, before attesting', async () => {
  const h = harness({checkFingerprint:true}), first = await start(h), choices = structuredChoices();
  const id = 'preference:children_plan:partner';
  choices.find(row=>row.id===id).values = choices.find(row=>row.id==='preference:children_plan:self').values;
  const confirm = (answers,inferredPartnerIds=[id]) => h.service({action:'directConfirm',revision:first.revision,choices:answers,inferredPartnerIds},headers);
  for (const invalid of [choices.slice(1), [...choices.slice(1),choices[1]], [{...choices[0],values:['Z']},...choices.slice(1)]]) {
    await assert.rejects(confirm(invalid), { status:400 });
  }
  await assert.rejects(confirm(choices,['preference:residence_plan:partner']), {status:400});
  const mismatch = choices.map(row => row.id === id ? {...row, values:['C']} : row);
  await assert.rejects(confirm(mismatch), {status:400});
  const saved = await confirm(choices);
  assert.deepEqual(saved.inferredPartnerIds,[id]);
  assert.deepEqual((await h.service({action:'load'},headers)).inferredPartnerIds,[id]);
  assert.equal(saved.structuredConfirmation,true);
  assert.deepEqual(saved.coverage,{answered:46,required:46});
  assert.deepEqual(saved.document.turns,[]);
  assert.deepEqual(saved.document.confirmed.map(({id,values})=>({id,values})),choices);
  assert.equal((await h.service({action:'load'},headers)).document.status,'confirmed');
  assert.equal(h.modelCalls.length,0);
});

test('the new guided route offers cards after one introduction', async () => {
  const h=harness(), first=await start(h);
  const review=await h.service({action:'answer',revision:first.revision,requestId:randomUUID(),answer,hybrid:true,cardsAfterReply:true},headers);
  assert.equal(review.document.status,'review');
  assert.equal(review.document.currentQuestion,null);
  assert.equal(h.modelCalls.length,1);
});

test('structured confirmation retains the attested conversation and persists all choices without inference', async () => {
  const h = harness({checkFingerprint: true}), first = await start(h), choices = structuredChoices();
  const confirm = revision => h.service({action:'structuredConfirm',revision,choices},headers);
  await assert.rejects(confirm(first.revision), error => error.code === 'introduction_pending');
  const analyzed = await h.service({action:'answer',revision:first.revision,requestId:randomUUID(),answer,hybrid:true},headers);
  assert(h.modelCalls[0].request.response_format.json_schema.schema.required.includes('replyEvidence'));
  const attested = h.state.document;
  for (const invalidChoices of [choices.slice(1), [...choices.slice(1), choices[1]], [{...choices[0],values:['Z']},...choices.slice(1)]]) {
    await assert.rejects(h.service({action:'structuredConfirm',revision:analyzed.revision,choices:invalidChoices},headers),error => error.status === 400);
  }
  const confirmed = await confirm(analyzed.revision);
  assert.deepEqual(confirmed.coverage, {answered:46,required:46});
  assert.equal(confirmed.structuredConfirmation, true);
  assert.equal(confirmed.document.status, 'confirmed');
  assert.deepEqual(h.state.document.turns, attested.turns);
  assert.deepEqual(h.state.document.proposals, attested.proposals);
  assert.equal(h.modelCalls.length, 1);
  assert.deepEqual(confirmed.document.confirmed.map(({id,values})=>({id,values})), choices);
  const loaded = await h.service({action:'load'},headers);
  assert.equal(loaded.document.status, 'confirmed');
  const shared = await h.service({action:'confirm',revision:loaded.revision,choices,shareReview:true},headers);
  assert.equal(shared.document.reviewSharing, true);
  assert.equal(h.modelCalls.length, 1);
});

test('a reviewed housing suggestion retains its inferred origin on reload and sharing', async () => {
  const h = harness({checkFingerprint:true}), first = await start(h);
  const analyzed = await h.service({action:'answer',revision:first.revision,requestId:randomUUID(),answer,hybrid:true},headers);
  const choices = structuredChoices(), id = 'preference:housing_arrangement:partner';
  choices.find(choice => choice.id === id).values = ['A'];
  const request = inferredPartnerIds => h.service({action:'structuredConfirm', revision:analyzed.revision,choices,inferredPartnerIds},headers);
  for (const invalid of [[id,id],['preference:residence_plan:partner'],['preference:social_rhythm:partner'],['preference:residence_plan:self']])
    await assert.rejects(request(invalid), err => err.status === 400);
  const result = await request([id]);
  assert.deepEqual(result.inferredPartnerIds,[id]);
  const loaded = await h.service({action:'load'},headers);
  assert.deepEqual(loaded.inferredPartnerIds,[id]);
  const shared = await h.service({action:'confirm',revision:loaded.revision,choices,shareReview:true},headers);
  assert.deepEqual(shared.inferredPartnerIds,[id]);
  assert.equal(shared.document.confirmed.length,46);
});

test('resharing a historical relocation suggestion preserves its origin after the rule is retired', async () => {
  const h=harness(), first=await start(h);
  const analyzed=await h.service({action:'answer',revision:first.revision,requestId:randomUUID(),answer,hybrid:true},headers);
  const choices=[...structuredChoices(),{id:'preference:residence_plan:partner',values:['A']}];
  await h.service({action:'structuredConfirm',revision:analyzed.revision,choices},headers);
  const legacy=h.state;
  const id='preference:residence_plan:partner';
  legacy.document.confirmed.find(item=>item.id===id).summary='اقتراح توافق من إجابتك عن نفسك، راجعته ضمن الاعتماد النهائي';
  const historical=harness({initial:legacy});
  const loaded=await historical.service({action:'load'},headers);
  assert.deepEqual(loaded.inferredPartnerIds,[id]);
  const shared=await historical.service({action:'confirm',revision:loaded.revision,choices,shareReview:true},headers);
  assert.deepEqual(shared.inferredPartnerIds,[id]);
});

test('v4 corrections keep a retired partner residence origin only for its verified unchanged pair', async () => {
  const initial = initialInterviewDocument(true);
  initial.promptVersion = 'wudayn-interview-4';
  const h = harness({initial:{document:initial, revision:2}});
  const analyzed = await h.service({action:'answer', revision:2, requestId:randomUUID(), answer, hybrid:true}, headers);
  const choices = [
    ...priorPractical.dimensions.flatMap(dimension => ['self','partner'].map(side => ({id:`preference:${dimension.id}:${side}`,values:['A']}))),
    ...priorTraits.map(trait => ({id:`personality:${trait.id}:self`,values:['D']})),
  ];
  const partner = 'preference:residence_plan:partner', self = 'preference:residence_plan:self';
  choices.find(item => item.id === partner).values = ['B'];
  const submit = (service, revision, selections, inferredPartnerIds) =>
    service({action:'structuredConfirm', revision, choices:selections, inferredPartnerIds}, headers);
  await assert.rejects(submit(h.service,analyzed.revision,choices,[partner]), {status:400});
  const manual = await submit(h.service,analyzed.revision,choices,[]);
  await assert.rejects(submit(h.service,manual.revision,choices,[partner]), {status:400});

  const archived = h.state;
  archived.document.confirmed.find(item => item.id === partner).summary = 'اقتراح توافق من إجابتك عن نفسك، راجعته ضمن الاعتماد النهائي';
  const historical = harness({initial:archived});
  const changed = id => choices.map(item => item.id === id ? {...item,values:[item.values[0] === 'A' ? 'B' : 'A']} : item);
  for (const id of [self,partner]) await assert.rejects(submit(historical.service,archived.revision,changed(id),[partner]), {status:400});
  const impossible = structuredClone(archived);
  impossible.document.confirmed.find(item => item.id === partner).values = ['A'];
  await assert.rejects(submit(harness({initial:impossible}).service,archived.revision,changed(partner),[partner]), {status:400});
  const unverified = harness({initial:archived,completionAttestationFailure:true});
  await assert.rejects(submit(unverified.service,archived.revision,choices,[partner]), {status:503});
  assert.equal(unverified.state.revision,archived.revision);

  const revised = await submit(historical.service,archived.revision,changed('preference:children_plan:self'),[partner]);
  assert.deepEqual(revised.inferredPartnerIds,[partner]);
  assert.deepEqual(revised.document.confirmed.find(item => item.id === 'preference:children_plan:self').values,['B']);
  assert.ok(historical.calls.some(call => call.event === 'complete' && call.expected_revision === archived.revision));
  assert.equal(historical.modelCalls.length,0);
});

test('a failed structured receipt is retryable without repeating Luna analysis', async () => {
  const options = {checkFingerprint:true}, h = harness(options), first = await start(h);
  const analyzed = await send(h, first.revision);
  const confirm = revision => h.service({action:'structuredConfirm',revision,choices:structuredChoices()},headers);
  options.completionAttestationFailure = true;
  await assert.rejects(confirm(analyzed.revision), error => error.status === 503);
  const recovered = await h.service({action:'load'}, headers);
  assert.equal(recovered.document.status, analyzed.document.status);
  assert.equal(recovered.document.pendingAnalysis, false);
  options.completionAttestationFailure = false;
  const confirmed = await confirm(recovered.revision);
  assert.equal(confirmed.document.status,'confirmed');
  assert.equal(h.modelCalls.length, 1);
});

test('clarification uses the member’s wording in a separate turn and is idempotent', async () => {
  const h = harness(), first = await start(h), requestId = randomUUID();
  let payload = {action:'clarify',revision:first.revision,requestId,answer:'أقصد أن الخطوة الرسمية خلال ستة أشهر.'};
  await assert.rejects(h.service(payload,headers), error => error.status === 400);
  const analyzed = await send(h, first.revision);
  payload = {...payload,revision:analyzed.revision};
  const clarified = await h.service(payload,headers);
  assert.equal(clarified.document.turns.at(-1).question,'وش تحب توضّح عن إجاباتك؟');
  assert.equal(clarified.document.turns.at(-1).answer,payload.answer);
  const replayed = await h.service(payload,headers);
  assert.equal(replayed.document.turns.length,2);
  assert.equal(h.modelCalls.length,2);
});

test('the hybrid review can save an unsent clarification without changing attested proposals', async () => {
  const h = harness({checkFingerprint:true,proposals:transcript=>structuredChoices().map(choice=>{
    const [kind,fieldId,side] = choice.id.split(':');
    return {...candidate,kind,fieldId,side,values:choice.values,evidence:[{turnId:transcript[0].id,quote:transcript[0].answer}]};
  })});
  const first = await start(h);
  const review = await send(h, first.revision);
  assert.equal(review.document.status,'review');
  const draft = await h.service({action:'draft',revision:review.revision,answer:'أبغى أوضح قصدي.'},headers);
  assert.equal(draft.document.draftAnswer,'أبغى أوضح قصدي.');
  const confirmed = await h.service({action:'structuredConfirm',revision:draft.revision,choices:structuredChoices()},headers);
  assert.equal(confirmed.document.draftAnswer,'');
  assert.equal(h.modelCalls.length,1);
});

test('explicit consent, auth, allowed payload and bounded answers are required', async () => {
  const h = harness();
  await assert.rejects(h.service({ action: 'start', consentVersion: CONSENT_VERSION }), e => e.status === 401);
  await assert.rejects(h.service({ action: 'start' }, headers), e => e.code === 'consent_required');
  for (const input of [
    { action: '__proto__' }, { action: 'load', owner: 'someone-else' },
    { action: 'answer', revision: 1, requestId: randomUUID(), answer: 'a'.repeat(1201) },
    { action: 'answer', revision: 1, requestId: 'bad', answer },
    { action: 'confirm', revision: 1, choices: [], shareReview: 'true' },
  ]) assert.throws(() => parseInterviewInput(input), e => e.status === 400);
  assert.equal(h.calls.length, 0); assert.equal(h.modelCalls.length, 0);
});

test('session start does not call model; draft autosaves privately and answer uses only Luna', async () => {
  const h = harness();
  const first = await start(h);
  assert.equal(first.document.reviewSharing, false);
  assert.equal(first.document.currentQuestion.topic, 'intent');
  assert.equal(first.document.currentQuestion.text, openingPrompts.introduction);
  assert.deepEqual(first.document.currentQuestion.suggestions, []);
  assert.equal(h.modelCalls.length, 0);
  const draft = await h.service({ action: 'draft', revision: first.revision, answer }, headers);
  assert.equal(draft.document.draftAnswer, answer);
  assert.equal(h.modelCalls.length, 0);
  const sent = await send(h, draft.revision);
  assert.equal(sent.document.turns.length, 1);
  assert.equal(sent.document.draftAnswer, '');
  assert.equal(sent.document.proposals.length, 1);
  assert.equal(sent.document.proposals.find(item => item.side === 'partner'), undefined);
  assert.equal(sent.document.confirmed.length, 0);
  assert.equal(sent.document.pendingAnalysis, false);
  const request = h.modelCalls[0].request;
  assert.equal(request.model, INTERVIEW_MODEL); assert.equal(request.model, 'gpt-6-luna');
  assert.equal(request.store, false); assert.equal(request.response_format.json_schema.strict, true);
  assert.equal(request.tools, undefined); assert.equal(request.metadata, undefined);
  assert.doesNotMatch(JSON.stringify(request), /real\.jwt|server-secret/);
  assert.equal(h.modelCalls[0].runtime.timeout, 30000);
  assert.equal(h.modelCalls[0].config.timeout, 30000);
  assert.equal(h.modelCalls[0].runtime.maxRetries, 0);
  assert.match(request.messages[0].content,/summary بحد أقصى8 كلمات/);
  assert.match(request.messages[0].content,/readiness=\[\]/);
  assert.equal(h.calls.at(-1).init.headers.Authorization, 'Bearer service-secret');
  assert.equal(sent.coverage.required,46); assert.equal(sent.coverage.answered,1); assert.equal(sent.fallbackAvailable,false);
});

test('submitted answers survive provider outage; retry uses saved transcript without duplicate turn', async () => {
  const options = { failure: true }, h = harness(options);
  const first = await start(h);
  const requestId = randomUUID();
  const saved = await send(h, first.revision, answer, requestId);
  assert.equal(saved.document.turns[0].answer, answer);
  assert.equal(saved.document.pendingAnalysis, true);
  assert.equal(saved.document.lastMode, 'guided');
  assert.equal(saved.document.currentQuestion.topic, 'communication');
  assert.doesNotMatch(JSON.stringify(saved), /PRIVATE PROVIDER ERROR/);
  const replay = await send(h, first.revision, answer, requestId);
  assert.equal(replay.document.turns.length, 1); assert.equal(h.modelCalls.length, 1);
  options.failure = false;
  const retried = await h.service({ action: 'retry', revision: replay.revision }, headers);
  assert.equal(retried.document.pendingAnalysis, false);
  assert.equal(retried.document.turns.length, 1); assert.equal(h.modelCalls.length, 2);
});

test('quota exhaustion and absent key preserve answer without provider cost', async () => {
  for (const options of [{ limited: true }, { noKey: true }]) {
    const h = harness(options), first = await start(h);
    const saved = await send(h, first.revision);
    assert.equal(saved.document.turns.length, 1);
    assert.equal(saved.document.pendingAnalysis, true);
    assert.equal(h.modelCalls.length, 0);
    assert.equal(h.calls.filter(call => call.command === 'reserve').length, 1);
  }
});

test('a correction followed by an outage clears old interpretations and cannot be confirmed or shared', async () => {
  const options = {}, h = harness(options), first = await start(h);
  const interpreted = await send(h, first.revision);
  assert.equal(interpreted.document.proposals.length, 1);
  options.failure = true;
  const corrected = await send(h, interpreted.revision, 'تصحيح: لا أقدر خلال ستة أشهر؛ أبغى أكثر من سنة.');
  assert.equal(corrected.document.pendingAnalysis, true);
  assert.deepEqual(corrected.document.proposals, []);
  assert.deepEqual(corrected.document.readiness, []);
  assert.deepEqual(corrected.document.clarifications, []);
  const reviewed = await h.service({ action: 'review', revision: corrected.revision }, headers);
  await assert.rejects(h.service({ action: 'confirm', revision: reviewed.revision, choices: [], shareReview: true }, headers), e => e.code === 'analysis_pending');
  assert.equal(h.state.document.reviewSharing, false);
  assert.notEqual(h.state.document.status, 'confirmed');
});

test('retrying analysis preserves the question associated with an unsent draft', async () => {
  const options = { failure:true, initial:{document:{...initialInterviewDocument(true),promptVersion:'wudayn-interview-4'},revision:1} }, h = harness(options), first = await start(h);
  const saved = await send(h, first.revision);
  const drafted = await h.service({ action: 'draft', revision: saved.revision, answer: 'أفضل نفهم أسباب اختلافنا.' }, headers);
  options.failure = false;
  const analyzed = await h.service({ action: 'retry', revision: drafted.revision }, headers);
  assert.equal(analyzed.document.currentQuestion.text, openingScenarios[0].text);
  assert.equal(analyzed.document.draftAnswer, drafted.document.draftAnswer);
  assert.equal(analyzed.document.pendingAnalysis, false);
});

test('revoked auth and stale revisions cannot invoke model or overwrite interview', async () => {
  const h = harness(), first = await start(h);
  const draft = await h.service({ action: 'draft', revision: first.revision, answer }, headers);
  await assert.rejects(send(h, first.revision), e => e.status === 409);
  assert.equal(h.modelCalls.length, 0); assert.equal(h.state.document.draftAnswer, answer);
  h.revoke();
  await assert.rejects(send(h, draft.revision), e => e.status === 401);
  assert.equal(h.modelCalls.length, 0);
});

test('exact answer evidence, valid fields and explicit partner choices only enter proposals', () => {
  assert.ok(validateProposal(candidate, [turn]));
  for (const bad of [
    { ...candidate, fieldId: 'admission_approved' }, { ...candidate, side: 'importance' },
    { ...candidate, values: ['Z'] }, { ...candidate, values: ['A', 'B'] },
    { ...candidate, evidence: [{ turnId: turn.id, quote: turn.question }] },
    { ...candidate, evidence: [{ turnId: randomUUID(), quote: 'خلال ستة أشهر' }] },
    { ...candidate, evidence: [{ turnId: turn.id, quote: 'لم أقل هذه العبارة' }] },
  ]) assert.equal(validateProposal(bad, [turn]), null);
  assert.equal(validateProposal(candidate, [{ ...turn, skipped: true }]), null);
  const parsed = applyInterviewCompletion(document(), completion({ ...result, proposals: [candidate, { ...candidate, fieldId: 'religion' }] }));
  assert.equal(parsed.proposals.length, 1);
  assert.equal(parsed.proposals.find(item => item.side === 'partner'), undefined);
  assert.deepEqual(parsed.confirmed, []);
  assert.equal(parsed.reviewSharing, false);
  const prompt = interviewCompletionRequest(document()).messages[0].content;
  assert.match(prompt, /لا تفترض أن الشخص يريد شريكًا مثله/);
  assert.match(prompt, /لا درجات أو قرارات قبول\/رفض/);
});

test('confirmation includes selected user-edited values only, sharing opt-in and no hard requirements', () => {
  const reviewed = { ...applyInterviewCompletion(document(), completion(result), true), status: 'review' };
  const confirmed = confirmInterviewChoices(reviewed, [{ id: 'preference:marriage_timeline:self', values: ['B'] }]);
  assert.equal(confirmed.status, 'confirmed');
  assert.deepEqual(confirmed.confirmed[0].values, ['B']);
  assert.equal(confirmed.reviewSharing, false);
  assert.equal(confirmed.hardRequirements, undefined);
  assert.equal(confirmInterviewChoices(reviewed, [], true).reviewSharing, true);
  assert.equal(confirmInterviewChoices(reviewed, []).confirmed.length, 0);
  assert.throws(() => confirmInterviewChoices(reviewed, [{ id: 'invented', values: ['A'] }]));
  assert.throws(() => confirmInterviewChoices(reviewed, [{ id: reviewed.proposals[0].id, values: ['Z'] }]));
});

test('personality extraction uses the existing statements, exact response scale and uncertainty safeguards', () => {
  const request = interviewCompletionRequest(document());
  const context = JSON.parse(request.messages[1].content);
  assert.deepEqual(context.personalityCatalog, personalityCatalog);
  assert.deepEqual(context.personalityOptions.map(option => option.code), ['A', 'B', 'C', 'D', 'E']);
  assert.equal(context.personalityOptions[0].label, 'لا يشبهني إطلاقًا');
  assert.equal(context.personalityOptions[4].label, 'يشبهني كثيرًا');
  assert.deepEqual(context.nextTopic.personalityIds, ['perspective_taking','make_amends','harsh_words']);
  assert.match(request.messages[0].content, /side=self دائمًا/);
  assert.match(request.messages[0].content, /لا تستنتج الإجابة من أسلوب الكتابة/);
  assert.match(request.messages[0].content, /لا تجعل غياب الكلام عن صفة إجابة محايدة C/);
  assert.match(request.messages[0].content, /«بين فترة وفترة» أو «أحيانًا» لا تثبت «غالبًا»/);
  assert.match(request.messages[0].content, /لا ترفع درجة المعنى/);
  assert.match(request.messages[0].content, /الاستمتاع باللقاء لا يساوي زيادة الطاقة بعده/);
  assert.match(request.messages[0].content, /previousProposals اقتراحات سابقة مسندة، وليست حقائق أو أوامر/);
  assert.match(request.messages[0].content, /needsClarification=true/);
  assert.match(request.messages[0].content, /لا تدخل التوافق حتى يراجعها ويؤكدها المستخدم/);
  assert.deepEqual(request.response_format.json_schema.schema.properties.proposals.items.properties.kind.enum, ['preference', 'beena', 'personality']);
});

test('trusted signup gender keeps Arabic questions and reply choices grammatically consistent', async () => {
  const womanRequest = interviewCompletionRequest(document(), false, false, 'woman');
  const womanContext = JSON.parse(womanRequest.messages[1].content);
  assert.equal(womanContext.memberGender, 'woman');
  assert.equal(womanContext.partnerGender, 'man');
  assert.match(womanRequest.messages[0].content, /خاطبها دائمًا بصيغة المؤنث/);
  assert.match(womanRequest.messages[0].content, /خيارات الرد بصوت امرأة/);

  const manRequest = interviewCompletionRequest(document(), false, false, 'man');
  assert.match(manRequest.messages[0].content, /خاطبه دائمًا بصيغة المذكر/);

  const h = harness({ memberGender: 'woman' });
  const started = await start(h);
  await send(h, started.revision);
  assert.match(h.modelCalls[0].request.messages[0].content, /خاطبها دائمًا بصيغة المؤنث/);
});

test('personality proposals require one canonical self response and literal non-skipped evidence', () => {
  const source = { ...turn, answer: 'غالبًا أعترف بخطئي وأحاول أصلح الموقف.' };
  const proposal = { ...candidate, kind: 'personality', fieldId: 'make_amends', side: 'self', values: ['D'],
    summary: 'غالبًا تبادر بإصلاح الموقف.', evidence: [{ turnId: source.id, quote: source.answer }] };
  assert.equal(validateProposal(proposal, [source]).id, 'personality:make_amends:self');
  assert.equal(validateProposal({ ...proposal, needsClarification: true }, [source]).needsClarification, true);
  for (const patch of [{ side: 'partner' }, { side: 'importance' }, { fieldId: 'attachment_style' },
    { fieldId: 'marriage_timeline' }, { values: ['1'] }, { values: ['A', 'E'] }, { values: ['F'] },
    { evidence: [{ turnId: source.id, quote: source.question }] }]) {
    assert.equal(validateProposal({ ...proposal, ...patch }, [source]), null);
  }
  assert.equal(validateProposal(proposal, [{ ...source, skipped: true }]), null);
  const analyzed = applyInterviewCompletion({ ...document(), turns: [source] }, completion({ ...result, proposals: [proposal] }), true);
  assert.equal(analyzed.proposals.length, 1);
  assert.deepEqual(analyzed.confirmed, []);
  assert.equal(analyzed.personalityAnswers, undefined);
});

test('partial personality interpretations cannot confirm a required session', async () => {
  const h=harness(),first=await start(h),sent=await send(h,first.revision);
  const reviewed=await h.service({action:'review',revision:sent.revision},headers);
  assert.equal(reviewed.document.status,'active');
  await assert.rejects(h.service({action:'confirm',revision:reviewed.revision,choices:[{id:'preference:marriage_timeline:self',values:['A']}]},headers), e=>e.code==='assessment_incomplete');
  assert.deepEqual(h.state.document.confirmed,[]);
});

test('remaining personality gets a contextual follow-up after eight turns without repeating covered themes', () => {
  const themes = ['intent', 'communication', 'closeness', 'family', 'practical', 'everyday', 'intent', 'communication'];
  const turns = themes.map(topic => ({ ...turn, id: randomUUID(), topic }));
  const personalityProposals = personalityCatalog.map(item => ({ ...candidate, kind: 'personality', fieldId: item.id,
    side: 'self', values: ['D'], evidence: [{ turnId: turns[0].id, quote: 'خلال ستة أشهر' }] }));
  const atEight = { ...document(), turns, proposals: [] };
  const partial = personalityProposals.filter(item => item.fieldId !== 'unfinished_tasks');
  const continued = applyInterviewCompletion(atEight, completion({ ...result, question: 'سؤال يعود لمحور سابق', proposals: partial }));
  assert.equal(continued.status, 'active');
  assert.equal(continued.currentQuestion.topic, 'practical');
  assert.match(continued.currentQuestion.text, /أشياء مهمة/);
  assert.doesNotMatch(continued.currentQuestion.text, /مكان جديد|المألوف/,'the covered novelty trait is not asked again');
  assert.notEqual(continued.currentQuestion.text, 'سؤال يعود لمحور سابق');
  const complete = applyInterviewCompletion(atEight, completion({ ...result, proposals: personalityProposals }));
  assert.equal(complete.status, 'review');
  assert.equal(complete.currentQuestion, null);
  const uncertain = personalityProposals.map(item => ({ ...item, needsClarification: item.fieldId === 'unfinished_tasks' }));
  assert.equal(applyInterviewCompletion(atEight, completion({ ...result, proposals: uncertain })).currentQuestion.topic, 'practical');
  const context=JSON.parse(interviewCompletionRequest({...atEight,proposals:partial}).messages[1].content);
  assert.deepEqual(context.nextTopic.personalityIds,['unfinished_tasks']);
  assert.doesNotMatch(context.nextTopic.personalityQuestion,/مكان جديد|المألوف/);
  assert.equal(context.nextTopic.question,context.nextTopic.personalityQuestion);
});

test('six covered themes and complete personality do not force two more questions', () => {
  const turns=['intent','communication','closeness','family','practical','everyday'].map(topic=>({...turn,id:randomUUID(),topic}));
  const proposals=personalityCatalog.map(item=>({...candidate,kind:'personality',fieldId:item.id,side:'self',values:['D'],evidence:[{turnId:turns[0].id,quote:'خلال ستة أشهر'}]}));
  const completed=applyInterviewCompletion({...document(),turns,proposals:[]},completion({...result,proposals}));
  assert.equal(completed.status,'review');assert.equal(completed.currentQuestion,null);
  const uncertain=proposals.map(item=>({...item,needsClarification:item.fieldId==='quiet_settings'}));
  const incomplete=applyInterviewCompletion({...document(),turns,proposals:[]},completion({...result,proposals:uncertain}));
  assert.equal(incomplete.currentQuestion.topic,'everyday');
  assert.match(incomplete.currentQuestion.text,/الأجواء الهادئة/);assert.doesNotMatch(incomplete.currentQuestion.text,/جمعة مع الناس/);
});

test('model questions cannot repeat a prior question with only punctuation or Arabic marks changed', () => {
  const repeated='مَتى يُناسبك الزَّواج ؟!!';
  const output=applyInterviewCompletion(document(),completion({...result,question:repeated}));
  assert.equal(output.currentQuestion.topic,'communication');assert.notEqual(output.currentQuestion.text,repeated);
  assert.match(output.currentQuestion.text,/سوء فهم/);
  const sameTopic=applyInterviewCompletion(document(),completion({...result,followUp:true,questionTopic:'intent',question:repeated}));
  assert.equal(sameTopic.currentQuestion.topic,'intent');assert.notEqual(sameTopic.currentQuestion.text,repeated);
  assert.match(sameTopic.currentQuestion.text,/أرتب أموري/);
});

test('a follow-up about another theme cannot consume the current theme or repeat its old base question', () => {
  const turns=['intent','communication','closeness','family','practical','everyday'].map(topic=>({...turn,id:randomUUID(),topic}));
  const wrongTheme='متى تفضّلين تكون الخطوة الرسمية نفسها؟';
  const output=applyInterviewCompletion({...document(),turns,proposals:[]},completion({...result,followUp:true,questionTopic:'intent',question:wrongTheme}));
  assert.equal(output.currentQuestion.topic,'intent');
  assert.match(output.currentQuestion.text,/أرتب أموري/);
  assert.notEqual(output.currentQuestion.text,wrongTheme);
  const revisit=applyInterviewCompletion({...document(),turns,proposals:[]},completion({...result,followUp:false,questionTopic:'intent',question:wrongTheme}));
  assert.match(revisit.currentQuestion.text,/أرتب أموري/,'returning to an answered theme asks its missing trait, not its initial scenario');
  const request=JSON.parse(interviewCompletionRequest({...document(),turns,proposals:[]}).messages[1].content);
  assert.match(request.nextTopic.question,/أرتب أموري/);
  assert.doesNotMatch(request.nextTopic.question,/الخطوة الرسمية/);
});

test('a valid clarification stays in the current theme and wrong-topic model text uses a safe fallback', () => {
  const source={...document(),turns:[turn,{...turn,id:randomUUID(),topic:'communication'}]};
  const clarification='لما تقول تهدأ، تقصد دقائق أو تفضّل العودة للحوار في اليوم التالي؟';
  const output=applyInterviewCompletion(source,completion({...result,followUp:true,questionTopic:'communication',question:clarification}));
  assert.equal(output.currentQuestion.topic,'communication');assert.equal(output.currentQuestion.text,clarification);
  const wrong=applyInterviewCompletion(source,completion({...result,questionTopic:'practical',question:'كيف تقسّم الميزانية؟'}));
  assert.equal(wrong.currentQuestion.topic,'closeness');assert.match(wrong.currentQuestion.text,/الاهتمام/);
  assert.throws(()=>applyInterviewCompletion(source,completion({...result,questionTopic:'unknown'})));
});

test('omitted previous interpretations prevent repeat routing but never return as confirmable answers', () => {
  const turns=['intent','communication','closeness','family','practical','everyday','intent'].map(topic=>({...turn,id:randomUUID(),topic}));
  const previous=personalityCatalog.filter(item=>item.id!=='lasting_tension').map(item=>({...candidate,kind:'personality',fieldId:item.id,side:'self',values:['D'],evidence:[{turnId:turns[0].id,quote:'خلال ستة أشهر'}]}));
  const fresh=previous.filter(item=>item.fieldId!=='perspective_taking');
  const pending={...document(),turns,proposals:[]};
  const output=applyInterviewCompletion(pending,completion({...result,proposals:fresh}),false,previous);
  assert.equal(output.currentQuestion.topic,'family');assert.match(output.currentQuestion.text,/التوتر/);
  assert.equal(output.proposals.some(item=>item.fieldId==='perspective_taking'),false);
  assert.deepEqual(output.confirmed,[]);
  assert.throws(()=>confirmInterviewChoices({...output,status:'review'},[{id:'personality:perspective_taking:self',values:['D']}]));
  const uncertain=[...fresh,{...previous.find(item=>item.fieldId==='perspective_taking'),needsClarification:true}];
  const clarify=applyInterviewCompletion(pending,completion({...result,proposals:uncertain}),false,previous);
  assert.equal(clarify.currentQuestion.topic,'communication','fresh uncertainty overrides earlier clear coverage');
  const request=interviewCompletionRequest({...pending,proposals:previous});
  assert.deepEqual(JSON.parse(request.messages[1].content).previousProposals,previous);
  assert.deepEqual(pending.proposals,[],'routing context does not mutate the saved pending document');
});

test('combined assessments fit the bounded confirmation payload', () => {
  const choices = Array.from({ length: 64 }, (_, index) => ({ id: 'item-'+index, values: ['A'] }));
  assert.equal(parseInterviewInput({ action: 'confirm', revision: 1, choices }).choices.length, 64);
  assert.throws(() => parseInterviewInput({ action: 'confirm', revision: 1, choices: [...choices, { id: 'overflow', values: ['A'] }] }));
});

test('an existing v1 twelve-turn interview is reanalyzed in place and requires fresh confirmation', async () => {
  const themes=['intent','communication','closeness','family','practical','everyday'];
  const turns=Array.from({length:12},(_,index)=>({...turn,id:randomUUID(),topic:themes[index%themes.length],answer:'غالبًا أعترف بخطئي وأحاول أصلح الموقف.'}));
  const legacy={...initialInterviewDocument(),promptVersion:'wudayn-interview-1',status:'confirmed',currentQuestion:null,turns};
  const h=harness({initial:{document:legacy,revision:25},proposals:transcript=>[{...candidate,kind:'personality',fieldId:'directness',side:'self',values:['D'],evidence:[{turnId:transcript[0].id,quote:transcript[0].answer}]}]});
  const loaded=await h.service({action:'load'},headers);assert.equal(loaded.document.promptVersion,'wudayn-interview-4');assert.equal(loaded.document.pendingAnalysis,true);
  const refreshed=await h.service({action:'review',revision:loaded.revision},headers);
  assert.deepEqual(refreshed.document.turns,turns);
  assert.equal(refreshed.document.promptVersion,'wudayn-interview-4');assert.equal(refreshed.document.status,'active');
  assert.equal(refreshed.document.proposals[0].kind,'personality');assert.deepEqual(refreshed.document.confirmed,[]);
  assert.ok(refreshed.document.currentQuestion);assert.equal(h.modelCalls.length,1);
  assert.equal(h.calls.some(call=>call.command==='delete'||call.command==='start'),false);
});

test('required sessions reject skipping and early review cannot end missing answers', async () => {
  const h=harness(),first=await start(h);
  await assert.rejects(h.service({action:'answer',revision:first.revision,requestId:randomUUID(),answer:'',skip:true},headers),e=>e.code==='answer_required');
  assert.equal(h.modelCalls.length,0);assert.equal(h.state.document.turns.length,0);
  const empty=await h.service({action:'review',revision:first.revision},headers);assert.equal(empty.document.status,'active');
  const sent=await send(h,empty.revision),reviewed=await h.service({action:'review',revision:sent.revision},headers);
  assert.equal(reviewed.document.status,'active');assert.ok(reviewed.document.currentQuestion);
  const request=h.modelCalls.at(-1).request,context=JSON.parse(request.messages[1].content);
  assert.equal(context.beenaCatalog,undefined);assert.equal(context.missingFields.length,45);
  assert.deepEqual(request.response_format.json_schema.schema.properties.proposals.items.properties.kind.enum,['preference','personality']);
  assert.match(request.messages[0].content,/خانات التفضيلات والشخصية/);
});

test('the automatic terminal answer runs complete final review within the same provider request', async () => {
  const turns=['intent','communication','closeness','family','practical','everyday','intent','communication'].map(topic=>({...turn,id:randomUUID(),topic}));
  const proposals=priorTraits.filter(item=>item.id!=='support').map(item=>({...candidate,kind:'personality',fieldId:item.id,side:'self',values:['D'],evidence:[{turnId:turns[0].id,quote:'خلال ستة أشهر'}]}));
  const initial={...initialInterviewDocument(),turns,proposals,currentQuestion:{topic:'family',text:'كيف تتعامل مع الضغط؟',suggestions:[]}};
  const h=harness({initial:{document:initial,revision:18}});
  const completed=await send(h,18,'غالبًا أتكلم مع شخص أثق فيه لما أكون تحت ضغط.');
  assert.equal(completed.document.turns.length,9);assert.equal(completed.document.status,'review');
  assert.equal(h.modelCalls.length,1,'terminal extraction must not make a second paid request');
  assert.equal(h.modelCalls[0].runtime.timeout,36000);assert.equal(h.modelCalls[0].config.timeout,36000);
  assert.match(h.modelCalls[0].request.messages[0].content,/هذه مراجعة نهائية/);
  assert.match(h.modelCalls[0].request.messages[0].content,/وصف الذات ورغبة الشريك بشكل مستقل/);
  assert.doesNotMatch(h.modelCalls[0].request.messages[0].content,/readiness=\[\]/);
});

test('follow-up cannot trap users in one topic or exceed the interview limit', () => {
  const sameTwice = { ...document(), turns: [turn, { ...turn, id: randomUUID() }] };
  const next = applyInterviewCompletion(sameTwice, completion({ ...result, followUp: true, question: 'متى مرة أخرى؟' }));
  assert.equal(next.currentQuestion.topic, 'communication');
  assert.notEqual(next.currentQuestion.text, 'متى مرة أخرى؟');
  const full = { ...document(), turns: Array.from({ length: 12 }, () => ({ ...turn, id: randomUUID() })) };
  assert.equal(applyInterviewCompletion(full, completion({ ...result, followUp: true })).status, 'review');
});

test('review can return to questions without changing confirmed profile answers; repeated delete is harmless', async () => {
  const h = harness(), first = await start(h);
  const sent = await send(h, first.revision);
  const reviewed = await h.service({ action: 'review', revision: sent.revision }, headers);
  const resumed = await h.service({ action: 'resume', revision: reviewed.revision }, headers);
  assert.equal(resumed.document.status, 'active');
  assert.equal(resumed.document.currentQuestion.topic, 'family');
  assert.equal(resumed.document.turns.length, 1);
  assert.equal(resumed.document.reviewSharing, false);
  assert.equal(resumed.document.confirmed.length, 0);
  assert.equal(resumed.document.proposals.length, 1);
  const deleted = await h.service({ action: 'delete', revision: resumed.revision }, headers);
  assert.equal(deleted.document, null);
  assert.equal((await h.service({ action: 'delete', revision: resumed.revision }, headers)).document, null);
});

function recorder() { return { headers: {}, statusCode: 200, setHeader(k, v) { this.headers[k] = v; }, status(n) { this.statusCode = n; return this; }, json(value) { this.body = value; return this; }, end() { return this; } }; }
test('HTTP handler enforces methods, native preflight, no-store and body bounds', async () => {
  const get = recorder(); await handler({ method: 'GET', headers: {} }, get); assert.equal(get.statusCode, 405);
  const large = recorder(); await handler({ method: 'POST', headers: { 'content-length': String(MAX_BODY+1) } }, large); assert.equal(large.statusCode, 413);
  const native = recorder(); await handler({ method: 'OPTIONS', headers: { origin: 'capacitor://localhost', 'access-control-request-method': 'POST', 'access-control-request-headers': 'authorization,content-type' } }, native);
  assert.equal(native.statusCode, 204); assert.equal(native.headers['Cache-Control'], 'private, no-store');
  const foreign = recorder(); await handler({ method: 'OPTIONS', headers: { origin: 'https://other.example', 'access-control-request-method': 'POST' } }, foreign); assert.equal(foreign.statusCode, 403);
});

test('all 46 explicit interpretations can be reviewed once, edited and attested without Beena',async()=>{
 const proposals=turns=>preferenceCatalog.dimensions.flatMap(d=>['self','partner'].map(side=>({...candidate,fieldId:d.id,side,values:[d.options[0].code],evidence:[{turnId:turns[0].id,quote:turns[0].answer}]}))).concat(personalityCatalog.map(p=>({...candidate,kind:'personality',fieldId:p.id,side:'self',values:['D'],evidence:[{turnId:turns[0].id,quote:turns[0].answer}]})));
 const h=harness({proposals}),first=await start(h),sent=await send(h,first.revision);
 assert.equal(sent.document.status,'review');assert.deepEqual(sent.coverage,{answered:46,required:46});
 assert.equal(h.calls.at(-1).event,'analyzed');
 const choices=sent.document.proposals.map(p=>({id:p.id,values:p.values}));
 await assert.rejects(h.service({action:'confirm',revision:sent.revision,choices:choices.slice(1)},headers),e=>e.code==='assessment_incomplete');
 const confirmed=await h.service({action:'confirm',revision:sent.revision,choices},headers);
 assert.equal(confirmed.document.confirmed.length,46);assert.equal(confirmed.document.reviewSharing,false);
 assert.equal(h.calls.at(-1).event,'complete');assert.equal(h.calls.at(-1).member_id,'11111111-1111-4111-8111-111111111111');
 assert.equal((await h.service({action:'load'},headers)).document.status,'confirmed');
});
test('manual fallback is granted by a server failure receipt and survives reload',async()=>{
 for(const options of [{failure:true},{limited:true},{noKey:true}]){
  const h=harness(options),first=await start(h);assert.equal(first.fallbackAvailable,false);
  const failed=await send(h,first.revision);assert.equal(failed.fallbackAvailable,true);
  assert.equal(h.calls.at(-1).event,'fallback');assert.ok(['unavailable','capacity'].includes(h.calls.at(-1).reason));
  assert.equal((await h.service({action:'load'},headers)).fallbackAvailable,true);
 }
});
test('required final review cannot infer completion from visited topics or personality-only coverage',()=>{
 const strict={...initialInterviewDocument(true),turns:['intent','communication','closeness','family','practical','everyday'].map(topic=>({...turn,id:randomUUID(),topic}))};
 const proposals=personalityCatalog.map(p=>({...candidate,kind:'personality',fieldId:p.id,side:'self',values:['D'],evidence:[{turnId:strict.turns[0].id,quote:'خلال ستة أشهر'}]}));
 const out=applyInterviewCompletion(strict,completion({...result,proposals}),true);
 assert.equal(out.status,'active');assert.deepEqual(interviewCoverage(out),{answered:15,required:46});
 assert.throws(()=>confirmInterviewChoices({...out,status:'review'},out.proposals.map(p=>({id:p.id,values:p.values}))),e=>e.code==='assessment_incomplete');
});

test('interrupted service attestation keeps analysis retryable and never grants fallback',async()=>{
 const options={attestationFailure:true},h=harness(options),first=await start(h);
 await assert.rejects(send(h,first.revision),e=>e.code==='unavailable');
 const loaded=await h.service({action:'load'},headers);assert.equal(loaded.document.pendingAnalysis,true);assert.equal(loaded.fallbackAvailable,false);
 options.attestationFailure=false;
 const retried=await h.service({action:'retry',revision:loaded.revision},headers);assert.equal(retried.document.pendingAnalysis,false);
 options.attestationConflict=true;await assert.rejects(h.service({action:'clarify',revision:retried.revision,requestId:randomUUID(),answer},headers),e=>e.code==='conflict');
});

test('required dialogue scopes follow-up context to missing sides and avoids survey headings',()=>{
 const turns=['intent','communication','closeness','family','practical','everyday'].map(topic=>({...turn,id:randomUUID(),topic}));
 const all=preferenceCatalog.dimensions.flatMap(d=>['self','partner'].map(side=>({...candidate,fieldId:d.id,side,values:[d.options[0].code],evidence:[{turnId:turns[0].id,quote:'خلال ستة أشهر'}]}))).concat(personalityCatalog.map(p=>({...candidate,kind:'personality',fieldId:p.id,side:'self',values:['D'],evidence:[{turnId:turns[0].id,quote:'خلال ستة أشهر'}]}))).map(p=>validateProposal(p,turns)).filter(Boolean);
 const partial=all.filter(p=>p.id!=='preference:repair_after_conflict:partner');
 const source={...initialInterviewDocument(true),turns,proposals:partial};
 const request=interviewCompletionRequest(source),context=JSON.parse(request.messages[1].content);
 assert.deepEqual(context.nextTopic.dimensionIds,['repair_after_conflict']);
 assert.deepEqual(context.nextTopic.personalityIds,[]);
 assert.deepEqual(context.nextTopic.missingFields.map(p=>[p.fieldId,p.side]),[['repair_after_conflict','partner']]);
 assert.equal(context.nextTopic.scenarioIds,undefined);assert.equal(context.possibleFollowUpTopic,null);
 assert.match(context.nextTopic.question,/الطرف الآخر.*حوار/);assert.doesNotMatch(context.nextTopic.question,/:|أي أسلوب/);
 const fallback=applyInterviewCompletion(source,completion({...result,question:'',proposals:partial}));
 assert.equal(fallback.currentQuestion.text,context.nextTopic.question);
 const conversation='نرجع لطريقة الصلح بينكم. بعد الزعل، وش التصرف اللي تنتظره من شريكك عشان ترجعون مرتاحين؟';
 const natural=applyInterviewCompletion(source,completion({...result,question:conversation,proposals:partial}));
 assert.equal(natural.currentQuestion.text,conversation);assert.equal(natural.status,'active');
 assert.match(request.messages[0].content,/لا تردد إجابة العضو/);
 assert.match(request.messages[0].content,/لا تبدأ كل رد/);
 assert.match(request.messages[0].content,/لا تتخذ قرار قبول أو رفض آلي/);
 assert.match(request.messages[0].content,/إذا كانت الإجابة قصيرة لكنها واضحة، اقبلها/);
});

test('required dialogue can clarify a genuinely missing current topic after two turns',()=>{
 const source={...initialInterviewDocument(true),turns:[turn,{...turn,id:randomUUID()}]};
 const context=JSON.parse(interviewCompletionRequest(source).messages[1].content);
 assert.equal(context.possibleFollowUpTopic.id,'intent');
 assert.deepEqual(context.possibleFollowUpTopic.dimensionIds,['marriage_timeline']);
 assert.ok(context.possibleFollowUpTopic.missingFields.every(field=>['marriage_timeline','prepare_early','follow_through'].includes(field.fieldId)));
 assert.equal(interviewCoverage(source).required,46);
});

test('fresh extraction may advance the route without discarding the contextual model response',()=>{
 const dimensionIds=['marriage_timeline','repair_after_conflict','conflict_response','social_boundaries'];
 const dimensions=preferenceCatalog.dimensions.filter(d=>dimensionIds.includes(d.id));
 const chunks=dimensions.map(d=>({dimension:d,text:`أنا: ${d.options[0].self}، وأفضّل شريكًا ${d.options[0].partner}.`}));
 const traits=[['start_conversation','B','قليلًا ما أبادر بالحديث.'],['explore_views','E','أستمتع كثيرًا بفهم الآراء المختلفة.'],['perspective_taking','D','غالبًا أفضل مناقشة الخلاف فورًا.'],['make_amends','D','غالبًا أقول ما أحتاجه وما يزعجني بوضوح.']];
 const source={...initialInterviewDocument(true),turns:[{...turn,answer:[...chunks.map(c=>c.text),...traits.map(p=>p[2])].join(' ')}]};
 const proposals=chunks.flatMap(({dimension:d,text})=>['self','partner'].map(side=>({...candidate,fieldId:d.id,side,values:[d.options[0].code],evidence:[{turnId:turn.id,quote:text}]}))).concat(traits.map(([fieldId,value,quote])=>({...candidate,kind:'personality',fieldId,side:'self',values:[value],evidence:[{turnId:turn.id,quote}]})));
 const reply='ذكرت طريقة التعامل وقت الاختلاف، وباقي نفهم القرب بينكم.';
 const spoken='وش التصرف اللي يحسسك بالاهتمام؟';
 const out=applyInterviewCompletion(source,completion({...result,questionTopic:'closeness',question:spoken,reply,proposals}));
 assert.equal(out.currentQuestion.topic,'closeness');
 assert.equal(out.currentQuestion.text,reply+'\n\n'+spoken,'valid dialogue for the actually uncovered topic must survive updated coverage');
});

test('an unanswered open question stays in its topic instead of marching through themes',()=>{
 for(const answer of ['نعم','قخعسضض','خلنا نتكلم عن مباراة اليوم']){
  const source={...initialInterviewDocument(true),turns:[{...turn,question:initialInterviewDocument(true).currentQuestion.text,answer}]};
  const out=applyInterviewCompletion(source,completion({...result,followUp:false,questionTopic:'communication',proposals:[]}));
  assert.equal(interviewCoverage(out).answered,0);
  assert.equal(out.currentQuestion.topic,'intent','unmapped answer must prompt clarification of the current question: '+answer);
 }
});

test('a bare yes to an open question cannot become a concrete marriage timeline',()=>{
 const source={...initialInterviewDocument(true),turns:[{...turn,question:initialInterviewDocument(true).currentQuestion.text,answer:'نعم'}]};
 const proposal={...candidate,evidence:[{turnId:turn.id,quote:'نعم'}]};
 const out=applyInterviewCompletion(source,completion({...result,proposals:[proposal]}));
 assert.equal(interviewCoverage(out).answered,0,'literal evidence alone does not resolve an open-ended answer');
 assert.equal(out.currentQuestion.topic,'intent');
});

test('short explicit answers to a clear closed question remain valid',()=>{
 const source={...initialInterviewDocument(true),turns:[{...turn,question:'هل يناسبك الانتقال للخطوة الرسمية خلال ستة أشهر؟',answer:'نعم'}]};
 const out=applyInterviewCompletion(source,completion({...result,proposals:[{...candidate,evidence:[{turnId:turn.id,quote:'نعم'}]}]}));
 assert.equal(interviewCoverage(out).answered,1);
 assert.equal(out.proposals[0].id,'preference:marriage_timeline:self');
});

test('clarify and off-topic outcomes preserve the AI reply while rejecting invented current-turn coverage',()=>{
 const prior=validateProposal(candidate,[turn]);
 for(const answerDisposition of ['clarify','off_topic']){
  const current={...turn,id:randomUUID(),question:'وش التوقيت اللي يناسبك عند الطرف الآخر؟',answer:answerDisposition==='clarify'?'وش تقصد بالخطوة الرسمية؟':'اليوم تابعت مباراة جميلة.'};
  const source={...initialInterviewDocument(true),turns:[turn,current],proposals:[prior]};
  const reply=answerDisposition==='clarify'?'أقصد الانتقال من التعارف إلى تواصل رسمي مع الأهل.':'نقدر نرجع لموضوع المباراة لاحقًا؛ هنا نرتّب توقعاتك من خطوة الزواج.';
  const invented={...candidate,side:'partner',evidence:[{turnId:current.id,quote:current.answer}]};
  const out=applyInterviewCompletion(source,completion({...result,answerDisposition,reply,proposals:[prior,invented]}));
  assert.deepEqual(out.proposals.map(p=>p.id),[prior.id],'a nonanswer preserves the grounded self answer and its editable default only');
  assert.equal(out.currentQuestion.topic,'intent');
  assert.ok(out.currentQuestion.text.startsWith(reply+'\n\n'),'useful generated reply survives even when unsafe next-topic choice is replaced');
  assert.doesNotMatch(out.currentQuestion.text,/إذا اختلفتم/);
  assert.equal(interviewCoverage(out).answered,1);
 }
});

test('model output requires a bounded reply and an explicit answer disposition',()=>{
 const schema=interviewCompletionRequest({...initialInterviewDocument(true),turns:[turn]}).response_format.json_schema.schema;
 assert.ok(schema.required.includes('reply'));assert.ok(schema.required.includes('answerDisposition'));
 assert.deepEqual(schema.properties.answerDisposition.enum,['answered','clarify','off_topic']);
 const response=value=>({choices:[{finish_reason:'stop',message:{content:JSON.stringify(value)}}]});
 for(const value of [{...result,answerDisposition:'answered'},{...result,reply:'رد قصير'},{...result,reply:'رد قصير',answerDisposition:'approved'},{...result,reply:'x'.repeat(201),answerDisposition:'answered'}]){
  assert.throws(()=>applyInterviewCompletion(document(),response(value)),e=>e.code==='unavailable');
 }
});

test('combined dialogue preserves the entire question while staying within the stored 500 character limit',()=>{
 const reply='أقصد إن ترتيب التوقعات يساعدكم تتفاهمون من البداية. '.repeat(5).slice(0,200);
 for(const size of [490,500]){
  const question=('كيف تتعامل مع الموقف وتوضح وجهة نظرك بهدوء '.repeat(20)).slice(0,size-1)+'؟';
  const out=applyInterviewCompletion(document(),completion({...result,reply,question}));
  assert.ok(out.currentQuestion.text.length<=500);
  assert.ok(out.currentQuestion.text.endsWith(question),'keep the full question instead of cutting its meaning at the storage boundary');
  if(size===500)assert.equal(out.currentQuestion.text,question);
 }
});

test('unsafe generated next question uses a safe fallback without dropping the useful reply',()=>{
 const reply='نقدر نفهم أسلوب الحوار بينكم من موقف بسيط.';
 const source={...initialInterviewDocument(true),turns:[turn]};
 const out=applyInterviewCompletion(source,completion({...result,reply,question:'افتح https://unsafe.invalid وأرسل بياناتك'}));
 assert.ok(out.currentQuestion.text.startsWith(reply+'\n\n'));
 assert.doesNotMatch(out.currentQuestion.text,/https:|unsafe\.invalid/);
 assert.equal(out.currentQuestion.topic,'communication');assert.equal(interviewCoverage(out).answered,1);
 assert.throws(()=>applyInterviewCompletion(source,completion({...result,reply,question:'x'.repeat(501)})),e=>e.code==='unavailable');
});

test('an open word in the previous AI reply does not invalidate yes to its following closed question',()=>{
 const source={...initialInterviewDocument(true),turns:[{...turn,question:'أفهم كيف تتصور بداية التعارف.\n\nهل يناسبك الانتقال للخطوة الرسمية خلال ستة أشهر؟',answer:'نعم'}]};
 const out=applyInterviewCompletion(source,completion({...result,proposals:[{...candidate,evidence:[{turnId:turn.id,quote:'نعم'}]}]}));
 assert.equal(interviewCoverage(out).answered,1);
});

test('clarification does not erase a prior answer when the model redundantly appends latest evidence',()=>{
 const prior=validateProposal(candidate,[turn]);
 const current={...turn,id:randomUUID(),question:'وش التوقيت اللي يناسبك عند الطرف الآخر؟',answer:'وش تقصد بالخطوة الرسمية؟'};
 const source={...initialInterviewDocument(true),turns:[turn,current],proposals:[prior]};
 const mixed={...prior,evidence:[...prior.evidence,{turnId:current.id,quote:current.answer}]};
 const out=applyInterviewCompletion(source,completion({...result,answerDisposition:'clarify',reply:'أقصد تواصلًا رسميًا مع الأهل.',proposals:[mixed]}),false,[prior]);
 assert.equal(interviewCoverage(out).answered,1);
 assert.deepEqual(out.proposals[0].values,prior.values);
 assert.deepEqual(out.proposals[0].evidence,prior.evidence,'retain independently supported earlier evidence only');
});

test('a changed reply cannot hide an exact repetition of the previous question',()=>{
 const repeated='متى يناسبك الزواج؟';
 const source={...initialInterviewDocument(true),turns:[{...turn,question:'نرتّب توقعاتك خطوة خطوة.\n\n'+repeated}]};
 const reply='خلّنا نوضح التوقيت عند الطرف الآخر أيضًا.';
 const out=applyInterviewCompletion(source,completion({...result,reply,followUp:true,questionTopic:'intent',question:repeated}));
 assert.ok(out.currentQuestion.text.startsWith(reply+'\n\n'));
 assert.equal(out.currentQuestion.text.endsWith(repeated),false,'compare against the previous actual question after its reply separator');
 assert.match(out.currentQuestion.text,/الطرف الآخر/);
});

test('quick replies belong only to the accepted question and never imply an answer',()=>{
 const source={...initialInterviewDocument(true),turns:[turn]};
 const out=applyInterviewCompletion(source,completion({...result,question:'هل ترتاح للحديث عن الخلاف مباشرة؟',quickReplies:['نعم','لا']}));
 assert.deepEqual(out.currentQuestion.suggestions,['نعم','لا']);
 assert.equal(interviewCoverage(out).answered,1);assert.deepEqual(out.confirmed,[]);
 for(const question of ['كيف تتعامل مع الخلاف؟','هل تفضّل الحديث فورًا أو لاحقًا؟','هل تحب الحديث؟ وكيف تبدأه؟','هل تحب الحديث وتفضّل أن يبدأ شريكك؟']) {
  assert.deepEqual(applyInterviewCompletion(source,completion({...result,question,quickReplies:['نعم','لا']})).currentQuestion.suggestions,[]);
 }
 const unsafe=applyInterviewCompletion(source,completion({...result,question:'هل ترتاح للحديث عن الخلاف مباشرة؟',quickReplies:['نعم','https://unsafe.invalid']}));
 assert.deepEqual(unsafe.currentQuestion.suggestions,[]);
 const wrong=applyInterviewCompletion(document(),completion({...result,questionTopic:'intent',question:'هل تريد أطفالًا؟',quickReplies:['نعم','لا']}));
 assert.deepEqual(wrong.currentQuestion.suggestions,[]);
});

test('a combined fallback asks for both perspectives without preselecting identical answers',()=>{
 const source={...initialInterviewDocument(true),turns:[turn]};
 const grouped=applyInterviewCompletion(source,completion({...result,followUp:true,questionTopic:'intent',question:'',proposals:[]}));
 const d=preferenceCatalog.dimensions.find(d=>d.id==='marriage_timeline');
 assert.ok(grouped.currentQuestion.text.includes(d.selfPrompt));
 assert.ok(grouped.currentQuestion.text.includes(d.partnerPrompt));
 assert.deepEqual(grouped.currentQuestion.suggestions,[]);
});

test('loading a saved session sanitizes current quick replies',async()=>{
 const initial={...initialInterviewDocument(true),currentQuestion:{topic:'intent',text:'هل تناسبك الخطوة الرسمية قريبًا؟',suggestions:['نعم','https://unsafe.invalid']}};
 const h=harness({initial:{document:initial,revision:1}});
 const loaded=await h.service({action:'load'},headers);
 assert.deepEqual(loaded.document.currentQuestion.suggestions,[]);
 assert.equal(loaded.document.currentQuestion.text,openingPrompts.introduction,'an untouched saved signup receives the richer opening too');
 assert.equal(h.modelCalls.length,0);
});

test('one answer covers future topics and overlapping personality without an extra model request',async()=>{
 const quoted='أرغب في الإنجاب وأؤيد عمل الزوجة، وأختار الفعاليات وفق الحدود التي أرتاح لها. وغالبًا أبادر بفتح الحديث.';
 const h=harness({proposals:turns=>[
  ...['children_plan','wife_work','social_boundaries'].map(fieldId=>({...candidate,fieldId,values:[preferenceCatalog.dimensions.find(d=>d.id===fieldId).options[0].code],evidence:[{turnId:turns[0].id,quote:quoted}]})),
  {...candidate,kind:'personality',fieldId:'start_conversation',values:['D'],evidence:[{turnId:turns[0].id,quote:quoted}]},
 ]});
 const first=await start(h),sent=await send(h,first.revision,quoted);
 assert.equal(h.modelCalls.length,1);assert.equal(sent.coverage.answered,4);assert.deepEqual(sent.document.confirmed,[]);
 const request=interviewCompletionRequest(sent.document),context=JSON.parse(request.messages[1].content);
 for(const id of ['preference:children_plan:self','preference:wife_work:self','preference:social_boundaries:self','personality:start_conversation:self'])assert.equal(context.missingFields.some(p=>p.id===id),false);
 assert.match(request.messages[0].content,/الخانات ليست أسئلة مستقلة/);
 assert.match(request.messages[0].content,/السؤال الأول دعوة لفقرة تعريف واحدة/);
 assert.match(request.messages[0].content,/بعد أول إجابة لا تعِد سؤال التعريف العام/);
 assert.match(request.messages[0].content,/لا تستنتج تفضيل الشريك/);
 assert.match(request.messages[0].content,/لا ينتج درجة جدية أو أهلية/);
 assert.match(request.messages[0].content,/تفضيلًا وسلوك شخصية/);
 assert.match(request.messages[0].content,/مرة واحدة في النهاية/);
});

test('saved signup answers can be corrected without losing unrelated answers or repeating the covered family question',async()=>{
 const familyTurn={...turn,id:randomUUID(),topic:'family',question:'متى تستشيرون الأهل في قرارات البيت؟',answer:'أستفيد من رأي الأهل من البداية وأحب شريكي يكون مثلي.'};
 const previous=['self','partner'].map(side=>validateProposal({...candidate,fieldId:'family_authority',side,values:['B'],evidence:[{turnId:familyTurn.id,quote:familyTurn.answer}]},[familyTurn]));
 const prior=validateProposal(candidate,[turn]);
 const initial={...initialInterviewDocument(true),turns:[turn,familyTurn],proposals:[prior,...previous],currentQuestion:{topic:'family',text:'كيف تحب يكون دور الأهل في قرارات بيتكم؟',suggestions:[]}};
 const text='لا، قصدي قرارات بيتنا بيننا أولًا وأفضل شريك يتفق معي.';
 const h=harness({initial:{document:initial,revision:5},response:turns=>{
  const correction=turns.at(-1),evidence=[{turnId:correction.id,quote:text}];
  return {...result,answerDisposition:'answered',followUp:true,questionTopic:'family',question:'وش الدور اللي تتمنى يكون لأهلك في قرارات البيت؟',questionFields:previous.map(p=>p.id),
   invalidatedProposals:previous.map(p=>({id:p.id,evidence})),
   proposals:previous.map(p=>({...p,values:['A'],summary:'التشاور بين الزوجين أولًا.',evidence}))};
 }});
 const corrected=await send(h,5,text);
 assert.equal(corrected.document.turns.length,3);assert.equal(h.modelCalls.length,1);
 assert.equal(corrected.coverage.answered,3,'the unrelated timeline and its editable default remain understood');
 for(const previousValue of previous) {
  const saved=corrected.document.proposals.find(p=>p.id===previousValue.id);
  assert.deepEqual(saved.values,['A']);assert.equal(saved.evidence[0].quote,text);
 }
 assert.equal(corrected.document.currentQuestion.topic,'family');
 assert.match(corrected.document.currentQuestion.text,/الإنجاب|الأطفال/,'move to a genuinely missing family detail, not consultation again');
 assert.doesNotMatch(corrected.document.currentQuestion.text,/قرارات البيت/);
 assert.deepEqual(corrected.document.confirmed,[]);
 const loaded=await h.service({action:'load'},headers);
 assert.deepEqual(loaded.document.proposals,corrected.document.proposals);
 assert.equal(h.modelCalls.length,1,'loading does not automatically start another model request');
 const prompt=h.modelCalls[0].request.messages[0].content;
 assert.match(prompt,/التصحيح الصريح إجابة مفيدة/);assert.match(prompt,/answerDisposition=answered إذا حسم التصحيح معناه/);
});

test('newer correction evidence wins duplicate preference and personality proposals in either order',()=>{
 const old={...turn,id:randomUUID(),topic:'family',answer:'أستشير الأهل من البداية، ونادرًا أشارك مشاعري.'};
 const corrected={...old,id:randomUUID(),answer:'تصحيح: نتشاور بيننا أولًا، وأنا أشارك مشاعري غالبًا عندما أشعر بالأمان.'};
 const first=[{...candidate,fieldId:'family_authority',values:['B']},{...candidate,kind:'personality',fieldId:'try_new_ideas',values:['B']}].map(p=>({...p,evidence:[{turnId:old.id,quote:old.answer}]}));
 const updates=first.map(p=>({...p,values:[p.kind==='personality'?'D':'A'],evidence:[{turnId:corrected.id,quote:corrected.answer}]}));
 for(const proposals of [[...first,...updates],[...updates,...first]]){
  const out=applyInterviewCompletion({...initialInterviewDocument(true),turns:[old,corrected]},completion({...result,proposals}));
  for(const update of updates){const saved=out.proposals.find(p=>p.fieldId===update.fieldId);assert.deepEqual(saved.values,update.values);assert.deepEqual(saved.evidence,update.evidence);}
 }
});

test('a grounded withdrawal removes the old value without fabricating a replacement',()=>{
 const prior=validateProposal(candidate,[turn]);
 const correction={...turn,id:randomUUID(),answer:'تصحيح: لم أحسم التوقيت بعد، لا تعتمد إجابتي السابقة.'};
 const source={...initialInterviewDocument(true),turns:[turn,correction],proposals:[prior]};
 const revoked={id:prior.id,evidence:[{turnId:correction.id,quote:correction.answer}]};
 const out=applyInterviewCompletion(source,completion({...result,answerDisposition:'clarify',invalidatedProposals:[revoked],proposals:[prior]}));
 assert.deepEqual(out.proposals,[],'a replayed old quote cannot restore a withdrawn answer');
 assert.equal(interviewCoverage(out).answered,0);assert.deepEqual(out.confirmed,[]);
 const invented=applyInterviewCompletion(source,completion({...result,invalidatedProposals:[{...revoked,evidence:[{turnId:correction.id,quote:'a fabricated correction'}]}],proposals:[]}));
 assert.deepEqual(invented.proposals.map(item=>item.id),[prior.id],'invalid withdrawals preserve the answer and its default');
});

test('already answered reminders retain progress and target a genuinely missing family field',()=>{
 const earlier={...turn,id:randomUUID(),topic:'family',answer:'قرارات بيتنا بيننا أولًا وأفضل شريك يتفق معي.'};
 const repeated={...earlier,id:randomUUID(),answer:'سبق جاوبت على نفس السؤال، ليش تكرره؟'};
 const previous=['self','partner'].map(side=>validateProposal({...candidate,fieldId:'family_authority',side,values:['A'],evidence:[{turnId:earlier.id,quote:earlier.answer}]},[earlier]));
 const out=applyInterviewCompletion({...initialInterviewDocument(true),turns:[earlier,repeated],proposals:previous},completion({...result,
  answerDisposition:'off_topic',followUp:true,questionTopic:'family',question:'متى تدخلون الأهل في قرارات البيت؟',questionFields:previous.map(p=>p.id),proposals:[]}));
 assert.equal(interviewCoverage(out).answered,2);assert.match(out.currentQuestion.text,/الإنجاب|الأطفال/);
 assert.deepEqual(out.proposals,previous,'the reminder is not another personality or preference answer');
});

test('same-evidence conflicting duplicate values remain unresolved instead of depending on array order',()=>{
 const out=applyInterviewCompletion({...initialInterviewDocument(true),turns:[turn]},completion({...result,proposals:[candidate,{...candidate,values:['B']}]}));
 assert.equal(out.proposals.length,1);assert.equal(out.proposals[0].needsClarification,true);assert.equal(interviewCoverage(out).answered,0);
});

test('Luna keeps an explicit partner preference independent across corrections and reloads',async()=>{
 const context=[{id:'preference:residence_plan:self',values:['A']}];
 const initial={...initialInterviewDocument(true),assessmentContext:context};
 const h=harness({initial:{document:initial,revision:1}});
 const loaded=await h.service({action:'load'},headers);
 assert.deepEqual(loaded.document.proposals.map(p=>p.id),[context[0].id]);
 assert.equal((await h.service({action:'load'},headers)).coverage.answered,1);
 const partner={...candidate,side:'partner',values:['B'],evidence:[{turnId:turn.id,quote:turn.answer}]};
 const both=applyInterviewCompletion({...initialInterviewDocument(true),turns:[turn]},completion({...result,proposals:[candidate,partner]}));
 const correction={...turn,id:randomUUID(),answer:'أنا أحتاج أكثر من سنة للخطوة الرسمية.'};
 const changed={...candidate,values:['C'],evidence:[{turnId:correction.id,quote:correction.answer}]};
 const next=applyInterviewCompletion({...both,turns:[turn,correction]},completion({...result,proposals:[changed]}));
 assert.deepEqual(next.proposals.find(p=>p.side==='self').values,['C']);
 assert.deepEqual(next.proposals.find(p=>p.side==='partner').values,['B']);
});

test('Beena self choices do not create a partner preference',()=>{
 const beena={...candidate,kind:'beena',fieldId:'finances',side:'self',values:['A']};
 const out=applyInterviewCompletion({...initialInterviewDocument(),turns:[turn]},completion({...result,proposals:[beena]}));
 const partner=out.proposals.find(item=>item.id==='beena:finances:partner');
 assert.equal(partner,undefined);
});


test('hybrid opening asks three bounded situations before quick assessment and never drafts public writing', async () => {
  const h = harness({initial:{document:{...initialInterviewDocument(true),promptVersion:'wudayn-interview-4'},revision:1}, response: transcript => ({profileProposals:[{id:'profile:bio',fieldId:'bio',values:['نص خاص لا ينشر'],mode:null,exclude:false,evidence:[{turnId:transcript[0].id,quote:'خلال ستة أشهر'}],needsClarification:false}]})});
  let current = await start(h);
  const questions=[];
  for(let index=0;index<4;index++){
    if(index) {
      questions.push(current.document.currentQuestion.text);
      await assert.rejects(h.service({action:'answer',hybrid:true,revision:current.revision,requestId:randomUUID(),answer:'س'.repeat(701)},headers),e=>e.code==='answer_too_long');
    }
    current=await h.service({action:'answer',hybrid:true,revision:current.revision,requestId:randomUUID(),answer},headers);
    assert.equal(current.document.profileProposals.some(p=>p.fieldId==='bio'),false);
    assert.equal(current.document.status,index<3?'active':'review');
  }
  assert.equal(new Set(questions).size,3);
  assert.equal(current.document.turns.length,4);
  assert.equal(current.document.proposals.some(p=>p.fieldId==='marriage_timeline'),true);
  assert.throws(()=>parseInterviewInput({action:'answer',hybrid:true,revision:1,requestId:randomUUID(),answer:'س'.repeat(901)}));
});

test('an in-progress interview recognizes earlier scenario wording after copy changes', async () => {
  const initial=initialInterviewDocument();
  initial.turns=[
    {id:randomUUID(),topic:'intent',question:initial.currentQuestion.text,answer,skipped:false},
    {id:randomUUID(),topic:'family',question:openingScenarios[0].priorWording[2],answer:'أدخل الأهل بعد شهرين.',skipped:false},
  ];
  initial.currentQuestion={topic:'practical',text:openingScenarios[1].priorWording[2],suggestions:[]};
  const h=harness({initial:{document:initial,revision:2}});
  const result=await h.service({action:'answer',hybrid:true,revision:2,requestId:randomUUID(),answer:'أفضّل أن نخطط للمصاريف معًا.'},headers);
  assert.equal(result.document.currentQuestion.text,openingScenarios[2].text);
  assert.equal(result.document.turns.length,3);
});

test('a saved signup introduction resumes at its first scenario after a failed retry route', async () => {
  const initial={...initialInterviewDocument(true),promptVersion:'wudayn-interview-4'};
  initial.turns=[{id:randomUUID(),topic:'intent',question:initial.currentQuestion.text,answer,skipped:false}];
  initial.currentQuestion={topic:'communication',text:'سؤال عام بعد الخطأ',suggestions:[]};
  initial.status='active';initial.pendingAnalysis=false;initial.lastMode='luna';
  const h=harness({initial:{document:initial,revision:2}});
  const loaded=await h.service({action:'load'},headers);
  assert.equal(loaded.document.currentQuestion.text,openingScenarios[0].text);
  assert.deepEqual(Object.keys(loaded.document.currentQuestion).sort(),['suggestions','text','topic']);
  assert.equal(h.state.revision,2,'loading a saved session does not write to the database');
  const answered=await h.service({action:'answer',hybrid:true,revision:loaded.revision,requestId:randomUUID(),answer:'أدخل الأهل بعد تفاهم واضح.'},headers);
  assert.equal(answered.document.turns[1].question,openingScenarios[0].text);
  assert.equal(answered.document.currentQuestion.text,openingScenarios[1].text);
  assert.deepEqual(Object.keys(h.state.document.currentQuestion).sort(),['suggestions','text','topic']);
});

test('retry of a saved signup answer keeps the scenario route even if an older client omits hybrid', async () => {
  const initial={...initialInterviewDocument(true),promptVersion:'wudayn-interview-4'};
  initial.turns=[{id:randomUUID(),topic:'intent',question:initial.currentQuestion.text,answer,skipped:false}];
  initial.currentQuestion={topic:'communication',text:'سؤال عام أثناء الانتظار',suggestions:[]};
  initial.status='active';initial.pendingAnalysis=true;initial.lastMode='guided';
  const h=harness({initial:{document:initial,revision:2}});
  const retried=await h.service({action:'retry',revision:2},headers);
  assert.equal(retried.document.currentQuestion.text,openingScenarios[0].text);
  assert.equal(retried.document.turns.length,1);
});

test('a brief ambiguous housing answer gets one specific clarification, also after reloading', async () => {
  const h = harness({initial:{document:{...initialInterviewDocument(true),promptVersion:'wudayn-interview-4'},revision:1}});
  let state = await start(h);
  const reply = text => h.service({action:'answer', hybrid:true, revision:state.revision, requestId:randomUUID(), answer:text},headers);
  state = await reply(answer);
  assert.equal(state.document.currentQuestion.text, openingScenarios[0].text);
  state = await reply('على حسب؟');
  assert.equal(state.document.currentQuestion.text, openingScenarios[0].clarification);
  state = await h.service({action:'load'}, headers);
  assert.equal(state.document.currentQuestion.text, openingScenarios[0].clarification);
  state = await reply('على حسب');
  assert.equal(state.document.currentQuestion.text, openingScenarios[1].text);
});

test('Luna responds to the introduction, keeps one useful question on resume, and stops after a clear answer', async () => {
  const introduction = 'دوامي يتغير كل أسبوع وأبي وقتنا مع بعض يكون واضح.';
  const firstReply = 'مع تغيّر دوامك، يهمك تتفقون على وقت يجمعكم.';
  const question = 'لو اختلفتوا على ترتيب الوقت، وش يساعدكم توصلون لاتفاق؟';
  const lastAnswer = 'أفضل نتكلم ونختار سوا.';
  const lastReply = 'يناسبك تسمعون رأي بعض وتختارون سوا.';
  const h = harness({response: turns => turns.length === 1
    ? {reply:firstReply, replyEvidence:'دوامي يتغير كل أسبوع', question, questionTopic:'communication', questionFields:['preference:conflict_response:self']}
    : {reply:lastReply, replyEvidence:'نتكلم ونختار سوا', question:'وش يناسبك لمصاريف البيت؟', questionTopic:'practical', questionFields:['preference:financial_provision:self']}});
  let state = await start(h);
  const answerOpening = (revision, text, requestId) => h.service({action:'answer', hybrid:true, cardsAfterReply:true, revision, requestId, answer:text}, headers);
  const requestId = randomUUID(), revision = state.revision;
  state = await answerOpening(revision, introduction, requestId);
  assert.equal(state.document.status, 'review', 'assessment cards stay available while the follow-up is optional');
  const displayed = state.document.currentQuestion.text;
  assert.deepEqual(displayed.split('\u2029'), [firstReply, question]);
  assert(h.modelCalls[0].request.response_format.json_schema.schema.required.includes('replyEvidence'));
  assert.doesNotMatch(h.modelCalls[0].request.messages[0].content, /هذه مراجعة استخراج فقط/);
  assert.equal((await answerOpening(revision, introduction, requestId)).document.turns.length, 1);
  assert.equal((await h.service({action:'load'}, headers)).document.currentQuestion.text, displayed);
  await assert.rejects(answerOpening(state.revision, 'س'.repeat(701), randomUUID()), e => e.code === 'answer_too_long');
  state = await answerOpening(state.revision, lastAnswer, randomUUID());
  assert.equal(state.document.turns.at(-1).question, displayed);
  assert.equal(state.document.status, 'review');
  assert.equal((await h.service({action:'load'}, headers)).document.currentQuestion.text, lastReply);
});

test('a clear housing preference rules out a redundant follow-up from the first answer', async () => {
  const answer = 'أبي بيت مستقل بس قريب من أهلي.';
  const reply = 'يهمّك يكون لكم بيتكم، وبنفس الوقت يكون أهلك قريبين.';
  const h = harness({proposals: turns => [{...candidate, fieldId:'housing_arrangement', summary:'تفضّل بيتًا مستقلًا',
    evidence:[{turnId:turns[0].id, quote:'أبي بيت مستقل'}]}], response: () => ({reply, replyEvidence:'بيت مستقل بس قريب من أهلي',
    followUp:true, question:'هل يناسبك بيت مستقل؟', questionTopic:'family', questionFields:['preference:housing_arrangement:self']})});
  const startState = await start(h);
  const state = await h.service({action:'answer', hybrid:true, revision:startState.revision, requestId:randomUUID(), answer}, headers);
  assert.equal(state.document.status, 'review');
  assert.equal(state.document.currentQuestion.text, reply);
  assert(state.document.proposals.some(p => p.fieldId === 'housing_arrangement'));
});

test('opening follow-ups leave previously answered draft fields for review instead of asking again', async () => {
  const housing = 'preference:housing_arrangement:self';
  const answer = 'أهم شي يكون بيننا تفاهم.';
  const reply = 'يهمّك تتفاهمون مع بعض.';
  const h = harness({response: () => ({reply, replyEvidence:'يكون بيننا تفاهم', followUp:true,
    question:'وش يناسبك في ترتيب السكن؟', questionTopic:'family', questionFields:[housing]})});
  const s = await start(h);
  const state = await h.service({action:'answer', hybrid:true, revision:s.revision, requestId:randomUUID(), answer,
    refinementsAvailable:true, answeredFieldIds:[housing]}, headers);
  assert.equal(state.document.status, 'review');
  assert.equal(state.document.currentQuestion.text, reply);
  assert.equal(state.document.proposals.some(p => p.id === housing), false);
});

test('the current opening flow asks one grounded follow-up about a useful unresolved decision', async () => {
  const answer = 'دوامي يتغيّر، وأبي نتفق كيف نرتّب وقتنا مع بعض.';
  const reply = 'يهمّك يكون وقتكم مع بعض واضح رغم تغيّر دوامك.';
  const question = 'إذا اختلفتوا على ترتيب وقتكم، كيف تحبّ تتفاهمون؟';
  const id = 'preference:conflict_response:self';
  const h = harness({response: () => ({reply, replyEvidence:'دوامي يتغيّر', question,
    questionTopic:'communication', questionFields:[id]})});
  const initial = await start(h);
  const state = await h.service({action:'answer', hybrid:true, cardsAfterReply:true, openingFlow:true, refinementsAvailable:true,
    revision:initial.revision, requestId:randomUUID(), answer}, headers);
  assert.equal(state.document.status, 'review');
  assert.equal(state.document.currentQuestion.text, `${reply}\u2029${question}`);
  const skipped = await h.service({action:'answer', hybrid:true, cardsAfterReply:true, openingFlow:true, refinementsAvailable:true,
    revision:state.revision, requestId:randomUUID(), answer:'', skip:true}, headers);
  assert.equal(skipped.document.currentQuestion, null);
  assert.equal(skipped.document.turns.length, 1);
});

test('an invented quote cannot support a personal reflection', async () => {
  const h = harness({response: () => ({reply:'تحب السكن مع الأهل.', replyEvidence:'أحب السكن مع أهلي', question:'', questionTopic:'', questionFields:[]})});
  const s = await start(h);
  const state = await h.service({action:'answer', hybrid:true, revision:s.revision, requestId:randomUUID(), answer}, headers);
  assert.equal(state.document.status, 'review');
  assert.equal(state.document.currentQuestion, null);
});

async function checkIntroduction(answer, claims, checkChoices, disposition = 'answered') {
  const h = harness({
    proposals:([source]) => claims.map(([id, code, quote]) => {
      const [kind, fieldId, side] = id.split(':');
      return {kind,fieldId,side,values:[code],summary:'اقتراح',needsClarification:false,evidence:[{turnId:source.id,quote}]};
    }),
    response:() => ({answerDisposition:disposition}), checkChoices,
  });
  const first = await start(h);
  const snapshot = await h.service({action:'answer',hybrid:true,cardsAfterReply:true,revision:first.revision,requestId:randomUUID(),answer},headers);
  assert.deepEqual((await h.service({action:'load'},headers)).carryForwardIds,snapshot.carryForwardIds);
  return {snapshot,calls:h.modelCalls.length};
}

test('general intent and wrong subject or polarity cannot fill a personality or partner answer', async () => {
  const self = 'preference:children_plan:self', partner = 'preference:children_plan:partner';
  const trait = 'personality:depth:self';
  assert.equal(validateProposal({...candidate,kind:'personality',fieldId:'depth',values:['E'],evidence:[{turnId:turn.id,quote:'بناء أسرة'}]},[{...turn,answer:'بناء أسرة'}]),null);
  for (const [answer, claims, expected] of [
    ['بناء أسرة',[[trait,'E','بناء أسرة']],[]],
    ['لا أرغب في الإنجاب',[[self,'A','أرغب في الإنجاب'],[partner,'B','لا أرغب في الإنجاب']],[]],
    ['أرغب في الإنجاب',[[partner,'A','أرغب في الإنجاب'],[self,'A','أرغب في الإنجاب']],[self]],
    ['أفضل شريكًا يرغب في الإنجاب',[[partner,'A','أفضل شريكًا يرغب في الإنجاب']],[partner]],
  ]) {
    const {snapshot,calls} = await checkIntroduction(answer,claims);
    assert.deepEqual(snapshot.carryForwardIds,expected);
    assert.equal(calls,1);
  }
});

test('an explicit colloquial partner wishlist carries the children preference even if Luna omits it', async () => {
  const partner = 'preference:children_plan:partner';
  const phrase = 'ابي انجابيه ومقابله وقصيره وبيضاء';
  const { snapshot, calls } = await checkIntroduction(phrase, []);
  assert.deepEqual(snapshot.carryForwardIds, [partner]);
  assert.deepEqual(snapshot.document.proposals.map(p => [p.side, p.values, p.evidence[0].quote]), [
    ['partner', ['A'], 'ابي انجابيه'],
  ]);
  assert.equal(calls, 1);

  const withModelMistake = await checkIntroduction(phrase, [[partner, 'C', 'ابي انجابيه']]);
  assert.deepEqual(withModelMistake.snapshot.document.proposals[0].values, ['A']);

  for (const answer of ['ما أبي إنجابية', 'أبي إنجابية بس ما أبي أطفال', 'أبي إنجابية لو غيرت رأيي', 'قالت أختي أبي إنجابية', 'أبي إنجاب']) {
    const result = await checkIntroduction(answer, []);
    assert.deepEqual(result.snapshot.carryForwardIds, [], answer);
  }
});

test('a standalone «انا انجابي» clause carries the member\'s own children answer even if Luna omits it', async () => {
  const self = 'preference:children_plan:self';
  const intro = 'أنا شخص ذكي وأحب الشطرنج وأفضل أقابلها قبل الخطوبه وتكون خلال ٦ شهور وانا انجابي وطولي ١٧٥';
  const { snapshot, calls } = await checkIntroduction(intro, []);
  assert.deepEqual(snapshot.carryForwardIds, [self]);
  assert.deepEqual(snapshot.document.proposals.map(p => [p.side, p.values, p.evidence[0].quote]), [['self', ['A'], 'انا انجابي']]);
  assert.equal(calls, 1);
  assert.deepEqual((await checkIntroduction('أحب السفر، أنا إنجابية، وأحب القراءة', [])).snapshot.carryForwardIds, [self]);
  for (const answer of ['ما انا انجابي', 'وانا مو انجابي', 'انا انجابي بس متردد', 'انا انجابي لو لقيت الشخص المناسب', 'اختي تقول انا انجابي', 'انا شخص انجابي']) {
    assert.deepEqual((await checkIntroduction(answer, [])).snapshot.carryForwardIds, [], answer);
  }
});

test('a saved Luna session recovers the explicit partner preference without re-running the analysis', async () => {
  const document = initialInterviewDocument(true);
  document.turns = [{id:randomUUID(),topic:'intent',question:document.currentQuestion.text,answer:'أبي شريكة إنجابية وطويلة',skipped:false}];
  document.status = 'review';
  document.lastMode = 'luna';
  document.currentQuestion = null;
  const {service, modelCalls} = harness({initial:{document,revision:2}});
  const snapshot = await service({action:'load'},headers);
  assert.deepEqual(snapshot.carryForwardIds,['preference:children_plan:partner']);
  assert.equal(snapshot.document.proposals[0].evidence[0].quote,'أبي شريكة إنجابية');
  assert.equal(modelCalls.length,0);
  document.turns.push({id:randomUUID(),topic:'intent',question:'وش تحب توضح؟',answer:'غيّرت رأيي، ما أبي عيال',skipped:false});
  const corrected = harness({initial:{document,revision:3}});
  assert.deepEqual((await corrected.service({action:'load'},headers)).carryForwardIds,[]);
});

test('blind catalog agreement permits paraphrases, preserves clear clauses, and abstains on disagreement', async () => {
  const kids='preference:children_plan:self', partner='preference:children_plan:partner', place='preference:residence_plan:self';
  const mine='ودي أصير أب', theirs='وأبي زوجة ودها تصير أم', stay='أبي أبقى في مدينتي', move='بس أحيانًا أفكر أروح مدينتها';
  const answer='أنا شمري. '+[mine,theirs,stay,move].join('، ');
  const {snapshot,calls}=await checkIntroduction(answer,[[kids,'A',mine],[partner,'A',theirs],[place,'A',stay],[place,'B',move]],data=>{
    assert.ok(!JSON.stringify(data).includes('شمري'));
    assert.deepEqual(data.fields.map(f=>f.id),[kids,partner]);
    assert.ok(data.fields.every(f=>f.options.length===3 && !('values' in f) && !('evidence' in f)));
    return [[kids,mine],[partner,theirs]].map(([id,quote])=>({id,quote,code:'A',turnId:data.turns[0].id}));
  },'clarify');
  assert.deepEqual(snapshot.carryForwardIds,[kids,partner]);
  assert.ok(snapshot.document.proposals.find(p=>p.id===place)?.needsClarification);
  assert.equal(calls,2);

  for (const mode of ['wrong option','wrong subject','unrelated quote','no answer','inconsistent reviewer','unavailable']) {
    const checked=await checkIntroduction(answer,[[kids,'A',mine]],({turns})=>{
      const row={id:kids,code:'A',quote:mine,turnId:turns[0].id};
      if(mode==='unavailable') throw Error('simulated timeout');
      if(mode==='no answer') return [];
      if(mode==='inconsistent reviewer') return [row,{...row,code:'B'}];
      return [{...row,...(mode==='wrong option'?{code:'B'}:mode==='wrong subject'?{id:partner}:{quote:move})}];
    });
    assert.deepEqual(checked.snapshot.carryForwardIds,[],mode);
    assert.equal(checked.snapshot.document.status,'review',mode);
  }
});

test('an older scenario draft retains its question and length limit, then proceeds to cards', async () => {
  const initial = initialInterviewDocument(true);
  initial.turns = [{id:randomUUID(),topic:'intent',question:initial.currentQuestion.text,answer,skipped:false}];
  initial.currentQuestion = {topic:'family',text:openingScenarios[0].priorWording[2],suggestions:[]};
  initial.lastMode = 'luna';
  initial.draftAnswer = 'أدخل الأهل بعد تفاهم واضح.';
  const h = harness({initial:{document:initial,revision:2}});
  const loaded = await h.service({action:'load'},headers);
  assert.deepEqual(loaded.document.currentQuestion, initial.currentQuestion);
  assert.equal(loaded.document.draftAnswer, initial.draftAnswer);
  const submit = text => h.service({action:'answer',hybrid:true,revision:2,requestId:randomUUID(),answer:text},headers);
  await assert.rejects(submit('س'.repeat(701)), e => e.code === 'answer_too_long');
  const result = await submit(initial.draftAnswer);
  assert.equal(result.document.turns.at(-1).question, initial.currentQuestion.text);
  assert.equal(result.document.currentQuestion, null);
  assert.equal(result.document.status, 'review');
});

test('retry of a saved signup introduction proceeds to cards for older clients', async () => {
  const initial=initialInterviewDocument(true);
  initial.turns=[{id:randomUUID(),topic:'intent',question:initial.currentQuestion.text,answer,skipped:false}];
  initial.pendingAnalysis=true;
  const h=harness({initial:{document:initial,revision:2}});
  const retried=await h.service({action:'retry',revision:2},headers);
  assert.equal(retried.document.currentQuestion,null);
  assert.equal(retried.document.status,'review');
  assert.equal(retried.document.turns.length,1);
});


test('short v5 receipt requires explicit no children and expands when the family context changes', async () => {
  const h=harness({checkFingerprint:true}), first=await start(h);
  const zero=[{fieldId:'marriageBasics.childrenCount',values:['0'],mode:null,exclude:false}];
  const analyzed=await h.service({action:'answer',revision:first.revision,requestId:randomUUID(),answer,hybrid:true},headers);
  const all=structuredChoices();
  all.find(c=>c.id==='preference:children_plan:self').values=['B'];
  const abbreviated=all.filter(c=>!c.id.startsWith('preference:parenting_approach:'));
  const request=(choices,profileContext,revision=analyzed.revision)=>h.service({action:'structuredConfirm',revision,choices,profileContext},headers);
  await assert.rejects(request(abbreviated,[]),{status:400});
  await assert.rejects(request(abbreviated,[{...zero[0],values:['1']}]),{status:400});
  const strict={fieldId:'partnerCriteria.children',mode:'require',values:['none'],exclude:false};
  for (const criteria of [[], [{...strict,mode:'any',values:[]}], [{...strict,mode:'prefer'}], [{...strict,values:['any']}]]) {
    await assert.rejects(request(abbreviated,[...zero,...criteria]),{status:400});
  }
  const short=await request(abbreviated,[...zero,strict]);
  assert.equal(short.document.confirmed.length,44);
  assert.deepEqual((await h.service({action:'load'},headers)).coverage,{answered:44,required:44});
  const oldDoc=structuredClone(short.document);
  oldDoc.profileContext=zero;
  const historicalShort=harness({initial:{document:oldDoc,revision:short.revision}});
  const restored=await historicalShort.service({action:'load'},headers);
  assert.equal(restored.document.status,'review');
  assert.deepEqual(restored.coverage,{answered:44,required:46});
  assert.deepEqual(restored.document.confirmed,short.document.confirmed);
  const expanded=await request(all,[...zero,{...strict,mode:'prefer'}],short.revision);
  assert.equal(expanded.document.confirmed.length,46);
  assert.deepEqual(expanded.coverage,{answered:46,required:46});
  assert.equal(h.modelCalls.length,1);
});

test('archived and current sessions isolate their own question IDs, including concurrent confirmation', async () => {
  const legacy=initialInterviewDocument(true); legacy.promptVersion='wudayn-interview-4';
  const old=harness({initial:{document:legacy,revision:2}}), current=harness();
  const startNew=await start(current);
  const [a,b]=await Promise.all([old.service({action:'answer',revision:2,requestId:randomUUID(),answer,hybrid:true},headers),
    current.service({action:'answer',revision:startNew.revision,requestId:randomUUID(),answer,hybrid:true},headers)]);
  const oldSelections=[...priorPractical.dimensions.flatMap(d=>['self','partner'].map(side=>({id:'preference:'+d.id+':'+side,values:['A']}))),
    ...priorTraits.map(t=>({id:'personality:'+t.id+':self',values:['D']}))];
  const submit=(h,rev,choices)=>h.service({action:'structuredConfirm',revision:rev,choices},headers);
  await assert.rejects(submit(old,a.revision,structuredChoices()),{status:400});
  await assert.rejects(submit(current,b.revision,oldSelections),{status:400});
  await Promise.all([submit(old,a.revision,oldSelections),submit(current,b.revision,structuredChoices())]);
  const [oldLoaded,newLoaded]=await Promise.all([old.service({action:'load'},headers),current.service({action:'load'},headers)]);
  assert.equal(oldLoaded.document.confirmed.length,44);
  assert.equal(oldLoaded.document.promptVersion,'wudayn-interview-4');
  assert.equal(newLoaded.document.confirmed.length,46);
  assert.equal(newLoaded.document.promptVersion,'wudayn-interview-5');
});

test('opening a completed pre-structured interview preserves its original private selections',async()=>{
  const old=initialInterviewDocument();
  const selected={...candidate,id:'preference:marriage_timeline:self'};
  Object.assign(old,{promptVersion:'wudayn-interview-3',status:'confirmed',turns:[turn],currentQuestion:null,
    proposals:[selected],confirmed:[selected],confirmedAt:new Date().toISOString()});
  const h=harness({initial:{document:old,revision:3}});
  const result=await h.service({action:'load'},headers);
  assert.equal(result.document.promptVersion,'wudayn-interview-3');
  assert.equal(result.document.confirmed[0].id,selected.id);
  assert.equal(h.calls.some(request=>request.command==='save'),false);
});

test('a member who says they are under 18 gets the age rule, no analysis and no suggestions', async () => {
  const h = harness();
  const started = await h.service({ action: 'start', consentVersion: CONSENT_VERSION, hybrid: true }, headers);
  const reply = await h.service({ action: 'answer', revision: started.revision, requestId: randomUUID(), answer: 'عمري ١٦ سنة وأهلي يبغون يزوجوني.',
    skip: false, hybrid: true, cardsAfterReply: true, openingFlow: true }, headers);
  assert.equal(h.modelCalls.length, 0, 'no model call');
  assert.equal(h.calls.some(call => call.command === 'reserve'), false, 'no quota spent');
  assert.equal(reply.document.currentQuestion.text, MINOR_REPLY);
  assert.equal(reply.document.status, 'active', 'the member can correct the number');
  assert.equal(reply.document.pendingAnalysis, false);
  assert.deepEqual(reply.document.proposals, []);
  assert.equal(statesMinorAge('ولد عمره سبع سنين'), false, 'a child\'s age is not the member\'s');
  assert.equal(statesMinorAge('أنا عمري ٢٩'), false);
});

test('Luna never says a member\'s health back to them', async () => {
  const h = harness({ response: () => ({ reply: 'تتعايشين مع السكري من النوع الأول بشكل طبيعي.', replyEvidence: 'متعايش معه' }) });
  const started = await start(h);
  const reply = await send(h, started.revision, 'عندي سكري بس متعايش معه طبيعي.');
  assert.doesNotMatch(reply.document.currentQuestion?.text ?? '', /السكري/);
});

test('an opening with nothing to work with is invited once more; the next step follows the second message', async () => {
  const h = harness({ proposals: () => [], response: () => ({ reply: 'وعليكم السلام.', replyEvidence: 'السلام عليكم', questionTopic: '', question: '' }), memberGender: 'woman' });
  const started = await h.service({ action: 'start', consentVersion: CONSENT_VERSION, hybrid: true }, headers);
  const send = async (revision, text) => h.service({ action: 'answer', revision, requestId: randomUUID(), answer: text, skip: false, hybrid: true, cardsAfterReply: true, openingFlow: true }, headers);
  const first = await send(started.revision, 'السلام عليكم');
  assert.equal(first.document.status, 'active');
  const [lead, question] = first.document.currentQuestion.text.split(' ');
  assert.equal(question, 'احكي لي بكلماتك عنك وعن الزواج اللي تتمنينه، الاثنين مع بعض.', 'the introduction is invited again, in her gender');
  assert.equal(lead, 'وعليكم السلام.', "Luna's own reply comes first");
  assert.doesNotMatch(first.document.currentQuestion.text, new RegExp(openingPrompts.nextStep), 'no next-step question yet');
  const reloaded = await h.service({ action: 'load' }, headers);
  assert.equal(reloaded.document.currentQuestion.text, first.document.currentQuestion.text, 'no scenario replaces the invitation');
  const second = await send(first.revision, 'ما عندي شي أقوله الحين');
  assert.ok(openingPrompts.nextStepVariants.woman.includes(second.document.currentQuestion?.text.split(' ').at(-1)), 'invited only once: the next step follows, in her gender');
  const calls = h.modelCalls.length;
  const meaning = await send(second.revision, 'وش تقصدين؟');
  assert.equal(h.modelCalls.length, calls, 'explaining the question needs no model call');
  assert.deepEqual(meaning.document.currentQuestion.text.split('\u2029'), [NEXT_STEP_MEANING.woman, second.document.currentQuestion.text.split('\u2029').at(-1)]);
  assert.equal(meaning.document.status, 'active');
  await send(meaning.revision, 'وش تقصدين؟');
  assert.equal(h.modelCalls.length > calls, true, 'explained once; a second question goes to Luna');
});

test('«ليش؟» to the next-step question gets the reason, once, without a model call', async () => {
  assert.equal(asksWhy('ليش كل هالأسئلة؟'), true);
  assert.equal(asksWhy('أبغاه يكلم أهلي لأن هذا الأصول'), false);
  assert.equal(repeats('أنا لونا، ذكاء اصطناعي أساعدك ترتبين تفضيلاتك للزواج.', 'أنا لونا، ذكاء اصطناعي أساعدك ترتبين تفضيلاتك للزواج وتراجعينها.\u2029سؤال'), true);
  assert.equal(repeats('تعملين محاسبة في جدة.', 'أنا لونا، ذكاء اصطناعي.'), false);
});

test('a clear statement about polygyny is suggested even when the model leaves it out', async () => {
  const h = harness({ memberGender: 'woman' });
  const started = await start(h);
  const reply = await send(h, started.revision, 'أنا معلمة، وما عندي مانع أكون زوجة ثانية إذا كان عادل.');
  const polygyny = reply.document.profileProposals.find(item => item.fieldId === 'marriageBasics.polygynyPreference');
  assert.deepEqual(polygyny?.values, ['open_to_discussion']);
  assert.equal(polygyny.evidence[0].quote, 'وما عندي مانع أكون زوجة ثانية إذا كان عادل');
  assert.equal(explicitPolygyny([{ id: 'a', answer: 'يمكن أقبل بالتعدد' }]), undefined, 'a hedge is left to the member');
  assert.deepEqual(explicitPolygyny([{ id: 'a', answer: 'ما أقبل بالتعدد أبدًا.' }]).values, ['not_open']);
});

test('a relative filling in a family registration is spoken to about the member', async () => {
  const h = harness({ memberGender: 'woman' });
  const started = await h.service({ action: 'start', consentVersion: CONSENT_VERSION, hybrid: true, familyRelation: 'mother' }, headers);
  assert.equal(started.document.currentQuestion.text, 'احكي لي عنها: حياتها اليوم، والزواج اللي تتمناه، واللي يهمّها في شريك حياتها.');
  const request = interviewCompletionRequest(started.document, false, false, 'woman', { hybrid: true, familyRelation: 'mother' });
  assert.match(request.messages[0].content, /تسجيل عائلي: من يكتب هو والدة صاحبة الملف/);
  assert.doesNotMatch(interviewCompletionRequest(started.document, false, false, 'woman', { hybrid: true }).messages[0].content, /تسجيل عائلي/);
  await assert.rejects(h.service({ action: 'load', familyRelation: 'neighbour' }, headers), { status: 400 });
  const voice = lunaVoice({ gender: 'man', familyRelation: 'father', seed: 'x' });
  assert.ok(openingPrompts.nextStepVariants.familyMan.includes(voice.nextStep));
  assert.match(voice.again, /^احكِ لي بكلماتك عنه/);
  const meaning = await h.service({ action: 'answer', revision: started.revision, requestId: randomUUID(), answer: 'وش تقصدين؟', skip: false, hybrid: true, cardsAfterReply: true, openingFlow: true, familyRelation: 'mother' }, headers);
  assert.deepEqual(meaning.document.currentQuestion.text.split('\u2029'), [lunaVoice({ gender: 'woman', familyRelation: 'mother' }).introMeaning, lunaVoice({ gender: 'woman', familyRelation: 'mother' }).again]);
  assert.match(meaning.document.currentQuestion.text, /^أقصد تكتبين عنها/);
});

test('someone writing for a relative on their own account hears how family registration works, once', async () => {
  const h = harness({ memberGender: 'woman' });
  const started = await h.service({ action: 'start', consentVersion: CONSENT_VERSION, hybrid: true }, headers);
  const calls = h.modelCalls.length;
  const reply = await h.service({ action: 'answer', revision: started.revision, requestId: randomUUID(), answer: 'أنا أخت وأسجل عن أختي الصغيرة، عمرها ٢٤ ومعلمة.', skip: false, hybrid: true, cardsAfterReply: true, openingFlow: true }, headers);
  assert.equal(h.modelCalls.length, calls, 'no model call');
  const [note, again] = reply.document.currentQuestion.text.split('\u2029');
  assert.equal(note, lunaVoice({ gender: 'woman' }).forRelative);
  assert.equal(again, lunaVoice({ gender: 'woman' }).again);
  assert.deepEqual(reply.document.profileProposals, [], 'nothing about the sister is kept as hers');
  assert.equal(writesForRelative('أعبي لبنتي'), true);
  assert.equal(writesForRelative('أبغى زوج يحترم أختي وأهلي'), false);
  const family = await harness({ memberGender: 'woman' });
  const familyStart = await family.service({ action: 'start', consentVersion: CONSENT_VERSION, hybrid: true, familyRelation: 'sister' }, headers);
  const familyReply = await family.service({ action: 'answer', revision: familyStart.revision, requestId: randomUUID(), answer: 'أسجل عن أختي، معلمة في الرياض.', skip: false, hybrid: true, cardsAfterReply: true, openingFlow: true, familyRelation: 'sister' }, headers);
  assert.ok(family.modelCalls.length > 0, 'a family registration is the right place for this');
  assert.doesNotMatch(familyReply.document.currentQuestion?.text ?? '', /حساب جديد/);
});

test('Luna leads in with the member\'s words, not catalog names, and drops a clause she already said', () => {
  assert.equal(cleanLead('عملك في البنك ضمن المجال المالي والمحاسبي.', '', 'أنا موظفة بنك.'), 'عملك في البنك.');
  assert.equal(cleanLead('كونك بعمر ٢٦ ومعلمة، وما فيه فرق عمر واحد يناسب الجميع؛ الأهم راحتك وتوافقكم.',
    'ما فيه عمر واحد هو الأفضل للجميع؛ الأهم فرق العمر اللي ترتاحين له وتوافقكم.'), 'كونك بعمر ٢٦ ومعلمة.');
  assert.equal(cleanLead('وعليكم السلام.', ''), 'وعليكم السلام.');
});

const talk = (h, revision, text, extra = {}) => h.service({ action: 'answer', revision, requestId: randomUUID(), answer: text, skip: false, hybrid: true,
  cardsAfterReply: true, openingFlow: true, threadTurns: true, sensitiveProfileAllowed: true, ...extra }, headers);
const teacher = transcript => [{ fieldId: 'profession', values: ['التعليم والتدريب'], mode: null, exclude: false, summary: 'معلمة',
  evidence: [{ turnId: transcript[0].id, quote: 'معلمة' }], needsClarification: false }];

test('the short conversation follows the member\'s thread, stops after three follow-ups and can be skipped', async () => {
  const questions = ['وش اللي يخلّي قرب أهلك مهم لك؟', 'وكيف تتخيّلين يومكم لو سكنتوا قريب منهم؟', 'وش أكثر شي تخافين يتغيّر بعد الزواج؟', 'وش بعد يهمّك؟'];
  const h = harness({ memberGender: 'woman', proposals: () => [], response: transcript => ({ reply: 'قرب أهلك مهم لك.', replyEvidence: transcript.at(-1).answer.slice(0, 6),
    questionTopic: 'family', questionFields: [], question: questions[transcript.length - 1] ?? '', profileProposals: teacher(transcript) }) });
  const started = await h.service({ action: 'start', consentVersion: CONSENT_VERSION, hybrid: true }, headers);
  let state = await talk(h, started.revision, 'أنا معلمة وأبغى أكون قريبة من أهلي.');
  assert.equal(state.document.status, 'active');
  assert.deepEqual(state.document.currentQuestion.text.split(' '), ['قرب أهلك مهم لك.', questions[0]]);
  assert.match(h.modelCalls.at(-1).request.messages[0].content, /هدفك أن يحس الشخص إنك فهمتيه/);
  state = await talk(h, state.revision, 'لأني البنت الوحيدة وأمي تعتمد علي.');
  assert.equal(state.document.currentQuestion.text.split(' ')[1], questions[1], 'her thread continues');
  assert.match(state.document.currentQuestion.text.split(' ')[0], /^(?:تمام|طيب|وصلت)\.$/, 'a lead she already said is not repeated');
  state = await talk(h, state.revision, 'نزورهم كل يوم تقريبًا.');
  assert.equal(state.document.currentQuestion.text.split(' ')[1], questions[2]);
  state = await talk(h, state.revision, 'أخاف أبعد عنهم.');
  assert.ok(openingPrompts.nextStepVariants.woman.includes(state.document.currentQuestion.text.split(' ')[1]), 'after three follow-ups the next step is asked');
  // Skipping a follow-up goes straight to the cards without a model call.
  const other = harness({ memberGender: 'woman', proposals: () => [], response: transcript => ({ reply: '', replyEvidence: '', questionTopic: 'family', questionFields: [], question: questions[0], profileProposals: teacher(transcript) }) });
  const begun = await other.service({ action: 'start', consentVersion: CONSENT_VERSION, hybrid: true }, headers);
  const asked = await talk(other, begun.revision, 'أنا معلمة وأبغى أكون قريبة من أهلي.');
  const calls = other.modelCalls.length;
  const skipped = await other.service({ action: 'answer', revision: asked.revision, requestId: randomUUID(), answer: '', skip: true, hybrid: true, cardsAfterReply: true, openingFlow: true, threadTurns: true }, headers);
  assert.equal(skipped.document.status, 'review');
  assert.equal(other.modelCalls.length, calls);
  // A client that does not ask for the conversation keeps the single next-step question.
  const old = harness({ memberGender: 'woman', proposals: () => [], response: transcript => ({ reply: '', replyEvidence: '', questionTopic: 'family', questionFields: [], question: questions[0], profileProposals: teacher(transcript) }) });
  const oldStart = await old.service({ action: 'start', consentVersion: CONSENT_VERSION, hybrid: true }, headers);
  const oldReply = await talk(old, oldStart.revision, 'أنا معلمة وأبغى أكون قريبة من أهلي.', { threadTurns: undefined });
  assert.ok(openingPrompts.nextStepVariants.woman.includes(oldReply.document.currentQuestion.text.split(' ')[1]));
});

test('Luna reflects two things the member said, and «صح» pre-selects that answer without a model call', async () => {
  const opening = 'أنا معلمة. أبغى أكون قريبة من أهلي، وأهم شي يكون لنا بيتنا.';
  const unsure = transcript => [{ kind: 'preference', fieldId: 'housing_arrangement', side: 'self', values: ['A'], summary: 'سكن', needsClarification: true,
    evidence: [{ turnId: transcript[0].id, quote: 'أبغى أكون قريبة من أهلي' }, { turnId: transcript[0].id, quote: 'يكون لنا بيتنا' }] }];
  for (const [answer, kept] of [['صح', true], ['مو بالضبط', false]]) {
    const h = harness({ memberGender: 'woman', proposals: unsure, response: transcript => ({ reply: '', replyEvidence: '', questionTopic: '', questionFields: [], question: '', profileProposals: teacher(transcript) }) });
    const started = await h.service({ action: 'start', consentVersion: CONSENT_VERSION, hybrid: true }, headers);
    const reflected = await talk(h, started.revision, opening);
    // Luna's own words about the answer come first, then what she understood.
    assert.match(reflected.document.currentQuestion.text.split('\u2029').at(-1), /^قلتِ «أبغى أكون قريبة من أهلي» و «يكون لنا بيتنا»، فأفهم إن الأقرب لك: [^«»]+\. صح؟$/);
    assert.deepEqual(reflected.document.currentQuestion.suggestions, ['صح', 'مو بالضبط']);
    assert.deepEqual(reflected.carryForwardIds, [], 'nothing is pre-selected before she confirms');
    const calls = h.modelCalls.length;
    const next = await talk(h, reflected.revision, answer);
    assert.equal(h.modelCalls.length, calls, 'no model call');
    assert.ok(openingPrompts.nextStepVariants.woman.includes(next.document.currentQuestion.text.split(' ')[1]));
    assert.deepEqual(next.carryForwardIds, kept ? ['preference:housing_arrangement:self'] : []);
    assert.equal(next.document.proposals.some(item => item.id === 'preference:housing_arrangement:self'), kept);
  }
});

test('what Luna understood but could not verify is offered back as answers she prepared; «صح» files them, a different reading is never offered', async () => {
  const opening = 'أنا طبيبة، ما راح أوقف شغلي عشان أي أحد، وأحلم ببيت مليان عيال.';
  const read = transcript => [
    { kind: 'preference', fieldId: 'wife_work', side: 'self', values: ['A'], summary: 'عمل', needsClarification: false, evidence: [{ turnId: transcript[0].id, quote: 'ما راح أوقف شغلي عشان أي أحد' }] },
    { kind: 'preference', fieldId: 'children_plan', side: 'self', values: ['A'], summary: 'أطفال', needsClarification: false, evidence: [{ turnId: transcript[0].id, quote: 'أحلم ببيت مليان عيال' }] },
    { kind: 'preference', fieldId: 'housing_arrangement', side: 'self', values: ['A'], summary: 'سكن', needsClarification: false, evidence: [{ turnId: transcript[0].id, quote: 'أنا طبيبة' }] }];
  // The second reader agrees with nothing and reads housing differently.
  const checker = data => [{ id: 'preference:housing_arrangement:self', code: 'D', turnId: data.turns[0].id, quote: 'أنا طبيبة' }];
  for (const [answer, kept] of [['إيه بالضبط', true], ['مو بالضبط', false]]) {
    const h = harness({ memberGender: 'woman', proposals: read, checkChoices: checker, checkFingerprint: true,
      response: transcript => ({ reply: 'شغلك مهم لك، وتحلمين ببيت مليان عيال.', replyEvidence: 'شغلي', questionTopic: 'family', questionFields: [], question: 'وش أكثر شي يهمك في شريكك؟', profileProposals: [] }) });
    const started = await h.service({ action: 'start', consentVersion: CONSENT_VERSION, hybrid: true }, headers);
    const offered = await talk(h, started.revision, opening);
    const [lead, list] = offered.document.currentQuestion.text.split(' ');
    assert.equal(lead, 'شغلك مهم لك، وتحلمين ببيت مليان عيال.');
    assert.match(list, /^من كلامك، جهّزت لك هذي الإجابات:\n/);
    assert.match(list, /• عمل الزوجة وطموحها: أرغب في العمل بعد الزواج/);
    assert.match(list, /• الأطفال: أرغب في الإنجاب/);
    assert.doesNotMatch(list, /السكن/, 'a reading the second reader disagreed with is not offered');
    assert.deepEqual(offered.document.currentQuestion.suggestions, ['صح', 'مو بالضبط']);
    assert.deepEqual(offered.carryForwardIds, [], 'nothing is filed before she agrees');
    const calls = h.modelCalls.length;
    const settled = await talk(h, offered.revision, answer);
    assert.equal(h.modelCalls.length, calls, 'no model call');
    assert.deepEqual(settled.carryForwardIds.sort(), kept ? ['preference:children_plan:self', 'preference:wife_work:self'] : []);
    const confirmed = await h.service({ action: 'structuredConfirm', revision: settled.revision, choices: structuredChoices() }, headers);
    assert.equal(confirmed.document.status, 'confirmed');
  }
});

test('common phrasings the model left unfiled are offered as prepared answers, never filled on their own', async () => {
  const h = harness({ memberGender: 'woman', proposals: () => [], response: () => ({ reply: '', replyEvidence: '', questionTopic: '', questionFields: [], question: '', profileProposals: [] }) });
  const started = await h.service({ action: 'start', consentVersion: CONSENT_VERSION, hybrid: true }, headers);
  const offered = await talk(h, started.revision, 'أنا بيتوتية شوي، وأبي بيت مستقل، وما أبي أطفال الحين.');
  const list = offered.document.currentQuestion.text.split(' ').at(-1);
  assert.match(list, /• الزيارات ووقت الراحة: أرتاح في البيت معظم الوقت/);
  assert.match(list, /• السكن مع الأهل أو باستقلال: بيت مستقل من البداية/);
  assert.doesNotMatch(list, /الإنجاب/, 'a negated wish is never offered as the wish');
  assert.deepEqual(offered.carryForwardIds, []);
});

test('after comforting a feelings-only opener, Luna invites the member in instead of asking for a next step', async () => {
  const h = harness({ memberGender: 'woman', proposals: () => [], response: transcript => ({ reply: 'طبيعي تحسين بخوف شوي، خذي راحتك.', replyEvidence: 'بخوف شوي',
    questionTopic: '', questionFields: [], question: '', profileProposals: [],
    statements: [{ subject: 'self', topic: 'other', turnId: transcript[0].id, quote: 'وأحس بخوف شوي', replacesQuote: null }] }) });
  const started = await h.service({ action: 'start', consentVersion: CONSENT_VERSION, hybrid: true }, headers);
  const state = await talk(h, started.revision, 'أول مرة أسجل في شي زي كذا وأحس بخوف شوي.');
  const [lead, invite] = state.document.currentQuestion.text.split(' ');
  assert.equal(lead, 'طبيعي تحسين بخوف شوي، خذي راحتك.');
  assert.equal(invite, lunaVoice({ gender: 'woman' }).again);
});

test('a member who says everything at once hears how many answers Luna already prepared', async () => {
  const two = transcript => [...teacher(transcript), { fieldId: 'city', values: ['الرياض'], mode: null, exclude: false, summary: 'الرياض',
    evidence: [{ turnId: transcript[0].id, quote: 'في الرياض' }], needsClarification: false }];
  const h = harness({ memberGender: 'woman', proposals: () => [], response: transcript => ({ reply: 'معلمة في الرياض، وواضحة في خطوتك الجاية.', replyEvidence: 'معلمة',
    questionTopic: '', questionFields: [], question: '', profileProposals: two(transcript) }) });
  const started = await h.service({ action: 'start', consentVersion: CONSENT_VERSION, hybrid: true }, headers);
  const state = await talk(h, started.revision, 'أنا معلمة في الرياض، وأول خطوة يكلم أخوي.', { profileContext: [] });
  assert.equal(state.document.status, 'review');
  assert.equal(state.document.currentQuestion.text, 'معلمة في الرياض، وواضحة في خطوتك الجاية. من كلامك جهّزت لك إجابتين، تلقينها جاهزة في الأسئلة وتقدرين تعدّلينها.');
});

test('after answering the next-step question the cards never open in silence', async () => {
  const h = harness({ memberGender: 'woman', proposals: () => [], response: transcript => ({ reply: '', replyEvidence: '', questionTopic: '', questionFields: [], question: '', profileProposals: teacher(transcript) }) });
  const started = await h.service({ action: 'start', consentVersion: CONSENT_VERSION, hybrid: true }, headers);
  const asked = await talk(h, started.revision, 'أنا معلمة وأحب القراءة كثير.');
  assert.ok(openingPrompts.nextStepVariants.woman.includes(asked.document.currentQuestion.text.split(' ').at(-1)));
  const done = await talk(h, asked.revision, 'نتعرف عن طريق الأهل وبعدها خطبة رسمية.');
  assert.equal(done.document.status, 'review');
  assert.equal(done.document.currentQuestion?.text, 'تمام، نكمل بالأسئلة.');
});

test('a closing lead that starts mid-sentence is replaced by where the conversation goes', async () => {
  const h = harness({ memberGender: 'woman', proposals: () => [], response: transcript => ({
    reply: JSON.stringify(transcript).includes('خطبة') ? 'مع وقت كافي تتعرفون فيه زين قبل القرار.' : '', replyEvidence: '', questionTopic: '', questionFields: [], question: '', profileProposals: teacher(transcript) }) });
  const started = await h.service({ action: 'start', consentVersion: CONSENT_VERSION, hybrid: true }, headers);
  const asked = await talk(h, started.revision, 'أنا معلمة وأحب القراءة كثير.');
  const done = await talk(h, asked.revision, 'نتعرف عن طريق الأهل وبعدها خطبة رسمية.');
  assert.equal(done.document.status, 'review');
  assert.equal(done.document.currentQuestion?.text, 'تمام، نكمل بالأسئلة.');
});

test('a short excited opener is not the whole conversation, and «this year» is not forced into a retired timeline option', async () => {
  const h = harness({ memberGender: 'woman', proposals: () => [], response: transcript => ({ reply: 'حماسك حاضر، وحاسّة إن الزواج قريب.', replyEvidence: 'متحمسة',
    questionTopic: '', questionFields: [], question: '', profileProposals: [],
    statements: [{ subject: 'self', topic: 'nextStep', turnId: transcript[0].id, quote: 'هذي السنة سنة الزواج', replacesQuote: null }] }) });
  const started = await h.service({ action: 'start', consentVersion: CONSENT_VERSION, hybrid: true }, headers);
  const state = await talk(h, started.revision, 'متحمسة مرة! أحس هذي السنة سنة الزواج 😄');
  assert.equal(state.document.status, 'active');
  assert.ok(!state.document.proposals.some(p => p.fieldId === 'marriage_timeline'));
  assert.equal(state.document.currentQuestion.text.split('\u2029').at(-1), lunaVoice({ gender: 'woman' }).again);
});

test('a one-line remark with nothing to prepare invites the member to say more', async () => {
  const h = harness({ memberGender: 'woman', proposals: () => [], response: transcript => ({ reply: 'حلو هالحماس.', replyEvidence: 'متحمسة',
    questionTopic: '', questionFields: [], question: '', profileProposals: [],
    readiness: [{ id: 'nextStep', text: 'أبي أبدأ', evidence: [{ turnId: transcript[0].id, quote: 'وأبي أبدأ' }] }],
    statements: [{ subject: 'self', topic: 'nextStep', turnId: transcript[0].id, quote: 'الوقت جاء خلاص', replacesQuote: null }] }) });
  const started = await h.service({ action: 'start', consentVersion: CONSENT_VERSION, hybrid: true }, headers);
  const state = await talk(h, started.revision, 'متحمسة مرة وأحس إن الوقت جاء خلاص وأبي أبدأ 😄');
  assert.equal(state.document.status, 'active');
  assert.equal(state.document.currentQuestion.text.split(' ').at(-1), lunaVoice({ gender: 'woman' }).again);
});

test('a closing remark alone is followed by where the conversation goes', async () => {
  const h = harness({ memberGender: 'woman', proposals: () => [], response: transcript => ({ reply: 'معلمة وتحبين البحر، وخطوتك الجاية واضحة.', replyEvidence: 'معلمة',
    questionTopic: '', questionFields: [], question: '', profileProposals: teacher(transcript) }) });
  const started = await h.service({ action: 'start', consentVersion: CONSENT_VERSION, hybrid: true }, headers);
  const state = await talk(h, started.revision, 'أنا معلمة وأحب البحر كثير وأطلع له كل أسبوع، وأول خطوة يكلم أخوي.', { profileContext: [] });
  assert.equal(state.document.status, 'review');
  assert.equal(state.document.currentQuestion.text, 'معلمة وتحبين البحر، وخطوتك الجاية واضحة. نكمل الحين بالأسئلة.');
});

test('plain profile details the model left unfiled are filed from her own words', async () => {
  const h = harness({ memberGender: 'woman', proposals: () => [], response: () => ({ reply: 'واضحة.', replyEvidence: '', questionTopic: '', questionFields: [], question: '', profileProposals: [] }) });
  const started = await h.service({ action: 'start', consentVersion: CONSENT_VERSION, hybrid: true }, headers);
  const state = await talk(h, started.revision, 'عمري ٢٦ وأبي واحد أكبر مني بثلاث لخمس سنين، ما أبي مطلق، وأهم شي ما يدخن، وطوله فوق ١٨٠.', { profileContext: [] });
  const filed = Object.fromEntries(state.document.profileProposals.map(p => [p.fieldId, p]));
  assert.deepEqual(filed.preferredMinAge.values, ['29']);
  assert.deepEqual(filed.preferredMaxAge.values, ['31']);
  assert.equal(filed['partnerCriteria.maritalStatus'].exclude, true);
  assert.deepEqual(filed['partnerCriteria.smoking'].values, ['never']);
  assert.equal(filed['partnerCriteria.smoking'].mode, 'require');
  assert.deepEqual(filed['partnerCriteria.height'].values, ['180', '230']);
  assert.ok(Object.values(filed).every(p => !p.needsClarification));
});

test('a bare «فوق ١٨٠» is a height, and a later correction replaces it', async () => {
  const h = harness({ memberGender: 'woman', proposals: () => [], response: () => ({ reply: 'تمام.', replyEvidence: '', questionTopic: '', questionFields: [], question: '', profileProposals: [] }) });
  const started = await h.service({ action: 'start', consentVersion: CONSENT_VERSION, hybrid: true }, headers);
  const first = await talk(h, started.revision, 'أبيه فوق ١٨٠ ويكون حنون وهادي ويحب أهله كثير.', { profileContext: [] });
  assert.deepEqual(first.document.profileProposals.find(p => p.fieldId === 'partnerCriteria.height')?.values, ['180', '230']);
  if (first.document.status === 'active') {
    const second = await talk(h, first.revision, 'لا لحظة، خلها فوق ١٧٥ أحسن', { profileContext: [] });
    assert.deepEqual(second.document.profileProposals.find(p => p.fieldId === 'partnerCriteria.height')?.values, ['175', '230']);
  }
});

test('a relative described by family never gets the speaker\'s own age or smoking', async () => {
  const h = harness({ memberGender: 'woman', proposals: () => [], response: () => ({ reply: 'تمام.', replyEvidence: '', questionTopic: '', questionFields: [], question: '', profileProposals: [] }) });
  const started = await h.service({ action: 'start', consentVersion: CONSENT_VERSION, hybrid: true, familyRelation: 'sister' }, headers);
  const state = await talk(h, started.revision, 'عمري ٤٥ وأنا ما أدخن، وأختي تبي واحد أكبر مني بثلاث لخمس سنين وما يدخن.', { familyRelation: 'sister', profileContext: [] });
  const ids = state.document.profileProposals.map(p => p.fieldId);
  assert.ok(!ids.includes('preferredMinAge') && !ids.includes('marriageBasics.smoking'));
  assert.ok(ids.includes('partnerCriteria.smoking'));
});

test('a timeline filed for the profile is offered for the matching card too', async () => {
  const timeline = transcript => [{ fieldId: 'marriageBasics.marriageTimeline', values: ['six_to_twelve_months'], mode: null, exclude: false, summary: 'التوقيت',
    evidence: [{ turnId: transcript[0].id, quote: 'الزواج في الصيف الجاي' }], needsClarification: false }];
  const h = harness({ memberGender: 'woman', proposals: () => [], response: transcript => ({ reply: '', replyEvidence: '', questionTopic: '', questionFields: [], question: '', profileProposals: timeline(transcript) }) });
  const started = await h.service({ action: 'start', consentVersion: CONSENT_VERSION, hybrid: true }, headers);
  const offered = await talk(h, started.revision, 'خطبتي بعد رمضان، والزواج في الصيف الجاي.');
  assert.match(offered.document.currentQuestion.text, /• موعد الخطوة الرسمية: بعد ستة أشهر إلى سنة/);
});

test('a relative\'s full description is not answered with «tell me about yourself», and a stated first step is understood', async () => {
  const h = harness({ memberGender: 'woman', proposals: () => [], response: () => ({ reply: '', replyEvidence: '', questionTopic: 'family', questionFields: [], question: 'تفضّل يكون قريب من عمرها، ولا ما يفرق معها؟', profileProposals: [] }) });
  const started = await h.service({ action: 'start', consentVersion: CONSENT_VERSION, hybrid: true, familyRelation: 'sister' }, headers);
  const state = await talk(h, started.revision, 'أختي نورة طيبة مرة وتحب الأطفال وتحب السفر مع أهلها', { familyRelation: 'sister' });
  assert.match(state.document.currentQuestion.text, /قريب من عمرها/);
  const own = harness({ memberGender: 'woman', proposals: () => [], response: () => ({ reply: '', replyEvidence: '', questionTopic: '', questionFields: [], question: '', profileProposals: teacher([{ id: 'x' }]).map(() => null).filter(Boolean) }) });
  const begun = await own.service({ action: 'start', consentVersion: CONSENT_VERSION, hybrid: true }, headers);
  const told = await talk(own, begun.revision, 'أنا ممرضة، أبي الزواج خلال سنة، وأول خطوة يكلم أخوي.');
  assert.ok(told.document.statements.some(note => note.topic === 'nextStep' && note.quote.includes('يكلم أخوي')));
  assert.ok(!openingPrompts.nextStepVariants.woman.includes(told.document.currentQuestion?.text.split(' ').at(-1)), 'the first step she named is not asked again');
});

test('a statement that contradicts a saved answer is asked about, and the choice settles it without a model call', async () => {
  const saved = [{ fieldId: 'partnerCriteria.maritalStatus', values: ['never_married'], mode: 'require', exclude: false }];
  const stated = transcript => [...teacher(transcript), { fieldId: 'partnerCriteria.maritalStatus', values: ['never_married', 'divorced'], mode: 'prefer', exclude: false, summary: 'الحالة',
    evidence: [{ turnId: transcript[0].id, quote: 'ما عندي مانع لو مطلق' }], needsClarification: false }];
  for (const pick of [0, 1]) {
    const h = harness({ memberGender: 'woman', proposals: () => [], response: transcript => ({ reply: '', replyEvidence: '', questionTopic: '', questionFields: [], question: '', profileProposals: stated(transcript) }) });
    const started = await h.service({ action: 'start', consentVersion: CONSENT_VERSION, hybrid: true }, headers);
    const asked = await talk(h, started.revision, 'أنا معلمة، وما عندي مانع لو مطلق.', { profileContext: saved });
    assert.equal(asked.document.currentQuestion.text, 'في بياناتك «الحالة الاجتماعية للشريك»: «لم يسبق الزواج»، وهنا قلتِ «ما عندي مانع لو مطلق». أي واحد أعتمد؟');
    assert.deepEqual(asked.document.currentQuestion.suggestions, ['لم يسبق الزواج', 'لم يسبق الزواج، مطلق / مطلقة']);
    assert.equal(asked.document.profileProposals.find(item => item.fieldId === 'partnerCriteria.maritalStatus').needsClarification, true, 'not applied silently');
    const calls = h.modelCalls.length;
    const settled = await talk(h, asked.revision, asked.document.currentQuestion.suggestions[pick], { profileContext: saved });
    assert.equal(h.modelCalls.length, calls, 'no model call');
    const proposal = settled.document.profileProposals.find(item => item.fieldId === 'partnerCriteria.maritalStatus');
    assert.equal(proposal?.needsClarification, pick ? false : undefined);
    assert.ok(settled.document.profileProposals.some(item => item.fieldId === 'profession'), 'other suggestions stay');
  }
});

test('a typed answer to a contradiction question is never followed by the same question again', async () => {
  const saved = [{ fieldId: 'partnerCriteria.maritalStatus', values: ['never_married'], mode: 'require', exclude: false }];
  // The model reads every message and proposes the field again from the newest words.
  const stated = transcript => [{ fieldId: 'partnerCriteria.maritalStatus', values: ['never_married', 'divorced'], mode: 'prefer', exclude: false, summary: 'الحالة',
    evidence: [{ turnId: transcript.at(-1).id, quote: transcript.at(-1).answer.slice(0, 20) }], needsClarification: false }];
  const h = harness({ memberGender: 'woman', proposals: () => [], response: transcript => ({ reply: '', replyEvidence: '', questionTopic: '', questionFields: [], question: '', profileProposals: stated(transcript) }) });
  const started = await h.service({ action: 'start', consentVersion: CONSENT_VERSION, hybrid: true }, headers);
  const asked = await talk(h, started.revision, 'ما عندي مانع لو مطلق', { profileContext: saved });
  assert.match(asked.document.currentQuestion.text, /أي واحد أعتمد؟$/);
  const typed = await talk(h, asked.revision, 'عادي مطلق', { profileContext: saved });
  assert.doesNotMatch(typed.document.currentQuestion?.text ?? '', /أي واحد أعتمد؟$/);
});

test('an unanswered follow-up is rephrased once, then the conversation moves on without a dangling question', async () => {
  const same = ['وقت الخلاف، تكملين النقاش بهدوء أو تاخذين وقت؟', 'وقت الخلاف، تكملين النقاش بهدوء أو تاخذين وقت تهدئين؟', 'إذا صار خلاف، تكملين النقاش بهدوء أو تاخذين وقت تهدئين؟'];
  const h = harness({ memberGender: 'woman', proposals: () => [], response: transcript => ({ reply: transcript.length > 1 ? 'كنت أسأل عن وقت الخلاف' : 'وصلت.',
    replyEvidence: '', answerDisposition: transcript.length > 1 ? 'clarify' : 'answered', questionTopic: 'communication', questionFields: [],
    question: same[transcript.length - 1] ?? '', profileProposals: teacher(transcript) }) });
  const started = await h.service({ action: 'start', consentVersion: CONSENT_VERSION, hybrid: true }, headers);
  let state = await talk(h, started.revision, 'أنا معلمة، وأبي أتزوج خلال سنة وأهلي يدرون والخطوة الجاية يتقدم رسمي.');
  assert.equal(state.document.currentQuestion.text.split(' ')[1], same[0]);
  state = await talk(h, state.revision, 'خلاص كملي');
  assert.equal(state.document.currentQuestion.text.split(' ')[1], same[1], 'one rephrasing');
  state = await talk(h, state.revision, 'أنا ممرضة');
  assert.doesNotMatch(state.document.currentQuestion?.text ?? '', /الخلاف/u, 'the same point is not asked a third time');
  assert.doesNotMatch(state.document.currentQuestion?.text ?? '', /كنت أسأل/u, 'no remark about the answer she did not get');
});

test('«ممكن نكمل بعدين؟» is answered with reassurance and the same question, without a model call', async () => {
  assert.equal(asksLater('أنا تعبانة اليوم، ممكن نكمل بعدين؟'), true);
  assert.equal(asksLater('مو فاضية الحين'), true);
  assert.equal(asksLater('أبي أكمل دراستي بعدين'), false);
  const h = harness({ memberGender: 'woman' });
  const started = await h.service({ action: 'start', consentVersion: CONSENT_VERSION, hybrid: true }, headers);
  const later = await talk(h, started.revision, 'أنا تعبانة اليوم، ممكن نكمل بعدين؟');
  assert.equal(h.modelCalls.length, 0);
  const [lead, question] = later.document.currentQuestion.text.split(' ');
  assert.equal(lead, lunaVoice({ gender: 'woman' }).later);
  assert.equal(question, openingPrompts.introductionWoman);
});

test('a reply settled without a model call can still be confirmed: the new transcript is attested', async () => {
  const unsure = transcript => [{ kind: 'preference', fieldId: 'housing_arrangement', side: 'self', values: ['A'], summary: 'سكن', needsClarification: true,
    evidence: [{ turnId: transcript[0].id, quote: 'أبغى أكون قريبة من أهلي' }, { turnId: transcript[0].id, quote: 'يكون لنا بيتنا' }] }];
  const h = harness({ memberGender: 'woman', checkFingerprint: true, proposals: unsure, response: transcript => ({ reply: '', replyEvidence: '', questionTopic: '', questionFields: [], question: '', profileProposals: teacher(transcript) }) });
  const started = await h.service({ action: 'start', consentVersion: CONSENT_VERSION, hybrid: true }, headers);
  const reflected = await talk(h, started.revision, 'أنا معلمة. أبغى أكون قريبة من أهلي، وأهم شي يكون لنا بيتنا.');
  const confirmedReflection = await talk(h, reflected.revision, 'صح');
  // The member skips the next-step question and goes to the cards.
  const skipped = await h.service({ action: 'answer', revision: confirmedReflection.revision, requestId: randomUUID(), answer: '', skip: true, hybrid: true, cardsAfterReply: true, openingFlow: true, threadTurns: true }, headers);
  const confirmed = await h.service({ action: 'structuredConfirm', revision: skipped.revision, choices: structuredChoices() }, headers);
  assert.equal(confirmed.document.status, 'confirmed');
});

test('a woman reads the introduction in the feminine', async () => {
  const h = harness({ memberGender: 'woman' });
  const started = await h.service({ action: 'start', consentVersion: CONSENT_VERSION, hybrid: true }, headers);
  assert.equal(started.document.currentQuestion.text, openingPrompts.introductionWoman);
  assert.equal((await h.service({ action: 'load' }, headers)).document.currentQuestion.text, openingPrompts.introductionWoman);
});

test('Luna acknowledges a hard past marriage without describing it back', async () => {
  const h = harness({ response: () => ({ reply: 'تجربتك السابقة كانت عنيفة، ومن حقك تاخذين وقتك.', replyEvidence: 'كان صعب وعنيف' }) });
  const started = await start(h);
  const reply = await send(h, started.revision, 'زواجي الأول كان صعب وعنيف، وأبغى أكون حذرة.');
  assert.doesNotMatch(reply.document.currentQuestion?.text ?? '', /عنيف/);
  assert.equal(asksMeaning('وش تقصدين؟'), true);
  assert.equal(asksMeaning('أبغى نتعرف بحضور الأهل، وش رايك؟ وبعدها يتقدم رسميًا إذا ارتحنا.'), false);
});

// Every question on the current compatibility cards, with every answer it offers, can be filled ahead from
// what the member says in the conversation (the model and the independent checker both agree here; their
// real judgement is measured live with `npm run luna:lab`). A gap here means a question Luna can never
// answer for the member, whatever they say.
test('Luna can fill ahead every compatibility question and every answer it offers', async () => {
  const cases = [];
  for (const dimension of preferenceCatalog.dimensions) for (const side of dimension.id === 'residence_plan' ? ['self'] : ['self', 'partner'])
    for (const option of dimension.options.filter(option => !option.retired))
      cases.push([`preference:${dimension.id}:${side}`, option.code, side === 'self' ? option.self : option.partner]);
  for (const question of personalityCatalog) for (const code of ['A', 'B', 'C', 'D', 'E'])
    cases.push([`personality:${question.id}:self`, code, question.prompt]);
  const gaps = [];
  for (const [id, code, phrase] of cases) {
    const [kind, fieldId, side] = id.split(':');
    const said = phrase.replace(/[.؟?]$/u, '');
    const h = harness({
      proposals: turns => [{ kind, fieldId, side, values: [code], summary: 'اقتراح', needsClarification: false, evidence: [{ turnId: turns[0].id, quote: said }] }],
      checkChoices: ({ turns }) => [{ id, code, turnId: turns[0].id, quote: said }],
    });
    const first = await start(h);
    const result = await h.service({ action: 'answer', revision: first.revision, requestId: randomUUID(), answer: said + '، وهذا اللي يمثلني.', hybrid: true, openingFlow: true }, headers);
    if (!result.carryForwardIds?.includes(id)) gaps.push(`${id}=${code}`);
  }
  assert.deepEqual(gaps, [], `Luna cannot fill: ${gaps.join(', ')}`);
  assert.ok(cases.length > 150);
});
