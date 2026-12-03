// Production bundles of the real member components with local, fictional adapters.
// NISFAYN_PLAYWRIGHT_MODULE may point at an installed Playwright package.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, preview } from 'vite';

const root = fileURLToPath(new URL('../', import.meta.url));
const folder = resolve(root, '.tmp/native-edge-audit');
const outDir = resolve(folder, process.env.WUDAYN_METRIC_BUILD || 'latency-build');
const pages = ['edge-assessment-qa', 'explore-qa', 'chat-privacy-qa'];
const count = Number(process.env.WUDAYN_METRIC_SAMPLES || 24);
assert(Number.isInteger(count) && count > 0);
const chromium = createRequire(import.meta.url)(process.env.NISFAYN_PLAYWRIGHT_MODULE || 'playwright').chromium;
const env = { root, mode:'demo', envFile:false, configLoader:'runner', logLevel:'error' };
await mkdir(folder, {recursive:true});
if (!process.env.WUDAYN_METRIC_REUSE_BUILD) await build({
  ...env,
  plugins:[{
    name:'fixture-ios-policy',
    transformIndexHtml:{order:'pre',handler:html=>html.replace('</body>',
      '<script type="module">import "/src/mobile/nativeTouch.css";import {initializeNativeTouch} from "/src/mobile/nativeTouch.ts";initializeNativeTouch(true);</script></body>')},
  }],
  build:{outDir, rollupOptions:{input:pages.map(name=>resolve(root, 'tests/fixtures/'+name+'.html'))}},
});
if (process.env.WUDAYN_METRIC_BUILD_ONLY) process.exit(0);
const server = await preview({...env, build:{outDir},preview:{host:'127.0.0.1',port:0}});
let browser;
try {
  browser = await chromium.launch({channel:process.env.WUDAYN_CHROME_CHANNEL || 'chrome',args:['--js-flags=--random-seed=42']});
  const context = await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1,locale:'ar-SA'});
  await context.route('**/*', route=>new URL(route.request().url()).hostname==='127.0.0.1'?route.continue():route.abort());
  const page = await context.newPage(), cdp = await context.newCDPSession(page);
  const errors = [], series = {}, interruptions = {};
  page.on('pageerror', e=>errors.push(e.message));
  const base = 'http://127.0.0.1:'+server.httpServer.address().port+'/tests/fixtures/';
  async function open(name, selector) {
    await page.goto(base+name);
    await page.locator(selector).first().waitFor();
    await page.evaluate(()=>document.fonts.ready.then(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))));
    assert(await page.locator('html[data-wd-native-touch]').count());
  }
  async function point(locator) {
    await locator.scrollIntoViewIfNeeded();
    return locator.evaluate(el=>{
      const rect=el.getBoundingClientRect();
      for(const y of [.5,.35,.65]) for(const x of [.5,.85,.72,.28,.1]) {
        const p={x:rect.left+rect.width*x,y:rect.top+rect.height*y};
        if(el.contains(document.elementFromPoint(p.x,p.y))) return p;
      }
      throw Error('No touchable point on '+el.outerHTML.slice(0,120));
    });
  }
  const finger = (type,point) => cdp.send('Input.dispatchTouchEvent',{type,touchPoints:point?[{...point,id:1,radiusX:3,radiusY:3}]:[]});
  // Mutation time is when script can observe the intended state; the rAF time is
  // a pre-paint rendering opportunity, not an assertion about the physical display.
  async function arm(eventType, probes) {
    await page.evaluate(({eventType,probes})=>{
      window.__edgeMeasurements = new Promise((resolve,reject)=>{
        const timer = setTimeout(()=>{observer.disconnect();cancelAnimationFrame(frameId);reject(Error('Missing state '+JSON.stringify(probes.filter((_,i)=>!frames[i]))));},5000);
        const states=[], frames=[];
        let start, delivered, frameId;
        function matches(probe) {
          const el=document.querySelector(probe.selector);
          if(!el) return false;
          if(probe.text && !el.textContent.includes(probe.text)) return false;
          if(probe.other && !document.querySelector(probe.other)) return false;
          return true;
        }
        function observe() {
          if(start===undefined) return;
          probes.forEach((probe,i)=>{ if(states[i]===undefined && matches(probe))states[i]=performance.now()-start; });
        }
        const observer=new MutationObserver(observe);
        function frame() {
          observe();
          probes.forEach((probe,i)=>{ if(frames[i]===undefined&&states[i]!==undefined&&matches(probe)) frames[i]=performance.now()-start; });
          if(probes.some((_,i)=>frames[i]===undefined)){frameId=requestAnimationFrame(frame);return;}
          clearTimeout(timer);observer.disconnect();
          resolve(probes.map((probe,i)=>({metric:probe.metric,event:eventType,dispatchMs:delivered,domMs:states[i],frameMs:frames[i]})));
        }
        window.addEventListener(eventType,e=>{
          start=e.timeStamp;delivered=performance.now()-start;
          observer.observe(document.documentElement,{subtree:true,attributes:true,childList:true,characterData:true});
          queueMicrotask(observe);frameId=requestAnimationFrame(frame);
        },{capture:true,once:true});
      });
      window.__edgeMeasurements.catch(()=>{});
    },{eventType,probes});
  }
  async function collect(save) {
    const samples=await page.evaluate(()=>window.__edgeMeasurements);
    if(save) for(const sample of samples) (series[sample.metric]??=[]).push(sample);
  }
  async function release(locator, probes, save) {
    const coordinates=await point(locator);
    await arm('pointerup',probes);
    await page.touchscreen.tap(coordinates.x,coordinates.y);
    await collect(save);
  }
  await open('edge-assessment-qa.html','.wi-answer-segment');
  const choices = page.locator('.wi-hybrid-field').first().locator('.wi-answer-segment');
  for(let i=0;i<=count;i++){
    const option=choices.nth(i%5), code=await option.getAttribute('value'), coordinates=await point(option);
    const selector='.wi-answer-segment[value="'+code+'"]';
    await arm('pointerdown',[{metric:'touchFeedback',selector:selector+'[data-wd-pressed]'}]);
    await finger('touchStart',coordinates);await collect(i>0);
    await arm('pointerup',[{metric:'answerSelection',selector:selector+'[aria-pressed=true]'}]);
    await finger('touchEnd');await collect(i>0);
  }
  console.log('Measured touch response and selection');
  const trigger=page.locator('.wi-question-route-trigger'), dialog=page.locator('.wi-question-sheet');
  for(let i=0;i<=count;i++) {
    await release(trigger,[{metric:'sheetPresentation',selector:'.wi-question-sheet[open]'}],i>0);
    await page.keyboard.press('Escape');
    await dialog.waitFor({state:'detached'});
  }
  // Capture the actual presentation before a deterministic mid-entrance dismissal.
  await page.evaluate(()=>{
    window.__sheetInterrupted=new Promise(resolve=>{
      const pending=new MutationObserver(()=>{
        const d=document.querySelector('.wi-question-sheet[open]');
        if(!d) return;
        pending.disconnect();
        const entrance=d.getAnimations().find(a=>a instanceof CSSAnimation&&a.animationName===getComputedStyle(d).animationName);
        if(!entrance){resolve({error:'No sheet entrance: '+getComputedStyle(d).animation});return;}
        entrance.pause();entrance.currentTime=48;
        const before=getComputedStyle(d), opacity=Number(before.opacity), transform=before.transform;
        d.querySelector('header button').click();
        const exit=d.getAnimations().find(a=>a.constructor===Animation);
        const start=exit.effect.getKeyframes()[0];
        resolve({opacity,transform,exitOpacity:Number(start.opacity),exitTransform:start.transform});
      });
      pending.observe(document.body,{subtree:true,childList:true,attributes:true});
    });
  });
  await trigger.tap();
  const interrupted=await page.evaluate(()=>window.__sheetInterrupted);
  assert(!interrupted.error,interrupted.error);
  interruptions.sheetEntranceContinuity = await page.evaluate(value=>{
    const y=t=>new DOMMatrix(t).m42;
    return {...value,opacityJump:Math.abs(value.opacity-value.exitOpacity),jumpY:Math.abs(y(value.transform)-y(value.exitTransform))};
  },interrupted);
  await dialog.waitFor({state:'detached'});
  // Escape twice during an entry, then reopen; a stale close must not remove the new sheet.
  await trigger.tap();await page.keyboard.press('Escape');await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  interruptions.sheetDetachedAfterDoubleEscape=await dialog.count()===0;
  await trigger.tap();await page.waitForTimeout(280);
  interruptions.sheetReopenedAfterDoubleEscape=await page.locator('dialog[open]').count()===1;
  console.log('Sheet interruption evidence',JSON.stringify(interruptions));
  assert(interruptions.sheetDetachedAfterDoubleEscape);
  assert(interruptions.sheetReopenedAfterDoubleEscape);
  assert(interruptions.sheetEntranceContinuity.jumpY<1&&interruptions.sheetEntranceContinuity.opacityJump<.015);
  console.log('Measured sheet presentation and interruption');
  await open('explore-qa.html?tier=seriousness','.mi-tabbar');
  await page.getByRole('button',{name:/جميع الملفات/}).first().tap();
  // Pin the fictional member across repetitions; the directory normally shuffles.
  await page.locator('.dr-row-profile').first().waitFor();
  const subject=(await page.locator('.dr-row-profile').evaluateAll(rows=>rows.map(r=>r.dataset.weeklyPerson).sort()))[0];
  const row=page.locator('.dr-row-profile[data-weekly-person="'+subject+'"]');
  for(let i=0;i<=count;i++) {
    await row.waitFor();
    await release(row,[{metric:'profileNavigationInitiation',selector:'html[data-nf-weekly-card], .mp-profile'},
      {metric:'profileDestination',selector:'.mp-profile .mp-back'}],i>0);
    await page.waitForFunction(()=>!document.documentElement.hasAttribute('data-nf-weekly-card'));
    await page.locator('.mp-back').first().tap();
    await row.waitFor();
    await page.waitForFunction(()=>!document.documentElement.hasAttribute('data-nf-weekly-card'));
  }
  console.log('Measured directory to profile');
  for(let i=0;i<=count;i++){
    const tab=i%2?'inbox':'chats', view=i%2?'.cm-notifications-view':'.cm-conversations-view';
    // The tab fit covers the page with two snapshots; sample the next tap from a settled page.
    await page.waitForFunction(()=>!document.documentElement.hasAttribute('data-nf-tab-fit'));
    await release(page.locator('button[data-tab="'+tab+'"]'),[{metric:'tabSwitch',selector:view,other:'[data-tab="'+tab+'"][aria-current=page]'}],i>0);
  }
  const strip=page.locator('.mi-tabbar');
  await strip.evaluate(el=>{window.__edgeDock=el;window.__edgeDockY=el.getBoundingClientRect().top;});
  await page.waitForFunction(()=>!document.documentElement.hasAttribute('data-nf-tab-fit'));
  // Taps that arrive while the fit is playing end it and are delivered where they landed.
  const burst=[];
  for(const id of ['home','chats','inbox','discover']) burst.push(await point(page.locator('button[data-tab="'+id+'"]')));
  for(const pt of burst) await page.touchscreen.tap(pt.x,pt.y);
  await page.waitForTimeout(550);
  interruptions.rapidTabRetarget=await strip.evaluate(el=>({finalTab:el.querySelector('[aria-current=page]')?.dataset.tab,
    sameDock:el===window.__edgeDock,verticalDrift:Math.abs(el.getBoundingClientRect().top-window.__edgeDockY),
    activeMarkers:el.querySelectorAll('.mi-tab-marker').length,remainingChromeAnimations:el.getAnimations({subtree:true}).filter(a=>a.playState==='running').length}));
  assert.equal(interruptions.rapidTabRetarget.finalTab,'discover');assert.equal(interruptions.rapidTabRetarget.activeMarkers,1);
  await open('chat-privacy-qa.html?actor=abdulrahman&case=latency','.cm-request');
  await page.locator('.cm-request').first().tap();await page.locator('[data-server-id=hello]').waitFor();
  const compose=page.getByRole('textbox',{name:'رسالتك'}), send=page.getByRole('button',{name:'إرسال الرسالة'});
  for(let i=0;i<=count;i++) {
    const msg='تجربة الاستجابة '+i;await compose.fill(msg);
    await release(send,[{metric:'optimisticMessage',selector:'.cm-message-row:has([aria-label="جارٍ الإرسال"])',text:msg}],i>0);
    await page.waitForFunction(t=>[...document.querySelectorAll('.cm-message-row')].some(r=>r.textContent.includes(t)&&r.querySelector('[data-receipt]')),msg);
  }
  assert.deepEqual(errors,[]);
  const round=n=>Math.round(n*100)/100;
  function summarize(rows,key){const sorted=rows.map(r=>r[key]).sort((a,b)=>a-b);const p=q=>round(sorted[Math.ceil(q*sorted.length)-1]);return {p50:p(.5),p95:p(.95),max:p(1)};}
  const output={platform:await browser.version(),viewport:'390x844, mobile Chromium, local production assets, touch enabled; native iOS touch policy explicitly enabled',
    method:'Trusted touch event timeStamp to observable DOM state and first requestAnimationFrame observing the state. Same-document monotonic clock. One excluded warm-up per metric. Pointerup excludes deliberate hold time. Render opportunity is not display scanout. Profile handoff uses the fictional, unprotected portrait path. The local chat adapter waits 800ms before acknowledgment.',
    interruptions, samplesPerMetric:count, metrics:Object.fromEntries(Object.entries(series).map(([k,rows])=>[k,{event:rows[0].event,domMs:summarize(rows,'domMs'),frameMs:summarize(rows,'frameMs'),samples:rows}]))};
  output.profileFixture=subject;
  await writeFile(resolve(folder,process.env.WUDAYN_METRIC_OUTPUT || 'interaction-metrics.json'),JSON.stringify(output,null,2)+'\n');
  console.log(JSON.stringify(Object.fromEntries(Object.entries(output.metrics).map(([key,value])=>[key,value.frameMs]))));console.log(interruptions);
} finally {await browser?.close();await server.close();}
