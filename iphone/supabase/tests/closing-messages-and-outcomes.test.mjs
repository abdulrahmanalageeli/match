import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {addUser, asMember, createDatabase} from './harness.mjs';
import {seedCommunicationMember} from './communication-fixture.mjs';

async function setup() {
  const db = await createDatabase();
  const query = async (sql, args = []) => (await db.query('select ' + sql + ' as v', args)).rows[0].v;
  const call = (member, sql, args) => asMember(db, member.id, member.sessionId, () => query(sql, args));
  async function add(gender) {
    const member = {id: randomUUID(), sessionId: randomUUID(), email: randomUUID() + '@example.test'};
    await addUser(db, member);
    await seedCommunicationMember(db, member, gender);
    await db.query("update marriage.members set manual_access_until=now()+interval '1 day' where id=$1", [member.id]);
    return member;
  }
  return {db, call, add};
}

test('only the member who ended an introduction attaches one fixed closing message, read by both', async () => {
  const {db, call, add} = await setup();
  try {
    const man = await add('man'), woman = await add('woman'), outsider = await add('woman');
    const id = await call(man, 'public.marriage_request($1)', [woman.id]);
    await call(woman, "public.marriage_act($1,'accept')", [id]);
    await assert.rejects(call(woman, "public.marriage_closing_message($1,'thanks')", [id]), /لا يمكن/, 'an open introduction takes no closing message');
    await call(woman, "public.marriage_close_introduction($1,'general',false,null)", [id]);
    await assert.rejects(call(woman, "public.marriage_closing_message($1,'you were rude')", [id]), /غير معروفة/, 'free text is never accepted');
    await assert.rejects(call(man, "public.marriage_closing_message($1,'thanks')", [id]), /لا يمكن/, 'the other member cannot add one');
    await assert.rejects(call(outsider, "public.marriage_closing_message($1,'thanks')", [id]), /لا يمكن/);
    assert.equal(await call(woman, "public.marriage_closing_message($1,'best_wishes')", [id]), true);
    assert.equal(await call(woman, "public.marriage_closing_message($1,'best_wishes')", [id]), true, 'a retry of the same message is harmless');
    await assert.rejects(call(woman, "public.marriage_closing_message($1,'not_fit')", [id]), /لا يمكن/, 'it cannot be changed afterwards');
    assert.deepEqual(await call(man, 'public.marriage_closing_messages()'), {[id]: {code: 'best_wishes', mine: false}});
    assert.deepEqual(await call(woman, 'public.marriage_closing_messages()'), {[id]: {code: 'best_wishes', mine: true}});
    assert.deepEqual(await call(outsider, 'public.marriage_closing_messages()'), {});
    await db.query('insert into marriage.blocks(member_id,blocked_id) values($1,$2)', [man.id, woman.id]);
    assert.deepEqual(await call(man, 'public.marriage_closing_messages()'), {}, 'a block hides it');
  } finally { await db.close(); }
});

test('an outcome is recorded only when the member chooses to, for their account alone, and can be withdrawn', async () => {
  const {db, call, add} = await setup();
  try {
    const member = await add('woman'), other = await add('man');
    assert.equal(await call(member, 'public.marriage_journey_outcome()'), null, 'nothing is recorded by default');
    await assert.rejects(call(member, "public.marriage_journey_outcome('dating',true)"), /الخطوبة أو الزواج/);
    const saved = await call(member, "public.marriage_journey_outcome('engaged',true)");
    assert.equal(saved.stage, 'engaged');
    assert.equal((await call(member, "public.marriage_journey_outcome('married',true)")).stage, 'married');
    assert.equal(await call(other, 'public.marriage_journey_outcome()'), null, 'another member never reads it');
    const columns = (await db.query("select column_name from information_schema.columns where table_schema='marriage' and table_name='journey_outcomes' order by 1")).rows.map(r => r.column_name);
    assert.deepEqual(columns, ['member_id', 'recorded_at', 'stage'], 'it never stores who the member is marrying');
    await assert.rejects(db.query(`set local role authenticated; select * from marriage.journey_outcomes`), 'members cannot read the table directly');
    assert.equal(await call(member, 'public.marriage_journey_outcome(null,false)'), null, 'withdrawing deletes it');
    assert.equal((await db.query('select count(*)::int n from marriage.journey_outcomes')).rows[0].n, 0);
  } finally { await db.close(); }
});
