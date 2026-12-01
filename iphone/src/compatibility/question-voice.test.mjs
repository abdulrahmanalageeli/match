import test from 'node:test';
import assert from 'node:assert/strict';
import catalog from './catalog.json' with { type: 'json' };
import { optionLabel, questionPrompt } from './question-voice.mjs';

test('every current question has its own wording for men and women on both sides', () => {
  for (const topic of catalog.dimensions) for (const side of ['self','partner']) {
    const fallback = topic[side + 'Prompt'];
    const man = questionPrompt(topic.id, side, 'man', fallback), woman = questionPrompt(topic.id, side, 'woman', fallback);
    assert.ok(man && woman, topic.id + side);
    assert.equal(questionPrompt(topic.id, side, undefined, fallback), fallback);
    if (side === 'partner') {
      assert.doesNotMatch(man, /الطرف الآخر|شريكك[^ت]/, `${topic.id}: a man's partner is a woman`);
      assert.doesNotMatch(woman, /شريكتك/, `${topic.id}: a woman's partner is a man`);
    }
  }
});

test('wording never changes the answer codes, and unknown codes keep the catalog label', () => {
  for (const topic of catalog.dimensions) for (const option of topic.options) for (const gender of ['man','woman',undefined]) {
    assert.ok(optionLabel(topic.id, 'partner', option.code, gender, option.partner));
    assert.ok(optionLabel(topic.id, 'self', option.code, gender, option.self));
  }
  assert.equal(optionLabel('children_plan', 'partner', 'Z', 'man', 'x'), 'x');
  assert.equal(optionLabel('children_plan', 'partner', 'A', 'man', 'يرغب في الإنجاب'), 'ترغب في الإنجاب');
  assert.equal(optionLabel('wife_work', 'self', 'A', 'woman', ''), 'أرغب في العمل بعد الزواج');
});
