import test from 'node:test';
import assert from 'node:assert/strict';
import { welcomeBack } from './welcomeBack.ts';

test('the welcome-back line says where the member stopped, in their own words', () => {
  assert.equal(welcomeBack({ gender: 'woman', name: 'سارة', topic: 'السكن', lastAnswer: 'أبغى أكون قريبة من أهلي' }),
    'أهلًا من جديد يا سارة. وقفنا عند «السكن»، وكنتِ تقولين: «أبغى أكون قريبة من أهلي»');
  const long = welcomeBack({ gender: 'man', lastAnswer: 'أشتغل مهندس في شركة خاصة من سبع سنين وأحب السفر والقراءة وأمارس الرياضة ثلاث مرات بالأسبوع' });
  assert.match(long, /^أهلًا من جديد\. وقفنا في حوارنا، وكنت تقول: «.{20,60}…»$/);
  assert.equal(welcomeBack({ gender: 'woman', remaining: 12 }), 'أهلًا من جديد. حوارنا محفوظ، وباقي لك ١٢ سؤالًا من الأسئلة السريعة.');
  assert.equal(welcomeBack({ remaining: 0 }), 'أهلًا من جديد. كل اللي كتبته محفوظ، ونكمّل من وين وقفنا.');
});
