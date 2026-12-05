import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID,createHash} from 'node:crypto';
import {createDatabase,addUser,asMember,asService} from './harness.mjs';
import {initialInterviewDocument} from '../../api/_lib/interview.mjs';
import preferences from '../../src/compatibility/catalog.json' with {type:'json'};
import personality from '../../src/compatibility/personality-catalog.json' with {type:'json'};

// A relative registers a profile for an adult family member. Synthetic rows only.
const application=(u,gender)=>({firstName:'اسم',lastName:'عائلة',displayName:gender==='man'?'محمد':'سارة',age:99,birthDate:'1998-01-01',gender,city:'الرياض',profession:'مهندسة',bio:'نبذة',contact:u.email,
 preferredMinAge:18,preferredMaxAge:65,familyPreference:'من البداية',consentVersion:'2026-11-07-privacy',
 signupConsents:{version:'2026-11-07-privacy',adult:true,terms:true,privacy:true,sensitiveProfile:true,sensitivePublication:true,assessment:true,photo:false},
 education:'بكالوريوس',marriageIntent:'تعارف جاد يهدف إلى الزواج',lookingFor:'شريك متفاهم',lifeTogether:'حياة متوازنة',valuesStatement:'التفاهم والاحترام',appearanceVersion:'appearance-v1',assessmentVersion:'marriage-v4',personalityVersion:'personality-v2',hardRequirements:[],priorityCategories:[],
 marriageBasics:{skinTone:'tone_4',heightCm:165,weightKg:65,spokenLanguages:['العربية'],hobbies:['القراءة'],preferredLanguage:'العربية',languageOpenness:'flexible',nationality:'سعودي',maritalStatus:'never_married',polygynyPreference:'not_open',childrenCount:0,smoking:'never',marriageTimeline:'when_ready',meetingPreference:'discuss_together',tribalBackground:'non_tribal',dressStyle:'hijab',dressFlexibility:'keep'},
 partnerCriteria:Object.fromEntries(['sharedLanguage','height','weight','nationality','education','profession','maritalStatus','children','smoking','tribalBackground','skinTone','dressStyle','dressFlexibility'].map(k=>[k,{mode:'any'}])),
 surveyAnswers:Object.fromEntries(preferences.dimensions.flatMap(d=>[[d.id,d.options[0].code],[d.partnerId,d.options[0].code]])),personalityAnswers:Object.fromEntries(personality.map(p=>[p.id,'C'])),
 _applicationIntegrity:'wudayn-application-integrity-v1'});

async function applicant(db){
 const u={id:randomUUID(),sessionId:randomUUID(),email:randomUUID()+'@example.test'};
 await addUser(db,u);
 const call=(q,args=[])=>asMember(db,u.id,u.sessionId,async()=>(await db.query('select '+q+' value',args)).rows[0].value);
 // Reach the application through the real assessment gate: a started session attested by the trusted fallback path.
 let interview=await call("public.marriage_interview('start',$1,null)",[{consentVersion:'wudayn-interview-v1',document:initialInterviewDocument(true)}]);
 interview=await call("public.marriage_interview('save',$1,null)",[{expectedRevision:interview.revision,document:{...interview.document,pendingAnalysis:true}}]);
 await asService(db,()=>db.query("select public.marriage_interview_attest($1,null,$2,'fallback','unavailable')",[u.id,interview.revision]));
 return {u,call};
}
const value=async(db,sql,args=[])=>(await db.query('select '+sql+' value',args)).rows[0].value;

