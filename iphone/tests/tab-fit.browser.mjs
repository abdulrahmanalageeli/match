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
    !document.querySelector('.nf-tab-fit-layer'));
  const playing = page => page.waitForFunction(() => document.querySelector('.nf-tab-fit-figures'));
  const centre = async (page, tab) => {
    const box = await page.locator(`button[data-tab="${tab}"]`).boundingBox();
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  };
  const clean = page => page.evaluate(() => {
    const page = document.querySelector('.phone-app main > .screen-content');
    return { mask: page.style.maskImage || page.style.webkitMaskImage || '', position: page.style.position, z: page.style.zIndex,
      visibility: page.style.visibility, overflow: page.parentElement.style.overflowX, width: innerWidth,
      mains: document.querySelectorAll('.phone-app > main').length + document.querySelectorAll('.nf-tab-fit-layer').length };
  });

  const { context, page, errors } = await open('no-preference');
  // 1. Two real halves of the new screen meet over the tab: left tab on the left, middle in the middle, right on the right.
  const seams = {};
  for (const tab of ['settings', 'inbox', 'discover']) {
    const point = await centre(page, tab);
    await page.touchscreen.tap(point.x, point.y);
    await playing(page);
    seams[tab] = await page.evaluate(() => {
      const figures = document.querySelector('.nf-tab-fit-figures');
      const layers = [...document.querySelectorAll('.nf-tab-fit-layer')];
      const live = document.querySelector('.phone-app main > .screen-content');
      return { seam: parseFloat(figures.style.left) + parseFloat(figures.style.width) / 2,
        figures: [...figures.querySelectorAll('img')].map(image => image.dataset.side).join(),
        hidden: layers.every(layer => layer.getAttribute('aria-hidden') === 'true' && layer.inert !== false),
        copies: layers.filter(layer => layer.querySelector('.nf-tab-fit-page')).length,
        liveCut: Boolean(live.style.maskImage || live.style.webkitMaskImage), width: innerWidth,
        active: document.querySelector('[aria-current=page]')?.dataset.tab };
    });
    assert.equal(seams[tab].active, tab);
    assert.equal(seams[tab].figures, 'him,her');
    assert(seams[tab].hidden, 'copies and figures stay out of the accessibility tree');
    assert.equal(seams[tab].copies, 2, 'the old screen and her half');
    assert(seams[tab].liveCut, 'the live page is his half');
    assert.equal(seams[tab].width, 390, 'the sliding halves never widen the page');
    await settled(page);
    assert.deepEqual(await clean(page), { mask: '', position: '', z: '', visibility: '', overflow: '', width: 390, mains: 1 });
  }
  assert(seams.settings.seam < 150 && seams.settings.seam > 78, 'left tab meets on the left, figures fully on screen');
  assert.equal(seams.inbox.seam, 195);
  assert(seams.discover.seam > 240 && seams.discover.seam < 312, 'right tab meets on the right, figures fully on screen');

  // 2. A tap on another tab while the fit plays ends it and opens that tab.
  let point = await centre(page, 'home');
  const chats = await centre(page, 'chats');
  await page.touchscreen.tap(point.x, point.y);
  await playing(page);
  await page.touchscreen.tap(chats.x, chats.y);
  await page.waitForFunction(() => document.querySelector('[aria-current=page]')?.dataset.tab === 'chats', null, { timeout: 2000 });
  await settled(page);
  assert.deepEqual(await clean(page), { mask: '', position: '', z: '', visibility: '', overflow: '', width: 390, mains: 1 });

  // 3. A tap on the page itself during the fit ends it and reaches the control under the finger.
  point = await centre(page, 'inbox');
  await page.touchscreen.tap(point.x, point.y);
  await playing(page);
  await page.evaluate(() => { window.__hit = ''; document.addEventListener('click', event => {
    window.__hit = event.target.closest('button, a, [role=tab]')?.textContent?.trim() || event.target.tagName; }, true); });
  const control = await page.evaluate(() => {
    const element = [...document.querySelectorAll('.phone-app main .cm-notifications-view :is(button, [role=tab])')]
      .find(item => { const box = item.getBoundingClientRect(); return box.width > 20 && box.top > 60 && box.bottom < 700; });
    // Where the control will be once the halves lock: the live half is still sliding in.
    const shift = new DOMMatrix(getComputedStyle(element.closest('.screen-content')).transform).m41;
    const box = element.getBoundingClientRect();
    return { x: box.left - shift + box.width / 2, y: box.top + box.height / 2, text: element.textContent.trim() };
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
  console.log('tab fit: two halves meet at', JSON.stringify({ settings: seams.settings.seam, inbox: seams.inbox.seam, discover: seams.discover.seam }), 'taps delivered, reduced motion plain');
} finally {
  await browser.close();
  await server.close();
}
