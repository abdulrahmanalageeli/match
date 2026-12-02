import {seedCommunicationMember} from './communication-fixture.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createDatabase,addUser,asMember,asService} from './harness.mjs';

test('discussed-question ticks are shared inside one accepted introduction only',async()=>{
 const db=await createDatabase();try{
  const rpc=async(expression,args=[])=>(await db.query('select '+expression+' value',args)).rows[0].value;
  const call=(u,expression,args)=>asMember(db,u.id,u.sessionId,()=>rpc(expression,args));
  async function add(gender){
   const u={id:randomUUID(),email:randomUUID()+'@example.test',sessionId:randomUUID()};await addUser(db,u);
   const token=await seedCommunicationMember(db,u,gender);
   await asService(db,()=>rpc('public.marriage_record_receipt($1,$2,false)',[u.id,{bundleId:'com.blindmatch.marriage',productId:'com.blindmatch.marriage.monthly',appAccountToken:token,originalTransactionId:u.id,transactionId:u.id,signedDate:Date.now(),expiresDate:Date.now()+86400000,environment:'Sandbox'}]));return u;
  }
  const a=await add('woman'),b=await add('man'),outsider=await add('man');
  const request=await call(a,'public.marriage_request($1)',[b.id]);
  await assert.rejects(call(a,'public.marriage_deep_discussed($1)',[request]),/غير متاح/,'pending introductions have no shared ticks');
  await call(b,"public.marriage_act($1,'accept')",[request]);
  assert.deepEqual(await call(a,"public.marriage_deep_discussed($1,'f5:2',true)",[request]),{mine:['f5:2'],peer:[]});
  assert.deepEqual(await call(b,'public.marriage_deep_discussed($1)',[request]),{mine:[],peer:['f5:2']});
  await call(b,"public.marriage_deep_discussed($1,'f5:2',true)",[request]);
  assert.deepEqual(await call(a,"public.marriage_deep_discussed($1,'f5:2',false)",[request]),{mine:[],peer:['f5:2']},'a member only removes their own tick');
  await assert.rejects(call(a,"public.marriage_deep_discussed($1,'<script>',true)",[request]),'keys are constrained');
  await assert.rejects(call(outsider,'public.marriage_deep_discussed($1)',[request]),/غير متاح/);
 }finally{await db.close();}
});
