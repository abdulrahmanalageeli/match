import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createDatabase,addUser,asMember,asService} from './harness.mjs';
import {initialInterviewDocument} from '../../api/_lib/interview.mjs';
import preferences from '../../src/compatibility/catalog.json' with {type:'json'};
import personality from '../../src/compatibility/personality-catalog.json' with {type:'json'};

// Registration screening: private signals for staff. Synthetic rows only.
const application=(u,gender,extra={})=>({firstName:'نورة',lastName:'العتيبي',displayName:gender==='man'?'محمد':'سارة',age:99,birthDate:'1998-01-01',gender,city:'الرياض',profession:'مهندسة',bio:'نبذة',contact:u.email,
 preferredMinAge:18,preferredMaxAge:65,familyPreference:'من البداية',consentVersion:'2026-11-07-privacy',
 signupConsents:{version:'2026-11-07-privacy',adult:true,terms:true,privacy:true,sensitiveProfile:true,sensitivePublication:true,assessment:true,photo:false},
 education:'بكالوريوس',marriageIntent:'تعارف جاد يهدف إلى الزواج',lookingFor:'شريك متفاهم',lifeTogether:'حياة متوازنة',valuesStatement:'التفاهم والاحترام',appearanceVersion:'appearance-v1',assessmentVersion:'marriage-v4',personalityVersion:'personality-v2',
 marriageBasics:{skinTone:'tone_4',heightCm:165,weightKg:65,spokenLanguages:['العربية'],hobbies:['القراءة'],preferredLanguage:'العربية',languageOpenness:'flexible',nationality:'سعودي',maritalStatus:'never_married',polygynyPreference:'not_open',childrenCount:0,smoking:'never',marriageTimeline:'when_ready',meetingPreference:'family_before_formal',tribalBackground:'non_tribal',dressStyle:'hijab',dressFlexibility:'keep'},
 partnerCriteria:{...Object.fromEntries(['sharedLanguage','height','weight','education','profession','children','smoking','tribalBackground','skinTone','dressStyle','dressFlexibility'].map(k=>[k,{mode:'any'}])),nationality:{mode:'require',values:['سعودي']},maritalStatus:{mode:'require',values:['never_married']}},
 surveyAnswers:Object.fromEntries(preferences.dimensions.flatMap(d=>[[d.id,d.options[0].code],[d.partnerId,d.options[0].code]])),personalityAnswers:Object.fromEntries(personality.map(p=>[p.id,'C'])),
 _applicationIntegrity:'wudayn-application-integrity-v1',...extra});
const record=(signals={})=>({_registrationRecord:{agreement:'registration-record-v1',signals}});

async function applicant(db,email=randomUUID()+'@example.test'){
 const u={id:randomUUID(),sessionId:randomUUID(),email};
 await addUser(db,u);
 const call=(q,args=[])=>asMember(db,u.id,u.sessionId,async()=>(await db.query('select '+q+' value',args)).rows[0].value);
 let interview=await call("public.marriage_interview('start',$1,null)",[{consentVersion:'wudayn-interview-v1',document:initialInterviewDocument(true)}]);
 interview=await call("public.marriage_interview('save',$1,null)",[{expectedRevision:interview.revision,document:{...interview.document,pendingAnalysis:true}}]);
 await asService(db,()=>db.query("select public.marriage_interview_attest($1,null,$2,'fallback','unavailable')",[u.id,interview.revision]));
 return {u,call};
}
const value=async(db,sql,args=[])=>(await db.query('select '+sql+' value',args)).rows[0].value;
const screening=async(db,id)=>(await db.query('select client,signals from marriage.registration_screenings where member_id=$1',[id])).rows[0];
const receipt=async(db,id)=>(await db.query('select decision,review_reasons from marriage.application_integrity_receipts where member_id=$1',[id])).rows[0];

test('text helpers recognise contact details, placeholder names and throwaway mail without flagging ordinary writing',async()=>{
 const db=await createDatabase();
 try {
  const contact=text=>value(db,'marriage.screening_contact($1)',[text]);
  assert.equal(await contact('كلميني على ٠٥٥ ١٢٣ ٤٥٦٧'),'number');
  assert.equal(await contact('رقمي +966 55 123 4567'),'number');
  assert.equal(await contact('سنابي sara_88'),'platform');
  assert.equal(await contact('حسابي @sara.88'),'handle');
  assert.equal(await contact('راسلني على الخاص'),'invitation');
  assert.equal(await contact('example@mail.com'),'link');
  assert.equal(await contact('أحب القراءة والسفر، ودرست من 2015 - 2020 في جدة. طولي 165 وعمري ٢٨.'),null);
  assert.equal(await contact('أتمنى شريكًا يتواصل معي بصدق ويحترم أهلي.'),null);
  // Keyboard noise is a note for the reviewer; short, English and laughing-in-a-sentence text is not.
  const noise=text=>value(db,'marriage.screening_gibberish($1)',[text]);
  for(const text of ['Sjsjsjsjss','ههههههههه','asasasasas','ببببببب'])assert.equal(await noise(text),true,text);
  for(const text of ['أحب القراءة والسفر','I love hiking and reading','ههههه أحب الضحك مع أهلي كثيرًا','Sara','مرح'])assert.equal(await noise(text),false,text);
  assert.equal(await contact('My Insta is sara'),'platform');assert.equal(await contact('add me on WhatsApp'),'platform');
  assert.equal(await contact('I answer instantly and install nothing, whatsoever the big snapshot.'),null,'English words that only contain a platform name are ordinary writing');
  const name=text=>value(db,'marriage.screening_name_issue($1)',[text]);
  assert.equal(await name('Test'),'placeholder');assert.equal(await name('تجربة'),'placeholder');
  assert.equal(await name('سارة99'),'digits');assert.equal(await name('ههههه'),'repeated');assert.equal(await name('سارة 🌸'),'symbols');
  assert.equal(await name('عبدالله'),null);assert.equal(await name('Al-Otaibi'),null);assert.equal(await name("O'Neil"),null);
  assert.equal(await value(db,"marriage.screening_throwaway_email('x@Mailinator.com')"),true);
  assert.equal(await value(db,"marriage.screening_throwaway_email('x@gmail.com')"),false);
  assert.equal(await value(db,"marriage.screening_fingerprint('شريك متفاهم')"),null,'short texts are never fingerprinted');
  assert.deepEqual(await value(db,"marriage.screening_client($1)",[{cards:46,cardsFast:40.9,ageEdits:'3',other:1,pastes:-1}]),{cards:46,cardsFast:40});
 } finally { await db.close(); }
});

