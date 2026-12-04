import test from 'node:test';
import assert from 'node:assert/strict';

const store = new Map();
globalThis.localStorage = { getItem: key => store.get(key) ?? null, setItem: (key, value) => { store.set(key, value); }, removeItem: key => { store.delete(key); } };
const { noteCard, noteIdentityEdit, notePaste, registrationSignals, clearRegistrationSignals } = await import('./registrationSignals.ts');

test('registration counters hold counts and timings only, and are sent as bounded numbers', () => {
  assert.deepEqual(registrationSignals('a'), {});
  noteIdentityEdit('a', 'age'); noteIdentityEdit('a', 'age'); noteIdentityEdit('a', 'status');
  for (const ms of [400, 650, 3200, 5100, 900]) noteCard('a', 'cards', ms);
  noteCard('a', 'criteria', 700); noteCard('a', 'criteria', 4000); noteCard('a', 'criteria', Number.NaN);
  notePaste('a', 12); notePaste('a', 420); notePaste('a', 150);
  assert.deepEqual(registrationSignals('a'), { ageEdits: 2, statusEdits: 1, criteriaCards: 2, criteriaFast: 1, cards: 5, cardsFast: 3, cardsMedianMs: 900, pastes: 2, largestPaste: 420 });
  assert.equal(JSON.stringify([...store.values()]).includes('نص'), false, 'no text is ever stored');
  assert.deepEqual(registrationSignals('b'), {}, 'another member on the device starts empty');
  noteCard(undefined, 'cards', 500);
  assert.deepEqual(registrationSignals(undefined), {}, 'demo and tester sessions record nothing');
  store.set('wudayn:registration-signals:c', '{"cards":"x","ageEdits":-4}');
  assert.deepEqual(registrationSignals('c'), {}, 'a damaged record is ignored');
  clearRegistrationSignals('a');
  assert.deepEqual(registrationSignals('a'), {});
});
