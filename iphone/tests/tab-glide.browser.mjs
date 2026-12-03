// The tab glide on the real member shell: the header and tab bar stay put, the new tab's
// content slides in from the side its icon sits on, the old content recedes the other way, everything is cleaned up, a touch during it is
// never lost, and reduced motion keeps the plain change.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('../', import.meta.url));
const { chromium } = createRequire(import.meta.url)(process.env.NISFAYN_PLAYWRIGHT_MODULE || 'playwright');
const server = await createServer({ root, configFile: 'vite.config.ts', mode: 'demo', logLevel: 'error',
  cacheDir: 'node_modules/.vite-tab-glide', server: { host: '127.0.0.1', port: 5297, strictPort: true } });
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
    await page.waitForTimeout(600);
    return { context, page, errors };
  }
  const settled = page => page.waitForFunction(() => !document.documentElement.hasAttribute('data-nf-tab-glide') &&
    !document.querySelector('.nf-tab-glide-layer, .nf-tab-glide-sheet, .nf-tab-glide-cap'));
  const centre = async (page, tab) => {
    const box = await page.locator(`button[data-tab="${tab}"]`).boundingBox();
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  };
  const clean = page => page.evaluate(() => {
    const page = document.querySelector('.phone-app main > .screen-content');
    return { position: page.style.position, z: page.style.zIndex, overflow: page.parentElement.style.overflowX,
      width: innerWidth, layers: document.querySelectorAll('.nf-tab-glide-layer, .nf-tab-glide-sheet, .nf-tab-glide-cap').length };
  });
  const resting = { position: '', z: '', overflow: '', width: 390, layers: 0 };

  const { context, page, errors } = await open('no-preference');
  const brands = new Set();
  // 1. Direction follows the tab bar: a tab further left arrives from the left, further right from the right.
  for (const [tab, from] of [['settings', 'left'], ['inbox', 'right'], ['discover', 'right'], ['home', 'left']]) {
    const point = await centre(page, tab);
    await page.touchscreen.tap(point.x, point.y);
    await page.waitForFunction(() => document.documentElement.hasAttribute('data-nf-tab-glide'));
    const seen = await page.evaluate(() => {
      const live = document.querySelector('.phone-app main > .screen-content');
      const old = document.querySelector('.nf-tab-glide-layer > .nf-tab-glide-page');
      const sheet = document.querySelector('.nf-tab-glide-sheet');
      const shift = element => element.getAnimations().map(animation => animation.effect.getKeyframes()
        .map(frame => new DOMMatrix(frame.transform && frame.transform !== 'none' ? frame.transform : 'none').m41))
        .flat().find(value => value !== 0) ?? 0;
      const moves = [...live.children].filter(child => child.tagName !== 'HEADER').map(shift);
      const header = live.querySelector(':scope > header');
      const brand = header?.querySelector('.nisfayn-brand')?.getBoundingClientRect();
      // Ambient loops (the membership badge's slow sheen) are not part of the switch.
      return { start: shift(sheet), body: [...new Set(moves)], headerAnimations: header ? header.getAnimations({ subtree: true }).filter(animation => Number.isFinite(animation.effect.getComputedTiming().iterations)).length : 0,
        // A new unread count may still pop on its badge: that is news, not part of the switch.
        footerAnimations: document.querySelector('.mi-tabbar').getAnimations({ subtree: true }).filter(animation => animation.animationName !== 'nf-badge-pop').length,
        brand: brand ? [brand.left, brand.top, brand.width].map(Math.round).join() : '',
        sheetTop: Math.round(sheet.getBoundingClientRect().top), headerBottom: Math.round(header?.getBoundingClientRect().bottom ?? 0),
        away: [...new Set([...old.children].filter(child => child.tagName !== 'HEADER').map(child => Math.round(shift(child) * 10) / 10))],
        old: old.closest('[aria-hidden=true]') !== null && old.closest('.nf-tab-glide-layer').inert,
        width: innerWidth, active: document.querySelector('[aria-current=page]')?.dataset.tab };
    });
    assert.equal(seen.active, tab);
    assert.equal(seen.start, from === 'left' ? -390 : 390, `${tab} slides in from the ${from}`);
    assert.deepEqual(seen.body, [seen.start], 'everything under the header slides together');
    assert.equal(seen.headerAnimations, 0, 'the header does not animate');
    assert.equal(seen.footerAnimations, 0, 'the tab bar does not animate');
    brands.add(seen.brand);
    assert.equal(seen.sheetTop, seen.headerBottom, 'the new content arrives under the header');
    assert.deepEqual(seen.away, [from === 'left' ? 117 : -117], `the old content eases away from ${tab}`);
    assert(seen.old, 'the old copy is inert and hidden from assistive technology');
    assert.equal(seen.width, 390, 'the slide never widens the page');
    await settled(page);
    assert.deepEqual(await clean(page), resting);
  }

  assert.equal(brands.size, 1, 'the emblem sits at the same place in every tab header');

  // 2. A tap on another tab while the glide plays ends it and opens that tab.
  let point = await centre(page, 'settings');
  const chats = await centre(page, 'chats');
  await page.touchscreen.tap(point.x, point.y);
  await page.waitForFunction(() => document.documentElement.hasAttribute('data-nf-tab-glide'));
  await page.touchscreen.tap(chats.x, chats.y);
  await page.waitForFunction(() => document.querySelector('[aria-current=page]')?.dataset.tab === 'chats', null, { timeout: 2000 });
  await settled(page);
  assert.deepEqual(await clean(page), resting);

  // 3. A tap on the page during the glide ends it and reaches the control under the finger.
  point = await centre(page, 'inbox');
  await page.touchscreen.tap(point.x, point.y);
  await page.waitForFunction(() => document.documentElement.hasAttribute('data-nf-tab-glide'));
  await page.evaluate(() => { window.__hit = ''; document.addEventListener('click', event => {
    window.__hit = event.target.closest('button, a, [role=tab]')?.textContent?.trim() || event.target.tagName; }, true); });
  const control = await page.evaluate(() => {
    const element = [...document.querySelectorAll('.phone-app main .cm-notifications-view :is(button, [role=tab])')]
      .find(item => { const box = item.getBoundingClientRect(); return box.width > 20 && box.top > 60 && box.bottom < 700; });
    // Where the control will be once the content has arrived: it is still sliding in.
    const page = element.closest('.screen-content');
    const shift = new DOMMatrix(getComputedStyle([...page.children].find(child => child.contains(element))).transform).m41;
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
  await calm.page.evaluate(() => { window.__glide = false; new MutationObserver(() => {
    if (document.documentElement.hasAttribute('data-nf-tab-glide')) window.__glide = true; }).observe(document.documentElement, { attributes: true }); });
  await calm.page.touchscreen.tap(point.x, point.y);
  await calm.page.waitForFunction(() => document.querySelector('[aria-current=page]')?.dataset.tab === 'home');
  await calm.page.waitForTimeout(200);
  assert.equal(await calm.page.evaluate(() => window.__glide), false);
  assert.deepEqual(calm.errors, []);
  await calm.context.close();
  console.log('tab glide: direction follows the tab bar, cleaned up, taps delivered, reduced motion plain');
} finally {
  await browser.close();
  await server.close();
}
