import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';

let loader, generatedBio;
test.before(async () => {
  loader = await createServer({ configFile:false, appType:'custom', logLevel:'error', optimizeDeps:{noDiscovery:true}, server:{middlewareMode:true,hmr:false, ws: false} });
  ({ generatedBio } = await loader.ssrLoadModule('/src/onboarding/profileDraftFallback.ts'));
});
test.after(() => loader?.close());

const answers = { city:'الرياض', profession:'التقنية والبرمجة', familyPreference:'من البداية', interestIds:['reading'], priorityCategories:[], bio:'', lookingFor:'', lifeTogether:'', valuesStatement:'', marriageIntent:'' };

test('public bio uses only public facts and invents no values or relationship plans', () => {
  assert.equal(generatedBio({ ...answers, city:'', profession:'' }), '');
  assert.equal(generatedBio({ ...answers, city:'', profession:'طالب / طالبة' }), 'أدرس حاليًا. أحب القراءة.');
  const first = generatedBio(answers), second = generatedBio(answers, 1);
  assert.notEqual(first, second);
  for (const text of [first, second]) {
    assert.match(text, /الرياض/);
    assert.match(text, /التقنية والبرمجة/);
    assert.doesNotMatch(text, /زوج|أفضّل|الاحترام|الصراحة/);
  }
  // Interests are public chips on the profile, so the draft may name them; unknown ids say nothing.
  assert.equal(generatedBio({ ...answers, interestIds:['reading','travel','cooking','museums'] }), 'أعيش في الرياض. أعمل في مجال التقنية والبرمجة. أحب القراءة والسفر والطبخ.');
  assert.equal(generatedBio({ ...answers, interestIds:['travel'] }, 1), 'مجالي التقنية والبرمجة. أقيم في الرياض. من اهتماماتي السفر.');
  assert.equal(generatedBio({ ...answers, interestIds:['unknown'] }), 'أعيش في الرياض. أعمل في مجال التقنية والبرمجة.');
});

test('the writing editor offers only grounded phrases from the confirmed interview, without changing the bio', async () => {
  const { writingNotes } = await loader.ssrLoadModule('/src/onboarding/PrivateWritingNotes.tsx');
  const doc = {status:'confirmed', turns:[{id:'1',answer:'أهوى الرسم. أفضّل شخصًا صبورًا.'}],
    statements:[{topic:'interest',subject:'self',turnId:'1',quote:'أهوى الرسم'},
      {topic:'description',subject:'partner',turnId:'1',quote:'صبورًا'},
      {topic:'description',subject:'self',turnId:'missing',quote:'كريم'}]};
  assert.deepEqual(writingNotes(doc),{bio:['أهوى الرسم'],lookingFor:['صبورًا']});
  assert.deepEqual(writingNotes({...doc,status:'review'}),{bio:[],lookingFor:[]});
  assert.doesNotMatch(generatedBio(answers),/الرسم/);
});

test('private companionship wording is available for the partner prompt without copying personal notes into the profile', async () => {
  const { writingNotes } = await loader.ssrLoadModule('/src/onboarding/PrivateWritingNotes.tsx');
  const answers = ['ودي نكون أصدقاء', 'موعد خاص في الأسبوع'];
  const doc = {status:'confirmed', turns:answers.map((answer,i) => ({id:String(i),answer})),
    statements:answers.map((quote,i) => ({topic:'other',subject:'partner',turnId:String(i),quote}))};
  assert.deepEqual(writingNotes(doc), {bio:[],lookingFor:[answers[0]]});
  assert.deepEqual(writingNotes({...doc, pendingAnalysis:true}), {bio:[],lookingFor:[]});
});

