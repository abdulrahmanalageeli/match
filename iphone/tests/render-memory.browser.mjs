// Local, fictional data. Set PLAYWRIGHT_MODULE for an already installed browser runner.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const out = resolve(root, '.tmp/native-edge-audit');
const baseline = process.env.WUDAYN_SWIPE_BASELINE;
const discoveryBaseline = process.env.WUDAYN_DISCOVERY_BASELINE;
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const server = await createServer({ root, mode: 'demo', envFile: false, configLoader: 'runner',
  cacheDir: resolve(out, 'node_modules', baseline ? '.vite-render-before' : '.vite-render-after'), server: { host: '127.0.0.1', port: 0, hmr: false, watch: null }, logLevel: 'error',
  plugins: [{ name: 'optional-baselines', enforce: 'pre', load: id => {
    const file = id.replaceAll('\\', '/');
    if(baseline && file.endsWith('/src/community/SwipeReply.tsx'))return readFile(baseline,'utf8');
    if(discoveryBaseline && file.endsWith('/src/community/Community.tsx'))return readFile(discoveryBaseline,'utf8');
  } }],
  optimizeDeps: { entries: [], include: ['react','react-dom/client','react/jsx-runtime','@capacitor/core','@supabase/supabase-js','lucide-react','react-native-reanimated','react-native-worklets'] },
});
let browser;
try {
  await server.listen();
  const origin = server.resolvedUrls.local[0];
  browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || 'chrome' });
  const ctx = await browser.newContext({ viewport: {width:390,height:844}, isMobile: true, hasTouch: true, locale:'ar-SA' });
  await ctx.route('**/*', route => new URL(route.request().url()).origin === new URL(origin).origin ? route.continue() : route.abort());
  const page = await ctx.newPage(), cdp = await ctx.newCDPSession(page);
  console.log('Loading fictional chat');
  page.setDefaultTimeout(60000);
  await page.addInitScript(() => {
    const date = Date.UTC(2026, 0, 1);
    const rows = Array.from({ length: 250 }, (_, i) => ({ id: 'fixture-' + i, sender: i % 2 ? 'reham':'abdulrahman', body: 'رسالة تجريبية لقياس التمرير.',
      createdAt: new Date(date + i * 60000).toISOString(), readAt: new Date(date + i * 60000).toISOString() }));
    localStorage.setItem('nisfayn-local-chat-privacy-qa-render', JSON.stringify(rows));
  });
  await page.goto(origin + 'tests/fixtures/chat-privacy-qa.html?actor=abdulrahman&case=render&paginate', {waitUntil:'commit'});
  const request = page.locator('button.cm-request'), log = page.locator('.cm-chat-log');
  await request.waitFor();
  const measurements = [];
  async function snapshot(stage) {
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
    await cdp.send('HeapProfiler.collectGarbage');
    const heap = await cdp.send('Runtime.getHeapUsage');
    const {result} = await cdp.send('Runtime.evaluate', {includeCommandLineAPI:true, returnByValue:true, expression:`({
      docPointerDown: getEventListeners(document).pointerdown?.length || 0,
      docVisibility: getEventListeners(document).visibilitychange?.length || 0,
      windowBlur: getEventListeners(window).blur?.length || 0,
      rows: document.querySelectorAll('.cm-message-row').length, elements:document.querySelectorAll('*').length})`});
    measurements.push({stage, ...result.value, heapBytesAfterGC: Math.round(heap.usedSize)});
    console.log(stage, result.value.rows, 'messages');
  }
  await snapshot('list before opening');
  const rowCount = n => page.waitForFunction(expected => document.querySelectorAll('.cm-message-row').length === expected, n);
  await request.click(); await rowCount(50); await snapshot('latest page');
  for (const count of [100,150,200,250]) {
    await page.getByRole('button',{name:'تحميل رسائل أقدم'}).click();
    await rowCount(count);
  }
  await snapshot('five pages');
  const scroll = await log.evaluate(el => {
    el.scrollTop=0; const top=el.scrollTop;
    el.scrollTop=el.scrollHeight; return {top,bottom:el.scrollTop,total:el.scrollHeight,viewport:el.clientHeight};
  });
  assert(scroll.bottom>scroll.top && scroll.viewport>0);
  for(let visit=1;visit<=5;visit++) {
    await page.locator('.cm-chat-back').click(); await request.waitFor();
    await snapshot('closed '+visit);
    if(visit<5) {await request.click();await rowCount(50);}
  }
  if(!baseline) {
    for(const field of ['docPointerDown','docVisibility','windowBlur'])
      assert.equal(measurements[2][field], measurements[1][field], 'Idle history must not add global '+field+' listeners');
    assert.equal(measurements.at(-1).rows,0);
  }
  await mkdir(out,{recursive:true});
  const filename=resolve(out,baseline?'render-memory-before.json':'render-memory-after.json');
  await writeFile(filename,JSON.stringify({browser:browser.version(),measurements,scroll},null,2));
  const reopenSamples=[];
  if(!baseline) {
    const sample=async holdMs=>{
      const marker='تحديث تجريبي '+reopenSamples.length;
      await page.evaluate(next=>{
        const key='nisfayn-local-chat-privacy-qa-render', rows=JSON.parse(localStorage.getItem(key));
        rows.at(-1).body=next;
        localStorage.setItem(key,JSON.stringify(rows));
        window.auditReopen={frames:{},sequence:[]};
        const tick=()=>{
          const rec=window.auditReopen;
          if(!rec||rec.done)return;
          const chat=document.querySelector('.cm-chat');
          if(chat) {
            const row=chat.querySelector('.cm-message-row:last-of-type [data-wd-message-text]') ??
              [...chat.querySelectorAll('.cm-message-row [data-wd-message-text]')].at(-1);
            const state=row?(row.textContent===next?'current':'stale'):chat.querySelector('.cm-skeleton-messages')?'loading':chat.querySelector('.cm-first-message')?'empty-state':'blank';
            rec.frames[state]=(rec.frames[state]||0)+1;
            if(rec.sequence.at(-1)?.state!==state) rec.sequence.push({state,ms:Math.round(performance.now())});
          }
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      },marker);
      await request.click();
      await page.waitForFunction(()=>window.auditReopen.frames.current>=4);
      reopenSamples.push({holdMs,...await page.evaluate(()=>{window.auditReopen.done=true;return window.auditReopen;})});
      await page.locator('.cm-chat-back').click();await request.waitFor();
    };
    await sample(0);await sample(0);
    await page.route('**/__qa/thread-gate',async route=>{
      await new Promise(done=>setTimeout(done,450));await route.fulfill({status:204});
    });
    await page.goto(origin+'tests/fixtures/chat-privacy-qa.html?actor=abdulrahman&case=render&paginate&holdThread',{waitUntil:'commit'});
    await request.waitFor();await sample(450);
    for(const s of reopenSamples){assert(!s.frames.stale);assert(!s.frames['empty-state']);}
    assert(reopenSamples.at(-1).frames.loading>0);
    await writeFile(resolve(out,'chat-frame-samples.json'),JSON.stringify(reopenSamples,null,2));
  }
  const layoutPage=await ctx.newPage();
  let releaseFonts, releasePhotos;
  const fonts=new Promise(r=>{releaseFonts=r;}), photos=new Promise(r=>{releasePhotos=r;});
  let fontRequests=0,photoRequests=0;
  await layoutPage.route('**/fonts/*.woff2', async route=>{fontRequests++; await fonts; await route.continue();});
  await layoutPage.route('**/demo/portraits/*', async route=>{photoRequests++; await photos; await route.continue();});
  await layoutPage.route('**/__qa/directory-gate', async route=>{
    await new Promise(done=>setTimeout(done,450));
    await route.fulfill({status:204});
  });
  await layoutPage.addInitScript(()=>{
    window.auditShifts=[];
    window.auditDirectory=[];
    const screen=()=>({
      mode:document.querySelector('.dr-directory')?'directory':document.querySelector('.df-discovery')?'recommended':'entry',
      cards:document.querySelectorAll('.dr-person-row,.df-recommendation').length,
      skeleton:Boolean(document.querySelector('.cm-skeleton')),
    });
    const note=kind=>window.auditDirectory.push({ms:Math.round(performance.now()),kind,...screen()});
    let previous;
    new MutationObserver(()=>{
      const next=JSON.stringify(screen());
      if(previous!==next){previous=next;note('screen');}
    }).observe(document,{subtree:true,childList:true,attributes:true,attributeFilter:['class']});
    document.addEventListener('click',()=>note('test switches feed'),{capture:true,once:true});
    const rect=r=>[r.x,r.y,r.width,r.height].map(Math.round);
    new PerformanceObserver(list=>{
      for(const entry of list.getEntries()) window.auditShifts.push({ms:Math.round(entry.startTime),score:entry.value,recentInput:entry.hadRecentInput,...screen(),
        sources:entry.sources.map(s=>({element:s.node instanceof Element?s.node.tagName+'.'+s.node.className:s.node?.parentElement?.className,previous:rect(s.previousRect),current:rect(s.currentRect)}))});
    }).observe({type:'layout-shift',buffered:true});
  });
  console.log('Holding discovery fonts and portraits');
  const safetyRelease = setTimeout(()=>{releaseFonts();releasePhotos();},20000);
  await layoutPage.goto(origin+'tests/fixtures/explore-qa.html?tier=seriousness&holdDirectory',{waitUntil:'commit'});
  await layoutPage.locator('.df-recommendation').first().waitFor({state:'attached'});
  await layoutPage.getByRole('button',{name:/جميع الملفات/}).first().dispatchEvent('click');
  const directoryResponse=await layoutPage.waitForResponse(r=>r.url().endsWith('/__qa/directory-gate'));
  // The gate is an empty 204; some Playwright builds never settle finished() for a fulfilled route.
  await Promise.race([directoryResponse.finished(),layoutPage.waitForTimeout(1500)]);
  const portrait=layoutPage.locator('.dr-person-row img[src*="/demo/portraits/"]').first();
  try { await portrait.waitFor({state:'attached',timeout:10000}); }
  catch (error) { throw new Error('Missing directory portraits: '+await layoutPage.locator('body').innerText()+' '+await layoutPage.locator('img').evaluateAll(images=>images.map(i=>i.getAttribute('src')).join(', ')),{cause:error}); }
  const box=()=>portrait.evaluate(img=>{const r=img.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height,decoded:img.naturalWidth>0};});
  await layoutPage.waitForTimeout(650);
  const placeholder=await box();
  const releaseTime=await layoutPage.evaluate(()=>performance.now());
  releaseFonts();
  console.log('Loading fonts with portrait held');
  await layoutPage.evaluate(()=>document.fonts.ready);
  await layoutPage.waitForTimeout(200);
  const afterFonts=await box();
  const imageRelease=await layoutPage.evaluate(()=>performance.now());
  releasePhotos();
  clearTimeout(safetyRelease);
  await portrait.evaluate(img=>img.decode());
  await layoutPage.waitForTimeout(300);
  const afterImages=await box();
  assert(!placeholder.decoded && !afterFonts.decoded && afterImages.decoded, 'Portrait decode must occur during the isolated image window');
  const shifts=await layoutPage.evaluate(()=>window.auditShifts);
  const screenTransitions=await layoutPage.evaluate(()=>window.auditDirectory);
  const directoryStates=screenTransitions.filter(s=>s.mode==='directory');
  const recommendedCount=screenTransitions.find(s=>s.kind==='test switches feed')?.cards;
  if(!discoveryBaseline) {
    assert.equal(directoryStates[0]?.cards,0,'New mode starts with its own pending state');
    assert(directoryStates[0].skeleton);
    assert(!directoryStates.some(s=>s.cards===recommendedCount),'Previous recommendations never appear as directory results');
  }
  const sum=(start,end)=>Number(shifts.filter(s=>!s.recentInput&&s.ms>=start&&s.ms<end).reduce((n,s)=>n+s.score,0).toFixed(5));
  const result={scenario:'390x844 mobile Chromium, Vite demo fixtures, no remote network; 5 real history pages of 50; explicit GC per observation. Live DOM elements and active native listeners, not total iOS memory.',
    browser:browser.version(), measurements, scroll, reopenSamples, delayedAssets:{fontRequests,photoRequests,placeholder,afterFonts,afterImages,fontReleaseMs:releaseTime,imageReleaseMs:imageRelease,screenTransitions,fontWindowLayoutShiftSum:sum(releaseTime,imageRelease),imageWindowLayoutShiftSum:sum(imageRelease,Infinity),shifts}};
  await writeFile(filename, JSON.stringify(result,null,2));
  const beforePath=resolve(out,'render-memory-before.json'),afterPath=resolve(out,'render-memory-after.json');
  // Simultaneous or separate passes both preserve the raw observations.
  const passes=await Promise.all([beforePath,afterPath].map(async path=>{
    try {return JSON.parse(await readFile(path,'utf8'));} catch(error) {if(error.code==='ENOENT')return null;throw error;}
  }));
  if(passes.every(pass=>pass?.delayedAssets)) await writeFile(resolve(out,'render-memory.json'), JSON.stringify({
    units:'CSS pixels, live DOM elements and listeners, JavaScript heap bytes after explicit GC. No resident set or GPU measurements.',
    before:passes[0],after:passes[1],
  },null,2));
  console.log(JSON.stringify({rows:measurements.slice(1,3),closed:measurements.at(-1),assets:result.delayedAssets}));
} finally {
  await browser?.close();
  await server.close();
}
