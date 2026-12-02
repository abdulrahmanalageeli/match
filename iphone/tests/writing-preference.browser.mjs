// "I prefer writing" in the real chat and settings with fictional local data; no hosted request.
// The other person's preference removes the microphone and says why in one line; the member's own
// preference lets them answer a received voice note by asking for it in words.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createServer } from 'vite';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.NISFAYN_PLAYWRIGHT_MODULE || 'playwright');
const server = await createServer({ root: process.cwd(), configFile: 'vite.config.ts', mode: 'demo', logLevel: 'error', cacheDir: 'node_modules/.vite-writing-preference',
  optimizeDeps: { entries: ['tests/fixtures/deep-compatibility-qa.html', 'tests/fixtures/settings-qa.html'] }, server: { host: '127.0.0.1', port: 5298, strictPort: true } });
await server.listen();
let browser;
try {
  browser = await chromium.launch({ channel: 'chrome' });
  const errors = [];
  async function open(path) {
    const page = await browser.newPage({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true, locale: 'ar-SA' });
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', route => ['127.0.0.1', 'localhost'].includes(new URL(route.request().url()).hostname) || /^(data|blob):/.test(route.request().url()) ? route.continue() : route.abort());
    await page.goto('http://127.0.0.1:5298/tests/fixtures/' + path, { waitUntil: 'domcontentloaded', timeout: 90000 });
    return page;
  }
  const chat = query => open('deep-compatibility-qa.html?state=none' + query);
  const mic = page => page.getByRole('button', { name: 'رسالة صوتية' });
  const box = page => page.getByRole('textbox', { name: 'رسالتك' });

  const plain = await chat('');
  await box(plain).waitFor({ timeout: 90000 });
  assert.equal(await mic(plain).count(), 1);
  assert.equal(await plain.getByRole('note').count(), 0, 'nothing is said when neither prefers writing');
  await plain.close();

  const peer = await chat('&writing=peer');
  await peer.getByRole('note').waitFor({ timeout: 90000 });
  assert.match(await peer.getByRole('note').textContent(), /^التواصل مع .+ كتابةً\. الرسائل الصوتية والمكالمات متوقفة بينكما\.$/u);
  assert.equal(await mic(peer).count(), 0, 'no microphone toward someone who prefers writing');
  assert.equal(await peer.getByRole('button', { name: 'إرفاق صورة' }).count(), 1, 'photos stay');
  assert.equal(await peer.getByRole('button', { name: /مكالمة|إذن المكالمات/u }).count(), 0);
  await peer.close();

  const mine = await chat('&writing=mine');
  const ask = mine.getByRole('button', { name: 'اطلب كتابتها' });
  await ask.waitFor({ timeout: 90000 });
  assert.equal(await ask.count(), 1, 'only the received voice note offers it');
  assert((await ask.evaluate(button => button.getBoundingClientRect().height)) >= 44);
  assert.equal(await mine.getByRole('button', { name: 'تشغيل التسجيل الصوتي' }).count(), 1, 'the recording itself stays playable');
  await ask.click();
  await mine.waitForFunction(() => document.querySelector('textarea[aria-label="رسالتك"], [role=textbox][aria-label="رسالتك"]')?.value?.length > 0);
  assert.equal(await box(mine).inputValue(), 'ممكن تكتبها لي؟ أفضّل الرسائل المكتوبة.', 'the request waits in the composer for the member to send');
  assert.match(await mine.getByRole('note').textContent(), /اخترت التواصل كتابةً/u);
  await mine.close();

  // The switch lives with the display and sound settings and reads back what was saved.
  const settings = await open('settings-qa.html');
  await settings.locator('details').first().waitFor({ timeout: 90000 });
  await settings.evaluate(() => document.querySelectorAll('details').forEach(node => { node.open = true; }));
  const toggle = settings.getByRole('switch', { name: 'أفضّل التواصل كتابةً' });
  await toggle.waitFor();
  assert.equal(await toggle.getAttribute('aria-checked'), 'false');
  await toggle.click();
  await settings.waitForFunction(() => document.querySelector('[role=switch][aria-label="أفضّل التواصل كتابةً"]')?.getAttribute('aria-checked') === 'true');
  await toggle.click();
  await settings.waitForFunction(() => document.querySelector('[role=switch][aria-label="أفضّل التواصل كتابةً"]')?.getAttribute('aria-checked') === 'false');
  assert.deepEqual(errors, []);
  console.log('PASS writing preference: chat hides voice toward a member who prefers writing, a received voice note can be asked for in words, settings switch saves');
} finally {
  await browser?.close();
  await server.close();
}
