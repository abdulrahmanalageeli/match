import assert from 'node:assert/strict';
import test, { after, before } from 'node:test';
import { createServer } from 'vite';

let loader, assessmentReviewPairs, createAssessmentReviewStore, dimensionsForVersion, hasPartnerQuestion, draftTTL;
before(async () => {
  loader = await createServer({configFile:false, appType:'custom', logLevel:'error',
    optimizeDeps:{noDiscovery:true},
    server:{middlewareMode:true,hmr:false,ws:false}});
  ({assessmentReviewPairs, createAssessmentReviewStore} = await loader.ssrLoadModule('/src/interview/assessmentReview.ts'));
  ({dimensionsForVersion, hasPartnerQuestion} = await loader.ssrLoadModule('/src/compatibility/practical-catalog.ts'));
  ({draftTTL} = await loader.ssrLoadModule('/src/onboarding/vault.ts'));
});
after(() => loader?.close());

const owner = '11111111-1111-4111-8111-111111111111';
const other = '22222222-2222-4222-8222-222222222222';
function catalog(version) {
  return dimensionsForVersion(version).flatMap(topic =>
    (hasPartnerQuestion(topic.id,version) ? ['self','partner'] : ['self']).map(side => ({
      id:`preference:${topic.id}:${side}`, label:topic.title,
      options:topic.options.map(option=>({code:option.code,label:option[side]})),
    })));
}
function choices(values) {
  return Object.fromEntries(Object.entries(values).flatMap(([topic, [own, partner]]) => [
    [`preference:${topic}:self`, [own]], [`preference:${topic}:partner`, [partner]],
  ]));
}
const childId = 'preference:children_plan:partner';

test('only incompatible explicit shared plans qualify in the current and archived catalogs', () => {
  const values = choices({
    children_plan:['A','B'], wife_work:['B','A'], family_authority:['A','B'],
    financial_provision:['C','A'], domestic_labor:['A','C'], housing_arrangement:['B','C'],
    marriage_timeline:['E','C'], residence_plan:['A','B'], conflict_response:['A','D'],
    parenting_approach:['A','B'], faith_routine:['A','C'], social_rhythm:['A','C'],
  });
  const checks = ['children_plan','wife_work','family_authority','financial_provision','domestic_labor','housing_arrangement','marriage_timeline'];
  const actual = version => assessmentReviewPairs(catalog(version), values, new Set()).filter(pair=>pair.differs).map(pair=>pair.topic);
  assert.deepEqual(actual('marriage-v4'), checks);
  assert.deepEqual(actual('marriage-v3'), checks);
  assert.deepEqual(actual('marriage-v2'), ['children_plan','wife_work','marriage_timeline']);
  assert.deepEqual(actual('marriage-v1'), ['children_plan']);
  assert.deepEqual(assessmentReviewPairs(catalog('marriage-v4'), values, new Set([childId])).filter(pair=>pair.differs).map(pair=>pair.topic), checks.slice(1));
  assert.deepEqual(values[childId], ['B'], 'review does not mutate either answer');
});

test('unanswered, undecided, overlapping timing and negotiated alternatives produce no warning', () => {
  const values = choices({
    children_plan:['A','C'], wife_work:['C','A'], family_authority:['A','C'],
    financial_provision:['B','C'], domestic_labor:['A','B'], housing_arrangement:['B','D'],
    marriage_timeline:['E','B'],
  });
  assert.equal(assessmentReviewPairs(catalog('marriage-v4'), values, new Set()).some(pair=>pair.differs), false);
  delete values[childId];
  assert.equal(assessmentReviewPairs(catalog('marriage-v4'), values, new Set()).some(pair=>pair.topic==='children_plan'), false);
});

test('acknowledgments survive reload, are account and catalog scoped, and invalidate only on a changed pair', async () => {
  const records = new Map();
  const device = {
    read: async key => records.get(key) ?? null,
    write: async (key, value) => { records.set(key, value); },
    remove: async key => { records.delete(key); },
  };
  let clock = 1000;
  const store = createAssessmentReviewStore(() => device, () => clock);
  const reload = createAssessmentReviewStore(() => device, () => clock);
  const version = 'marriage-v4';
  const [children, work] = assessmentReviewPairs(catalog(version), choices({children_plan:['A','B'],wife_work:['A','B']}), new Set());
  await Promise.all([store.keep(owner, version, children), store.keep(owner, version, work)]);
  assert.equal((await reload.read(owner, version)).children_plan.signature, 'A:B');
  assert.deepEqual(await reload.read(owner, 'marriage-v3'), {});
  assert.deepEqual(await reload.read(other, version), {});
  assert.equal(await reload.read('demo', version), null);
  await reload.discardChanged(owner, version, {children_plan:'A:B',wife_work:'A:B',social_rhythm:'C:B'});
  assert.ok((await reload.read(owner, version)).children_plan);
  await reload.discardChanged(owner, version, {children_plan:'A:C',wife_work:'A:B'});
  assert.equal((await reload.read(owner, version)).children_plan, undefined);
  assert.ok((await reload.read(owner, version)).wife_work);
  await reload.keep(owner,version,children);
  clock += draftTTL;
  assert.deepEqual(await reload.read(owner,version), {});
});

test('a pending acknowledgment cannot outlive the ordered account cleanup', async () => {
  const records = new Map();
  let release;
  const pause = new Promise(resolve => { release = resolve; });
  const device = {
    read: async key => records.get(key) ?? null,
    write: async (key, value) => { await pause; records.set(key, value); },
    remove: async key => { records.delete(key); },
  };
  const store = createAssessmentReviewStore(() => device);
  const [pair] = assessmentReviewPairs(catalog('marriage-v4'), choices({children_plan:['A','B']}), new Set());
  const saving = store.keep(owner,'marriage-v4',pair);
  const clearing = store.clear(owner);
  release();
  await Promise.all([saving, clearing]);
  assert.deepEqual(await store.read(owner,'marriage-v4'), {});
  assert.equal(records.size,0);
});
