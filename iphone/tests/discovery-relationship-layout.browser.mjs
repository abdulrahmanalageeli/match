// A real Discovery mount, fictional incoming invitation, and a controlled inbox response.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join, relative, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const output = join(root, '.tmp/discovery-jump');
const baseline = process.env.WUDAYN_DISCOVERY_SNAPSHOT;
const record = process.env.WUDAYN_DISCOVERY_RECORD === '1';
const phase = baseline ? 'before' : 'after';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
await mkdir(output, {recursive:true});
const server = await createServer({root, mode:'demo', envFile:false, configLoader:'runner', logLevel:'error',
  cacheDir:join(output,'node_modules',phase), server:{host:'127.0.0.1',port:0,hmr:false,watch:null},
  optimizeDeps:{entries:[],include:['react','react-dom/client','react/jsx-runtime','@capacitor/core','@supabase/supabase-js','lucide-react','react-native-reanimated','react-native-worklets']},
  plugins:baseline ? [{name:'captured-discovery-start',enforce:'pre',
    resolveId(id, importer) {
      if (id==='./NextStep' && importer?.endsWith('/community/Community.tsx')) {
        return join(root,'src/community/NextStep.tsx').replaceAll('\\','/');
      }
    },
    async load(id) {
      const rel=relative(join(root,'src'),id).replaceAll('\\','/');
      if (!rel.startsWith('..') && (rel.endsWith('.css') || ['community/Community.tsx','community/NextStep.tsx'].includes(rel))) {
        try {return await readFile(resolve(baseline,rel),'utf8');} catch (error) {if(error.code!=='ENOENT')throw error;}
      }
    }}] : [],
});

async function capture(page,name) {
  if (!record) return async () => {};
  const dir=join(output,'frames',name);await mkdir(dir,{recursive:true});
  const session=await page.context().newCDPSession(page);
  const frames=[{time:Date.now()/1000,bytes:await page.screenshot({type:'png'})}];
  const receive=event=>{
    void session.send('Page.screencastFrameAck',{sessionId:event.sessionId}).catch(()=>{});
    frames.push({time:event.metadata.timestamp,bytes:Buffer.from(event.data,'base64')});
  };
  session.on('Page.screencastFrame',receive);
  await session.send('Page.startScreencast',{format:'png',everyNthFrame:1});
  return async ()=>{
    const end=Date.now()/1000;
    await session.send('Page.stopScreencast');session.off('Page.screencastFrame',receive);await session.detach();
    const lines=[];
    await Promise.all(frames.map(async (frame,i)=>{
      const file=String(i).padStart(4,'0')+'.png';
      lines.push("file '"+file+"'","duration "+Math.max(.001,(frames[i+1]?.time??end)-frame.time).toFixed(3));
      await writeFile(join(dir,file),frame.bytes);
    }));
    lines.push("file '"+String(frames.length-1).padStart(4,'0')+".png'");
    await writeFile(join(dir,'frames.txt'),lines.join('\n'));
    const result=spawnSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','concat','-safe','0','-i',join(dir,'frames.txt'),'-vf','fps=30,pad=ceil(iw/2)*2:ceil(ih/2)*2','-pix_fmt','yuv420p','-c:v','libx264','-crf','17','-threads','2',join(output,name+'.mp4')],{encoding:'utf8'});
    assert.equal(result.status,0,result.stderr||result.error?.message);
  };
}

