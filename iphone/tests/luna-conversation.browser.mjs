// The short conversation on the real registration screens, with a stand-in model: Luna follows the
// member's thread and the follow-up can be skipped, a reopened session is welcomed back, a reflection
// offers «صح» / «مو بالضبط», and «صح» leads on to the next step. Nothing leaves the machine.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createLunaFixtureServer } from './fixtures/luna-registration-server.mjs';

const { chromium } = createRequire(import.meta.url)(process.env.NISFAYN_PLAYWRIGHT_MODULE || 'playwright');
const model = () => ({ chat: { completions: { create: async request => {
  const name = request.response_format.json_schema.name;
  if (name === 'wudayn_check_choices') return { choices: [{ finish_reason: 'stop', message: { content: JSON.stringify({ answers: [] }) } }] };
  const transcript = JSON.parse(request.messages[1].content).transcript;
  const first = transcript[0], last = transcript.at(-1);
  const turn = transcript.length;
  const body = { reply: turn === 1 ? 'يهمّك تكونين قريبة من أهلك، ويكون لكم بيتكم.' : '', replyEvidence: turn === 1 ? 'قريبة من أهلي' : '',
    statements: [], answerDisposition: 'answered', followUp: false, questionTopic: 'family', questionFields: [], quickReplies: [],
    question: turn === 1 ? 'وش اللي يخلّي قرب أهلك مهم لك؟' : '',
    invalidatedProposals: [], invalidatedProfileProposals: [], readiness: [], clarifications: [],
    // Understood after the second message, so the first one is followed by her thread.
    proposals: turn === 1 ? [] : [{ kind: 'preference', fieldId: 'housing_arrangement', side: 'self', values: ['A'], summary: 'سكن', needsClarification: true,
      evidence: [{ turnId: first.id, quote: 'أبغى أكون قريبة من أهلي' }, { turnId: first.id, quote: 'يكون لنا بيتنا' }] }],
    profileProposals: [{ fieldId: 'profession', values: ['التعليم والتدريب'], mode: null, exclude: false, summary: 'معلمة', evidence: [{ turnId: first.id, quote: 'معلمة' }], needsClarification: false }] };
  return { choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(body) } }] };
} } } });
const server = await createLunaFixtureServer({ real: true, apiKey: 'stand-in', clientFactory: model, port: 5313, host: '127.0.0.1', cacheDir: 'node_modules/.vite-luna-fixture-test', log: null });
await server.listen();
const base = server.resolvedUrls.local[0];
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'ar-SA', reducedMotion: 'reduce' });
  const errors = [], external = [];
  page.setDefaultTimeout(20000);
  page.on('pageerror', event => errors.push(event.message));
  page.on('request', request => { if (new URL(request.url()).hostname !== '127.0.0.1') external.push(request.url()); });
  const reg = 'dialog[open][data-registration]';
  const send = () => page.getByRole('button', { name: 'إرسال الرسالة', exact: true }).click();
  await page.goto(base + '?as=woman', { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.locator(reg + ' .wi-moon-start').click({ timeout: 90000 });
  await page.locator(reg + ' #wi-answer').fill('أنا معلمة. أبغى أكون قريبة من أهلي، وأهم شي يكون لنا بيتنا.');
  await send();
  await page.getByText('وش اللي يخلّي قرب أهلك مهم لك؟').waitFor();
  await page.getByRole('button', { name: 'كمّل للأسئلة' }).waitFor();
  assert.equal(await page.locator('.wi-welcome-back').count(), 0, 'no welcome-back line in a session that never left');
  // Reopen the same member's session.
  await page.goto(base + '?as=woman&keep', { waitUntil: 'domcontentloaded', timeout: 90000 });
  const again = page.locator(reg + ' .wi-moon-start');
  if (await again.isVisible().catch(() => false)) await again.click();
  await page.locator('.wi-welcome-back').waitFor();
  assert.equal(await page.locator('.wi-welcome-back').textContent(), 'أهلًا من جديد يا سارة. حوارنا محفوظ، ونكمّل من آخر سؤال.');
  await page.locator(reg + ' #wi-answer').fill('لأني البنت الوحيدة وأمي تعتمد علي.');
  await send();
  await page.getByText('فأفهم إن الأقرب لك', { exact: false }).waitFor();
  assert.equal(await page.locator('.wi-welcome-back').count(), 0, 'the line goes once she acts');
  assert.deepEqual(await page.locator('.wi-chat-suggestions button').allTextContents(), ['صح', 'مو بالضبط']);
  await page.getByRole('button', { name: 'صح', exact: true }).click();
  await page.getByText('تمام، اعتمدتها لك', { exact: false }).waitFor();
  await page.getByRole('button', { name: 'تخطّي السؤال' }).click();
  await page.locator(reg + ' .wi-hybrid-card').waitFor();
  assert.deepEqual(errors, [], 'no page errors');
  assert.deepEqual(external, [], 'nothing leaves the machine');
  console.log('luna conversation: thread follow-up with skip, welcome back, reflection with «صح», next step, then the cards');
} finally {
  await browser.close();
  await server.close();
}
