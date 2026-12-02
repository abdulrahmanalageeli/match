import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('../', import.meta.url));
const pictures = new URL('../.tmp/chat-composer/', import.meta.url);
await mkdir(pictures, { recursive: true });
const { chromium } = createRequire(import.meta.url)(process.env.NISFAYN_PLAYWRIGHT_MODULE || 'playwright');
const server = await createServer({ root, cacheDir: 'node_modules/.vite-chat-composer',
  optimizeDeps: { entries: ['tests/fixtures/chat-privacy-qa.html'] }, server: { host: '127.0.0.1', port: 0, hmr: false } });
await server.listen();
let browser;
try {
  browser = await chromium.launch({ channel: 'chrome' });
  const page = await browser.newPage({ viewport: { width: 393, height: 852 }, locale: 'ar-SA', isMobile: true, hasTouch: true });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
  await page.addInitScript(() => {
    const start = Date.UTC(2025, 0, 8, 9);
    const history = Array.from({ length: 100 }, (_, i) => ({
      id: 'history-' + i, body: 'رسالة سابقة ' + i, sender: i % 2 ? 'reham' : 'abdulrahman',
      createdAt: new Date(start + i * 60000).toISOString(),
    }));
    localStorage.setItem('nisfayn-local-chat-privacy-qa-composer', JSON.stringify(history));
    // Count timestamp formatting of one known bubble as an observable history render.
    const original = Object.getOwnPropertyDescriptor(Intl.DateTimeFormat.prototype, 'format');
    window.historyFormats = 0;
    Object.defineProperty(Intl.DateTimeFormat.prototype, 'format', { ...original, get() {
      const format = original.get.call(this);
      return value => { if (Number(value) === start) window.historyFormats++; return format(value); };
    } });
  });
  const openChat = page.getByRole('button', { name: /فتح المحادثة مع/ });
  const draft = page.getByRole('textbox', { name: 'رسالتك' });
  const send = page.getByRole('button', { name: 'إرسال الرسالة' });
  await page.goto(server.resolvedUrls.local[0] + 'tests/fixtures/chat-privacy-qa.html?case=composer&feedback');
  await openChat.click({ timeout: 90000 });
  await page.locator('[data-server-id="history-99"]').waitFor();
  const log = page.getByRole('log');
  const feedback = page.locator('.wf-window');
  const plan = page.locator('.cm-chat-plan');
  const compose = page.locator('.cm-chat-compose');
  await plan.locator('.cm-agreement-summary button').waitFor();
  await feedback.waitFor();
  assert.equal(await plan.locator('.cm-agreement-pending, .wf-window').count(), 0);
  await log.evaluate(el => { el.scrollTop = el.scrollHeight; });
  const bubble = page.locator('[data-server-id="history-99"] .cm-bubble p');
  // Selection is switched off by the iOS shell's native-touch styles; apply its flag for these style checks only.
  await page.evaluate(() => document.documentElement.setAttribute('data-wd-native-touch', ''));
  assert.equal(await bubble.evaluate(el => getComputedStyle(el).userSelect), 'none');
  assert.equal(await page.locator('.cm-chat-head strong').first().evaluate(el => getComputedStyle(el).userSelect), 'none');
  assert.equal(await send.evaluate(el => getComputedStyle(el).webkitTapHighlightColor), 'rgba(0, 0, 0, 0)');
  assert.equal(await draft.evaluate(el => getComputedStyle(el).userSelect), 'text');
  const bounds = await bubble.boundingBox();
  await page.mouse.move(bounds.x + bounds.width - 2, bounds.y + bounds.height / 2);
  await page.mouse.down();
  await page.mouse.move(bounds.x + 2, bounds.y + bounds.height / 2, {steps: 8});
  await page.mouse.up();
  assert.equal(await page.evaluate(() => getSelection()?.toString()), '');
  await page.evaluate(() => document.documentElement.removeAttribute('data-wd-native-touch'));
  const initialTop = (await compose.boundingBox()).y;
  await feedback.locator('summary').click();
  await page.waitForFunction(() => {
    const log = document.querySelector('.cm-chat-log');
    return log.scrollHeight - log.scrollTop - log.clientHeight <= 1;
  });
  assert.equal((await compose.boundingBox()).y, initialTop, 'Opening feedback displaced the composer');
  const panel = await feedback.boundingBox();
  assert.ok(panel.width > 320, 'Feedback form must have room for Arabic labels');
  await draft.focus();
  await page.setViewportSize({width:393, height:480});
  await page.waitForSelector('html[data-nf-chat-keyboard]');
  assert.equal(await plan.isVisible(), false, 'A quiet journey must give its space to the keyboard-open chat');
  const keyboardCompose = await compose.boundingBox();
  assert.ok(Math.abs(keyboardCompose.y + keyboardCompose.height - 480) <= 1);
  assert.ok((await log.boundingBox()).height > 80);
  assert.equal(await feedback.isVisible(), false);
  await page.addStyleTag({content:'#qa-result { display: none !important; }'});
  await page.screenshot({path:fileURLToPath(new URL('keyboard.png', pictures))});
  await page.setViewportSize({width:393, height:852});
  await draft.blur();
  await plan.waitFor();
  await feedback.locator('summary').click();
  await draft.fill('مسودة');
  await page.waitForFunction(() => !document.querySelector('.cm-reading-restore'));
  await draft.focus();
  assert.ok(await page.evaluate(() => window.historyFormats > 0), 'History-render probe must see the mounted message');
  await page.evaluate(() => { window.historyFormats = 0; });
  for (const character of ' من رهام') await page.keyboard.insertText(character);
  assert.equal(await draft.inputValue(), 'مسودة من رهام');
  const formats = await page.evaluate(() => window.historyFormats);
  await page.locator('.cm-chat-compose').screenshot({ path: fileURLToPath(new URL('typing.png', pictures)) });

  await page.evaluate(() => {
    const key = 'nisfayn-local-chat-privacy-qa-composer';
    const rows = JSON.parse(localStorage.getItem(key));
    rows.push({ id: 'during-draft', body: 'رسالة أثناء الكتابة', sender: 'abdulrahman', createdAt: new Date().toISOString() });
    localStorage.setItem(key, JSON.stringify(rows));
    window.dispatchEvent(new StorageEvent('storage', { key }));
  });
  await page.locator('[data-server-id="during-draft"]').waitFor();
  assert.equal(await draft.inputValue(), 'مسودة من رهام');
  await page.getByRole('button', { name: 'رجوع', exact: true }).click();
  await openChat.click();
  await draft.waitFor();
  assert.equal(await draft.inputValue(), 'مسودة من رهام');
  await draft.fill('م'.repeat(851));
  await page.locator('.cm-count').waitFor();
  await draft.fill('مسودة من رهام');
  await send.click();
  await page.locator('.cm-bubble.self p').filter({ hasText: 'مسودة من رهام' }).waitFor();
  assert.equal(await draft.inputValue(), '');
  assert.ok(await send.isDisabled());
  assert.deepEqual(errors, []);
  assert.equal(formats, 0, 'Typing re-rendered the chat history');
  console.log('100 messages, zero history renders during typing. Incoming message, draft recovery, counter and send passed.');

  const gallery = new URL('../.tmp/chat-interface-audit/', import.meta.url);
  await mkdir(gallery,{recursive:true});
  const shot = name => page.screenshot({path:fileURLToPath(new URL(name+'.png',gallery)),animations:'disabled'});
  await page.setViewportSize({width:390,height:844});
  await page.goto(server.resolvedUrls.local[0] + 'tests/fixtures/chat-privacy-qa.html?case=audit-short&actor=abdulrahman&missedCall');
  await openChat.click();
  await page.locator('.cm-message-photo img').waitFor();
  await page.locator('.cm-once-photo').waitFor();
  await page.addStyleTag({content:'#qa-result {display:none!important}'});
  await page.waitForFunction(() => {
    const log=document.querySelector('.cm-chat-log'), last=log?.querySelector('[data-row-id="regular"]');
    return last && Math.abs(log.getBoundingClientRect().bottom-last.getBoundingClientRect().bottom) <= 12;
  });
  await shot('after-short');
  await page.getByRole('button',{name:/^مسار التعارف:/}).click();
  await page.getByRole('heading',{name:'مسار التعارف',exact:true}).waitFor();

  await page.addInitScript(() => {
    const start=Date.UTC(2025,0,8,9);
    const rows=Array.from({length:120},(_,i)=>({id:'audit-'+i,sender:Math.floor(i/3)%2?'reham':'abdulrahman',body:'رسالة سابقة '+i,createdAt:new Date(start+i*60000).toISOString()}));
    localStorage.setItem('nisfayn-local-chat-privacy-qa-audit-history',JSON.stringify(rows));
  });
  await page.goto(server.resolvedUrls.local[0] + 'tests/fixtures/chat-privacy-qa.html?case=audit-history&paginate');
  await openChat.click();
  const row = id => page.locator('[data-row-id="'+id+'"]');
  await row('audit-119').waitFor();
  await page.addStyleTag({content:'#qa-result {display:none!important}'});
  assert.equal(await log.locator('[data-row-id]').count(),50);
  assert.ok(await log.locator('[data-joined]').count()>10);
  const waitForLatest = () => page.waitForFunction(() => {
    const log = document.querySelector('.cm-chat-log');
    return log && log.scrollHeight - log.scrollTop - log.clientHeight <= 2;
  });
  await waitForLatest();
  await shot('after-long');
  await page.getByRole('textbox',{name:'رسالتك'}).focus();
  await page.setViewportSize({width:390,height:480});
  await page.waitForSelector('html[data-nf-chat-keyboard]');
  await waitForLatest();
  await shot('after-long-keyboard');
  await page.getByRole('textbox',{name:'رسالتك'}).blur();
  await page.setViewportSize({width:390,height:844});
  await page.waitForSelector('html[data-nf-chat-keyboard]',{state:'detached'});
  await waitForLatest();
  const offset = async id => (await row(id).locator('.cm-bubble').boundingBox()).y - (await log.boundingBox()).y;
  await log.evaluate(el=>{el.scrollTop=0;});
  const loadOlder = page.getByRole('button',{name:'تحميل رسائل أقدم'});
  // Let Playwright's own pre-click scroll happen first, so the baseline matches what the click sees.
  await loadOlder.hover();
  const originalTop = await offset('audit-70');
  await loadOlder.click();
  await row('audit-20').waitFor();
  assert.ok(Math.abs(await offset('audit-70')-originalTop)<3, 'prepending history must keep the visible row at the same offset');
  await log.evaluate(el=>{const target=el.querySelector('[data-row-id="audit-90"]'); el.scrollTop += target.getBoundingClientRect().top-el.getBoundingClientRect().top-10;});
  const beforeIncoming = await offset('audit-90');
  await page.evaluate(() => {
    const key='nisfayn-local-chat-privacy-qa-audit-history', rows=JSON.parse(localStorage.getItem(key));
    const oldValue=JSON.stringify(rows);
    rows.push({id:'audit-incoming',sender:'abdulrahman',body:'وصلتني رسالتك',createdAt:new Date().toISOString()});
    localStorage.setItem(key,JSON.stringify(rows));
    window.dispatchEvent(new StorageEvent('storage',{key,oldValue,newValue:JSON.stringify(rows)}));
  });
  await row('audit-incoming').waitFor();
  assert.ok(Math.abs(await offset('audit-90')-beforeIncoming)<3, 'incoming messages must not move someone reading earlier history');
  await page.getByRole('button',{name:'رجوع',exact:true}).click();
  await openChat.click();
  await row('audit-90').waitFor();
  await page.waitForFunction(()=>!document.querySelector('.cm-reading-restore'));
  assert.ok(Math.abs(await offset('audit-90')-beforeIncoming)<3, 'reopening should restore the anchored row in the recent page');
  assert.deepEqual(errors,[]);
  console.log('Short media thread, acquaintance journey, 50-row pagination, new arrivals while reading, and reopening passed.');
} finally {
  await browser?.close();
  await server.close();
}
