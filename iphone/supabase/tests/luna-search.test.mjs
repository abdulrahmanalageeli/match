import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createDatabase,addUser,asMember} from './harness.mjs';
import {seedCommunicationMember} from './communication-fixture.mjs';
import {createLunaSearch} from '../../api/_lib/luna-search.mjs';

test('Luna enforces tiers, searches past page one, preserves blocks and quotas; admin grants are audited',async()=>{
 const db=await createDatabase();
 const rpc=async(sql,args=[])=>(await db.query('select '+sql+' value',args)).rows[0].value;
 const call=(u,sql,args=[])=>asMember(db,u.id,u.sessionId,()=>rpc(sql,args));
 async function member(gender){const u={id:randomUUID(),sessionId:randomUUID(),email:randomUUID()+'@example.test'};await addUser(db,u);await seedCommunicationMember(db,u,gender);return u;}
 try {
  const viewer=await member('man');
  await assert.rejects(call(viewer,'public.marriage_luna_search_reserve()'));
  await assert.rejects(call(viewer,'public.marriage_browse($1)',[{mode:'all',luna:[]} ]));
  // المميزة searches three times a day; the fourth is refused before any provider call.
  await db.query("insert into marriage.admin_membership_grants values($1,'premium',now()+interval '1 day')",[viewer.id]);
  for(const left of [2,1,0])assert.equal((await call(viewer,'public.marriage_luna_search_reserve()')).remaining,left);
  await assert.rejects(call(viewer,'public.marriage_luna_search_reserve()'),/الثلاثة/);
  assert.equal(await rpc('(select requests from marriage.luna_search_usage where member_id=$1)',[viewer.id]),3);
  await db.query('update marriage.luna_search_usage set requests=0 where member_id=$1',[viewer.id]);
  await db.query("update marriage.admin_membership_grants set tier='seriousness' where member_id=$1",[viewer.id]);
  const women=[];for(let i=0;i<26;i++)women.push(await member('woman'));
  const ordinary=await call(viewer,'public.marriage_browse($1)',[{mode:'all'}]);
  const target=women.find(w=>!ordinary.some(p=>p.id===w.id));assert.ok(target);
  await db.query("update marriage.profiles set bio='أحب القراءة والفلك' where member_id=$1",[target.id]);
  const options={mode:'all',search:'الفلك',luna:[{kind:'prefer',label:'الفلك',terms:['الفلك']}]};
  assert.deepEqual(await call(viewer,'public.marriage_browse($1)',[{mode:'all',luna:[{kind:'must',field:'unsupported',terms:['الفلك']}]}]),[]);
  assert.deepEqual((await call(viewer,'public.marriage_browse($1)',[options])).map(p=>p.id),[target.id]);
  assert.equal((await call(viewer,'public.marriage_browse($1)',[{luna:options.luna}]))[0].id,target.id,'relevance precedes page slicing');
  // Evaluate free text and new fields inside browse, before the 24-card limit.
  const mustMention={field:'profileText',kind:'must',terms:['الفلك']};
  const nonSaudi={field:'nationality',kind:'exclude',terms:['سعودي']};
  const lookup=async luna=>(await call(viewer,'public.marriage_browse($1)',[{mode:'all',luna}])).map(p=>p.id);
  assert.deepEqual(await lookup([mustMention]),[target.id]);
  const search=createLunaSearch({env:{},fetcher:async(url,request)=>{
    const response=url.endsWith('/marriage_luna_search_reserve')
      ? await call(viewer,'public.marriage_luna_search_reserve()')
      : await call(viewer,'public.marriage_browse($1)',[JSON.parse(request.body).options]);
    return {ok:true,json:async()=>response};
  }});
  const findNonSaudi=async()=>(await search({query:'بنت مو سعودية'},{authorization:'Bearer fixture'})).people.map(p=>p.id);
  assert.deepEqual(await findNonSaudi(),[]);
  await db.query("insert into marriage.member_basics(member_id,nationality) values ($1,'مصرية')",[target.id]);
  assert.deepEqual(await findNonSaudi(),[target.id]);
  assert.deepEqual(await lookup([mustMention,nonSaudi]),[target.id]);
  await db.query("update marriage.member_basics set nationality='سعودية' where member_id=$1",[target.id]);
  assert.deepEqual(await findNonSaudi(),[]);
  assert.deepEqual(await lookup([mustMention,nonSaudi]),[]);
  const score=(card,criteria)=>rpc('marriage.luna_score($1,$2)',[card,JSON.stringify(criteria)]);
  for (const nationality of [null,'','prefer_not_to_say','Saudi Arabia']) {
    assert.equal(await score({marriageBasics:{nationality}},[nonSaudi]),-1);
  }
  for (const field of ['lookingFor','valuesStatement','lifeTogether','marriageIntent']) {
    assert.equal(await score({[field]:'الفلك'},[mustMention]),0);
  }
  assert.equal(await score({beenaStory:{text:'الفلك'}},[mustMention]),0);
  const badge={field:'verificationBadge',kind:'must',terms:['education']};
  assert.equal(await score({manualVerifications:[{kind:'education'}]},[badge]),0);
  assert.equal(await score({manualVerifications:[]},[badge]),-1);
  assert.equal(await score({id:'الفلك',privateNotes:'الفلك',fit:{discussion:['الفلك']}},[mustMention]),-1);
  assert.equal(await score({marriageBasics:{heightCm:163}},[{field:'heightCm',kind:'must',terms:['160..165']}]),0);
  assert.equal(await score({marriageBasics:{heightCm:159}},[{field:'heightCm',kind:'must',terms:['160..165']}]),-1);
  const weekly=await call(viewer,'public.marriage_browse($1)',[{mode:'recommended'}]);
  const outside=women.find(w=>!weekly.some(card=>card.id===w.id));
  assert.deepEqual(await call(viewer,'public.marriage_browse($1)',[{mode:'recommended',subjectId:outside.id,luna:[]}]),[]);
  await call(viewer,'public.marriage_luna_search_reserve()');
  await db.query('update marriage.luna_search_usage set requests=30 where member_id=$1',[viewer.id]);
  await assert.rejects(call(viewer,'public.marriage_luna_search_reserve()'),/٣٠/);
  await db.query('update marriage.luna_search_usage set day=current_date-1 where member_id=$1',[viewer.id]);
  await call(viewer,'public.marriage_luna_search_reserve()');
  assert.equal(await rpc('(select requests from marriage.luna_search_usage where member_id=$1)',[viewer.id]),1);
  await db.query('insert into marriage.blocks(member_id,blocked_id) values($1,$2)',[viewer.id,target.id]);
  assert.equal((await call(viewer,'public.marriage_browse($1)',[options])).length,0);
  await db.query("update marriage.admin_membership_grants set expires_at=now()-interval '1 second' where member_id=$1",[viewer.id]);
  await assert.rejects(call(viewer,'public.marriage_luna_search_reserve()'));
  const owner=await member('man');await db.query("insert into marriage.staff_accounts(user_id,role,display_name) values($1,'owner','Admin')",[owner.id]);
  async function admin(sql,args=[]){await db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({sub:owner.id,session_id:owner.sessionId,role:'authenticated',aal:'aal2'})]);await db.exec('set role authenticated');try{return await rpc(sql,args);}finally{await db.exec('reset role');}}
  const detail=await admin('public.marriage_admin_member($1)',[viewer.id]);
  const operation=randomUUID(), args=[viewer.id,'seriousness',3,true,detail.revision,'اختبار العضوية',operation];
  await admin('public.marriage_admin_membership($1,$2,$3,$4,$5,$6,$7)',args);
  await admin('public.marriage_admin_membership($1,$2,$3,$4,$5,$6,$7)',args);
  assert.equal(await rpc('(select count(*)::int from marriage.staff_audit where request_id=$1)',[operation]),1);
  await assert.rejects(call(viewer,'public.marriage_luna_search_reserve()'));
  await assert.rejects(call(viewer,'public.marriage_browse($1)',[options]));
  const updated=await admin('public.marriage_admin_member($1)',[viewer.id]);
  assert.equal(updated.membershipTier,'seriousness');assert.equal(updated.lunaSearch.blocked,true);
  await assert.rejects(call(viewer,'public.marriage_admin_membership($1,$2,$3,$4,$5,$6,$7)',args));
 } finally {await db.close();}
});

