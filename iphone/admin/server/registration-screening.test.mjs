import test from 'node:test';
import assert from 'node:assert/strict';
import { groundRubric, screenRegistrations, policy } from './registration-screening.ts';

const turns = [{ question: 'عرّفيني عنك', answer: 'أنا معلمة، أبغى أتزوج خلال سنة وأهلي يدرون. أبغى بيت مستقل.' }, { question: 'خطوتك؟', answer: 'عادي' }];
const config = { endpoint: 'https://model.example/v1/chat/completions', model: 'approved-model', key: 'k', project: 'https://db.example', serviceKey: 'service' };
const reply = body => ({ ok: true, json: async () => ({ model: 'approved-model', choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(body) } }] }) });

test('only the applicant\'s exact words count as evidence', () => {
  const rubric = groundRubric({ intent: { rating: 'strong', quotes: ['أبغى أتزوج خلال سنة وأهلي يدرون', 'جادة جدًا في الزواج'] },
    concreteness: { rating: 'strong', quotes: ['عندها خطة واضحة'] }, consistency: { rating: 'strong', quotes: [] }, effort: { rating: 'weak', quotes: ['عادي'] },
    redFlags: [{ kind: 'money', quote: 'حوّلي لي مبلغ' }, { kind: 'other', quote: 'عادي' }, { kind: 'invented', quote: 'عادي' }] }, turns);
  assert.deepEqual(rubric.intent, { rating: 'strong', quotes: ['أبغى أتزوج خلال سنة وأهلي يدرون'] }, 'a paraphrase is dropped');
  assert.deepEqual(rubric.concreteness, { rating: 'unclear', quotes: [] }, 'a rating with no exact quote is not kept');
  assert.equal(rubric.consistency.rating, 'strong', 'agreement needs no quote');
  assert.deepEqual(rubric.redFlags, [{ kind: 'other', quote: 'عادي' }], 'a red flag must be quoted and of a known kind');
  assert.equal(groundRubric({ intent: { rating: 'great', quotes: [] } }, turns), null);
  assert.match(policy, /A short clear answer is a complete answer|a short clear answer is a complete answer/);
  assert.match(policy, /Never infer anything from gender/);
});

test('the worker rates a claimed interview once, stores the grounded rubric and releases what it cannot rate', async () => {
  const calls = [];
  let queue = [{ turns, form: { timeline: 'six_to_twelve_months' } }, { turns, form: {} }];
  const fetcher = async (url, init) => {
    const body = JSON.parse(init.body);
    if (url.includes('/rpc/')) { calls.push(body); return { ok: true, json: async () => body.command === 'claim' ? queue.shift() ?? null : { stored: true } }; }
    assert.equal(body.model, 'approved-model'); assert.equal(body.store, false);
    assert.deepEqual(JSON.parse(body.messages[1].content).interview, turns);
    return calls.filter(call => call.command === 'claim').length === 1
      ? reply({ intent: { rating: 'strong', quotes: ['أبغى أتزوج خلال سنة وأهلي يدرون'] }, concreteness: { rating: 'mixed', quotes: ['أبغى بيت مستقل'] },
        consistency: { rating: 'strong', quotes: [] }, effort: { rating: 'mixed', quotes: ['عادي'] }, redFlags: [] })
      : { ok: false, json: async () => ({}) };
  };
  assert.deepEqual(await screenRegistrations(config, fetcher, 3), { screened: 1, released: 1 });
  assert.deepEqual(calls.map(call => call.command), ['claim', 'finish', 'claim', 'release', 'claim']);
  assert.equal(calls[1].model_version, 'approved-model'); assert.equal(calls[1].result.intent.rating, 'strong');
  assert.equal(calls[3].result, null);
});

test('a dated snapshot of the approved model is accepted; another model is not', async () => {
  const rubric = { intent: { rating: 'strong', quotes: ['أبغى أتزوج خلال سنة وأهلي يدرون'] }, concreteness: { rating: 'unclear', quotes: [] },
    consistency: { rating: 'strong', quotes: [] }, effort: { rating: 'unclear', quotes: [] }, redFlags: [] };
  for (const [answered, expected] of [['approved-model-2026-03-01', { screened: 1, released: 0 }], ['approved-modelx', { screened: 0, released: 1 }], ['other-model', { screened: 0, released: 1 }]]) {
    let claimed = false;
    const fetcher = async (url, init) => {
      const body = JSON.parse(init.body);
      if (url.includes('/rpc/')) return { ok: true, json: async () => body.command === 'claim' ? (claimed ? null : (claimed = true, { turns, form: {} })) : { stored: true } };
      return { ok: true, json: async () => ({ model: answered, choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(rubric) } }] }) };
    };
    assert.deepEqual(await screenRegistrations(config, fetcher, 2), expected, answered);
  }
});
