import test from 'node:test';
import assert from 'node:assert/strict';
import { lunaLine, traitMirrors } from '../src/interview/lunaVoice.ts';
import catalog from '../src/compatibility/personality-catalog.json' with { type: 'json' };

const trait = id => `personality:${id}:self`;
const rate = (domain, code, reversed) => Object.fromEntries(catalog.filter(item => item.domain === domain)
  .map(item => [trait(item.id), [item.reverse ? reversed : code]]));

test('a trait is said back only for a complete domain with a clear lean, in the member\'s own gender', () => {
  assert.deepEqual(traitMirrors({}, 'man'), []);
  // Two of three statements answered: nothing is said yet.
  const partial = rate('stability', 'E', 'A');
  delete partial[trait('stress_recovery')];
  assert.deepEqual(traitMirrors(partial, 'man'), []);
  // The middle of the scale stays unsaid.
  assert.deepEqual(traitMirrors(rate('stability', 'C', 'C'), 'man'), []);
  const [calm] = traitMirrors(rate('stability', 'E', 'A'), 'man');
  assert.equal(calm.domain, 'stability');
  assert.match(calm.text, /^تهدأ قبل ما تتصرف/);
  assert.match(traitMirrors(rate('stability', 'E', 'A'), 'woman')[0].text, /^تهدين قبل ما تتصرفين/);
  // The other end of the scale is described, never judged.
  assert.match(traitMirrors(rate('social_energy', 'A', 'E'), 'woman')[0].text, /^ترتاحين في الهدوء/);
  // A reverse-keyed statement counts toward the same end as its domain.
  assert.deepEqual(traitMirrors(rate('reliability', 'E', 'E'), 'man'), [], 'agreeing with the reversed statement pulls the mean to the middle');
});

test('a pending proposal or an excluded answer is never said back', () => {
  const choices = rate('openness', 'E', 'A');
  assert.equal(traitMirrors(choices, 'man').length, 1);
  assert.deepEqual(traitMirrors(choices, 'man', new Set([trait('try_new_ideas')])), []);
  assert.deepEqual(traitMirrors({ ...choices, [trait('explore_views')]: ['D', 'E'] }, 'man'), []);
});

const fields = [
  { id: 'preference:children_plan:self' }, { id: 'preference:housing_arrangement:self' },
  { id: 'preference:wife_work:self' },
  ...catalog.filter(item => item.domain === 'reliability').map(item => ({ id: trait(item.id) })),
  { id: 'preference:financial_provision:self' }, { id: 'preference:faith_routine:self' },
];
const themes = { 'preference:children_plan:self': 0, 'preference:housing_arrangement:self': 0, 'preference:wife_work:self': 1, 'preference:financial_provision:self': 1, 'preference:faith_routine:self': 2 };
const phrases = { 'preference:children_plan:self': 'أرغب في الإنجاب', 'preference:housing_arrangement:self': 'وفي السكن: بيت مستقل من البداية' };
const line = (activeId, choices, extra = {}) => lunaLine({
  name: 'سارة', gender: 'woman', fields, activeId, choices,
  themeOf: id => themes[id] ?? (id.startsWith('personality:') ? 1 : undefined),
  themeTitles: ['أساسيات الزواج', 'الحياة اليومية والعائلة', 'القيم وأسلوب الحياة'],
  phraseOf: id => phrases[id], remaining: 99, ...extra,
});

test('Luna greets by name, and says how much she took from the story', () => {
  const first = line(fields[0].id, {});
  assert.equal(first.kind, 'greeting');
  assert.match(first.text, /^حيّاك يا سارة\. نمشيها سوا/);
  assert.match(first.text, /وأنتِ اللي تعتمدين/);
  assert.match(line(fields[0].id, {}, { carried: 3 }).text, /اختصرت لك ٣ أسئلة من كلامك/);
  assert.match(line(fields[0].id, {}, { carried: 2 }).text, /اختصرت لك سؤالين من كلامك/);
  assert.match(lunaLine({ fields, activeId: fields[0].id, choices: {}, themeOf: () => 0, themeTitles: [], phraseOf: () => undefined, remaining: 9 }).text, /^حيّاك\. /);
  // A proposal awaiting review does not count as something the member said.
  const proposed = { [fields[0].id]: ['A'] };
  assert.equal(line(fields[1].id, proposed, { excluded: new Set([fields[0].id]) }).kind, 'greeting');
});

test('when a theme closes, Luna repeats the member\'s own sentences and names what comes next', () => {
  const choices = { [fields[0].id]: ['A'], [fields[1].id]: ['A'] };
  assert.equal(line(fields[1].id, { [fields[0].id]: ['A'] }), undefined, 'inside a theme the question stands alone');
  const turn = line(fields[2].id, choices);
  assert.equal(turn.kind, 'theme');
  assert.equal(turn.text, '«أرغب في الإنجاب»، و«وفي السكن: بيت مستقل من البداية». سجّلتها بكلامك. الحين: الحياة اليومية والعائلة.');
});

test('the first statement about the member is introduced, and a finished domain is mirrored once', () => {
  const practical = { [fields[0].id]: ['A'], [fields[1].id]: ['A'], [fields[2].id]: ['A'] };
  const intro = line(fields[3].id, practical);
  assert.equal(intro.kind, 'self');
  assert.match(intro.text, /^هذي عنك أنتِ\. ما فيه صح وغلط، جاوبي بأول إحساس\.$/);
  const done = { ...practical, ...rate('reliability', 'E', 'A') };
  // Midway through the domain nothing is mirrored.
  assert.equal(line(fields[4].id, { ...practical, [fields[3].id]: ['E'] }), undefined);
  const mirror = line(fields[6].id, done);
  assert.equal(mirror.kind, 'mirror');
  assert.equal(mirror.domain, 'reliability', 'the mirror names its domain so the member can correct it');
  assert.equal(mirror.text, 'من إجاباتك يا سارة: إذا التزمتِ نفّذتِ، وتحبين ترتّبين أمورك قبل وقتها.');
  // It belongs to the question that follows the domain, not to every later one.
  assert.equal(line(fields[7].id, { ...done, [fields[6].id]: ['A'] }), undefined, 'a theme with no sentence that reads alone closes quietly');
  assert.equal(line(fields[7].id, { ...done, [fields[6].id]: ['A'] }, { phraseOf: id => id === fields[2].id ? 'أفضّل أن تعمل الزوجة' : undefined }).text,
    '«أفضّل أن تعمل الزوجة». سجّلتها بكلامك. الحين: القيم وأسلوب الحياة.');
  // A balanced domain is not mirrored.
  assert.equal(line(fields[6].id, { ...practical, ...rate('reliability', 'C', 'C') }), undefined);
});

test('near the end Luna keeps pace', () => {
  const some = { [fields[0].id]: ['A'] };
  assert.equal(line(fields[1].id, some, { remaining: 1 }).text, 'آخر سؤال يا سارة، وتكتمل لوحتك.');
  assert.equal(line(fields[1].id, some, { remaining: 3 }).text, 'باقي ثلاثة وتكتمل لوحتك.');
  assert.equal(line(fields[1].id, some, { remaining: Math.floor(fields.length / 2) }).kind, 'pace');
  assert.equal(line('unknown', some), undefined);
});
