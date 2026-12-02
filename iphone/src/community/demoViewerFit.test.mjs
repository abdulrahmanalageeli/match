import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';

// Every member answers the whole current questionnaire, so every eligible profile has a
// percentage. The demo member and the demo people must hold to the same rule.
const storage = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), clear: () => m.clear(), key: i => [...m.keys()][i] ?? null, get length() { return m.size; } }; };
let loader, data, model;
before(async () => {
  globalThis.sessionStorage ??= storage(); globalThis.localStorage ??= storage();
  loader = await createServer({ configFile: false, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true }, server: { middlewareMode: true, hmr: false, ws: false } });
  data = await loader.ssrLoadModule('/src/community/data.ts');
  model = await loader.ssrLoadModule('/src/compatibility/model.ts');
});
after(() => loader?.close());

test('the demo member has a percentage with every demo man she can see', async () => {
  const { demoProfile } = data;
  assert.equal(demoProfile.assessmentVersion, model.assessmentVersion);
  const people = await data.demoCommunity(() => demoProfile).discover({ mode: 'all' });
  // Cards carry no gender; the demo directory only lists the other gender.
  const men = people;
  assert.equal(men.length, data.demoPeople.filter(person => person.gender === 'man').length);
  const missing = men.filter(person => model.preferencePercentage(person.fit) === null).map(person => person.alias);
  assert.deepEqual(missing, []);
});

test('every pair of demo people has a percentage on the current questionnaire', () => {
  const current = data.demoPeople.map(person => ({ ...person, ...person.currentAssessment }));
  const missing = [];
  for (const a of current) for (const b of current) {
    if (a.gender !== b.gender && model.preferencePercentage(model.describeFit({ ...a, id: 'viewer' }, b).fit) === null) missing.push(a.alias + '→' + b.alias);
  }
  assert.deepEqual(missing, []);
});
