import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const playwright = createRequire(import.meta.url)(process.env.NISFAYN_PLAYWRIGHT_MODULE || 'playwright');
const engine = process.env.WUDAYN_TOUCH_ENGINE || 'chromium';
const root = fileURLToPath(new URL('../', import.meta.url));
const bundle = await build({
  configFile: false,
  root, logLevel: 'warn',
  build: { write: false, lib: { entry: 'src/mobile/nativeTouch.ts', formats: ['iife'], name: 'WudaynNativeTouch' } },
});
let browser;
try {
  browser = await playwright[engine].launch(engine === 'chromium' ? { channel: 'chrome' } : {});
  const page = await browser.newPage({ viewport: { width: 320, height: 568 }, hasTouch: true });
  page.on('pageerror', error => console.error(error.message));
  await page.setContent(`
    <!doctype html><html dir="rtl"><meta name="viewport" content="width=device-width, initial-scale=1">
    <main class="phone-app"><div id="scroller" data-wd-scroll style="height:200px;overflow:auto"><button data-motion-press id="choice">اختيار</button>
    <p data-wd-selectable>نبذة يمكن نسخها</p><input style="font-size:12px"><img alt="">
    <div data-wd-press-surface><button aria-label="فتح"></button><span><button>تفاصيل</button></span></div>
    <div role="group" aria-haspopup="dialog" class="cm-swipe-message"><div class="cm-bubble"><p data-wd-message-text="available">رسالة</p></div></div>
    <div class="cm-message-focus-snapshot"><div class="cm-bubble"><p data-wd-message-text="available" data-wd-selectable>رسالة</p></div></div>
    <div style="height:800px"></div></div></main>`);
  for (const sheet of ['design.css', 'motion.css', 'arrivalSurfaces.css', 'community/message-actions.css', 'community/message-focus.css', 'mobile/nativeTouch.css']) {
    await page.addStyleTag({ content: await readFile(new URL('../src/' + sheet, import.meta.url), 'utf8') });
  }
  await page.addScriptTag({ content: (Array.isArray(bundle) ? bundle[0] : bundle).output[0].code });
  await page.evaluate(() => {
    window.nativeMode = window.WudaynNativeTouch.initializeNativeTouch;
    window.nativeMode();
    window.activations = 0;
    document.querySelector('#choice').onclick = () => window.activations++;
  });
  const control = page.locator('#choice'), input = page.locator('input');
  const selectable = page.locator('[data-wd-selectable]').first();
  const bubble = page.locator('.cm-swipe-message [data-wd-message-text]');
  const focusBody = page.locator('.cm-message-focus-snapshot [data-wd-message-text]');
  const css = (locator, prop) => locator.evaluate((node, name) => getComputedStyle(node).getPropertyValue(name), prop);
  const selection = async locator => await css(locator, 'user-select') || await css(locator, '-webkit-user-select');
  const suppresses = (locator, name) => locator.evaluate((node, type) =>
    !node.dispatchEvent(new Event(type, { bubbles: true, cancelable: true })), name);
  const pointer = (type, y = 20, extras = {}) => control.dispatchEvent(type,
    { pointerType: 'touch', pointerId: 5, isPrimary: true, button: 0, clientX: 16, clientY: y, ...extras });
  const physicalClick = () => control.dispatchEvent('click', { detail: 1 });
  const activations = () => page.evaluate(() => window.activations);

  assert.equal(await page.locator('html[data-wd-native-touch]').count(), 0);
  assert.equal(await suppresses(control, 'contextmenu'), false);
  assert.equal(await suppresses(page.locator('img'), 'dragstart'), false);
  assert.notEqual(await selection(selectable), 'none');
  assert.notEqual(await selection(bubble), 'none');
  assert.equal(await css(input, 'font-size'), '12px');

  await page.evaluate(() => { window.stopTouch = window.nativeMode(true); });
  assert.equal(await css(control, 'touch-action'), 'manipulation');
  if (await page.evaluate(() => CSS.supports('overscroll-behavior-y', 'contain'))) {
    assert.equal(await css(page.locator('#scroller'), 'overscroll-behavior-y'), 'contain');
  } else console.log(engine, 'does not expose CSS overscroll behavior on this host');
  assert.equal(await css(input, 'font-size'), '16px');
  assert.equal(await selection(selectable), 'text');
  assert.equal(await selection(control), 'none');
  assert.equal(await selection(bubble), 'none');
  assert.equal(await selection(focusBody), 'text');
  assert.equal(await suppresses(selectable, 'contextmenu'), false);
  assert.equal(await suppresses(input, 'contextmenu'), false);
  assert.equal(await suppresses(control, 'contextmenu'), true);
  assert.equal(await suppresses(page.locator('img'), 'dragstart'), true);
  const row = page.locator('[data-wd-press-surface]');
  const background = await css(row, 'background-color');
  if (await page.evaluate(() => CSS.supports('background', 'color-mix(in srgb, red 6%, transparent)'))) {
    await row.locator('> button').dispatchEvent('pointerdown', { pointerType: 'touch', pointerId: 6, isPrimary: true, button: 0 });
    await page.waitForFunction(color => getComputedStyle(document.querySelector('[data-wd-press-surface]')).backgroundColor !== color, background);
    await row.locator('> button').dispatchEvent('pointercancel', { pointerId: 6 });
  }

  await pointer('pointerdown');
  assert.equal(await control.getAttribute('data-wd-pressed'), '');
  if (await page.evaluate(() => CSS.supports('scale', '.98'))) {
    await page.waitForFunction(() => parseFloat(getComputedStyle(document.querySelector('#choice')).scale) < 1);
  }
  await pointer('pointermove', 44);
  assert.equal(await control.getAttribute('data-wd-pressed'), null);
  await pointer('pointerup', 45);
  await physicalClick();
  assert.equal(await activations(), 0);
  for (const cancel of ['pointercancel', 'lostpointercapture', 'scroll', 'second-finger']) {
    await pointer('pointerdown');
    if (cancel === 'scroll') await page.locator('#scroller').dispatchEvent('scroll');
    else if (cancel === 'second-finger') await pointer('pointerdown', 20, { pointerId: 8, isPrimary: false });
    else await pointer(cancel);
    await physicalClick();
    assert.equal(await activations(), 0, cancel);
    assert.equal(await control.getAttribute('data-wd-pressed'), null);
  }
  for (let i = 0; i < 2; i++) await control.tap();
  assert.equal(await activations(), 2);
  await pointer('pointerdown');
  await pointer('pointercancel');
  await control.evaluate(node => node.click());
  assert.equal(await activations(), 3, 'virtual activation after an interrupted touch');
  await control.focus();
  await page.keyboard.press('Space');
  assert.equal(await activations(), 4);
  assert.equal(await css(control, 'outline-style'), 'solid');
  await input.tap();
  await input.fill('اختبار');
  await input.evaluate(node => node.setSelectionRange(1, 3));
  assert.deepEqual(await input.evaluate(node => [node.selectionStart, node.selectionEnd]), [1, 3]);
  await page.evaluate(() => window.stopTouch());
  assert.equal(await suppresses(control, 'contextmenu'), false);
  assert.equal(await page.locator('html[data-wd-native-touch]').count(), 0);
  console.log(engine, 'passed native/web selection, editing, activation, cancellation, focus and teardown');
} finally {
  await browser?.close();
}
