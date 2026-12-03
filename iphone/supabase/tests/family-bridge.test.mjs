import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID,randomBytes} from 'node:crypto';
import {createDatabase,addUser,asMember,asService} from './harness.mjs';
import {seedCommunicationMember} from './communication-fixture.mjs';
import {familyUser,inviteFamily,joinFamily,openFamilyRoom} from './family-fixture.mjs';

function fixture(db){
 const rpc=async(sql,args=[])=>(await db.query('select '+sql+' value',args)).rows[0].value;
 const call=(u,sql,args=[])=>asMember(db,u.id,u.sessionId,()=>rpc(sql,args));
 const family=async(u,action,payload={})=>{const value=await call(u,'public.marriage_family($1,$2)',[action,payload]);if(value?.error)throw Error(value.error);return value;};
 async function member(gender='man'){
  const u={id:randomUUID(),sessionId:randomUUID(),email:randomUUID()+'@example.test'};await addUser(db,u);
  await seedCommunicationMember(db,u,gender);
  await db.query("update marriage.members set review_status='approved',manual_access_until=now()+interval '1 day' where id=$1",[u.id]);return u;
 }
 async function connect(a,b){const id=await call(a,'public.marriage_request($1)',[b.id]);await call(b,"public.marriage_act($1,'accept')",[id]);return id;}
 const view=(u,connectionId)=>family(u,'match_state',connectionId?{connectionId}:{});
 const preview=async token=>{await db.exec('set role anon');try{return await rpc('public.marriage_family_invite($1)',[token]);}finally{await db.exec('reset role');}};
 return {rpc,call,family,member,connect,view,preview};
}

test('a member invites from the introduction and a relative joins with only a name',async()=>{
 const db=await createDatabase();try{
  const{family,member,connect,view,preview,call}=fixture(db),a=await member(),b=await member('woman');
  const connectionId=await connect(a,b);
  const invite=await inviteFamily(db,a,connectionId,'father');
  assert.match(invite.token,/^[0-9a-f]{64}$/);assert(!('code' in invite),'no connection code to read out');
  assert.equal(invite.state.mine,true);assert.equal(invite.state.peerInvited,false);assert.equal(invite.state.room.status,'waiting');
  assert.equal(invite.state.invites.length,1);assert(!JSON.stringify(invite.state).includes(invite.token));
  assert.equal((await view(b,connectionId)).peerInvited,true,'the other member sees the invitation to involve family');
  const seen=await preview(invite.token);assert.equal(seen.relationship,'father');assert.equal(typeof seen.inviterName,'string');
  assert.equal(await preview(randomBytes(32).toString('hex')),null);assert.equal(await preview('not-a-token'),null);

  const g=await joinFamily(db,invite.token,'أبو فهد');
  let guest=await view(g);assert.equal(guest.role,'guardian');assert.equal(guest.displayName,'أبو فهد');
  assert.equal(guest.rooms[0].status,'waiting');assert.equal(guest.rooms[0].canRead,false);assert.equal(guest.rooms[0].relationship,'father');
  assert.deepEqual(guest.rooms[0].participants,[],'no names before the room opens');
  await assert.rejects(family(g,'messages',{roomId:g.roomId}),/غير متاحة/);
  await assert.rejects(joinFamily(db,invite.token),/انتهت صلاحية الدعوة/,'links are single-use');
  assert.equal((await db.query('select count(*)::int n from marriage.members where id=$1',[g.id])).rows[0].n,0,'no matching draft for a relative');

  await inviteFamily(db,b,connectionId,'mother');
  guest=await view(g);assert.equal(guest.rooms[0].status,'active');assert.equal(guest.rooms[0].canRead,true);
  assert.deepEqual(guest.rooms[0].participants.map(p=>p.role).sort(),['family','member','member']);
  await family(g,'send',{roomId:g.roomId,body:'السلام عليكم',clientId:randomUUID()});
  for(const u of [a,b])assert.equal((await family(u,'messages',{roomId:g.roomId}))[0].body,'السلام عليكم','both members are always in the room');
  const mine=await view(a,connectionId);
  assert.equal(mine.room.status,'active');assert.equal(mine.room.unread,1);
  assert.deepEqual(mine.myFamily.map(x=>[x.name,x.relationship]),[['أبو فهد','father']]);assert.deepEqual(mine.peerFamily,[]);assert.equal(mine.invites.length,0);
  assert.equal((await view(b,connectionId)).invites.length,1);

  // Privacy: the relative has no member data and cannot open the couple's own conversation.
  await assert.rejects(call(g,'public.marriage_personal_data()'),/مؤكد/);
  await assert.rejects(call(g,'public.marriage_thread($1)',[connectionId]),/مؤكد/);
  await assert.rejects(family(g,'invite',{connectionId,relationship:'brother'}),/صاحب الحساب/);
  await db.query('delete from auth.sessions where id=$1',[g.sessionId]);await assert.rejects(view(g),/جلسة/);
 }finally{await db.close();}
});