test('a relative registers a family member once, with attestation, and the card names the relative',async()=>{
 const db=await createDatabase();
 try {
  const {u,call}=await applicant(db);
  assert.equal((await call('public.marriage_state()')).user.familyRegistration,true,'the app learns the server accepts family registrations');
  const p=application(u,'woman');
  await assert.rejects(call('public.marriage_apply($1)',[{...p,familyRelation:'guardian'}]),/صلة القرابة/);
  await assert.rejects(call('public.marriage_apply($1)',[{...p,familyRelation:7}]),/صلة القرابة/);
  await assert.rejects(call('public.marriage_apply($1)',[{...p,familyRelation:'mother'}]),/بعلم صاحب الملف/);
  await assert.rejects(call('public.marriage_apply($1)',[{...p,familyRelation:'mother',familyAttestation:'yes'}]),/بعلم صاحب الملف/);
  assert.equal(await value(db,'(select count(*)::int from marriage.member_family_managers)'),0,'a rejected submission leaves no relation behind');

  const result=await call('public.marriage_apply($1)',[{...p,familyRelation:'mother',familyAttestation:'family-managed-v1',familyManaged:true}]);
  assert.equal(result.profile.familyRelation,'mother');
  assert.equal(result.profile.familyAttestation,undefined);assert.equal(result.profile.familyManaged,undefined);
  assert.equal(result.user.applicationStatus,'pending','a family registration waits for a human check');
  const receipt=(await db.query('select decision,review_reasons from marriage.application_integrity_receipts where member_id=$1',[u.id])).rows[0];
  assert.equal(receipt.decision,'manual_review');assert(receipt.review_reasons.includes('family_managed'),JSON.stringify(receipt));
  // The same submission can be retried; the relation is neither duplicated nor changed.
  assert.equal((await call('public.marriage_apply($1)',[{...p,familyRelation:'mother',familyAttestation:'family-managed-v1',familyManaged:true}])).profile.familyRelation,'mother');
  assert.equal(await value(db,'(select count(*)::int from marriage.member_family_managers)'),1);

  // Their own preview names the relative with the profile owner's pronoun; a stranger sees only a placeholder until approval.
  assert.equal((await value(db,'marriage.member_card($1,$1)',[u.id])).familyManager,'والدتها');
  const other=await applicant(db),peer=other.u;
  await other.call('public.marriage_apply($1)',[application(peer,'woman')]);
  await db.query("select marriage.review_member($1,'approve')",[peer.id]);
  const hidden=await value(db,'marriage.member_card($1,$2)',[peer.id,u.id]);
  assert.equal(hidden.alias,'عضو');assert.equal('familyManager' in hidden,false,'a withheld card says nothing about the account');
  await db.query("select marriage.review_member($1,'approve')",[u.id]);
  const card=await value(db,'marriage.member_card($1,$2)',[peer.id,u.id]);
  assert.equal(card.alias,'سارة');assert.equal(card.familyManager,'والدتها');
  assert.equal(JSON.stringify(card).includes('family-managed-v1'),false);
  assert.equal('familyManager' in await value(db,'marriage.member_card($1,$2)',[u.id,peer.id]),false,'a personal profile carries no relative');

  // Later edits keep the relation; it cannot be changed or cleared by the client.
  const saved={...result.profile,consentVersion:p.consentVersion};
  await assert.rejects(call('public.marriage_apply($1)',[{...saved,familyRelation:'father'}]),/لا يمكن تغيير صلة القرابة/);
  const {familyRelation:_omitted,...withoutRelation}=saved;
  assert.equal((await call('public.marriage_apply($1)',[withoutRelation])).profile.familyRelation,'mother');
  assert.equal((await call('public.marriage_state()')).profile.familyRelation,'mother');

  for(const role of ['anon','authenticated','service_role']){
   await db.exec('set role '+role);
   try{ await assert.rejects(db.query('select * from marriage.member_family_managers'),/permission denied/); }
   finally{ await db.exec('reset role'); }
  }
  assert.equal(await value(db,"(select relrowsecurity from pg_class where oid='marriage.member_family_managers'::regclass)"),true);
 } finally {await db.close();}
});

test('a personal account stays personal, and every relation is written with the right pronoun',async()=>{
 const db=await createDatabase();
 try {
  const {u,call}=await applicant(db);
  const p=application(u,'woman');
  const result=await call('public.marriage_apply($1)',[p]);
  assert.equal(result.profile.familyRelation,undefined);
  assert.equal('familyManager' in await value(db,'marriage.member_card($1,$1)',[u.id]),false);
  const receipt=(await db.query('select review_reasons from marriage.application_integrity_receipts where member_id=$1',[u.id])).rows[0];
  assert.equal(receipt.review_reasons.includes('family_managed'),false);
  await assert.rejects(call('public.marriage_apply($1)',[{...result.profile,consentVersion:p.consentVersion,familyRelation:'father',familyAttestation:'family-managed-v1'}]),/لا يمكن تحويل حساب شخصي/);
  assert.equal(await value(db,'(select count(*)::int from marriage.member_family_managers)'),0);
  const label=(relation,gender)=>value(db,'marriage.family_manager_label($1,$2)',[relation,gender]);
  assert.deepEqual(await Promise.all([['father','man'],['mother','man'],['brother','man'],['sister','man'],['relative','man'],['father','woman'],['mother','woman'],['brother','woman'],['sister','woman'],['relative','woman']].map(([r,g])=>label(r,g))),
   ['والده','والدته','أخيه','أخته','أحد أقاربه','والدها','والدتها','أخيها','أختها','أحد أقاربها']);
 } finally {await db.close();}
});

test('a saved draft keeps the relative\'s choice and rejects malformed family fields',async()=>{
 const db=await createDatabase();
 try {
  const u={id:randomUUID(),sessionId:randomUUID(),email:randomUUID()+'@example.test'};await addUser(db,u);
  const baseline=createHash('sha256').update('new').digest('hex');
  const draft=answers=>({version:1,owner:u.id,baseline,step:'identity',returnToReview:false,savedAt:1,
   answers:{displayName:'',gender:'man',...answers},permissions:{version:'2026-11-07-privacy',sensitiveProfile:true,assessment:true}});
  const call=(command,payload={})=>asMember(db,u.id,u.sessionId,()=>value(db,'public.marriage_onboarding_draft($1,$2)',[command,payload]));
  await call('save',draft({familyManaged:true}));
  assert.equal((await call('load')).answers.familyManaged,true);
  await call('save',draft({familyManaged:true,familyRelation:'brother',familyAttestation:'family-managed-v1'}));
  const loaded=(await call('load')).answers;
  assert.equal(loaded.familyRelation,'brother');assert.equal(loaded.familyAttestation,'family-managed-v1');
  for(const bad of [{familyManaged:'yes'},{familyRelation:'guardian'},{familyRelation:null},{familyAttestation:true}])
   await assert.rejects(call('save',draft(bad)),/الحساب العائلي/,JSON.stringify(bad));
  await assert.rejects(call('save',draft({familyGuardianName:'x'})),/غير مدعومة/);
 } finally {await db.close();}
});
