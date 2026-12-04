import test from 'node:test';
import assert from 'node:assert/strict';
import { screeningView } from './screening.ts';

const base = { agreedAt: '2026-12-04T10:00:00Z', computedAt: '2026-12-04T10:00:00Z', client: {}, rubric: null, rubricAt: null,
  signals: { basics: { name: null, throwawayEmail: false, linkedAccount: false }, criteria: { required: 1, sameAnswer: null },
    readiness: { nextStep: 'soon', family: 'early', timeline: 'three_to_six_months', writtenNextStep: true }, writing: { contact: [], copied: [] } } };

test('a clean application reads as clear, with readiness first', () => {
  const view = screeningView(base);
  assert.equal(view.route, 'clear');
  assert.equal(view.stages[0].id, 'readiness');
  assert.deepEqual(view.stages[0].findings.map(item => item.level), ['good', 'good', 'good', 'good']);
  assert.deepEqual(view.stages.slice(1).flatMap(stage => stage.findings), []);
});

test('contact details and a linked account hold; many required criteria are only a note', () => {
  const held = screeningView({ ...base, signals: { ...base.signals, writing: { contact: [{ field: 'bio', kind: 'number' }], copied: ['lookingFor'] } } });
  assert.equal(held.route, 'hold');
  assert.deepEqual(held.stages.find(stage => stage.id === 'writing').findings.map(item => item.level), ['hold', 'flag']);
  const narrow = screeningView({ ...base, signals: { ...base.signals, criteria: { required: 6, sameAnswer: null } } });
  assert.equal(narrow.route, 'clear', 'a narrow pool is never a mark against the applicant');
  assert.match(narrow.stages.find(stage => stage.id === 'criteria').findings[0].text, /وليس مؤشرًا على الجدية/);
});

test('rushing needs enough cards to mean something, and a vague timeline is a note', () => {
  assert.equal(screeningView({ ...base, client: { cards: 5, cardsFast: 5 } }).route, 'clear');
  const rushed = screeningView({ ...base, client: { cards: 46, cardsFast: 41, ageEdits: 4 }, signals: { ...base.signals, readiness: { ...base.signals.readiness, timeline: 'when_ready' } } });
  assert.equal(rushed.route, 'review');
  assert.equal(rushed.stages[0].findings.find(item => item.text.includes('بلا مدة محددة')).level, 'note');
  assert.equal(screeningView({ ...base, rubric: { intent: { rating: 'strong', quotes: [] }, concreteness: { rating: 'mixed', quotes: [] }, consistency: { rating: 'strong', quotes: [] },
    effort: { rating: 'strong', quotes: [] }, redFlags: [{ kind: 'money', quote: 'حوّل لي' }] } }).route, 'hold', 'a quoted red flag from the interview holds');
});
