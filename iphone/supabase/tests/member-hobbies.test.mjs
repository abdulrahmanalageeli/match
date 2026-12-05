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


test('hobbies: one to eight short entries in the member\'s words, required, saved with the profile and capturable by Luna', async () => {
  const db = await createDatabase();
  try {
    const valid = async v => (await db.query('select marriage.hobbies_valid($1) v', [JSON.stringify(v)])).rows[0].v;
    assert.equal(await valid(['الشطرنج', 'الأفلام']), true);
    assert.equal(await valid(['ركوب الخيل في البر']), true);
    for (const bad of [[], ['ا'], ['  الشطرنج'], ['x'.repeat(31)], ['الشطرنج', 'الشطرنج'], ['Chess', 'chess'], ['www.site.com'], ['واتس 0551234567'], ['@me'], [1],
      Array.from({ length: 9 }, (_, i) => 'هواية ' + 'أبجدهوزحطي'[i])]) assert.equal(await valid(bad), false, JSON.stringify(bad));
    // Stored with the other public life details, and refused when malformed.
    assert.equal((await db.query("select marriage.public_plans_valid('{\"hobbies\":[\"الشطرنج\"],\"housingPlan\":\"independent\"}') v")).rows[0].v, true);
    assert.equal((await db.query("select marriage.public_plans_valid('{\"hobbies\":\"الشطرنج\"}') v")).rows[0].v, false);
    // Required at registration.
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
    assert.equal(await ok(complete('man')), true);
    const none = complete('man'); delete none.marriageBasics.hobbies;
    assert.equal(await ok(none), false, 'hobbies are required');
    // Luna may capture them from what the member said.
    const capture = values => db.query('select marriage.interview_profile_values_valid($1) v', [{ fieldId: 'marriageBasics.hobbies', values, mode: null, exclude: false }]).then(r => r.rows[0].v);
    assert.equal(await capture(['الشطرنج', 'الأفلام']), true);
    assert.equal(await capture([]), false);
    assert.equal(await capture(['https://x.test']), false);
  } finally { await db.close(); }
});
