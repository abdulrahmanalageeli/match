// With three hard requirements, the criteria chapter asks once which could become a preference.
// Picking one relaxes it to a preference; «كلها أساسية عندي» keeps all three.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createLunaFixtureServer } from './fixtures/luna-registration-server.mjs';

const { chromium } = createRequire(import.meta.url)(process.env.NISFAYN_PLAYWRIGHT_MODULE || 'playwright');
const server = await createLunaFixtureServer({ port: 5314, host: '127.0.0.1', cacheDir: 'node_modules/.vite-luna-fixture-test' });
await server.listen();
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'ar-SA', reducedMotion: 'reduce' });
  const errors = [];
  page.setDefaultTimeout(20000);
  page.on('pageerror', event => errors.push(event.message));
  const steps = page.locator('.wd-criteria-steps'), choices = page.locator('.wd-criteria-tradeoff button');
  const open = async () => {
    await page.goto(server.resolvedUrls.local[0] + '?as=woman&at=criteria', { waitUntil: 'domcontentloaded', timeout: 90000 });
    await steps.waitFor({ timeout: 90000 });
    await page.getByRole('button', { name: 'متابعة', exact: true }).click();
    await page.locator('.wd-criteria-tradeoff').waitFor();
  };
  const modes = () => page.evaluate(() => ['nationality', 'maritalStatus', 'smoking'].map(key => window.__lunaDraft.current.answers.partnerCriteria?.[key]?.mode));
  const leftRound = () => page.waitForFunction(() => document.querySelector('.wd-criteria-steps')?.getAttribute('data-question') !== 'tradeoff');
  await open();
  assert.equal(await page.locator('.wd-slide-heading h1').textContent(), 'لو لازم تخلّين واحد منها مرن، أي واحد؟');
  assert.deepEqual(await choices.allTextContents(), ['الجنسيات المقبولة', 'الحالات الاجتماعية المقبولة', 'التدخين', 'كلها أساسية عندي']);
  // The trade-off is the chapter's last question: answering it saves and moves on. Undoing it later is a
  // tap on that row of the one-screen criteria.
  await choices.first().click();
  await leftRound();
  assert.deepEqual(await modes(), ['prefer', 'require', 'require']);
  await open();
  await choices.nth(3).click();
  await leftRound();
  assert.deepEqual(await modes(), ['require', 'require', 'require']);
  assert.deepEqual(errors, [], 'no page errors');
  console.log('criteria trade-off: asked with three hard requirements, one can be relaxed, or all kept');
} finally {
  await browser.close();
  await server.close();
}
