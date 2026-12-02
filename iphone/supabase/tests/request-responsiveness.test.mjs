import {seedCommunicationMember} from './communication-fixture.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createDatabase,addUser,asMember,asService} from './harness.mjs';

test('responsiveness appears only after three answered requests, and only as a coarse positive bucket',async()=>{
 const db=await createDatabase();try{
  const rpc=async(expression,args=[])=>(await db.query('select '+expression+' value',args)).rows[0].value;
  const call=(u,expression,args)=>asMember(db,u.id,u.sessionId,()=>rpc(expression,args));
  async function add(gender){
   const u={id:randomUUID(),email:randomUUID()+'@example.test',sessionId:randomUUID()};await addUser(db,u);
   const token=await seedCommunicationMember(db,u,gender);
   await asService(db,()=>rpc('public.marriage_record_receipt($1,$2,false)',[u.id,{bundleId:'com.blindmatch.marriage',productId:'com.blindmatch.marriage.monthly',appAccountToken:token,originalTransactionId:u.id,transactionId:u.id,signedDate:Date.now(),expiresDate:Date.now()+86400000,environment:'Sandbox'}]));return u;
  }
  const man=await add('man'),women=[await add('woman'),await add('woman'),await add('woman')],viewer=await add('woman');
  const requests=[];for(const woman of women)requests.push(await call(woman,'public.marriage_request($1)',[man.id]));
  await call(man,"public.marriage_act($1,'accept')",[requests[0]]);
  await call(man,"public.marriage_act($1,'decline')",[requests[1]]);
  assert.equal(await call(viewer,'public.marriage_responsiveness($1)',[man.id]),null,'two answers are not enough');
  await call(man,"public.marriage_act($1,'decline')",[requests[2]]);
  assert.equal(await call(viewer,'public.marriage_responsiveness($1)',[man.id]),'day');
  assert.equal(await call(man,'public.marriage_responsiveness($1)',[man.id]),null,'never about yourself');
  await db.query("update marriage.member_requests set created_at=now()-interval '10 days' where recipient_id=$1",[man.id]);
  assert.equal(await call(viewer,'public.marriage_responsiveness($1)',[man.id]),null,'slow answers show nothing rather than a negative label');
 }finally{await db.close();}
});
