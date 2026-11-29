import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { createServer } from 'vite';

// Real Chat component, fictional source. Pause its responses at the adapter
// boundary while Chromium sends real offline/online events to the application.
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.NISFAYN_PLAYWRIGHT_MODULE || 'playwright');
const fixture = '/tests/fixtures/chat-privacy-qa.tsx';
const dir = '.tmp/native-edge-audit';
await mkdir(dir, {recursive:true});
const server = await createServer({ mode:'demo', configLoader:'runner', cacheDir:dir+'/node_modules/.vite-recovery',
  optimizeDeps:{entries:['tests/fixtures/chat-privacy-qa.html']}, server:{host:'127.0.0.1',port:0,hmr:false} });
let browser;
try {
  await server.listen();
  browser = await chromium.launch({channel:process.env.PLAYWRIGHT_CHANNEL || 'chrome'});
  const context = await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  context.setDefaultTimeout(25000);
  const page = await context.newPage(), faults=[];
  page.on('pageerror', error=>faults.push(error.message));
  await page.route('**/*', route => new URL(route.request().url()).hostname==='127.0.0.1' ? route.continue() : route.abort());
  await page.goto(server.resolvedUrls.local[0]+'tests/fixtures/chat-privacy-qa.html?delivery&case=interruption',{waitUntil:'domcontentloaded',timeout:90000});
  await page.getByRole('button',{name:/فتح المحادثة مع/}).first().click();
  const draft=page.getByRole('textbox',{name:'رسالتك'}), send=page.getByRole('button',{name:'إرسال الرسالة',exact:true});
  await draft.fill('مسودة قبل انقطاع الاتصال');
  await page.waitForFunction(()=>document.querySelector('.cm-chat-compose button[type=submit]')?.disabled===false);

  await page.evaluate(async fixture=>{
    const {source}=await import(fixture);
    const read=source.messageChanges, post=source.send;
    const state=window.interruptionFixture={rowReads:0,sends:0};
    source.messageChanges=async(room,ids)=>{
      const rows=await read(room,ids);
      if(!ids.includes('hello')) return rows;
      if(++state.rowReads===1) {
        await new Promise(resolve=>{state.releaseRead=resolve;});
        return rows;
      }
      return rows.map(row=>row.id==='hello'?{...row,deletedAt:new Date().toISOString()}:row);
    };
    source.send=async(...args)=>{
      state.sends++;
      await new Promise(resolve=>{state.releaseSend=resolve;});
      await post(...args);
      throw new TypeError('Connection lost after commit');
    };
    state.wake=()=>window.dispatchEvent(new CustomEvent('qa-chat-wake',{detail:{kind:'message',requestId:'local-privacy-qa',messageId:'hello'}}));
    state.wake();
  },fixture);
  await page.waitForFunction(()=>typeof window.interruptionFixture.releaseRead==='function');
  await page.evaluate(()=>{for(let i=0;i<8;i++)window.interruptionFixture.wake();window.interruptionFixture.releaseRead();});
  await page.locator('[data-server-id="hello"] .cm-deleted-message').waitFor();
  assert.equal(await page.evaluate(()=>window.interruptionFixture.rowReads),2);

  const text='رسالة تجريبية قبل انقطاع الرد', next='المسودة التالية';
  await draft.fill(text);
  await send.tap();
  await page.waitForFunction(()=>typeof window.interruptionFixture.releaseSend==='function');
  await page.getByLabel('جارٍ الإرسال',{exact:true}).waitFor();
  await draft.fill(next);
  await context.setOffline(true);
  await page.getByText('بانتظار الاتصال',{exact:true}).waitFor();
  assert(await send.isDisabled());
  await page.evaluate(()=>window.interruptionFixture.releaseSend());
  await page.getByRole('button',{name:'إعادة الإرسال',exact:true}).waitFor();
  assert.equal(await page.getByText(text,{exact:true}).count(),1);
  assert.equal(await draft.inputValue(),next);
  await context.setOffline(false);
  await page.getByRole('button',{name:'إعادة الإرسال',exact:true}).waitFor({state:'detached'});
  await page.getByText('بانتظار الاتصال',{exact:true}).waitFor({state:'detached'});
  assert(await send.isEnabled());
  assert.equal(await page.getByText(text,{exact:true}).count(),1);
  assert.equal(await draft.inputValue(),next);
  const stats=await page.evaluate(()=>({rowReads:window.interruptionFixture.rowReads,sendAttempts:window.interruptionFixture.sends}));
  assert.equal(stats.sendAttempts,1);
  assert.deepEqual(faults,[]);
  await writeFile(dir+'/recovery-browser.json',JSON.stringify({
    engine:'mobile Chromium '+browser.version(),fixture:'Fictional member and local chat source',...stats,
    checks:['Eight additional signals for the same row while its authorized read is held produce one follow-up and the deletion is visible.',
      'The pending message is visible before the simulated server completes.',
      'Going offline disables Send and leaves the next draft editable.',
      'A lost response after simulated commit displays a retry control. Reconnecting reconciles the existing bubble without another send.'],
    pageErrors:faults
  },null,2));
  console.log('Chat interruption checks passed',stats);
} finally { await browser?.close(); await server.close(); }