test('an application is screened on the server; the agreement and device counters are optional and recorded once',async()=>{
 const db=await createDatabase();
 try {
  const first=await applicant(db);
  assert.equal((await first.call('public.marriage_state()')).user.registrationRecord,true,'the app learns the server records the agreement');
  // An older app sends neither the agreement nor counters and is still accepted and screened.
  const longBio='أنا معلمة في الرياض، أحب القراءة والمشي والقهوة، وأبحث عن شريك هادئ يحترم عملي وأهلي.';
  const old=await first.call('public.marriage_apply($1)',[application(first.u,'woman',{bio:longBio})]);
  assert.equal(old.profile._registrationRecord,undefined);
  assert.equal(await value(db,'(select count(*)::int from marriage.registration_record_consents)'),0);
  let row=await screening(db,first.u.id);
  assert.deepEqual(row.client,{});
  assert.deepEqual(row.signals.basics,{name:null,throwawayEmail:false,linkedAccount:false});
  assert.deepEqual(row.signals.criteria,{required:2,sameAnswer:'C'},'many required criteria are counted, never judged');
  assert.equal(row.signals.readiness.timeline,'when_ready');
  assert.deepEqual(row.signals.writing,{contact:[],copied:[],gibberish:[]});

  // A malformed agreement is refused before anything is saved.
  const second=await applicant(db,'someone@mailinator.com');
  await assert.rejects(second.call('public.marriage_apply($1)',[{...application(second.u,'woman'),_registrationRecord:{agreement:'yes'}}]),/حفظ بيانات طلبك/);
  await assert.rejects(second.call('public.marriage_apply($1)',[{...application(second.u,'woman'),_registrationRecord:'registration-record-v1'}]),/حفظ بيانات طلبك/);
  assert.equal(await value(db,'(select count(*)::int from marriage.profiles where member_id=$1)',[second.u.id]),0);
  // With the agreement: the counters are kept, a throwaway address and a copied text are noticed.
  const applied=await second.call('public.marriage_apply($1)',[{...application(second.u,'woman',{firstName:'test',bio:longBio+' '}),...record({cards:46,cardsFast:41,ageEdits:3,unknown:9})}]);
  assert.equal(applied.profile._registrationRecord,undefined,'the record never comes back in the profile');
  assert.equal(await value(db,"(select version from marriage.registration_record_consents where member_id=$1)",[second.u.id]),'registration-record-v1');
  row=await screening(db,second.u.id);
  assert.deepEqual(row.client,{cards:46,cardsFast:41,ageEdits:3});
  assert.equal(row.signals.basics.name,'placeholder');assert.equal(row.signals.basics.throwawayEmail,true);
  assert.deepEqual(row.signals.writing.copied,['bio'],'the same long text as another member, word for word');
  assert.equal((await receipt(db,second.u.id)).review_reasons?.includes('profile_contact_details')??false,false,'none of these holds the application by itself');
  // Saving again keeps one agreement and refreshes the signals.
  await second.call('public.marriage_apply($1)',[{...application(second.u,'woman',{firstName:'test',bio:'نبذة قصيرة'}),...record({cards:46})}]);
  assert.equal(await value(db,'(select count(*)::int from marriage.registration_record_consents)'),1);
  assert.deepEqual((await screening(db,second.u.id)).signals.writing.copied,[]);
 } finally { await db.close(); }
});

test('contact details in public text always wait for a person, and staff read the screening with an audit entry',async()=>{
 const db=await createDatabase();
 try {
  const {u,call}=await applicant(db);
  await call('public.marriage_apply($1)',[{...application(u,'woman',{lookingFor:'شريك متفاهم، وكلميني على سناب sara_88'}),...record({pastes:1,largestPaste:420})}]);
  const held=await receipt(db,u.id);
  assert.equal(held.decision,'manual_review');assert(held.review_reasons.includes('profile_contact_details'),JSON.stringify(held));
  assert.deepEqual((await screening(db,u.id)).signals.writing.contact,[{field:'lookingFor',kind:'platform'}]);
  // Members cannot read or call anything here.
  await assert.rejects(call('public.marriage_admin_registration_screening($1)',[u.id]));
  await assert.rejects(asMember(db,u.id,u.sessionId,()=>db.query('select * from marriage.registration_screenings')));
  await assert.rejects(call("public.marriage_registration_screening_worker('claim',$1)",[randomUUID()]));
  // The worker claims only agreed applicants with a finished interview; this fallback session is not one.
  assert.equal(await asService(db,async()=>(await db.query("select public.marriage_registration_screening_worker('claim',$1) value",[randomUUID()])).rows[0].value),null);
  await assert.rejects(asService(db,()=>db.query("select public.marriage_registration_screening_worker('finish',$1,'model-1',$2)",[randomUUID(),{intent:{rating:'great',quotes:[]},redFlags:[]}])),/invalid rubric/);
 } finally { await db.close(); }
});
