import test from 'node:test';
import assert from 'node:assert/strict';
import { welcomeBack } from './welcomeBack.ts';

test('the welcome-back line says where the member stopped, in their own words', () => {
  assert.equal(welcomeBack({ gender: 'woman', name: 'سارة', inConversation: true, lastAnswer: 'أبغى أكون قريبة من أهلي' }), 'أهلًا من جديد يا سارة. حوارنا محفوظ، ونكمّل من آخر سؤال.');
  assert.equal(welcomeBack({ gender: 'woman', name: 'سارة', lastAnswer: 'أبغى أكون قريبة من أهلي', remaining: 12 }),
    'أهلًا من جديد يا سارة. كنتِ تقولين في حوارنا: «أبغى أكون قريبة من أهلي». باقي لك ١٢ سؤالًا من الأسئلة السريعة.');
  const long = welcomeBack({ gender: 'man', lastAnswer: 'أشتغل مهندس في شركة خاصة من سبع سنين وأحب السفر والقراءة وأمارس الرياضة ثلاث مرات بالأسبوع' });
  assert.match(long, /^أهلًا من جديد\. كنت تقول في حوارنا: «.{20,60}…»\. كل اللي كتبته محفوظ، ونكمّل من وين وقفنا\.$/);
  assert.equal(welcomeBack({ remaining: 0 }), 'أهلًا من جديد. كل اللي كتبته محفوظ، ونكمّل من وين وقفنا.');
});
