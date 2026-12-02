import {seedCommunicationMember,signCommunicationAgreement} from './communication-fixture.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createDatabase,addUser,asMember,asService} from './harness.mjs';

async function setup(){
 const db=await createDatabase();
 const call=(u,sql,args=[])=>asMember(db,u.id,u.sessionId,()=>db.query('select '+sql+' as value',args).then(r=>r.rows[0].value));
 async function add(gender){
  const u={id:randomUUID(),email:randomUUID()+'@example.test',sessionId:randomUUID()};await addUser(db,u);
  const appAccountToken=await seedCommunicationMember(db,u,gender);
  await asService(db,()=>db.query('select public.marriage_record_receipt($1,$2,false)',[u.id,{bundleId:'com.blindmatch.marriage',productId:'com.blindmatch.marriage.monthly',appAccountToken,originalTransactionId:u.id,transactionId:u.id,signedDate:Date.now(),expiresDate:Date.now()+86400000,environment:'Sandbox'}]));
  return u;
 }
 async function couple(){
  const woman=await add('woman'),man=await add('man');
  const id=await call(man,'public.marriage_request($1)',[woman.id]);
  await call(woman,"public.marriage_act($1,'accept')",[id]);
  return {woman,man,id};
 }
 const journey=(u,id,action='read',payload={})=>call(u,'public.marriage_journey($1,$2,$3)',[id,action,payload]);
 return {db,call,add,couple,journey};
}

test('readiness stays private until both members choose it, then the step opens for both at once',async()=>{
 const {db,call,couple,journey,add}=await setup();
 try{
  const {woman,man,id}=await couple();
  assert.equal((await journey(woman,id)).pactSigned,false);
  await assert.rejects(journey(woman,id,'ready',{target:1,answer:'ready'}),/ميثاق/,'readiness waits for the signed agreement');
  await assert.rejects(journey(woman,id,'exclusive_wish',{wish:true}),/ميثاق/);
  await signCommunicationAgreement(call,woman,man,id);

  // Topic ticks are shared, but only within the current or earlier steps, and only from the fixed list.
  let w=await journey(woman,id,'topic',{topic:'first:values',done:true});
  assert.deepEqual(w.topics,{mine:['first:values'],peer:[]});
  assert.deepEqual((await journey(man,id)).topics,{mine:[],peer:['first:values']});
  await assert.rejects(journey(woman,id,'topic',{topic:'basics:home',done:true}),/غير متاح/,'a later step\'s topics are not open yet');
  await assert.rejects(journey(woman,id,'topic',{topic:'first:<script>',done:true}),/غير متاح/);

  // Her answer is hers alone.
  w=await journey(woman,id,'ready',{target:1,answer:'ready'});
  assert.equal(w.stage,0); assert.equal(w.readiness.answer,'ready'); assert.equal(w.opened,null);
  let m=await journey(man,id);
  assert.equal(m.readiness,null,'the other member never sees her answer'); assert.equal(m.peer,false); assert.equal(m.mine,false);
  const leaks=await call(man,'public.marriage_push_updates()');
  assert.ok(!leaks.some(row=>row.event?.startsWith('journey:')&&row.target===id),'no notice reveals a private answer');

  // «أحتاج وقتًا أطول» keeps the step closed; a later «مستعدّ» opens it for both.
  m=await journey(man,id,'ready',{target:1,answer:'later'});
  assert.equal(m.stage,0); assert.equal(m.readiness.answer,'later');
  m=await journey(man,id,'ready',{target:1,answer:'ready'});
  assert.equal(m.opened,'stage'); assert.equal(m.stage,1); assert.equal(m.readiness,null);
  w=await journey(woman,id);
  assert.equal(w.stage,1); assert.equal(w.readiness,null);
  for(const member of [woman,man]){
   const events=(await call(member,'public.marriage_push_updates()')).filter(row=>row.target===id&&row.event?.startsWith('journey:'));
   assert.ok(events.length>0&&events.every(row=>!row.event.startsWith('journey:invited:')),'both learn it opened, nobody was "invited"');
  }
  await assert.rejects(journey(woman,id,'ready',{target:1,answer:'ready'}),/تغيّرت المرحلة/,'a stale step is refused');
  assert.ok((await journey(woman,id,'topic',{topic:'basics:home',done:true})).topics.mine.includes('basics:home'));

  // «لا أرى توافقًا» is stored privately and opens nothing.
  m=await journey(man,id,'ready',{target:2,answer:'not_fit'});
  assert.equal(m.readiness.answer,'not_fit');
  assert.equal((await journey(woman,id)).readiness,null);

  const outsider=await add('man');
  await assert.rejects(journey(outsider,id));
  await assert.rejects(call(outsider,"public.marriage_journey_choice($1,'step','propose',null,2)",[id]),error=>!/الحصري/.test(error.message),'outsiders learn nothing about exclusivity');
 }finally{await db.close();}
});