test('invites are bounded, replaceable, expire, need a live introduction, and the old front door is closed',async()=>{
 const db=await createDatabase();try{
  const{family,member,connect,view}=fixture(db),a=await member(),b=await member('woman'),outsider=await member();
  const connectionId=await connect(a,b);
  await assert.rejects(inviteFamily(db,outsider,connectionId),/تعارف مقبول/);
  await assert.rejects(inviteFamily(db,a,connectionId,'cousin'),/صلة القرابة/);
  const first=await inviteFamily(db,a,connectionId,'father');
  const replaced=await inviteFamily(db,a,connectionId,'father',{replaceInviteId:first.inviteId});
  await assert.rejects(joinFamily(db,first.token),/انتهت/,'a resent link cancels the previous one');
  await inviteFamily(db,a,connectionId,'mother');await inviteFamily(db,a,connectionId,'brother');
  await assert.rejects(inviteFamily(db,a,connectionId,'sister'),/ثلاثة/);
  await family(a,'revoke_invite',{inviteId:replaced.inviteId});assert.equal((await view(a,connectionId)).invites.length,2);
  const late=await inviteFamily(db,a,connectionId,'sister');
  await db.query("update marriage.family_link_invites set expires_at=now()-interval '1 minute' where id=$1",[late.inviteId]);
  await assert.rejects(joinFamily(db,late.token),/انتهت/);
  for(const action of ['register','invite_link','claim_link','approve_link','create_room','approve_room','accept_room'])
   await assert.rejects(family(a,action,{connectionId,relationship:'father',displayName:'أهل',adult:true,consentVersion:'family-v1'}),/تغيّرت طريقة/);
  const g=await familyUser(db);
  const short=(await inviteFamily(db,b,connectionId)).token,other=(await inviteFamily(db,b,connectionId,'mother')).token,member2=await member();
  await assert.rejects(asService(db,()=>db.query('select public.family_join($1,$2,$3)',[g.id,short,'ا'])),/حرفين/);
  await assert.rejects(asService(db,()=>db.query('select public.family_join($1,$2,$3)',[member2.id,other,'أهل'])),/unavailable/,'a member account cannot become a relative');
 }finally{await db.close();}
});

test('removing one relative keeps the room; stopping or ending the introduction closes it',async()=>{
 const db=await createDatabase();try{
  const{family,member,connect,view,call}=fixture(db),a=await member(),b=await member('woman');
  const connectionId=await connect(a,b);
  const{g,roomId}=await openFamilyRoom(db,a,b,connectionId,'أبو فهد');
  const g2=await joinFamily(db,(await inviteFamily(db,a,connectionId,'brother')).token,'فهد');
  const g3=await joinFamily(db,(await inviteFamily(db,b,connectionId,'mother')).token,'أم سارة');
  await family(g,'send',{roomId,body:'رسالة تبقى',clientId:randomUUID()});
  await assert.rejects(family(b,'remove_relative',{connectionId,participantId:'family:'+g.id}),/دعوتهم أنت/);
  const after=await family(a,'remove_relative',{connectionId,participantId:'family:'+g.id});
  assert.deepEqual(after.myFamily.map(x=>x.name),['فهد']);assert.equal(after.room.status,'active');
  await assert.rejects(view(g),/جلسة/,'their sign-in ends');
  for(const u of [a,b,g2,g3])assert.equal((await family(u,'messages',{roomId}))[0].senderName,'أبو فهد','history and the room stay for everyone else');
  // Staff revoking one link removes only that person too.
  await db.query("update marriage.family_links set admin_review='rejected' where family_id=$1",[g2.id]);
  await assert.rejects(family(g2,'messages',{roomId}));assert.equal((await family(g3,'messages',{roomId})).length,1);
  // A relative can leave for themselves.
  await family(g3,'leave_room',{roomId});await assert.rejects(family(g3,'messages',{roomId}),/غادرت/);
  // «إيقاف مشاركة الأهل» closes the room and cancels unused links.
  const unused=await inviteFamily(db,b,connectionId,'sister');
  const stopped=await family(b,'consent',{connectionId,agree:false});
  assert.equal(stopped.mine,false);assert.equal(stopped.room,null);assert.equal(stopped.invites.length,0);
  await assert.rejects(family(a,'messages',{roomId}),/أُغلقت/);await assert.rejects(joinFamily(db,unused.token),/انتهت/);
  // Starting again opens a new room with no old history.
  await inviteFamily(db,a,connectionId);const reopened=await view(a,connectionId);
  assert.notEqual(reopened.room.id,roomId);assert.equal(reopened.room.status,'waiting');assert.deepEqual(reopened.myFamily,[]);
  // Blocking ends the introduction and closes everything.
  const fresh=await joinFamily(db,(await inviteFamily(db,a,connectionId,'mother')).token);await inviteFamily(db,b,connectionId);
  await family(fresh,'send',{roomId:fresh.roomId,body:'قبل الحظر',clientId:randomUUID()});
  await call(b,"public.marriage_act($1,'block')",[connectionId]);
  await assert.rejects(family(fresh,'messages',{roomId:fresh.roomId}),/أُغلقت/);
  assert.equal((await view(fresh)).rooms[0].status,'closed');
 }finally{await db.close();}
});

