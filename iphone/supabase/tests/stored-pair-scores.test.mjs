import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import catalog from '../../src/compatibility/catalog.json' with { type: 'json' };
import personality from '../../src/compatibility/personality-catalog.json' with { type: 'json' };
import { seedCommunicationMember } from './communication-fixture.mjs';
import { createDatabase, addUser, asMember, asService } from './harness.mjs';

const { describeFit, recommendationKind } = await import(new URL('../../src/compatibility/model.ts', import.meta.url));
const { offeredOptions } = await import(new URL('../../src/compatibility/practical-catalog.ts', import.meta.url));

// Deterministic pseudo-random members: the same seed always builds the same pool.
function generator(seed) {
  const next = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  return { pick: items => items[Math.floor(next() * items.length)], chance: p => next() < p, int: (lo, hi) => lo + Math.floor(next() * (hi - lo + 1)) };
}
const cities = ['الرياض', 'جدة', 'الدمام'];
const domains = ['stability', 'reliability', 'warmth', 'social_energy', 'openness'];

function setup(db) {
  const rpc = async (expression, args = []) => (await db.query('select ' + expression + ' as value', args)).rows[0].value;
  const call = (u, expression, args) => asMember(db, u.id, u.sessionId, () => rpc(expression, args));
  const staff = (expression, args) => asService(db, () => rpc(expression, args));
  async function save(u, extra = {}) {
    u.profile = { ...u.profile, ...extra };
    await db.query("delete from marriage.safety_usage where member_id=$1 and purpose='assessment'", [u.id]);
    await db.query("update marriage.members set last_public_profile_edit_at=now()-interval '31 days',last_compatibility_edit_at=null where id=$1", [u.id]);
    return call(u, 'public.marriage_apply($1)', [{ ...u.profile, consentVersion: '2026-11-06-assessment' }]);
  }
  async function add(profile) {
    const id = randomUUID(), u = { id, email: id + '@example.test', sessionId: randomUUID(), profile: {
      signupConsents: { version: '2026-11-07-privacy', adult: true, terms: true, privacy: true, sensitiveProfile: true, sensitivePublication: true, assessment: true, photo: false },
      displayName: 'عضو تجريبي', profession: 'مهندس', bio: 'نبذة', contact: id + '@example.test', familyPreference: 'بعد التعارف الأول',
      assessmentVersion: 'marriage-v4', appearanceVersion: 'appearance-v1', personalityVersion: 'personality-v2', ...profile } };
    await addUser(db, u); await seedCommunicationMember(db, u, profile.gender, 'pending');
    const state = await save(u);
    if ((await db.query('select review_status from marriage.members where id=$1', [id])).rows[0].review_status !== 'approved') await staff("public.marriage_review($1,'approve')", [id]);
    await staff('public.marriage_record_receipt($1,$2,false)', [id, { bundleId: 'com.blindmatch.marriage', productId: 'com.blindmatch.marriage.monthly', appAccountToken: state.user.appAccountToken,
      originalTransactionId: id, transactionId: id, signedDate: Date.now(), expiresDate: Date.now() + 86400000, environment: 'Sandbox' }]);
    return u;
  }
  return { rpc, call, save, add };
}

function randomProfile(random, gender) {
  const { pick, chance, int } = random;
  const age = int(22, 41), min = Math.max(18, age - int(3, 10)), max = min + int(5, 16);
  const surveyAnswers = {};
  for (const d of catalog.dimensions) {
    const options = offeredOptions(d.id, d.options);
    surveyAnswers[d.id] = pick(options).code; surveyAnswers[d.partnerId] = pick(options).code;
  }
  const personalityAnswers = Object.fromEntries(personality.map(q => [q.id, pick([...'ABCDE'])]));
  if (chance(.7)) for (const domain of domains) if (chance(.5)) personalityAnswers['partner_' + domain] = pick(['A', 'C', 'E']);
  const partnerCriteria = {};
  if (chance(.3)) partnerCriteria.maritalStatus = { mode: chance(.3) ? 'require' : 'prefer', values: ['never_married'] };
  if (chance(.3)) partnerCriteria.smoking = { mode: chance(.3) ? 'require' : 'prefer', target: 'never' };
  if (chance(.3)) partnerCriteria.height = { mode: 'prefer', min: 160, max: 185 };
  if (chance(.2)) partnerCriteria.nationality = { mode: 'prefer', values: ['سعودي'] };
  return { gender, age, city: pick(cities), preferredMinAge: min, preferredMaxAge: max, surveyAnswers, personalityAnswers, partnerCriteria,
    hardRequirements: chance(.4) ? [pick(catalog.dimensions.filter(d => d.hardAllowed)).id] : [],
    priorityCategories: chance(.5) ? [...new Set([pick(catalog.categories).id, pick(catalog.categories).id])] : [],
    marriageBasics: { maritalStatus: pick(['never_married', 'never_married', 'divorced', 'widowed']), smoking: pick(['never', 'never', 'sometimes']),
      heightCm: int(150, 190), nationality: pick(['سعودي', 'سعودي', 'مصري']), childrenCount: chance(.2) ? 1 : 0,
      polygynyPreference: gender === 'woman' ? pick(['not_open', 'open_to_discussion', 'open']) : pick(['not_open', 'open_to_discussion']) } };
}

