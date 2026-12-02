import {seedCommunicationMember} from './communication-fixture.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createDatabase,addUser,asMember,asService} from './harness.mjs';

test('a decline can carry one fixed reason that only the sender of the request reads',async()=>{
 const db=await createDatabase();try{
  const rpc=async(expression,args=[])=>(await db.query('select '+expression+' value',args)).rows[0].value;
  const call=(u,expression,args)=>asMember(db,u.id,u.sessionId,()=>rpc(expression,args));
  async function add(gender){
   const u={id:randomUUID(),email:randomUUID()+'@example.test',sessionId:randomUUID()};await addUser(db,u);
   const token=await seedCommunicationMember(db,u,gender);
   await asService(db,()=>rpc('public.marriage_record_receipt($1,$2,false)',[u.id,{bundleId:'com.blindmatch.marriage',productId:'com.blindmatch.marriage.monthly',appAccountToken:token,originalTransactionId:u.id,transactionId:u.id,signedDate:Date.now(),expiresDate:Date.now()+86400000,environment:'Sandbox'}]));return u;
  }
  const sender=await add('woman'),recipient=await add('man'),other=await add('man');
  const first=await call(sender,'public.marriage_request($1)',[recipient.id]);
  await assert.rejects(call(recipient,"public.marriage_decline($1,'because')",[first]),/سبب الاعتذار/,'free text is never accepted');
  await assert.rejects(call(sender,"public.marriage_decline($1,'not_ready')",[first]),/للمستلم/,'only the recipient declines');
  assert.equal(await call(recipient,"public.marriage_decline($1,'not_ready')",[first]),true);
  assert.deepEqual(await call(sender,'public.marriage_decline_reasons()'),{[first]:'not_ready'});
  assert.deepEqual(await call(recipient,'public.marriage_decline_reasons()'),{},'the reason is for the sender, not a list the recipient keeps');
  assert.deepEqual(await call(other,'public.marriage_decline_reasons()'),{});
  const second=await call(sender,'public.marriage_request($1)',[other.id]);
  assert.equal(await call(other,'public.marriage_decline($1)',[second]),true,'a reason stays optional');
  assert.deepEqual(await call(sender,'public.marriage_decline_reasons()'),{[first]:'not_ready'});
 }finally{await db.close();}
});
