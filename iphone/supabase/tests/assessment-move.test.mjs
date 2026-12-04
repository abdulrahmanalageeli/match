import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import catalog from '../../src/compatibility/catalog.json' with { type: 'json' };
import catalogV3 from '../../src/compatibility/catalog-v3.json' with { type: 'json' };
import { seedCommunicationMember } from './communication-fixture.mjs';
import { createDatabase, addUser, asMember } from './harness.mjs';

const answers = source => Object.fromEntries(source.dimensions.flatMap(d => [[d.id, d.options[0].code], ...(d.partnerId ? [[d.partnerId, d.options[0].code]] : [])]));

test('a member on an older questionnaire moves to the current one inside the 30-day window, and only once', async () => {
  const db = await createDatabase();
  try {
    const id = randomUUID(), u = { id, email: id + '@example.test', sessionId: randomUUID() };
    await addUser(db, u); await seedCommunicationMember(db, u, 'man', 'approved');
    const rpc = async (expression, args = []) => (await db.query('select ' + expression + ' as value', args)).rows[0].value;
    const save = profile => asMember(db, id, u.sessionId, () => rpc('public.marriage_apply($1)', [{ ...profile, consentVersion: '2026-11-06-assessment' }]));
    const base = { signupConsents: { version: '2026-11-07-privacy', adult: true, terms: true, privacy: true, sensitiveProfile: true, sensitivePublication: true, assessment: true, photo: false },
      displayName: 'عضو', gender: 'man', age: 30, city: 'الرياض', profession: 'مهندس', bio: 'نبذة', contact: u.email, preferredMinAge: 22, preferredMaxAge: 40,
      familyPreference: 'بعد التعارف الأول', appearanceVersion: 'appearance-v1' };
    // An existing member whose saved answers belong to marriage-v3, edited recently.
    await db.query('update marriage.members set legacy_assessment_application=true where id=$1', [id]);
    await save({ ...base, assessmentVersion: 'marriage-v3', surveyAnswers: answers(catalogV3), personalityVersion: 'personality-v1', personalityAnswers: {} });
    await db.query('update marriage.members set legacy_assessment_application=false, last_compatibility_edit_at=now(), last_public_profile_edit_at=now()-interval \'31 days\' where id=$1', [id]);
    await db.query('delete from marriage.safety_usage where member_id=$1', [id]);
    const moved = await save({ ...base, assessmentVersion: 'marriage-v4', surveyAnswers: answers(catalog), personalityVersion: 'personality-v2', personalityAnswers: {} });
    assert.equal(moved.profile.assessmentVersion, 'marriage-v4');
    // Once current, the next compatibility change waits for the window again.
    await db.query('delete from marriage.safety_usage where member_id=$1', [id]);
    const changed = answers(catalog); changed.children_plan = catalog.dimensions.find(d => d.id === 'children_plan').options[1].code;
    await assert.rejects(save({ ...base, assessmentVersion: 'marriage-v4', surveyAnswers: changed, personalityVersion: 'personality-v2', personalityAnswers: {} }), /مرة كل ٣٠ يومًا/);
  } finally { await db.close(); }
});
