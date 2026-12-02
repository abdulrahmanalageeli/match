import test from 'node:test';
import assert from 'node:assert/strict';
import {planChips, planIsEmpty, relaxations, lunaStarters, readRecent, rememberSearch, forgetSearches} from '../src/community/lunaPlan.ts';

const options = {mode:'recommended', minFit:70, offset:24,
  lunaFields:{minAge:25, maxAge:32, city:'جدة', smoking:'never'},
  luna:[{field:'interest',kind:'must',label:'التصوير',terms:['التصوير']}, {field:'profileText',kind:'prefer',label:'ذكر الفلك',terms:['الفلك']},
    {field:'nationality',kind:'exclude',label:'استبعاد الجنسية سعودي',terms:['سعودي']}]};

test('every part of Luna\'s plan can be removed or loosened without touching the member\'s own filters', () => {
  const chips = planChips(options);
  assert.deepEqual(chips.map(chip => [chip.label, chip.kind]), [['العمر من ٢٥ إلى ٣٢','must'],['من جدة','must'],['لا يدخن','must'],
    ['التصوير','must'],['ذكر الفلك','prefer'],['استبعاد الجنسية سعودي','exclude']]);
  const city = chips[1];
  assert.deepEqual(city.without.lunaFields, {minAge:25, maxAge:32, smoking:'never'});
  assert.deepEqual(city.softened.luna.at(-1), {field:'city', kind:'prefer', label:'من جدة', terms:['جدة']});
  assert.equal(city.softened.lunaFields.city, undefined);
  assert.deepEqual(chips[0].softened.luna.at(-1).terms, ['25..32']);
  assert.equal(chips[3].softened.luna[0].kind, 'prefer');
  assert.equal(chips[4].softened, undefined, 'a preference is already loose');
  assert.equal(chips[5].softened, undefined, 'an exclusion can only be removed');
  assert.equal(chips[5].without.luna.length, 2);
  for (const chip of chips) for (const next of [chip.without, chip.softened].filter(Boolean)) {
    assert.deepEqual([next.mode, next.minFit, next.offset], ['recommended', 70, 0], 'filters stay; paging restarts');
  }
  assert.equal(planChips({...options, lunaFields:{maxAge:29}, luna:[]})[0].label, 'العمر حتى ٢٩');
  assert.equal(planIsEmpty({lunaFields:{city:null}, luna:[]}), true);
  assert.equal(planIsEmpty(options), false);
});

test('an empty search offers each strict condition loosened, then everything as preferences', () => {
  const ways = relaxations(options);
  assert.deepEqual(ways.map(way => [way.key, way.action]), [['age','soften'],['city','soften'],['smoking','soften'],['luna-0','soften'],['all','soften']]);
  const all = ways.at(-1).options;
  assert.deepEqual(all.lunaFields, {});
  assert.ok(all.luna.every(item => item.kind === 'prefer'), 'nothing hides anyone');
  assert.equal(all.luna.some(item => item.field === 'nationality'), false, 'an exclusion is dropped, not turned into a preference');
  assert.deepEqual(relaxations({lunaFields:{}, luna:[{field:'interest',kind:'prefer',label:'القراءة',terms:['القراءة']}]}), []);
  assert.deepEqual(relaxations({lunaFields:{city:'جدة'}, luna:[]}).map(way => way.key), ['city']);
});

test('opening ideas are written from the member\'s own profile and the partner\'s grammatical gender', () => {
  const man = lunaStarters({scope:'u', gender:'man', city:'الرياض', interests:['القراءة','السفر']});
  assert.deepEqual(man, ['يشاركني اهتماماتي وتوافقنا عالي','من مدينتي وتحب القراءة','هادية وتحب الجلسات الصغيرة','تحب السفر وموثّقة الهوية']);
  const woman = lunaStarters({scope:'u', gender:'woman', city:'جدة', interests:['الطبخ']});
  assert.deepEqual(woman.slice(0,3), ['يشاركني اهتماماتي وتوافقنا عالي','من مدينتي ويحب الطبخ','هادي ويحب الجلسات الصغيرة']);
  assert.equal(lunaStarters(undefined).length, 3, 'no profile: neutral ideas only');
  assert.ok(lunaStarters(undefined).every(idea => !/مدينتي|اهتماماتي/u.test(idea)));
  assert.ok(lunaStarters({scope:'u', gender:'man', city:'الرياض', interests:['القراءة']}, true).every(idea => !/مدينتي|اهتماماتي|تحب/u.test(idea)), 'a relative searching for someone else gets no "my" ideas');
});

test('recent searches keep Luna\'s plan on the device, newest first, and can be cleared', () => {
  const store = new Map();
  globalThis.localStorage = {getItem:key => store.get(key) ?? null, setItem:(key, value) => store.set(key, value), removeItem:key => store.delete(key)};
  rememberSearch('u1', 'من جدة وتحب التصوير', options);
  rememberSearch('u1', 'بدون شروط', {lunaFields:{}, luna:[]});
  for (let n = 0; n < 7; n++) rememberSearch('u1', 'بحث ' + n, options);
  rememberSearch('u1', 'بحث 3', options);
  const recent = readRecent('u1');
  assert.deepEqual(recent.map(item => item.query), ['بحث 3','بحث 6','بحث 5','بحث 4']);
  assert.deepEqual(Object.keys(recent[0]).sort(), ['at','luna','lunaFields','query'], 'only the plan is kept: no filters, no people');
  assert.deepEqual(readRecent('u2'), [], 'another account on the same device sees nothing');
  rememberSearch('u1', 'بحث 3، بدون «من جدة»', options, 'بحث 3');
  assert.deepEqual(readRecent('u1').map(item => item.query).slice(0,2), ['بحث 3، بدون «من جدة»','بحث 6'], 'an edited search replaces the one it came from');
  assert.deepEqual(readRecent(undefined), []);
  store.set('wudayn:luna-recent:u3', '{"broken"');
  assert.deepEqual(readRecent('u3'), []);
  forgetSearches('u1');
  assert.deepEqual(readRecent('u1'), []);
  delete globalThis.localStorage;
});
