import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {addUser, asMember, createDatabase} from './harness.mjs';
import {seedCommunicationMember} from './communication-fixture.mjs';

test('a writing preference is the member\'s own switch and is visible only inside accepted introductions', async () => {
  const db = await createDatabase();
  try {
    const query = async (sql, args = []) => (await db.query('select ' + sql + ' as v', args)).rows[0].v;
    const call = (member, sql, args) => asMember(db, member.id, member.sessionId, () => query(sql, args));
    async function add(gender) {
      const member = {id: randomUUID(), sessionId: randomUUID(), email: randomUUID() + '@example.test'};
      await addUser(db, member);
      await seedCommunicationMember(db, member, gender);
      await db.query("update marriage.members set manual_access_until=now()+interval '1 day' where id=$1", [member.id]);
      return member;
    }
    const man = await add('man'), woman = await add('woman'), pending = await add('woman'), outsider = await add('woman');
    assert.equal(await call(woman, 'public.marriage_text_first()'), false, 'off by default');
    const accepted = await call(man, 'public.marriage_request($1)', [woman.id]);
    await call(woman, "public.marriage_act($1,'accept')", [accepted]);
    await call(man, 'public.marriage_request($1)', [pending.id]);
    assert.equal(await call(woman, 'public.marriage_text_first(true)'), true);
    assert.equal(await call(woman, 'public.marriage_text_first(true)'), true, 'turning it on twice is harmless');
    assert.equal(await call(pending, 'public.marriage_text_first(true)'), true);
    assert.deepEqual(await call(man, 'public.marriage_text_first_peers()'), [accepted], 'only the accepted introduction shows it; a pending request does not');
    assert.deepEqual(await call(woman, 'public.marriage_text_first_peers()'), [], 'her own preference is not reported as the other person\'s');
    assert.deepEqual(await call(outsider, 'public.marriage_text_first_peers()'), []);
    assert.equal(await call(man, 'public.marriage_text_first()'), false, 'reading never changes anything');
    await assert.rejects(db.query('set local role authenticated; select * from marriage.text_first'), 'members cannot read the table directly');
    assert.equal(await call(woman, 'public.marriage_text_first(false)'), false);
    assert.deepEqual(await call(man, 'public.marriage_text_first_peers()'), []);
    await call(woman, 'public.marriage_text_first(true)');
    await call(woman, "public.marriage_close_introduction($1,'general',false,null)", [accepted]);
    assert.deepEqual(await call(man, 'public.marriage_text_first_peers()'), [], 'an ended introduction no longer shows it');
  } finally { await db.close(); }
});