async function pool(db, size, seed) {
  for (const city of cities) await db.query('insert into marriage.cities(label) values($1) on conflict(label) do nothing', [city]);
  const random = generator(seed), helpers = setup(db), members = [];
  for (let i = 0; i < size; i++) members.push(await helpers.add(randomProfile(random, i % 2 ? 'woman' : 'man')));
  return { ...helpers, members };
}
const client = u => ({ ...u.profile, id: u.id });
const fresh = async (db, a, b) => (await db.query('select fit,rank_value from marriage.pair_fit($1,$2)', [a, b])).rows[0];
const stored = async (db, a, b) => (await db.query('select fit,rank_value,distance from marriage.pair_scores where viewer=$1 and candidate=$2', [a, b])).rows[0];
const rows = async db => Number((await db.query('select count(*) from marriage.pair_scores')).rows[0].count);

test('every answer the app offers can be saved', async () => {
  const db = await createDatabase();
  try {
    const { add, save } = setup(db);
    const base = Object.fromEntries(catalog.dimensions.flatMap(d => [[d.id, d.options[0].code], [d.partnerId, d.options[0].code]]));
    const u = await add({ gender: 'man', age: 30, city: 'الرياض', preferredMinAge: 22, preferredMaxAge: 40, surveyAnswers: base, personalityAnswers: {} });
    for (const d of catalog.dimensions) for (const option of offeredOptions(d.id, d.options)) for (const key of [d.id, d.partnerId]) {
      await assert.doesNotReject(save(u, { surveyAnswers: { ...base, [key]: option.code } }), `${key} ${option.code}`);
    }
    for (const code of 'ABCDE') await assert.doesNotReject(save(u, { surveyAnswers: base, personalityAnswers: Object.fromEntries(personality.map(q => [q.id, code])) }), 'personality ' + code);
    await assert.rejects(save(u, { surveyAnswers: { ...base, children_plan: 'Z' } }), /إحدى إجابات التوافق لم تعد متاحة/);
    await assert.rejects(save(u, { surveyAnswers: base, priorityCategories: ['values', 'plans', 'timing'] }), /أولويتين على الأكثر/);
  } finally { await db.close(); }
});

test('phone and server give identical scores and recommendations for random members', async () => {
  const db = await createDatabase();
  try {
    const { rpc, members } = await pool(db, 14, 7);
    let pairs = 0;
    for (const a of members) for (const b of members) {
      if (a.profile.gender === b.profile.gender) continue;
      const server = await fresh(db, a.id, b.id), phone = describeFit(client(a), client(b));
      for (const key of ['percentage', 'band', 'provisional', 'covered', 'partnerPersonalityFit']) assert.deepEqual(server.fit[key] ?? null, phone.fit[key] ?? null, `${key} ${a.id}→${b.id}`);
      assert(Math.abs(server.rank_value - phone.rankValue) < 1e-9, 'rank ' + a.id + '→' + b.id);
      assert.equal((await fresh(db, b.id, a.id)).fit.percentage, server.fit.percentage, 'symmetric');
      const distance = await rpc('marriage.recommendation_distance($1,$2)', [a.id, b.id]);
      assert.equal(distance === 0 ? 'strict' : distance === 1 ? 'close' : null, recommendationKind(client(a), client(b)), 'recommendation ' + a.id + '→' + b.id);
      pairs++;
    }
    assert.equal(pairs, 98);
  } finally { await db.close(); }
});

