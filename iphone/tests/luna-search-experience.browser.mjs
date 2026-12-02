// Luna search on the real Explore screen with fictional people and a local stand-in for the planner.
// Covers: ideas from the member's profile, an editable plan, a way out of empty results, a change
// read beside the earlier request, and recent searches that reopen without a new request to Luna.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createServer } from 'vite';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.NISFAYN_PLAYWRIGHT_MODULE || 'playwright');
const server = await createServer({ root: process.cwd(), configFile: 'vite.config.ts', mode: 'demo', logLevel: 'error', cacheDir: 'node_modules/.vite-luna-search',
  optimizeDeps: { entries: ['tests/fixtures/luna-search-qa.html'] }, server: { host: '127.0.0.1', port: 5297, strictPort: true } });
await server.listen();
let browser;
try {
  browser = await chromium.launch({ channel: 'chrome' });
  const page = await browser.newPage({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ar-SA' });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => ['127.0.0.1', 'localhost'].includes(new URL(route.request().url()).hostname) || route.request().url().startsWith('data:') ? route.continue() : route.abort());
  await page.goto('http://127.0.0.1:5297/tests/fixtures/luna-search-qa.html', { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.locator('.luna-search-entry').waitFor({ timeout: 90000 });
  await page.evaluate(() => localStorage.removeItem('wudayn:luna-recent:fixture'));
  await page.locator('.luna-search-entry').click();
  const search = page.getByRole('region', { name: 'البحث مع لونا' });
  const query = page.locator('#luna-discovery-query');
  const calls = () => page.evaluate(() => window.lunaCalls);
  const names = () => page.locator('.luna-search-person strong').allTextContents();

  // Ideas come from the member's own city and interests, and fill the box without searching.
  const ideas = search.getByRole('region', { name: 'أفكار لك' }).getByRole('button');
  assert.deepEqual(await ideas.allTextContents(), ['يشاركني اهتماماتي وتوافقنا عالي', 'من مدينتي وتحب القراءة', 'هادية وتحب الجلسات الصغيرة', 'تحب السفر وموثّقة الهوية']);
  // The dev server injects styles after the markup; wait for them before measuring.
  // The dev server injects each stylesheet when its module loads; wait until the search's own has applied.
  await page.waitForFunction(() => { const first = document.querySelector('.luna-search-ideas button'); return first && getComputedStyle(first).minHeight === '44px'; }, null, { timeout: 15000 }).catch(() => {});
  const heights = await ideas.evaluateAll(buttons => buttons.map(button => [Math.round(button.getBoundingClientRect().height), getComputedStyle(button).minHeight, getComputedStyle(button.closest('.luna-search-ideas')).animationName, button.getAnimations().length]));
  assert(heights.every(([height]) => height >= 44), 'ideas are full tap targets ' + JSON.stringify(heights));
  await ideas.nth(1).click();
  assert.equal(await query.inputValue(), 'من مدينتي وتحب القراءة');
  assert.deepEqual(await calls(), [], 'choosing an idea does not spend a search');

  // The plan is shown as parts; removing one reads results again without asking Luna.
  await query.fill('من الرياض ويا ليت تحب القراءة');
  await search.getByRole('button', { name: 'بحث', exact: true }).click();
  const plan = search.getByRole('list', { name: 'اللي فهمته لونا' });
  await plan.waitFor();
  assert.deepEqual(await plan.getByRole('listitem').allTextContents(), ['شرطمن الرياض', 'تفضيلالقراءة']);
  const first = page.locator('.luna-search-person').first();
  assert.match(await first.textContent(), /سنة · الرياض/u, 'age and city beside the name');
  assert.match(await first.locator('.luna-result-fit').textContent(), /^التوافق [٠-٩]+٪$/u);
  assert.doesNotMatch(await first.locator('.luna-result-copy small').textContent(), /مدينة الإقامة/u, 'a reason never repeats the facts');
  const riyadhOnly = await names();
  await plan.getByRole('button', { name: 'إزالة شرط من الرياض' }).click();
  await page.waitForFunction(count => document.querySelectorAll('.luna-search-plan li').length === count, 1);
  assert.deepEqual(await plan.getByRole('listitem').allTextContents(), ['تفضيلالقراءة']);
  assert.notDeepEqual(await names(), riyadhOnly, 'other cities appear once the city condition is gone');
  assert.equal((await calls()).length, 1, 'editing the plan asks Luna nothing');
  assert(await plan.getByRole('button').evaluateAll(buttons => buttons.every(button => { const r = button.getBoundingClientRect(); return r.width >= 44 && r.height >= 44; })), 'remove marks are 44pt targets');

  // A change is sent beside the words behind the plan, including the edit made by hand.
  await search.getByLabel('غيّر أو أضف على بحثك').fill('أقل من 30');
  await search.getByRole('button', { name: 'عدّل', exact: true }).click();
  await page.waitForFunction(() => window.lunaCalls.length === 2);
  assert.deepEqual((await calls())[1], { query: 'أقل من 30', previous: 'من الرياض ويا ليت تحب القراءة، بدون «من الرياض»' });
  await page.waitForFunction(() => [...document.querySelectorAll('.luna-search-plan li')].some(item => item.textContent.includes('العمر حتى ٢٩')));

  // Nobody matches: Luna says which change brings people back, with a count, and applies it in one tap.
  await query.fill('من جدة وتحب التصوير وذكر الفلك');
  await search.getByRole('button', { name: 'بحث', exact: true }).click();
  // Inside recommendations the first way out keeps every condition: all eligible profiles.
  const widen = search.getByRole('button', { name: 'ابحث في جميع الملفات المؤهلة' });
  await widen.waitFor();
  assert.equal(await page.locator('.luna-search-relax').count(), 0);
  await widen.click();
  const relax = page.locator('.luna-search-relax button');
  await relax.first().waitFor();
  assert.equal(await page.locator('.luna-search-person').count(), 0);
  assert.match(await relax.first().textContent(), /خلّ كل الشروط تفضيلات.*ملف/u);
  const pagesBefore = await page.evaluate(() => window.lunaPages);
  await relax.first().click();
  await page.locator('.luna-search-person').first().waitFor();
  assert.deepEqual(await page.locator('.luna-search-plan li small').allTextContents(), ['تفضيل', 'تفضيل', 'تفضيل']);
  assert.equal((await calls()).length, 3, 'loosening asks Luna nothing');
  assert.equal(await page.evaluate(() => window.lunaPages), pagesBefore + 1);

  // Recent searches reopen from the saved plan.
  await query.fill('');
  const recent = search.getByRole('region', { name: 'بحوثك الأخيرة' });
  // An edited plan replaces the one it came from, so reopening gives what the member ended with.
  assert.deepEqual(await recent.locator('.luna-search-recent button').allTextContents(), ['من جدة وتحب التصوير وذكر الفلك، وكل الشروط تفضيلات لا شروط', 'من الرياض ويا ليت تحب القراءة، بدون «من الرياض»، أقل من 30', 'من الرياض ويا ليت تحب القراءة، بدون «من الرياض»']);
  await recent.locator('.luna-search-recent button').first().click();
  await page.locator('.luna-search-person').first().waitFor();
  assert.deepEqual(await page.locator('.luna-search-plan li small').allTextContents(), ['تفضيل', 'تفضيل', 'تفضيل'], 'the loosened plan, not the empty one');
  await query.fill('');
  await recent.locator('.luna-search-recent button').nth(2).click();
  await page.locator('.luna-search-person').first().waitFor();
  assert.deepEqual(await page.locator('.luna-search-plan li').allTextContents(), ['تفضيلالقراءة'], 'the saved plan keeps the edit');
  assert.equal((await calls()).length, 3, 'reopening a recent search asks Luna nothing');
  await query.fill('');
  await recent.getByRole('button', { name: 'مسح', exact: true }).click();
  assert.equal(await recent.count(), 0);
  assert.equal(await page.evaluate(() => localStorage.getItem('wudayn:luna-recent:fixture')), null);

  // Something Luna can't check stays a plain explanation, with nothing to edit.
  await query.fill('أبي أعرف الراتب');
  await search.getByRole('button', { name: 'بحث', exact: true }).click();
  await page.getByText('الوصف يحتاج توضيح').waitFor();
  assert.equal(await page.locator('.luna-search-plan, .luna-search-relax, .luna-search-refine').count(), 0);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'no sideways overflow');
  assert.deepEqual(errors, []);
  console.log('PASS Luna search: personal ideas, editable plan, loosening empty results, refinement with context, recent searches without new requests');
} finally {
  await browser?.close();
  await server.close();
}
