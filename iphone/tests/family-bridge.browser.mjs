// Family Bridge on a synthetic in-memory room: the member invites from the
// introduction, the room opens when both sides invited, and a relative joins
// with only a name. No accounts, network or real invitations.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.NISFAYN_PLAYWRIGHT_MODULE || 'playwright');
const output = resolve(root, '.tmp/family/after'); await mkdir(output, { recursive: true });
const server = await createServer({ root, mode: 'demo', configFile: resolve(root, 'vite.config.ts'), cacheDir: resolve(root, 'node_modules/.vite-family-bridge'),
  server: { host: '127.0.0.1', port: 0, hmr: false }, optimizeDeps: { entries: ['tests/fixtures/family-bridge-qa.html'] },
  plugins: [{ name: 'family-client-fixture', enforce: 'pre', async resolveId(id, importer) {
    if (importer && /src[\\/]family[\\/]/.test(importer) && /^\.\/client(\.ts)?$/.test(id)) return resolve(root, 'tests/fixtures/family-client-qa.ts');
  } }] });
let browser; const errors = [];
try {
  await server.listen();
  const base = `http://127.0.0.1:${server.httpServer.address().port}/tests/fixtures/family-bridge-qa.html`;
  browser = await chromium.launch({ channel: 'chrome', headless: true });
  async function open(query, width = 390, height = 844) {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ar-SA' });
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
    await page.goto(base + '?' + query, { waitUntil: 'networkidle' }); await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(700);
    return page;
  }
  const shot = (page, name, width = 390) => page.screenshot({ path: resolve(output, `${name}-${width}.png`) });

  // Member: empty majlis → invite father → link sheet (no Web Share in headless) → waiting seat.
  let page = await open('preset=empty&controls');
  await page.getByRole('heading', { name: 'غرفة الأهل' }).waitFor();
  assert.equal(await page.locator('.fs-side').first().locator('.fs-seat[data-kind="open"]').count(), 1);
  assert.equal(await page.locator('.fs-side').first().locator('.fs-seat[data-kind="empty"]').count(), 2);
  assert.equal(await page.locator('.fs-side').nth(1).locator('h2').innerText(), 'أهل سارة');
  await shot(page, 'member-empty');
  await page.getByRole('button', { name: 'ادعُ أحدًا من أهلك' }).first().click();
  await page.getByRole('radio', { name: 'أبي' }).click(); await page.waitForTimeout(350);
  assert.equal(await page.getByRole('radio', { name: 'أبي' }).evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(84, 21, 42)', 'the chosen relation reads as selected');
  await shot(page, 'member-picker');
  await page.getByRole('button', { name: 'أرسل الرابط' }).click();
  const link = page.getByRole('textbox', { name: 'رابط الدعوة' }); await link.waitFor();
  assert.match(await link.inputValue(), /^https:\/\/[^/]+\/\?family=1#invite=[0-9a-f]{64}$/);
  await shot(page, 'member-link');
  await page.getByRole('button', { name: 'إغلاق' }).click(); await page.waitForTimeout(400);
  assert.match(await page.locator('.fs-seat[data-kind="waiting"]').first().innerText(), /الأب[\s\S]*لم يفتح الرابط بعد/);
  assert.match(await page.locator('.fs-status').innerText(), /أبلغنا سارة/);
  await shot(page, 'member-waiting');
  // The relative joins; the other side invites; the room opens.
  await page.getByRole('button', { name: 'انضمام قريب مدعو' }).click(); await page.getByRole('button', { name: 'دعوة من الطرف الآخر' }).click();
  await page.waitForTimeout(6500);
  await page.getByRole('button', { name: /فتح غرفة الأهل/ }).waitFor();
  await shot(page, 'member-open');
  await page.getByRole('button', { name: /فتح غرفة الأهل/ }).click(); await page.locator('.fb-chat').waitFor();
  await page.getByRole('textbox', { name: 'رسالتك إلى الأسرة' }).fill('حياكم الله جميعًا');
  await page.getByRole('button', { name: 'إرسال رسالة إلى الأسرة' }).click(); await page.getByText('حياكم الله جميعًا').waitFor();
  await page.getByRole('button', { name: 'تفاصيل الغرفة والمشاركون' }).click(); await page.waitForTimeout(500);
  assert.equal(await page.getByRole('button', { name: 'إيقاف مشاركة الأهل' }).count(), 1);
  assert.equal(await page.getByText('مغادرة المساحة لنفسي').count(), 0, 'members are always in the room');
  await page.close();

  // A fuller majlis at every width; removing one relative keeps the room.
  for (const [width, height] of [[320, 568], [375, 667], [390, 844], [430, 932]]) {
    page = await open('preset=full', width, height);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    assert(overflow <= 0, `no sideways scroll at ${width}`);
    await shot(page, 'member-full', width);
    if (width === 390) {
      await page.getByRole('button', { name: /أبو فهد، الأب/ }).click(); await page.getByRole('button', { name: 'إزالة' }).click();
      await page.getByText('أُزيل أبو فهد من الغرفة.').waitFor();
      assert.equal(await page.getByRole('button', { name: /فتح غرفة الأهل/ }).count(), 1);
    }
    await page.close();
  }
  page = await open('preset=peer'); assert.match(await page.locator('.fs-status').innerText(), /وصلتك دعوة لإشراك الأهل من سارة/); await shot(page, 'member-peer'); await page.close();

  // Relative: name only → waiting → opens when the other side invites.
  for (const width of [320, 390]) {
    page = await open('as=relative&preset=invite', width, width === 320 ? 568 : 844);
    await page.getByRole('heading', { name: 'انضم إلى غرفة الأهل' }).waitFor();
    await shot(page, 'relative-invite', width);
    if (width === 390) {
      await page.getByRole('textbox', { name: /اسمك كما يظهر للعائلة/ }).fill('أبو فهد');
      await page.getByRole('button', { name: 'انضمام إلى الغرفة' }).click();
      await page.getByText(/انضممت. تفتح الغرفة عندما/).waitFor(); await page.waitForTimeout(400);
      await shot(page, 'relative-waiting');
      await page.evaluate(() => { const shared = window.__familyWorld.world; shared.peerInvited = true; });
      await page.locator('.fb-chat').waitFor({ timeout: 9000 });
      await shot(page, 'relative-room');
    }
    await page.close();
  }
  page = await open('as=relative&preset=used'); await page.getByRole('heading', { name: 'انتهت صلاحية هذا الرابط' }).waitFor(); await shot(page, 'relative-used'); await page.close();
  assert.deepEqual(errors, []);
  console.log('family bridge: member invite, link, waiting, open room, removal, stop control, relative join and expired link verified');
} finally { await browser?.close(); await server.close(); }