test('screens read stored scores, compute each pair once, and recompute only what changed', async () => {
  const db = await createDatabase();
  try {
    const { call, save, members } = await pool(db, 10, 11);
    const [viewer] = members, women = members.filter(m => m.profile.gender === 'woman');
    const browse = u => call(u, 'public.marriage_browse($1)', [{ mode: 'all', includeIneligible: true }]);
    await db.query('delete from marriage.safety_usage');
    const first = await browse(viewer);
    assert.equal(await rows(db), women.length, 'one row per member of the other gender');
    for (const w of women) {
      const row = await stored(db, viewer.id, w.id), now = await fresh(db, viewer.id, w.id);
      assert.deepEqual(row.fit, now.fit); assert.equal(row.rank_value, now.rank_value);
    }
    const before = (await db.query('select candidate,computed_at from marriage.pair_scores order by candidate')).rows;
    await db.query('delete from marriage.safety_usage');
    assert.deepEqual(await browse(viewer), first, 'the second visit returns the same page');
    assert.deepEqual((await db.query('select candidate,computed_at from marriage.pair_scores order by candidate')).rows, before, 'nothing was recomputed');
    // A woman edits her answers: only her row is forgotten and recomputed.
    const changed = women[0];
    await save(changed, { surveyAnswers: { ...changed.profile.surveyAnswers, children_plan: changed.profile.surveyAnswers.children_plan === 'A' ? 'B' : 'A' } });
    assert.equal(await stored(db, viewer.id, changed.id), undefined, 'the edited member was forgotten');
    assert.equal(await rows(db), women.length - 1);
    await db.query('delete from marriage.safety_usage');
    await browse(viewer);
    assert.deepEqual((await stored(db, viewer.id, changed.id)).fit, (await fresh(db, viewer.id, changed.id)).fit, 'recomputed from the new answers');
    const after = (await db.query('select candidate,computed_at from marriage.pair_scores where candidate<>$1 order by candidate', [changed.id])).rows;
    assert.deepEqual(after, before.filter(r => r.candidate !== changed.id), 'the others were reused');
    // Profile fields that never affect scores keep the stored rows.
    await db.query("update marriage.profiles set bio='نبذة جديدة' where member_id=$1", [women[1].id]);
    assert.notEqual(await stored(db, viewer.id, women[1].id), undefined);
    await db.query('update marriage.profiles set age=age+1 where member_id=$1', [women[1].id]);
    assert.equal(await stored(db, viewer.id, women[1].id), undefined, 'age is a scoring input');
    // Cards and account state read the same stored result.
    await db.query('delete from marriage.safety_usage');
    await browse(viewer);
    const card = (await db.query('select * from marriage.pair_score($1,$2)', [viewer.id, women[3].id])).rows[0];
    assert.deepEqual(card.fit, (await stored(db, viewer.id, women[3].id)).fit, 'cards read the stored row');
    // A scoring function change clears every stored row on the next visit.
    const definition = (await db.query("select pg_get_functiondef('marriage.current_topic_weights()'::regprocedure) d")).rows[0].d;
    await db.query(definition.replace("('parenting_approach',7)", "('parenting_approach',7) -- revised"));
    assert.equal((await db.query('select marriage.pair_scores_current() v')).rows[0].v, false);
    assert.equal((await db.query('select count(*)::int n from marriage.pair_score($1,$2)', [viewer.id, women[2].id])).rows[0].n, 1, 'computed on the spot while stale');
    await db.query('delete from marriage.safety_usage');
    await browse(viewer);
    assert.equal((await db.query('select marriage.pair_scores_current() v')).rows[0].v, true);
    assert.equal(await rows(db), women.length);
  } finally { await db.close(); }
});