test('resuming confirmed age bounds respects member edits, both default endpoints, and withdrawals across devices', async () => {
  const {restoreLunaFields,markLunaFields,manualLunaFields,retractLunaFields} = await loader.ssrLoadModule('/src/onboarding/lunaDraftFields.ts');
  const original = {preferredMinAge:'18',preferredMaxAge:'110',partnerCriteria:{}};
  const turn = {id:'a'.repeat(36),question:'',answer:'',skipped:false};
  const limit = {id:'profile:preferredMaxAge',fieldId:'preferredMaxAge',values:['30'],mode:null,exclude:false,
    summary:'الحد الأعلى ٣٠',evidence:[{turnId:turn.id,quote:'٣٠'}],needsClarification:false};
  const doc = {turns:[turn],profileConfirmed:[limit]};
  const saved = restoreLunaFields(original,doc,true);
  assert.equal(saved.answers.preferredMaxAge,'30');
  assert.equal(restoreLunaFields(original,doc,true,undefined,true).answers.preferredMaxAge,'110');
  const overridden = {...saved.answers,preferredMaxAge:'110'};
  const marks = manualLunaFields(saved.answers,overridden,saved.fields);
  assert.equal(restoreLunaFields(overridden,doc,true,marks).answers.preferredMaxAge,'110');
  assert.equal(restoreLunaFields(saved.answers,{...doc,profileConfirmed:[]},true,saved.fields).answers.preferredMaxAge,'110');
  assert.equal(restoreLunaFields({...saved.answers,preferredMaxAge:'32'},{...doc,profileConfirmed:[]},true,saved.fields).answers.preferredMaxAge,'32');
  const height = {...limit,id:'profile:partnerCriteria.height',fieldId:'partnerCriteria.height',values:['','160'],mode:'prefer'};
  const range = {...original,partnerCriteria:{height:{mode:'prefer',max:160}}};
  const rangeMarks = markLunaFields(range,[height]);
  assert.equal(retractLunaFields(range,[height],rangeMarks).answers.partnerCriteria.height,undefined);
  assert.equal(retractLunaFields({...range,partnerCriteria:{height:{mode:'require',min:155}}},[height],rangeMarks).answers.partnerCriteria.height.min,155);
});

test('signup carries a sole spoken language into communication preferences without choosing a partner language', async () => {
  const { initialDraft, remainingDetailFields, toProfile, withSignupPreferredLanguage } = await loader.ssrLoadModule('/src/onboarding/draft.ts');
  const { restoreLunaFields } = await loader.ssrLoadModule('/src/onboarding/lunaDraftFields.ts');
  const original = { ...initialDraft('member', null).answers, gender:'woman' };
  const turn = { id:'a'.repeat(36), answer:'أتكلم العربية' };
  const spoken = { id:'profile:marriageBasics.spokenLanguages', fieldId:'marriageBasics.spokenLanguages', values:['العربية'], mode:null, exclude:false,
    summary:turn.answer, evidence:[{ turnId:turn.id, quote:turn.answer }], needsClarification:false };
  const doc = { turns:[turn], profileConfirmed:[spoken] };
  const recovered = restoreLunaFields(original, doc, false).answers;
  const signup = withSignupPreferredLanguage(recovered);
  assert.equal(recovered.marriageBasics.preferredLanguage, undefined);
  assert.equal(toProfile(signup).marriageBasics.preferredLanguage, 'العربية');
  assert.equal(signup.partnerCriteria, original.partnerCriteria);
  assert.ok(!remainingDetailFields(signup, false).some(({field}) => field === 'preferredLanguage'));
  assert.ok(remainingDetailFields(signup, false).some(({field}) => field === 'languageOpenness'));

  const twoLanguages = { ...signup, marriageBasics:{ spokenLanguages:['العربية','الإنجليزية'] } };
  assert.equal(withSignupPreferredLanguage(twoLanguages), twoLanguages);
  const explicit = { ...recovered, marriageBasics:{ ...recovered.marriageBasics, preferredLanguage:'الإنجليزية' } };
  assert.equal(withSignupPreferredLanguage(explicit), explicit);
  assert.equal(withSignupPreferredLanguage(original), original);
});