test('Luna job titles require positive self-description in a published field', async () => {
  const db = await createDatabase();
  const required = {field:'jobTitle',kind:'must',terms:['جرّاح قلب','جرّاحة قلب','heart surgeon']};
  const preference = {...required,kind:'prefer'};
  const score = async (card, criteria) => (await db.query('select marriage.luna_score($1,$2) as value', [card,JSON.stringify(criteria)])).rows[0].value;
  try {
    for (const card of [
      {occupation:'جَرّاح قلب'},
      {occupation:'Heart Surgeon'},
      {occupation:'جرّاحة قلب',familyManager:'والدها'},
      {bio:'أحب القراءة. وأنا أشتغل كجرّاحة قلب في الرياض.'},
      {bio:'مهنتي: جراح قلب؛ وأحب البحر.'},
      {bio:'I’m a heart surgeon at the city hospital.'},
      {bio:'My job is a heart surgeon, and I live in Riyadh.'},
    ]) {
      assert.equal(await score(card,[required]),0,JSON.stringify(card));
      assert.equal(await score(card,[preference]),1,JSON.stringify(card));
    }

    for (const card of [
      {occupation:'مجال الصحة'},
      {occupation:'Heart Surgeon Assistant'},
      {bio:'أنا جرّاح قلبية.'},
      {bio:'أنا مو جرّاح قلب، أنا أشتغل في الإدارة.'},
      {bio:'أنا لا أعمل جرّاحة قلب.'},
      {bio:'ماني جرّاحة قلب.'},
      {bio:'أنا جرّاح قلب سابقًا.'},
      {bio:'بشتغل جرّاح قلب.'},
      {bio:'أنا جرّاح قلب في المستقبل.'},
      {bio:'أنا جرّاح قلب في مسلسل.'},
      {bio:'أنا أبحث عن جرّاح قلب.'},
      {bio:'أبوي جرّاح قلب.'},
      {bio:'أنا جرّاح قلب؟'},
      {bio:'جرّاحة قلب شريكة حياتي المثالية.'},
      {bio:'I am not a heart surgeon.'},
      {bio:'I was a heart surgeon.'},
      {bio:'I want to marry a heart surgeon.'},
      {bio:'I work as a heart surgeon assistant.'},
      {bio:'I’m a heart surgeon in Riyadh, formerly.'},
      {bio:'I am a heart surgeon in my dreams.'},
      {bio:'أنا جرّاح قلب.',familyManager:'والدها'},
      {lookingFor:'جرّاح قلب',lifeTogether:'heart surgeon'},
      {privateNotes:'جرّاح قلب',beenaStory:{text:'heart surgeon'}},
    ]) {
      assert.equal(await score(card,[required]),-1,JSON.stringify(card));
      assert.equal(await score(card,[preference]),0,JSON.stringify(card));
    }

    assert.equal(await score({occupation:'جرّاح قلب'},[{...required,kind:'exclude'}]),-1);
    assert.equal(await score({occupation:'مهندسة'},[{...required,kind:'exclude'}]),-1);
    assert.equal(await score({lookingFor:'أبحث عن جرّاح قلب'},[{...required,field:'profileText'}]),0);
    assert.equal(await score({occupation:'جرّاح قلب',bio:'أحب القراءة'},[preference,{field:'profileText',kind:'prefer',terms:['القراءة']}]),2);
    await assert.rejects(score({},[{...required,terms:[42]}]),/Invalid search criterion/);

    async function member(gender) {
      const user = {id:randomUUID(),sessionId:randomUUID(),email:randomUUID()+'@example.test'};
      await addUser(db,user);
      await seedCommunicationMember(db,user,gender);
      return user;
    }
    const viewer = await member('man');
    const positive = await member('woman');
    const wish = await member('woman');
    const browse = (options) => asMember(db,viewer.id,viewer.sessionId,async () =>
      (await db.query('select public.marriage_browse($1) as value',[{mode:'all',...options}])).rows[0].value);
    await db.query("insert into marriage.admin_membership_grants values($1,'seriousness',now()+interval '1 day')",[viewer.id]);
    await db.query("update marriage.profiles set bio='أنا أشتغل كجرّاحة قلب في الرياض.' where member_id=$1",[positive.id]);
    await db.query("update marriage.profiles set bio='أنا أبي أتزوج جرّاح قلب.' where member_id=$1",[wish.id]);
    assert.ok((await browse({})).every(card=>!Object.hasOwn(card,'lunaPreferenceScore')));
    assert.deepEqual((await browse({luna:[required]})).map(card=>[card.id,card.lunaPreferenceScore]),[[positive.id,0]]);
    assert.deepEqual((await browse({luna:[preference]})).map(card=>[card.id,card.lunaPreferenceScore]),[[positive.id,1],[wish.id,0]]);
    await db.query('insert into marriage.blocks(member_id,blocked_id) values($1,$2)',[viewer.id,positive.id]);
    assert.deepEqual(await browse({luna:[required]}),[]);
  } finally { await db.close(); }
});
