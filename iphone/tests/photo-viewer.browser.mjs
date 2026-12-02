// Profile photo viewer on the real MemberProfile with bundled fictional portraits; no production requests.
// Drives real touch input: open from the portrait, swipe, double-tap and pinch zoom, pan, tap to hide
// controls, pull down to close, keyboard and Escape, and the reduced-motion path.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createServer } from 'vite';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.NISFAYN_PLAYWRIGHT_MODULE || 'playwright');
const root = process.cwd();
const server = await createServer({ root, configFile: 'vite.config.ts', mode: 'demo', logLevel: 'error', cacheDir: 'node_modules/.vite-photo-viewer',
  optimizeDeps: { entries: ['tests/fixtures/photo-viewer-qa.html'] }, server: { host: '127.0.0.1', port: 5296, strictPort: true } });
await server.listen();
let browser;
try {
  browser = await chromium.launch({ channel: 'chrome' });
  async function open(query = '', options = {}) {
    const page = await browser.newPage({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ar-SA', ...options });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', route => ['127.0.0.1', 'localhost'].includes(new URL(route.request().url()).hostname) || route.request().url().startsWith('data:') ? route.continue() : route.abort());
    await page.goto('http://127.0.0.1:5296/tests/fixtures/photo-viewer-qa.html' + query, { waitUntil: 'domcontentloaded', timeout: 90000 });
    await page.locator('.mp-portrait-open').or(page.locator('.mp-portrait')).first().waitFor({ timeout: 90000 });
    await page.waitForTimeout(900);
    const cdp = await page.context().newCDPSession(page);
    const touch = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
    const drag = async (x0, y0, x1, y1, steps = 12) => {
      await touch('touchStart', [[x0, y0]]);
      for (let k = 1; k <= steps; k++) { await touch('touchMove', [[x0 + (x1 - x0) * k / steps, y0 + (y1 - y0) * k / steps]]); await page.waitForTimeout(12); }
      await touch('touchEnd', []);
    };
    const tap = async (x, y) => { await touch('touchStart', [[x, y]]); await touch('touchEnd', []); };
    const doubleTap = async (x, y) => { await tap(x, y); await page.waitForTimeout(80); await tap(x, y); await page.waitForTimeout(450); };
    const scale = () => page.evaluate(() => new DOMMatrix(getComputedStyle(document.querySelector('.pv-slide:not([aria-hidden]) .pv-zoom')).transform).a);
    const count = () => page.locator('.pv-count').textContent();
    return { page, errors, touch, drag, tap, doubleTap, scale, count };
  }

  const v = await open();
  const { page } = v;
  // Opens out of the portrait: the first frames are at the thumbnail's size, then full width.
  await page.evaluate(() => { window.__widths = []; const t0 = performance.now(); const tick = () => { const img = document.querySelector('.pv-slide:not([aria-hidden]) img'); if (img) window.__widths.push(img.getBoundingClientRect().width); if (performance.now() - t0 < 700) requestAnimationFrame(tick); }; requestAnimationFrame(tick); });
  await page.locator('.mp-portrait-open').click();
  await page.waitForTimeout(800);
  const widths = await page.evaluate(() => window.__widths);
  assert(widths[0] < 250 && widths.at(-1) > 380, `opens from the portrait (${Math.round(widths[0])} → ${Math.round(widths.at(-1))})`);
  assert.equal(await page.locator('.pv-strip button').count(), 4, 'portrait and three gallery photos in one viewer');
  assert.equal(await v.count(), '١ من ٤');
  assert(await page.locator('.pv-close').evaluate(el => el.getBoundingClientRect().height >= 44), 'close target is at least 44pt');

  await v.drag(120, 420, 330, 420); await page.waitForTimeout(600);
  assert.equal(await v.count(), '٢ من ٤', 'in Arabic, a swipe to the right goes to the next photo');
  await v.drag(330, 420, 120, 420); await page.waitForTimeout(600);
  assert.equal(await v.count(), '١ من ٤');
  await v.drag(330, 420, 260, 420, 6); await page.waitForTimeout(500);
  assert.equal(await v.count(), '١ من ٤', 'a short slow swipe returns to the same photo');
  await v.drag(330, 420, 120, 420); await page.waitForTimeout(600);
  assert.equal(await v.count(), '١ من ٤', 'nothing before the first photo');

  await v.doubleTap(196, 400);
  assert.equal(await v.scale(), 2.5, 'double tap zooms in');
  await v.drag(196, 400, 100, 300); await page.waitForTimeout(600);
  assert.equal(await v.count(), '١ من ٤', 'dragging a zoomed photo pans it instead of paging');
  await v.doubleTap(196, 400);
  assert.equal(await v.scale(), 1, 'double tap again zooms out');
  await v.touch('touchStart', [[160, 420], [230, 420]]);
  for (let k = 1; k <= 10; k++) { await v.touch('touchMove', [[160 - 6 * k, 420], [230 + 6 * k, 420]]); await page.waitForTimeout(12); }
  await v.touch('touchEnd', []); await page.waitForTimeout(500);
  assert((await v.scale()) > 2, 'pinch zooms');
  await v.doubleTap(196, 400);

  await v.tap(196, 400); await page.waitForTimeout(450);
  assert.equal(await page.locator('.pv-viewer[data-chrome]').count(), 0, 'one tap hides the controls');
  await v.tap(196, 400); await page.waitForTimeout(450);
  assert.equal(await page.locator('.pv-viewer[data-chrome]').count(), 1, 'another tap brings them back');

  await v.drag(196, 400, 196, 450, 5); await page.waitForTimeout(500);
  assert.equal(await page.locator('dialog.pv-viewer').count(), 1, 'a short pull springs back');
  assert.equal(await v.scale(), 1);
  await v.drag(196, 400, 196, 640); await page.waitForTimeout(700);
  assert.equal(await page.locator('dialog.pv-viewer').count(), 0, 'a long pull down closes');
  assert.equal(await page.locator('[data-pv-hidden]').count(), 0, 'the portrait is visible again');

  await page.locator('.pg-section').scrollIntoViewIfNeeded(); await page.waitForTimeout(800);
  await page.locator('.pg-open').nth(1).click(); await page.waitForTimeout(700);
  assert.equal(await v.count(), '٣ من ٤', 'a gallery photo opens at its own place after the portrait');
  await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(600);
  assert.equal(await v.count(), '٤ من ٤', 'arrow keys page');
  await page.keyboard.press('Escape'); await page.waitForTimeout(600);
  assert.equal(await page.locator('dialog.pv-viewer').count(), 0, 'Escape closes');
  assert.deepEqual(v.errors, []);
  await page.close();

  const reduced = await open('', { reducedMotion: 'reduce' });
  assert.deepEqual(await reduced.page.evaluate(() => document.getAnimations().map(a => a.animationName).filter(Boolean)), [], 'no entrance motion with reduced motion');
  await reduced.page.locator('.mp-portrait-open').click(); await reduced.page.waitForTimeout(300);
  assert.equal(await reduced.page.locator('dialog.pv-viewer[open]').count(), 1);
  await reduced.page.keyboard.press('Escape'); await reduced.page.waitForTimeout(300);
  assert.equal(await reduced.page.locator('dialog.pv-viewer').count(), 0);
  await reduced.page.close();

  const single = await open('?noGallery');
  await single.page.locator('.mp-portrait-open').click(); await single.page.waitForTimeout(600);
  assert.equal(await single.page.locator('.pv-strip, .pv-count').count(), 0, 'one photo: no counter or thumbnails');
  assert(await single.page.locator('.pv-close').evaluate(el => el.getBoundingClientRect().left < 40), 'close stays in the corner without a counter');
  await single.page.close();

  const privatePortrait = await open('?noPortrait');
  assert.equal(await privatePortrait.page.locator('.mp-portrait-open').count(), 0, 'a private placeholder never opens');
  await privatePortrait.page.close();
  console.log('PASS profile photo viewer: open morph, paging, zoom, pan, controls, pull to close, keyboard, reduced motion, single and private photos');
} finally {
  await browser?.close();
  await server.close();
}