test('an unknown preferred detail no longer hides a current-assessment percentage', async () => {
  const db = await createDatabase();
  try {
    const { members } = await pool(db, 2, 3);
    const [man, woman] = members;
    await db.query("delete from marriage.partner_criteria where member_id=$1", [man.id]);
    await db.query(`insert into marriage.partner_criteria(member_id,criterion,rule) values($1,'height','{"mode":"prefer","min":150,"max":200}')`, [man.id]);
    await db.query('update marriage.member_basics set height_cm=null where member_id=$1', [woman.id]);
    const server = (await fresh(db, man.id, woman.id)).fit;
    assert.notEqual(server.percentage, null);
    assert.equal(server.provisional, false);
    const phone = describeFit({ ...client(man), partnerCriteria: { height: { mode: 'prefer', min: 150, max: 200 } } },
      { ...client(woman), marriageBasics: { ...woman.profile.marriageBasics, heightCm: undefined } }).fit;
    assert.equal(phone.percentage, server.percentage);
    assert.deepEqual(server.criteria, phone.criteria);
  } finally { await db.close(); }
});

test('registration requires every detail a partner preference compares', async () => {
  const db = await createDatabase();
  try {
    const answers = Object.fromEntries(catalog.dimensions.flatMap(d => [[d.id, d.options[0].code], [d.partnerId, d.options[0].code]]));
    const complete = gender => ({ gender, education: 'بكالوريوس', marriageIntent: 'جاد', lookingFor: 'شريك', lifeTogether: 'حياة', valuesStatement: 'قيم',
      signupConsents: { assessment: true, sensitiveProfile: true },
      marriageBasics: { heightCm: 170, weightKg: 70, preferredLanguage: 'العربية', languageOpenness: 'flexible', nationality: 'سعودي', maritalStatus: 'never_married',
        polygynyPreference: 'not_open', childrenCount: 0, smoking: 'never', marriageTimeline: 'when_ready', meetingPreference: 'discuss_together', spokenLanguages: ['العربية'], hobbies: ['القراءة'], hobbies: ['القراءة'],
        tribalBackground: 'non_tribal', skinTone: 'tone_4', ...(gender === 'woman' ? { dressStyle: 'hijab', dressFlexibility: 'keep' } : {}) },
      partnerCriteria: Object.fromEntries(['sharedLanguage', 'height', 'weight', 'nationality', 'education', 'profession', 'maritalStatus', 'children', 'smoking', 'tribalBackground', 'skinTone',
        ...(gender === 'man' ? ['dressStyle', 'dressFlexibility'] : [])].map(k => [k, { mode: 'any' }])),
      assessmentVersion: 'marriage-v4', personalityVersion: 'personality-v2', surveyAnswers: answers, personalityAnswers: Object.fromEntries(personality.map(q => [q.id, 'C'])) });
    const ok = async profile => (await db.query('select marriage.required_onboarding_answers($1) v', [profile])).rows[0].v;
    const without = (profile, path) => { const copy = structuredClone(profile); let node = copy; for (const k of path.slice(0, -1)) node = node[k]; delete node[path.at(-1)]; return copy; };
    for (const gender of ['man', 'woman']) assert.equal(await ok(complete(gender)), true, gender + ' complete');
    assert.equal(await ok(without(complete('man'), ['marriageBasics', 'tribalBackground'])), false, 'tribe');
    assert.equal(await ok({ ...complete('man'), marriageBasics: { ...complete('man').marriageBasics, tribalBackground: 'prefer_not_to_say' } }), false, 'tribe must be answered');
        assert.equal(await ok(without(complete('man'), ['partnerCriteria', 'tribalBackground'])), false, 'tribe preference');
    assert.equal(await ok(without(complete('man'), ['partnerCriteria', 'dressStyle'])), false, 'dress preference');
    assert.equal(await ok(without(complete('woman'), ['marriageBasics', 'dressStyle'])), false, 'dress');
    assert.equal(await ok({ ...complete('woman'), marriageBasics: { ...complete('woman').marriageBasics, dressFlexibility: 'prefer_not_to_say' } }), false, 'dress flexibility');
    // Without the sensitive-details consent, tribe and skin tone are neither stored nor required.
    const private_ = { ...without(without(without(without(complete('man'), ['marriageBasics', 'tribalBackground']), ['marriageBasics', 'skinTone']), ['partnerCriteria', 'tribalBackground']), ['partnerCriteria', 'skinTone']), signupConsents: { assessment: true, sensitiveProfile: false } };
    assert.equal(await ok(private_), true);
  } finally { await db.close(); }
});
