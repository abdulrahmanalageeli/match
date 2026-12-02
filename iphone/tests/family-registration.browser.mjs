// A relative registers an adult family member through the normal registration.
// Production components with fictional, local drafts; no account, SMS or server write.
// Run: node tests/family-registration.browser.mjs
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
const output = resolve(root, '.tmp/family-registration');
await mkdir(output, { recursive: true });
const server = await createServer({ root, mode: 'demo', configFile: resolve(root, 'vite.config.ts'),
  cacheDir: resolve(root, 'node_modules/.vite-family-registration'), server: { host: '127.0.0.1', port: 0, hmr: false },
  optimizeDeps: { entries: ['tests/fixtures/registration-qa.html'] },
});
let browser;
const errors = [];
try {
  await server.listen();
  const origin = `http://127.0.0.1:${server.httpServer.address().port}`;
  browser = await chromium.launch({ channel: 'chrome', headless: true });
  for (const [width, height] of [[390, 844], [375, 667]]) {
    const page = await browser.newPage({ viewport: { width, height }, isMobile: true, hasTouch: true, locale: 'ar-SA', reducedMotion: 'reduce' });
    await page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
    page.on('pageerror', error => errors.push(error.message));
    page.setDefaultTimeout(10000);
    const slide = page.locator('.wd-signup-slides');
    const next = page.locator('.nf-intake-actions button[type=submit]');
    const entry = page.locator('.wd-family-entry');
    const title = () => slide.locator('h1,h2').first().innerText();
    const inside = async locator => {
      const box = await locator.boundingBox();
      assert(box && box.x >= 0 && box.x + box.width <= width + 0.5 && box.y >= 0 && box.y + box.height <= height + 0.5, `${width}: control outside the screen ${JSON.stringify(box)}`);
      return box;
    };
    const open = query => page.goto(`${origin}/tests/fixtures/registration-qa.html?registration&chapter=identity${query}`);

    // Without the server capability, registration is exactly the personal one.
    await open('&nofamily');
    await page.locator('[data-gender="man"]').waitFor();
    assert.equal(await entry.count(), 0, 'the family entry is hidden where the server cannot accept it');

    await open('');
    await entry.waitFor();
    assert.equal(await slide.getAttribute('data-scene'), 'gender');
    assert.match(await entry.innerText(), /وليّ أمر أو أحد الأهل؟/);
    assert((await inside(entry)).height >= 44, 'the entry is a comfortable touch target');
    const cards = await page.locator('[data-gender]').evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().bottom));
    assert((await entry.boundingBox()).y >= Math.max(...cards), 'the entry sits under the man and woman choices');

    // Who the profile is for.
    await entry.click();
    await slide.locator('[data-family]').or(page.locator('.wd-signup-slides[data-family]')).first().waitFor();
    assert.equal(await title(), 'تسجّل لمن؟');
    assert.deepEqual(await page.locator('[data-gender]').evaluateAll(nodes => nodes.map(node => node.getAttribute('aria-label') || node.textContent.trim())), ['رجل من أهلي', 'امرأة من أهلي'].filter(Boolean));
    assert.equal(await entry.count(), 0);
    // Leaving returns to the personal registration with nothing kept.
    await page.locator('.wd-family-leave').click();
    await entry.waitFor();
    assert.equal(await slide.getAttribute('data-family'), null);
    assert.notEqual(await title(), 'تسجّل لمن؟');

    await entry.click();
    await page.locator('.wd-family-leave').waitFor();
    await page.locator('[data-gender="woman"]').click();
    await page.locator('[data-relation]').first().waitFor();
    assert.equal(await slide.getAttribute('data-scene'), 'relation');
    assert.equal(await title(), 'وش صلتك بها؟');
    assert.deepEqual(await page.locator('[data-relation]').evaluateAll(nodes => nodes.map(node => node.dataset.relation)), ['father', 'mother', 'brother', 'sister', 'relative']);
    assert.equal(await page.getByRole('radiogroup').count(), 1);
    for (const relation of await page.locator('[data-relation]').all()) assert((await inside(relation)).height >= 44);
    const attest = page.locator('[data-field="familyAttestation"]');
    await inside(next);

    // The relation and the attestation are both required, each with its own message.
    await next.click();
    await page.getByRole('alert').filter({ hasText: /صلتك|صلة/ }).first().waitFor();
    await page.locator('[data-relation="mother"]').click();
    assert.equal(await page.locator('[data-relation="mother"]').getAttribute('aria-checked'), 'true');
    await next.click();
    await page.getByRole('alert').filter({ hasText: /بعلمها وموافقتها|أكّد/ }).first().waitFor();
    assert.equal(await slide.getAttribute('data-scene'), 'relation', 'cannot continue without the attestation');
    await attest.check({ force: true });
    await page.screenshot({ path: resolve(output, `${width}-relation.png`) });
    await next.click();

    // The same identity steps, asked about her.
    const first = page.locator('input[data-field="firstName"]');
    await first.waitFor();
    assert.equal(await title(), 'وش اسمها؟');
    await next.click();
    await page.getByRole('alert').first().waitFor();
    assert.doesNotMatch(await page.getByRole('alert').first().innerText(), /اسمك/);
    await first.fill('سارة'); await page.locator('input[data-field="lastName"]').fill('الناصر'); await page.locator('input[data-field="displayName"]').fill('ورد');
    await page.evaluate(() => document.activeElement?.blur());
    await page.screenshot({ path: resolve(output, `${width}-name.png`) });
    await next.click();
    await page.locator('#wd-birthday').waitFor();
    assert.match(await slide.innerText(), /ميلادها|عمرها/);
    assert.doesNotMatch(await slide.innerText(), /ميلادك|عمرك|مدينتك/);

    // Back walks the same steps; the relation and attestation are kept.
    const back = page.getByRole('button', { name: 'رجوع', exact: true });
    await back.click();
    await first.waitFor();
    assert.equal(await first.inputValue(), 'سارة');
    await back.click();
    await page.locator('[data-relation="mother"]').waitFor();
    assert.equal(await page.locator('[data-relation="mother"]').getAttribute('aria-checked'), 'true');
    assert.equal(await attest.isChecked(), true);

    // Later chapters keep their wording and say whose answers they are.
    await page.goto(`${origin}/tests/fixtures/registration-qa.html?registration&chapter=story&consolidation&family`);
    const context = page.locator('.wd-family-context');
    await context.waitFor();
    assert.match(await context.innerText(), /تجيب عن/);
    await inside(context);
    await page.goto(`${origin}/tests/fixtures/registration-qa.html?registration&chapter=story&consolidation`);
    await page.locator('.wd-signup-slides').waitFor();
    assert.equal(await context.count(), 0, 'a personal registration has no family line');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'no sideways scroll');
    await page.close();
  }
  assert.deepEqual(errors, []);
  console.log('PASS: family entry gating, who and relation steps, attestation, reworded identity, Back, and the family line at 390 and 375 pixels');
} finally { await browser?.close(); await server.close(); }
