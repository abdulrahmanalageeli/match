// The tab fit on the real member shell: where the two pieces meet, that it cleans up,
// that a tap during it is never lost, and that reduced motion keeps the plain change.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('../', import.meta.url));
const { chromium } = createRequire(import.meta.url)(process.env.NISFAYN_PLAYWRIGHT_MODULE || 'playwright');
const server = await createServer({ root, configFile: 'vite.config.ts', mode: 'demo', logLevel: 'error',
  cacheDir: 'node_modules/.vite-tab-fit', server: { host: '127.0.0.1', port: 5297, strictPort: true } });
await server.listen();
const browser = await chromium.launch();
try {
  async function open(reducedMotion) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
      locale: 'ar-SA', reducedMotion });
    const page = await context.newPage(), errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto('http://127.0.0.1:5297/tests/fixtures/explore-qa.html?tier=seriousness', { waitUntil: 'domcontentloaded', timeout: 90000 });
    await page.locator('.mi-tabbar').waitFor({ timeout: 90000 });
    await page.evaluate(() => Promise.all(['him', 'her'].map(side => {
      const image = new Image(); image.src = '/brand/wudayn-fit-' + side + '.webp'; return image.decode();
    })));
    await page.waitForTimeout(400);
    return { context, page, errors };
  }
  const settled = page => page.waitForFunction(() => !document.documentElement.hasAttribute('data-nf-tab-fit') &&
    !document.querySelector('.nf-tab-fit-figures'));
  const centre = async (page, tab) => {
    const box = await page.locator(`button[data-tab="${tab}"]`).boundingBox();
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  };

  const { context, page, errors } = await open('no-preference');
  // 1. The meeting point follows the tab: left tab on the left, middle in the middle, right on the right.
  const seams = {};
  for (const tab of ['settings', 'inbox', 'discover']) {
    const point = await centre(page, tab);
    await page.touchscreen.tap(point.x, point.y);
    await page.waitForFunction(() => document.getAnimations().some(animation => animation.animationName === 'nf-tab-fit-close'));
    seams[tab] = await page.evaluate(() => {
      const style = document.documentElement.style, number = name => parseFloat(style.getPropertyValue(name));
      const figures = [...document.querySelectorAll('.nf-tab-fit-figures > img')];
      return { seam: number('--nf-fit-edge-x') + number('--nf-fit-size') / 2, figures: figures.map(figure => figure.dataset.side).join(),
        hidden: figures.every(figure => figure.closest('[aria-hidden=true]')), active: document.querySelector('[aria-current=page]')?.dataset.tab,
        names: document.getAnimations().map(animation => animation.animationName).filter(name => name?.startsWith('nf-tab-fit')).sort().join() };
    });
    assert.equal(seams[tab].active, tab);
    assert.equal(seams[tab].figures, 'him,her');
    assert(seams[tab].hidden, 'figures stay out of the accessibility tree');
    assert.equal(seams[tab].names, 'nf-tab-fit-close,nf-tab-fit-her,nf-tab-fit-him,nf-tab-fit-recede');
    // The page is handed back when the pieces close; the figures then dissolve above a live page.
    await page.waitForFunction(() => document.querySelector('.nf-tab-fit-figures[data-leaving]'));
    assert.equal(await page.evaluate(() => document.elementFromPoint(195, 300) !== document.documentElement), true);
    await settled(page);
    assert.equal(await page.evaluate(() => document.documentElement.getAttribute('style') || ''), '');
  }
  assert(seams.settings.seam < 150 && seams.settings.seam > 78, 'left tab meets on the left, figures fully on screen');
  assert.equal(seams.inbox.seam, 195);
  assert(seams.discover.seam > 240 && seams.discover.seam < 312, 'right tab meets on the right, figures fully on screen');

  // 2. A tap on another tab while the fit plays ends it and still opens that tab.
  let point = await centre(page, 'home');
  const chats = await centre(page, 'chats');
  await page.touchscreen.tap(point.x, point.y);
  await page.waitForFunction(() => document.getAnimations().some(animation => animation.animationName === 'nf-tab-fit-close'));
  assert.equal(await page.evaluate(([x, y]) => document.elementFromPoint(x, y) === document.documentElement, [chats.x, chats.y]), true);
  await page.touchscreen.tap(chats.x, chats.y);
  await page.waitForFunction(() => document.querySelector('[aria-current=page]')?.dataset.tab === 'chats', null, { timeout: 2000 });
  await settled(page);

  // 3. A tap on the page itself during the fit reaches the control under the finger.
  point = await centre(page, 'settings');
  await page.touchscreen.tap(point.x, point.y);
  await page.waitForTimeout(700); // past the hurried window, so the next change plays the fit
  await settled(page);
  point = await centre(page, 'inbox');
  await page.touchscreen.tap(point.x, point.y);
  await page.waitForFunction(() => document.getAnimations().some(animation => animation.animationName === 'nf-tab-fit-close'));
  await page.evaluate(() => { window.__hit = ''; document.addEventListener('click', event => {
    if (!event.isTrusted) window.__hit = event.target.closest('button, a, [role=tab]')?.textContent?.trim() || event.target.tagName; }, true); });
  const control = await page.evaluate(() => {
    const element = [...document.querySelectorAll('.cm-notifications-view button, .cm-notifications-view [role=tab]')]
      .find(item => { const box = item.getBoundingClientRect(); return box.width > 20 && box.top > 60 && box.bottom < 700; });
    const box = element.getBoundingClientRect();
    return { x: box.left + box.width / 2, y: box.top + box.height / 2, text: element.textContent.trim() };
  });
  await page.touchscreen.tap(control.x, control.y);
  await page.waitForFunction(() => window.__hit !== '', null, { timeout: 2000 });
  assert.equal(await page.evaluate(() => window.__hit), control.text);
  await settled(page);
  assert.deepEqual(errors, []);
  await context.close();

  // 4. Reduced motion keeps the plain, immediate change.
  const calm = await open('reduce');
  point = await centre(calm.page, 'home');
  await calm.page.evaluate(() => { window.__fit = false; new MutationObserver(() => {
    if (document.documentElement.hasAttribute('data-nf-tab-fit')) window.__fit = true; }).observe(document.documentElement, { attributes: true }); });
  await calm.page.touchscreen.tap(point.x, point.y);
  await calm.page.waitForFunction(() => document.querySelector('[aria-current=page]')?.dataset.tab === 'home');
  await calm.page.waitForTimeout(200);
  assert.equal(await calm.page.evaluate(() => window.__fit), false);
  assert.deepEqual(calm.errors, []);
  await calm.context.close();
  console.log('tab fit: meeting point', JSON.stringify({ settings: seams.settings.seam, inbox: seams.inbox.seam, discover: seams.discover.seam }), 'taps delivered, reduced motion plain');
} finally {
  await browser.close();
  await server.close();
}