test('a relative can delete their sign-in and closed rooms are purged after 30 days',async()=>{
 const db=await createDatabase();try{
  const{family,member,connect,rpc,view}=fixture(db),a=await member(),b=await member('woman');
  const connectionId=await connect(a,b),{g,roomId}=await openFamilyRoom(db,a,b,connectionId);
  await family(g,'send',{roomId,body:'رسالة تجريبية',clientId:randomUUID()});
  assert.deepEqual(await family(g,'delete_family'),{deleted:true});
  assert.equal((await db.query('select count(*)::int n from auth.users where id=$1',[g.id])).rows[0].n,0);
  assert.equal((await view(a,connectionId)).room.status,'active','one relative leaving does not close the room');
  await family(a,'consent',{connectionId,agree:false});
  await db.query("update marriage.family_rooms set closed_at=now()-interval '31 days' where id=$1",[roomId]);
  await asService(db,()=>rpc('public.marriage_operations_cleanup()'));
  assert.equal((await db.query('select count(*)::int n from marriage.family_messages')).rows[0].n,0);
 }finally{await db.close();}
});

test('paired testers can invite a relative and use an isolated family room',async()=>{
 const db=await createDatabase();try{
  const{family,rpc}=fixture(db);const a=randomBytes(32).toString('hex'),b=randomBytes(32).toString('hex');
  await db.query("insert into nisfayn_test.sessions(token_hash,actor,expires_at) values(sha256($1::text::bytea),'abdulrahman',now()+interval '1 hour'),(sha256($2::text::bytea),'reham',now()+interval '1 hour')",[a,b]);
  const p=(session,action,payload={})=>asService(db,()=>rpc("public.nisfayn_test_rpc('family',$1,$2)",[session,{action,...payload}]));
  const inv=await p(a,'invite',{connectionId:'tester-pair',relationship:'father'});const g=await joinFamily(db,inv.token);
  await p(b,'invite',{connectionId:'tester-pair',relationship:'mother'});
  await family(g,'send',{roomId:g.roomId,body:'رسالة عائلية منفصلة',clientId:randomUUID()});
  assert.equal((await p(b,'messages',{roomId:g.roomId})).length,1);assert.equal((await p(a,'messages',{roomId:g.roomId})).length,1);
  await db.exec("update nisfayn_test.room set data=jsonb_set(data,'{matched}','false') where id");
  await assert.rejects(family(g,'messages',{roomId:g.roomId}),/أُغلقت/);
 }finally{await db.close();}
});

test('staff see joined relatives, can remove one with MFA, and the service and preview grants are narrow',async()=>{
 const db=await createDatabase();try{
  const f=fixture(db),{family,member,connect}=f,a=await member(),b=await member('woman'),reviewer=await member();
  await db.query("insert into marriage.staff_accounts(user_id,role,display_name) values($1,'reviewer','مراجع')",[reviewer.id]);
  const admin=async(sql,args=[],aal='aal2')=>{
   await db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({sub:reviewer.id,session_id:reviewer.sessionId,role:'authenticated',aal})]);await db.exec('set role authenticated');
   try{return await f.rpc(sql,args);}finally{await db.exec('reset role');await db.query("select set_config('request.jwt.claims','',false)");}
  };
  const connectionId=await connect(a,b),{g,roomId}=await openFamilyRoom(db,a,b,connectionId,'أبو فهد');
  const queue=await admin('public.marriage_admin_family($1,$2,$3)',['approved','',null]);
  assert.equal(queue.counts.pending,0);assert.equal(queue.items[0].guardianName,'أبو فهد');assert.equal(queue.items[0].adminReview,'approved');
  await assert.rejects(admin('public.marriage_admin_family($1,$2,$3)',['approved','',null],'aal1'),/بخطوتين/);
  await admin('public.marriage_admin_family_review($1,$2,$3,$4,$5)',[queue.items[0].id,'revoke',queue.items[0].revision,'بلاغ من أحد الطرفين',randomUUID()]);
  await assert.rejects(family(g,'messages',{roomId}));assert.equal((await family(a,'match_state',{connectionId})).room.status,'active');
  for(const role of ['anon','authenticated']){
   await db.exec('set role '+role);try{
    await assert.rejects(db.query('select public.family_join($1,$2,$3)',[randomUUID(),'0'.repeat(64),'أهل']),/permission denied/);
    for(const fn of ['family_match_state(text,text)','family_command_before_simple(text,text,jsonb)','family_command(text,text,jsonb)'])
     await assert.rejects(db.query(`select marriage.${fn.replace(/\(.*/,'')}(${fn.includes('jsonb')?"'member:x','state','{}'":"'member:x',null"})`),/permission denied/);
    for(const table of ['family_accounts','family_links','family_link_invites','family_rooms','family_messages'])await assert.rejects(db.query('select * from marriage.'+table),/permission denied/);
   }finally{await db.exec('reset role');}
  }
 }finally{await db.close();}
});
