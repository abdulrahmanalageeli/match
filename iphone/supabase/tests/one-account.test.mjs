import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID,createHash} from 'node:crypto';
import {createDatabase,addUser,asMember,asService} from './harness.mjs';
import {initialInterviewDocument} from '../../api/_lib/interview.mjs';
import preferences from '../../src/compatibility/catalog.json' with {type:'json'};
import personality from '../../src/compatibility/personality-catalog.json' with {type:'json'};

// One account per person and the screening hold. Synthetic rows only.
const hex=value=>createHash('sha256').update(value).digest('hex');
const application=(u,gender,extra={})=>({firstName:'هند',lastName:'الشمري',displayName:gender==='man'?'محمد':'سارة',age:99,birthDate:'1998-01-01',gender,city:'الرياض',profession:'مهندسة',bio:'معلمة في الرياض، أحب القراءة والمشي.',contact:u.email,
 preferredMinAge:18,preferredMaxAge:65,familyPreference:'من البداية',consentVersion:'2026-11-07-privacy',
 signupConsents:{version:'2026-11-07-privacy',adult:true,terms:true,privacy:true,sensitiveProfile:true,sensitivePublication:true,assessment:true,photo:false},
 education:'بكالوريوس',marriageIntent:'تعارف جاد يهدف إلى الزواج',lookingFor:'شريك متفاهم',lifeTogether:'حياة متوازنة',valuesStatement:'التفاهم والاحترام',appearanceVersion:'appearance-v1',assessmentVersion:'marriage-v4',personalityVersion:'personality-v2',
 marriageBasics:{skinTone:'tone_4',heightCm:165,weightKg:65,spokenLanguages:['العربية'],hobbies:['القراءة'],preferredLanguage:'العربية',languageOpenness:'flexible',nationality:'سعودي',maritalStatus:'never_married',polygynyPreference:'not_open',childrenCount:0,smoking:'never',marriageTimeline:'when_ready',meetingPreference:'family_before_formal',tribalBackground:'non_tribal',dressStyle:'hijab',dressFlexibility:'keep'},
 partnerCriteria:{...Object.fromEntries(['sharedLanguage','height','weight','education','profession','children','smoking','tribalBackground','skinTone','dressStyle','dressFlexibility'].map(k=>[k,{mode:'any'}])),nationality:{mode:'require',values:['سعودي']},maritalStatus:{mode:'require',values:['never_married']}},
 surveyAnswers:Object.fromEntries(preferences.dimensions.flatMap(d=>[[d.id,d.options[0].code],[d.partnerId,d.options[0].code]])),personalityAnswers:Object.fromEntries(personality.map((p,i)=>[p.id,['A','B','C','D','E'][i%5]])),
 _applicationIntegrity:'wudayn-application-integrity-v1',...extra});
const record=(signals={},photoHash)=>({_registrationRecord:{agreement:'registration-record-v1',signals,...(photoHash?{photoHash}:{})}});

async function applicant(db,email=randomUUID()+'@example.test'){
 const u={id:randomUUID(),sessionId:randomUUID(),email};
 await addUser(db,u);
 await db.query("update auth.users set created_at=now()-interval '20 minutes' where id=$1",[u.id]);
 const call=(q,args=[])=>asMember(db,u.id,u.sessionId,async()=>(await db.query('select '+q+' value',args)).rows[0].value);
 let interview=await call("public.marriage_interview('start',$1,null)",[{consentVersion:'wudayn-interview-v1',document:initialInterviewDocument(true)}]);
 interview=await call("public.marriage_interview('save',$1,null)",[{expectedRevision:interview.revision,document:{...interview.document,pendingAnalysis:true}}]);
 await asService(db,()=>db.query("select public.marriage_interview_attest($1,null,$2,'fallback','unavailable')",[u.id,interview.revision]));
 return {u,call,apply:(gender,extra={})=>call('public.marriage_apply($1)',[application(u,gender,extra)])};
}
const value=async(db,sql,args=[])=>(await db.query('select '+sql+' value',args)).rows[0].value;
const holds=(db,id)=>value(db,'marriage.screening_hold_reasons($1)',[id]);