let browser;
try {
  await server.listen();const origin=server.resolvedUrls.local[0];
  browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHANNEL||'chrome'});
  const result={phase,engine:browser.version(),cases:[]};
  const viewports = [
    {width:390, height:844, membership:'tier=seriousness'},
    {width:320, height:568, membership:'tier=seriousness'},
    {width:375, height:812, membership:'tier=premium&gift'},
  ];
  for(const {width,height,membership} of viewports) {
    for(const scenario of ['invitation','none']) {
      const ctx=await browser.newContext({viewport:{width,height},locale:'ar-SA',isMobile:true,hasTouch:true,deviceScaleFactor:1});
      try {
        const page=await ctx.newPage();page.setDefaultTimeout(30000);
        const errors=[];page.on('pageerror',e=>errors.push(e.message));
        let releaseGate;const gate=new Promise(done=>{releaseGate=done;});
        await ctx.route('**/*',async route=>{
          const url=new URL(route.request().url());
          if(url.origin!==new URL(origin).origin)return route.abort();
          if(url.pathname==='/__qa/discovery-relationship-gate'){
            await gate;return route.fulfill({status:204});
          }
          return route.continue();
        });
        const request=page.waitForRequest(r=>r.url().endsWith('/__qa/discovery-relationship-gate'));
        await page.goto(origin+'tests/fixtures/explore-qa.html?luna&'+membership+'&delayedRelationship='+scenario,{waitUntil:'commit'});
        await request;
        const cards=page.locator('.df-recommendation');
        await cards.first().waitFor();
        await page.evaluate(async () => {
          await document.fonts.ready;
          const visibleAnimations = document.getAnimations().filter(animation =>
            Number.isFinite(animation.effect?.getComputedTiming().endTime));
          await Promise.allSettled(visibleAnimations.map(animation => animation.finished));
        });
        const action=page.locator('.df-next-step-action');
        assert.equal(await action.count(),0);
        const headerButtons=page.locator('.df-header button');
        const headerLabels=()=>headerButtons.evaluateAll(buttons=>buttons.map(button=>button.getAttribute('aria-label')||button.textContent));
        const waitingLabels=await headerLabels();
        const name=[phase,scenario,width].join('-');
        const measure=()=>page.evaluate(()=>{
          const top=selector=>document.querySelector(selector)?.getBoundingClientRect().top??null;
          return {tabs:top('.df-feed-tabs'),luna:top('.luna-search-entry'),firstProfile:top('.df-recommendation')};
        });
        const initial=await measure();
        for(const [key,y] of Object.entries(initial))assert.equal(typeof y,'number',key);
        if(record)await page.screenshot({path:join(output,name+'-waiting.png')});
        const recording=await capture(page,name);
        await page.evaluate(()=>{
          window.layoutFrames=[];window.observeDiscovery=true;
          const read=()=>{if(!window.observeDiscovery)return;
            window.layoutFrames.push(['.df-feed-tabs','.luna-search-entry','.df-recommendation'].map(s=>document.querySelector(s)?.getBoundingClientRect().top));
            requestAnimationFrame(read);};requestAnimationFrame(read);
        });
        const response=page.waitForResponse(r=>r.url().endsWith('/__qa/discovery-relationship-gate') && r.status()===204);
        const start=Date.now();await delay(1500);const held=Date.now()-start;releaseGate();await response;
        if(baseline && scenario==='invitation')await action.waitFor();
        await delay(720);
        const settled=await measure();
        const max=await page.evaluate(({tabs,luna,firstProfile})=>{
          window.observeDiscovery=false;
          const initial=[tabs,luna,firstProfile];
          return initial.map((n,i)=>Math.max(0,...window.layoutFrames.map(row=>Math.abs(row[i]-n))));
        },initial);
        if(record)await page.screenshot({path:join(output,name+'-settled.png')});
        await recording();
        if(!baseline || scenario==='none'){
          assert.equal(await action.count(),0);
          assert.deepEqual(await headerLabels(),waitingLabels,'Inbox response changed the Discovery header');
          assert(max.every(px=>px<1),'Layout moved '+JSON.stringify({initial,settled,max}));
        }
        if(scenario==='invitation'){
          await page.getByRole('button',{name:'الإشعارات',exact:true}).tap();
          await page.getByRole('button',{name:/طلب تعارف من نورة/}).tap();
          await page.getByRole('button',{name:'قبول طلب التعارف',exact:true}).waitFor();
          await page.getByText('نورة',{exact:true}).first().waitFor();
        }
        assert.deepEqual(errors,[]);
        result.cases.push({scenario,width,height,heldAfterReadyMs:held,initial,settled,maxDisplacement:max,opensDestination:scenario==='invitation'});
        console.log(phase,scenario,width,JSON.stringify({initial,settled,max,held}));
      } finally {await ctx.close();}
    }
    const matches=result.cases.filter(c=>c.width===width);
    assert.deepEqual(matches[0].initial,matches[1].initial,'Unresolved geometry depends on future eligibility');
  }
  await writeFile(join(output,phase+(record?'':'-test')+'.json'),JSON.stringify(result,null,2)+'\n');
} finally {await browser?.close();await server.close();}
