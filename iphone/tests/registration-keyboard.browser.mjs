// Real registration component/CSS with simulated iOS visualViewport events.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(root);
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.NISFAYN_PLAYWRIGHT_MODULE || 'C:/Users/timgo/PycharmProjects/Tracker/.venv/lib/site-packages/playwright/driver/package');
const output = resolve(root, '.tmp/registration-keyboard');
await mkdir(output, { recursive: true });
const server = await createServer({ root, mode: 'demo', configFile: resolve(root, 'vite.config.ts'),
  cacheDir: resolve(root, 'node_modules/.vite-registration-keyboard'),
  server: { host: '127.0.0.1', port: 5288, strictPort: true } });
await server.listen();
let browser;
try {
  browser = await chromium.launch({ headless: true, channel: 'chrome' });
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'ar-SA' });
  await context.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
  await context.addInitScript(() => {
    window.__keyboard = { height: 844, top: 0 };
    Object.defineProperties(window.visualViewport, {
      height: { get: () => window.__keyboard.height }, offsetTop: { get: () => window.__keyboard.top },
    });
  });
  const page = await context.newPage();
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  page.setDefaultTimeout(60000);
  for (const width of [320, 390, 430]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('http://127.0.0.1:5288/tests/fixtures/registration-qa.html?chapter=identity', { waitUntil: 'domcontentloaded' });
    const name = page.locator('input[data-field="firstName"]');
    await name.waitFor(); await page.getByLabel('الاسم الأول',{exact:true}).fill('سارة'); await page.getByLabel('اسم العائلة',{exact:true}).fill('الناصر'); await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(700); await name.fill('نورة');
    const next = page.locator('.nf-intake-actions button[type=submit]');
    const restingAction = await next.boundingBox();
    await page.evaluate(() => { window.__keyboard.height = 440; window.visualViewport.dispatchEvent(new Event('resize')); });
    await page.waitForFunction(() => document.documentElement.hasAttribute('data-nf-form-viewport'));
    await page.waitForTimeout(200);
    const geometry = await name.evaluate(field => {
      const shell = field.closest('[data-nf-keyboard-form]'), bounds = field.getBoundingClientRect();
      const actions = shell.querySelector('.nf-intake-actions').getBoundingClientRect();
      return { shellHeight: shell.clientHeight, documentHeight: document.documentElement.scrollHeight,
        viewportHeight: innerHeight, inputTop: bounds.top, inputBottom: bounds.bottom,
        width: document.documentElement.scrollWidth, viewportWidth: innerWidth,
        headerBottom: shell.querySelector('.nf-intake-header').getBoundingClientRect().bottom,
        actionsTop: actions.top, actionsBottom: actions.bottom };
    });
    assert.equal(geometry.shellHeight, 440);
    assert.ok(geometry.documentHeight <= geometry.viewportHeight, JSON.stringify(geometry));
    assert.ok(geometry.width <= geometry.viewportWidth, JSON.stringify(geometry));
    assert.ok(geometry.inputTop >= geometry.headerBottom && geometry.inputBottom <= geometry.actionsTop, JSON.stringify(geometry));
    assert.equal(geometry.actionsBottom, 440);
    await page.evaluate(() => { window.__keyboard.top = 28; window.visualViewport.dispatchEvent(new Event('scroll')); });
    await page.waitForFunction(() => document.querySelector('[data-nf-keyboard-form]').getBoundingClientRect().top === 28);
    if (width === 390) await page.screenshot({ path: resolve(output, 'identity-keyboard.png') });
    await name.blur();
    await page.waitForTimeout(50);
    assert.equal(await page.locator('[data-nf-keyboard-form]').count(), 1, 'closing animation keeps the shell');
    await page.evaluate(() => { window.__keyboard.height = 844; window.__keyboard.top = 0; window.visualViewport.dispatchEvent(new Event('resize')); });
    await page.waitForFunction(() => !document.documentElement.hasAttribute('data-nf-form-viewport'));

    await next.click();
    await page.locator('[data-field="birthDate"]').fill('1998-05-12');
    assert.equal((await next.boundingBox()).y, restingAction.y, 'The action stays at the same height across short registration screens');
    await next.click();
    // With a quick-pick city chosen, the picker offers the remaining cities as «مدينة أخرى».
    const city = page.getByRole('button', { name: /^مدينة (الإقامة|أخرى)/ });
    await city.click();
    const sheet = page.locator('dialog:modal');
    await sheet.waitFor(); await page.waitForTimeout(220);
    const search = sheet.locator('input[type="search"]');
    await search.fill(''); await search.focus();
    await page.evaluate(() => { window.__keyboard.height = 440; window.visualViewport.dispatchEvent(new Event('resize')); });
    await page.waitForTimeout(200);
    const picker = await search.evaluate(input => {
      const dialog = input.closest('dialog'), bounds = dialog.getBoundingClientRect(), field = input.getBoundingClientRect();
      return { top: bounds.top, bottom: bounds.bottom, inputTop: field.top, inputBottom: field.bottom,
        overflow: document.documentElement.scrollWidth > innerWidth };
    });
    assert.ok(picker.top >= 0 && picker.bottom <= 440, JSON.stringify(picker));
    assert.ok(picker.inputTop >= picker.top && picker.inputBottom <= picker.bottom, JSON.stringify(picker));
    assert.equal(picker.overflow, false);
    await search.fill('جدة');
    await sheet.getByRole('option', { name: 'جدة', exact: true }).waitFor();
    await search.press('Enter');
    await sheet.waitFor({ state: 'detached' });
    assert.equal(await page.locator('.wd-slide-shortcuts button', { hasText: 'جدة' }).getAttribute('aria-pressed'), 'true');
    await page.evaluate(() => { window.__keyboard.height = 844; window.visualViewport.dispatchEvent(new Event('resize')); });
    await page.waitForFunction(() => !document.documentElement.hasAttribute('data-nf-form-viewport'));
    assert.notEqual(await page.evaluate(() => getComputedStyle(document.body).position), 'fixed', 'The document unlocks after closing the picker');
    assert.notEqual(await page.evaluate(() => getComputedStyle(document.body).overflow), 'hidden', 'The document scroll is restored after closing the picker');
    console.log(`${width}px: keyboard opens, pans, closes without page growth or field occlusion`);
  }
  assert.deepEqual(errors, []);
} finally { await browser?.close(); await server.close(); }