test('exclusivity is a private wish, opens when both wish it, and is required before the family step',async()=>{
 const {db,call,couple,journey,add}=await setup();
 try{
  const {woman,man,id}=await couple();
  await signCommunicationAgreement(call,woman,man,id);
  const other=await add('man');
  const pending=await call(other,'public.marriage_request($1)',[woman.id]);

  await journey(woman,id,'ready',{target:1,answer:'ready'});
  await journey(man,id,'ready',{target:1,answer:'ready'});

  // The family step needs exclusivity, from the new readiness question and from older clients alike.
  await assert.rejects(journey(woman,id,'ready',{target:2,answer:'ready'}),/الحصري شرط/);
  await assert.rejects(call(woman,"public.marriage_journey_choice($1,'step','propose',null,2)",[id]),/الحصري شرط/);

  // A wish alone reveals nothing.
  let w=await journey(woman,id,'exclusive_wish',{wish:true});
  assert.equal(w.exclusiveWish,true); assert.equal(w.exclusive,false); assert.equal(w.opened,null);
  let m=await journey(man,id);
  assert.equal(m.exclusiveWish,false); assert.equal(m.exclusive,false); assert.equal(m.consentPeer,false,'her wish is not shown as a request');
  // Withdrawing a wish is private too.
  w=await journey(woman,id,'exclusive_wish',{wish:false});
  assert.equal(w.exclusiveWish,false);
  await journey(woman,id,'exclusive_wish',{wish:true});

  m=await journey(man,id,'exclusive_wish',{wish:true});
  assert.equal(m.opened,'exclusive'); assert.equal(m.exclusive,true);
  assert.equal((await journey(woman,id)).exclusive,true);
  const closed=(await db.query('select status from marriage.member_requests where id=$1',[pending])).rows[0].status;
  assert.equal(closed,'closed','other requests close once exclusive');

  // With exclusivity in place, both saying they are ready opens the family step.
  w=await journey(woman,id,'ready',{target:2,answer:'ready'});
  assert.equal(w.stage,1);
  m=await journey(man,id,'ready',{target:2,answer:'ready'});
  assert.equal(m.opened,'stage'); assert.equal(m.stage,2);

  // Withdrawing exclusivity the older way also clears any leftover wish.
  await db.query('insert into marriage.journey_exclusive_wishes(request_id,member_id) values($1,$2)',[id,woman.id]);
  const state=await call(woman,'public.marriage_progress($1)',[id]);
  await call(woman,"public.marriage_journey_choice($1,'exclusive','clear',$2)",[id,state.exclusiveId]);
  assert.equal(Number((await db.query('select count(*) n from marriage.journey_exclusive_wishes where request_id=$1',[id])).rows[0].n),0);
 }finally{await db.close();}
});

test('one readiness answer covers both: being ready for the family step also wishes for exclusivity',async()=>{
 const {db,call,couple,journey}=await setup();
 try{
  const {woman,man,id}=await couple();
  await signCommunicationAgreement(call,woman,man,id);
  await journey(woman,id,'ready',{target:1,answer:'ready'});
  await journey(man,id,'ready',{target:1,answer:'ready'});
  let w=await journey(woman,id,'ready',{target:2,answer:'ready',exclusive:true});
  assert.equal(w.exclusive,false); assert.equal(w.exclusiveWish,true); assert.equal(w.stage,1);
  const m=await journey(man,id,'ready',{target:2,answer:'ready',exclusive:true});
  assert.equal(m.opened,'stage'); assert.equal(m.exclusive,true); assert.equal(m.stage,2);
  w=await journey(woman,id);
  assert.equal(w.exclusive,true); assert.equal(w.stage,2); assert.equal(w.exclusiveWish,false);
 }finally{await db.close();}
});