test('a phone number opens one account, on every path and under any race', async()=>{
 const db=await createDatabase();
 try {
  const owner=await applicant(db,'owner@example.test');
  await db.query("insert into marriage.signup_phone_verifications(user_id,phone,verified_at) values($1,'+966500000001',now())",[owner.u.id]);
  const other=await applicant(db);
  await assert.rejects(db.query("insert into marriage.signup_phone_verifications(user_id,phone,verified_at) values($1,'+966500000001',now())",[other.u.id]),/signup_phone_verifications_phone/);
  const start=(email,phone)=>asService(db,()=>db.query("select public.marriage_signup_sms('start',$1) value",[{proofHash:hex(randomUUID()),deviceHash:hex('d'+randomUUID()),
    networkHash:hex('n1'),country:'sa',consentVersion:'signup-sms-device-v1',email,phone}]));
  await assert.rejects(start('someone.else@example.test','+966500000001'),/phone_in_use/,'another person cannot reuse the number');
  await start('owner@example.test','+966500000001');
  await start('fresh@example.test','+966500000002');
  const country=await value(db,"(select country from marriage.signup_sms_challenges where email='fresh@example.test')");
  assert.equal(country,'SA','the country code is kept, upper-cased; never the address');
 } finally { await db.close(); }
});

test('the verified phone binds the sign-up network to the account', async()=>{
 const db=await createDatabase();
 try {
  const a=await applicant(db);
  await db.query("insert into marriage.signup_sms_challenges(proof_hash,email,phone,device_hash,status,verified_at,network_hash,country) values($1,$2,'+966500000009',$3,'used',now(),$4,'AE')",[hex('p'),a.u.email,hex('dev'),hex('net')]);
  await db.query("insert into marriage.signup_phone_verifications(user_id,phone,verified_at) values($1,'+966500000009',now())",[a.u.id]);
  const row=(await db.query('select network_hash,country from marriage.registration_networks where user_id=$1',[a.u.id])).rows[0];
  assert.deepEqual(row,{network_hash:hex('net'),country:'AE'});
 } finally { await db.close(); }
});

test('a clean application has no hold; a shared device, the same person or the same photo each hold it', async()=>{
 const db=await createDatabase();
 try {
  const clean=await applicant(db);
  await clean.apply('woman',record({cards:40,cardsFast:3},'0f0f0f0f0f0f0f0f'));
  assert.deepEqual(await holds(db,clean.u.id),[]);
  assert.ok(!(await value(db,'marriage.registration_review_reasons($1)',[clean.u.id])).includes('screening_hold'));
  assert.ok(await value(db,'(select registration_seconds from marriage.registration_screenings where member_id=$1)',[clean.u.id])>=0,'the total time is kept');

  // The same photo, one bit apart (a re-save), on a new account.
  const photo=await applicant(db);
  await photo.apply('woman',{...record({cards:40,cardsFast:3},'0f0f0f0f0f0f0f0e'),firstName:'ريم',lastName:'القحطاني',birthDate:'1996-05-05'});
  assert.deepEqual(await holds(db,photo.u.id),['photo_reused']);

  // The same name and birth date as the clean applicant.
  const twin=await applicant(db);
  await twin.apply('woman',record({cards:40,cardsFast:3},'ffff0000ffff0000'));
  assert.deepEqual(await holds(db,twin.u.id),['same_person']);

  // A second account from the clean applicant's device.
  const device=await applicant(db);
  await device.apply('woman',{...record({cards:40,cardsFast:3},'1234123412341234'),firstName:'لمى',lastName:'الدوسري',birthDate:'1997-02-02'});
  await db.query("insert into marriage.registration_devices(user_id,device_hash) values($1,$3),($2,$3)",[clean.u.id,device.u.id,hex('shared')]);
  assert.deepEqual(await holds(db,device.u.id),['shared_device']);
  assert.ok((await value(db,'marriage.registration_review_reasons($1)',[device.u.id])).includes('screening_hold'));
  const identity=await value(db,'marriage.screening_identity($1)',[device.u.id]);
  assert.equal(identity.sharedDevice,1);
 } finally { await db.close(); }
});

