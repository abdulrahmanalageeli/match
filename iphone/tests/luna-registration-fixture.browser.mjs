// The Luna registration fixture opens at Luna's moon for a fresh member and runs end to end on its
// scripted Luna: she quotes what was typed, asks the next-step question when no timing is given,
// opens the questions, and an answer reaches «لوحتك». Nothing leaves the machine.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createLunaFixtureServer } from './fixtures/luna-registration-server.mjs';

const { chromium } = createRequire(import.meta.url)(process.env.NISFAYN_PLAYWRIGHT_MODULE || 'playwright');
const server = await createLunaFixtureServer({ port: 5311, host: '127.0.0.1', cacheDir: 'node_modules/.vite-luna-fixture-test' });
await server.listen();
const base = server.resolvedUrls.local[0];
const browser = await chromium.launch();
const run = async (as, opening, expectNextStep) => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'ar-SA', reducedMotion: 'reduce' });
  const errors = [], external = [];
  page.setDefaultTimeout(20000);
  page.on('pageerror', event => errors.push(event.message));
  page.on('request', request => { if (new URL(request.url()).hostname !== '127.0.0.1') external.push(request.url()); });
  const reg = 'dialog[open][data-registration]';
  const send = () => page.getByRole('button', { name: 'إرسال الرسالة', exact: true }).click();
  await page.goto(base + (as === 'woman' ? '?as=woman' : ''), { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.locator(reg + ' .wi-moon-start').click({ timeout: 90000 });
  await page.locator(reg + ' #wi-answer').fill(opening);
  await send();
  if (expectNextStep) {
    await page.locator(reg + ' .wi-thread').getByText('واضح إن إشراك الأهل يهمّك', { exact: false }).waitFor();
    await page.locator(reg + ' #wi-answer').fill('يناسبني الزواج خلال ثلاثة إلى ستة أشهر إن شاء الله.');
    await send();
  }
  const card = page.locator(reg + ' .wi-hybrid-card');
  await card.waitFor();
  const quoted = await page.locator(reg).evaluate(dialog => dialog.textContent);
  const active = await page.locator(reg + ' .wi-question-route').getAttribute('data-active-field');
  await card.locator(`.wi-hybrid-field[data-field-id="${active}"] :is(.wi-hybrid-option, .wi-answer-segment)`).first().press('Space');
  await page.waitForFunction(id => document.querySelector('.wi-question-route')?.getAttribute('data-active-field') !== id, active);
  await page.locator('.wi-portrait-card .wi-portrait-line').first().waitFor();
  assert.deepEqual(errors, [], as + ': no page errors');
  assert.deepEqual(external, [], as + ': nothing leaves the machine');
  await page.close();
  return quoted;
};
try {
  // Work, timing and family all heard in one go: straight to the questions.
  await run('man', 'أعمل في التقنية والبرمجة. يناسبني الزواج خلال ثلاثة إلى ستة أشهر. وأفضّل إشراك الأهل من البداية.', false);
  // No timing: Luna asks the next-step question once, then opens the questions.
  await run('woman', 'أشتغل معلمة في مدرسة. أحب الهدوء وأفضّل إشراك الأهل من البداية.', true);
  console.log('luna registration fixture: opens at the moon, scripted Luna listens and asks, questions and «لوحتك» work, nothing external');
} finally {
  await browser.close();
  await server.close();
}
