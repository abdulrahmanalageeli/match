// Luna replay: shows a recorded live Luna session (Luna lab) in the real registration screens.
//
//   node scripts/luna-replay.mjs .tmp/luna-live/J1-rich.json [--as woman] [--answers 46]
//
// The fixture server answers each request with the next recorded reply for that action, so every
// screenshot shows what the real Luna said. The script types the member's own words, skips where
// the member skipped, then works through the questions and saves. Screenshots: .tmp/luna-replay/<id>/.
import { mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createLunaFixtureServer } from '../tests/fixtures/luna-registration-server.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const file = process.argv[2];
const argument = name => { const at = process.argv.indexOf('--' + name); return at > 0 ? process.argv[at + 1] : undefined; };
const recording = JSON.parse(readFileSync(resolve(file), 'utf8'));
const out = resolve(root, '.tmp/luna-replay', recording.id);
mkdirSync(out, { recursive: true });
const server = await createLunaFixtureServer({ recording, port: Number(argument('port') ?? 5313), host: '127.0.0.1', cacheDir: 'node_modules/.vite-luna-replay' });
await server.listen();
const { chromium } = createRequire(import.meta.url)(process.env.NISFAYN_PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ar-SA' });
page.setDefaultTimeout(60000);
const errors = [];
page.on('pageerror', error => errors.push(error.message));
const reg = 'dialog[open][data-registration]';
let n = 0;
const shot = async name => { const path = resolve(out, String(++n).padStart(2, '0') + '-' + name + '.png'); await page.screenshot({ path }); console.log('shot', name); };
const settle = ms => page.waitForTimeout(ms);
const said = recording.log.filter(entry => entry.action === 'answer');
try {
  await page.goto(server.resolvedUrls.local[0] + '?as=' + (argument('as') ?? 'woman'), { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.locator(reg + ' .wi-moon-start').waitFor({ timeout: 120000 }); await settle(1500);
  await shot('moon');
  await page.locator(reg + ' .wi-moon-start').click(); await page.locator(reg + ' #wi-answer').waitFor(); await settle(2500);
  await shot('opening');
  for (const entry of said) {
    const composer = page.locator(reg + ' #wi-answer');
    if (!await composer.isVisible().catch(() => false)) break;
    if (entry.skip) {
      const skip = page.getByRole('button', { name: /تخط/ }).first();
      if (!await skip.isVisible().catch(() => false)) break;
      await skip.click();
    } else {
      await composer.fill(entry.said);
      await shot('typed');
      await page.getByRole('button', { name: 'إرسال الرسالة', exact: true }).click();
    }
    await settle(5500);
    await shot(entry.skip ? 'after-skip' : 'luna-reply');
  }
  const card = page.locator(reg + ' .wi-hybrid-card');
  if (await card.waitFor({ timeout: 15000 }).then(() => true, () => false)) {
    await settle(1500); await shot('first-question');
    const total = Number(argument('answers') ?? 46);
    const route = page.locator(reg + ' .wi-question-route');
    for (let i = 0; i < total && await card.isVisible().catch(() => false); i++) {
      const id = await route.getAttribute('data-active-field').catch(() => null);
      if (!id) break;
      const options = card.locator(`.wi-hybrid-field[data-field-id="${id}"] :is(.wi-hybrid-option, .wi-answer-segment)`);
      if (!await options.count()) break;
      await options.nth(i % Math.max(1, Math.min(2, await options.count()))).press('Space');
      await page.waitForFunction(previous => document.querySelector('.wi-question-route')?.getAttribute('data-active-field') !== previous, id, { timeout: 8000 }).catch(() => {});
      await settle(250);
      if ([1, 5, 15, 30].includes(i)) await shot('question-' + (i + 1));
    }
    await settle(1200); await shot('after-questions');
    const portrait = page.locator('.wi-portrait-card');
    if (await portrait.isVisible().catch(() => false)) { await portrait.click(); await settle(800); await shot('lawhatik'); await page.keyboard.press('Escape'); await settle(500); }
    const finish = page.getByRole('button', { name: /اعتماد|اعتمد|حفظ|متابعة/ }).last();
    if (await finish.isVisible().catch(() => false)) { await shot('before-save'); await finish.click(); await settle(3000); await shot('saved'); }
  }
} catch (error) {
  console.error('REPLAY', error.message.split('\n')[0]);
  await shot('failure').catch(() => {});
} finally {
  console.log('errors', errors.length, errors.slice(0, 3).join(' | '));
  await browser.close(); await server.close();
}