test('three independent warning signs hold the application; one does not', async()=>{
 const db=await createDatabase();
 try {
  const one=await applicant(db);
  await one.apply('woman',record({cards:40,cardsFast:35}));
  assert.deepEqual(await holds(db,one.u.id),[],'rushing alone is a note for the reviewer');
  const junk=await applicant(db,'junk@mailinator.com');
  await db.query("update auth.users set created_at=now()-interval '2 minutes' where id=$1",[junk.u.id]);
  await junk.apply('woman',{...record({cards:40,cardsFast:35,ageEdits:4}),firstName:'Test',lastName:'Test',birthDate:'1995-03-03',bio:'Sjsjsjsjss'});
  assert.deepEqual(await holds(db,junk.u.id),['warning_pattern']);
  assert.ok(await value(db,'(select registration_seconds from marriage.registration_screenings where member_id=$1)',[junk.u.id])<360);
 } finally { await db.close(); }
});

test('a red flag quoted from the interview returns a fresh automatic approval to review, and the member is told', async()=>{
 const db=await createDatabase();
 try {
  const a=await applicant(db);
  await a.apply('woman',record({cards:40,cardsFast:3}));
  await db.query("update marriage.members set review_status='approved' where id=$1",[a.u.id]);
  await db.query("update marriage.application_integrity_receipts set decision='automatic',review_reasons='{}' where member_id=$1",[a.u.id]);
  const ticket=randomUUID();
  await db.query('update marriage.registration_screenings set rubric_ticket=$2,rubric_claimed_at=now() where member_id=$1',[a.u.id,ticket]);
  const rated=r=>({rating:r,quotes:[]});
  await asService(db,()=>db.query("select public.marriage_registration_screening_worker('finish',$1,'gpt-5.4-mini',$2)",[ticket,
    {intent:rated('weak'),concreteness:rated('unclear'),consistency:rated('strong'),effort:rated('unclear'),redFlags:[{kind:'off_app_contact',quote:'كلمني واتساب'}]}]));
  assert.equal(await value(db,'(select review_status from marriage.members where id=$1)',[a.u.id]),'pending');
  assert.deepEqual(await value(db,'(select review_reasons from marriage.application_integrity_receipts where member_id=$1)',[a.u.id]),['screening_hold']);
  assert.deepEqual(await holds(db,a.u.id),['interview_red_flag']);
  const state=await a.call('public.marriage_state()');
  assert.equal(state.user.screeningHold,true,'the app shows that the account was flagged for review');
 } finally { await db.close(); }
});

test('after approval, early chat conduct is counted without reading anything out', async()=>{
 const db=await createDatabase();
 try {
  const me=await applicant(db), others=[await applicant(db),await applicant(db),await applicant(db)];
  // Thread fixtures only: skip the request and message triggers, which check eligibility.
  await db.exec('set session_replication_role = replica');
  for(const [i,o] of others.entries()){
   const request=(await db.query("insert into marriage.member_requests(requester_id,recipient_id,status) values($1,$2,'accepted') returning id",[me.u.id,o.u.id])).rows[0].id;
   await db.query('insert into marriage.thread_messages(request_id,sender_id,client_id,body) values($1,$2,$3,$4)',[request,me.u.id,randomUUID(),'السلام عليكم، كيف حالك؟ تشرفت بالتعرف']);
   if(i===0)await db.query('insert into marriage.thread_messages(request_id,sender_id,client_id,body) values($1,$2,$3,$4)',[request,me.u.id,randomUUID(),'كلميني واتساب ٠٥٥ ١٢٣ ٤٥٦٧']);
  }
  await db.exec('set session_replication_role = origin');
  const conduct=await value(db,'marriage.screening_conduct($1)',[me.u.id]);
  assert.deepEqual(conduct,{messages:4,contact:1,contactKinds:['number'],repeatedOpener:3});
 } finally { await db.close(); }
});
