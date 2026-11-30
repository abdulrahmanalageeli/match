// Local-only welcome review: the live example, arrival, sign-up sheet and the chosen registration entry.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer, transformWithEsbuild } from 'vite';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(root);
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.NISFAYN_PLAYWRIGHT_MODULE || 'C:/Users/timgo/PycharmProjects/Tracker/.venv/lib/site-packages/playwright/driver/package');
const output = resolve(root, '.tmp/welcome-live');
await mkdir(output, { recursive: true });
const fixture = `import React,{useState} from 'react';import {createRoot} from 'react-dom/client';
import {Welcome} from '/src/Welcome.tsx';import {Auth} from '/src/Screens.tsx';import {initializeDevicePreferences} from '/src/settings/preferences.ts';
import '/src/design.css';import '/src/flows.css';import '/src/screens.css';import '/src/motion.css';import '/src/ambient.css';import '/src/arrivalSurfaces.css';import '/src/typography.css';
initializeDevicePreferences();
const params=new URLSearchParams(location.search);window.__actions=[];
function Fixture(){const[sheet,setSheet]=useState(false);const[entry,setEntry]=useState();
 if(entry)return <div className="phone-app"><Auth login={false} entry={entry} ready busy={false} back={()=>{window.__actions.push('back');setEntry(undefined);}} switchMode={()=>{}} submit={()=>{}} onSocial={()=>{}} onPrivacy={()=>{}} onDemo={()=>{}} onPhoneVerified={()=>{}}/></div>;
 return <div className="phone-app"><Welcome skipOpening={params.has('skip')} social={params.has('native')} sheet={sheet} onSheet={setSheet}
  onRegister={e=>{window.__actions.push('register:'+e);setEntry(e);}} onLogin={()=>window.__actions.push('login')} onPrivacy={()=>window.__actions.push('privacy')} onGuide={()=>window.__actions.push('guide')}/></div>;}
createRoot(document.getElementById('root')).render(<Fixture/>);`;
const server = await createServer({root,mode:'demo',configFile:resolve(root,'vite.config.ts'),cacheDir:resolve(root,'node_modules/.vite-welcome-live'),server:{host:'127.0.0.1',port:5293,strictPort:true},
  optimizeDeps:{entries:[],include:['react','react-dom/client','react/jsx-runtime','lucide-react','@capacitor/core','react-native-reanimated','react-native-worklets','@supabase/supabase-js']},
  plugins:[{name:'local-welcome-live',enforce:'pre',resolveId(id){if(id==='virtual:welcome-live')return '\0welcome-live';},
    async load(id){if(id==='\0welcome-live')return(await transformWithEsbuild(fixture,'welcome-fixture.tsx',{loader:'tsx',jsx:'automatic'})).code;},
    configureServer(dev){dev.middlewares.use(async(req,res,next)=>{if(req.url?.startsWith('/__welcome-live')){res.setHeader('Content-Type','text/html');res.end(await dev.transformIndexHtml('/__welcome-live','<!doctype html><html lang="ar" dir="rtl"><head><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"></head><body><div id="root"></div><script type="module" src="/@id/__x00__welcome-live"></script></body></html>'));return;}next();});}}]});
await server.listen();
const base = 'http://127.0.0.1:5293/__welcome-live';
let browser; const errors = [];
try {
  browser = await chromium.launch({ channel: 'chrome', headless: true });
  async function open(query, viewport = { width: 390, height: 844 }, reducedMotion = 'no-preference') {
    const page = await browser.newPage({ viewport, isMobile: true, hasTouch: true, reducedMotion, locale: 'ar-SA' });
    await page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
    page.on('pageerror', e => errors.push(e.message));
    page.setDefaultTimeout(30000);
    await page.goto(base + query);
    await page.locator('.wd-live').waitFor();
    return page;
  }

  // Arrival: the emblem meets at the centre, then the page composes and the example begins.
  let page = await open('?native');
  assert.equal(await page.locator('.wd-live[data-arriving]').count(), 1, 'first visit arrives');
  assert.equal(await page.locator('.wd-live-page').evaluate(el => el.inert), true, 'controls wait for the page to compose');
  // The emblem's halves join and the name writes itself in.
  assert.equal(await page.locator('.wd-logo-him').evaluate(el => getComputedStyle(el).animationName), 'wd-him-join');
  await page.waitForTimeout(1700);
  await page.screenshot({ path: resolve(output, 'welcome-arrival.png') });
  await page.waitForFunction(() => !document.querySelector('.wd-live[data-arriving]'), null, { timeout: 6000 });
  await page.locator('.wd-live-luna').waitFor();

  // The member's words light up and lift out as answers, then settle on the match.
  await page.locator('.wd-live-me mark.lit').first().waitFor();
  await page.locator('.wd-live-chips .wd-live-landed').nth(1).waitFor({ timeout: 15000 });
  assert.deepEqual(await page.locator('.wd-live-chips b').allInnerTexts(), ['السكن', 'الأهل']);
  await page.locator('.wd-live-agree .wd-live-landed').nth(1).waitFor({ timeout: 15000 });
  assert.equal(await page.locator('.wd-live-match h3').innerText(), 'عبدالله · ٣١');
  assert.equal(await page.locator('.wd-live-match').getByText(/%/).count(), 0, 'no score on the welcome');
  await page.waitForFunction(() => document.querySelector('.wd-live-copy em')?.hasAttribute('data-on'));
  assert.equal(await page.locator('.wd-live-flying').count(), 0);
  assert.equal(await page.locator('.wd-live-window').getAttribute('aria-hidden'), 'true');
  assert.match(await page.locator('.wd-live-sr').innerText(), /الصورة تظهر بعد القبول/);
  await page.screenshot({ path: resolve(output, 'welcome-390.png') });
  assert.deepEqual(await page.locator('.wd-live-who--member').allInnerTexts(), ['نورة · ٢٧']);
  // The second example follows.
  await page.waitForFunction(() => document.querySelector('.wd-live-luna')?.textContent === 'كيف تتخيّل يومكم بعد الزواج؟', null, { timeout: 15000 });
  // Members can move between examples with the dots or a swipe.
  const dots = page.getByRole('group', { name: 'الأمثلة' }).getByRole('button');
  await dots.first().click();
  await page.waitForFunction(() => document.querySelector('.wd-live-luna')?.textContent === 'وش يهمّك في شريك حياتك؟');
  assert.equal(await dots.first().getAttribute('aria-pressed'), 'true');
  await page.waitForTimeout(1500);
  assert.equal(await page.locator('.wd-live-me').count(), 1, 'a replaced example never keeps playing alongside the new one');
  const demo = await page.locator('.wd-live-window').boundingBox();
  await page.evaluate(({ x, y }) => {
    const target = document.querySelector('.wd-live-demo');
    const send = (type, clientX) => target.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 7, pointerType: 'touch', clientX, clientY: y }));
    send('pointerdown', x); send('pointerup', x + 120);
  }, { x: demo.x + 60, y: demo.y + 60 });
  await page.waitForFunction(() => document.querySelector('.wd-live-luna')?.textContent === 'كيف تتخيّل يومكم بعد الزواج؟');
  await page.locator('.wd-live-who--member', { hasText: 'فيصل · ٣٢' }).waitFor();
  // After the examples it's the visitor's turn: three ready replies, nothing sent anywhere.
  await page.locator('.wd-live-reply').first().waitFor({ timeout: 25000 });
  assert.equal(await page.locator('.wd-live-try').getAttribute('aria-pressed'), 'true');
  assert.equal(await page.locator('.wd-live-window').getAttribute('aria-hidden'), null, 'the replies are reachable with VoiceOver');
  const asked = page.getByRole('group', { name: 'اختر إجابتك' }).getByRole('button');
  assert.deepEqual(await asked.allInnerTexts(), ['بيت هادئ قريب من أهلي', 'سفر وطموح نكبر فيه سوا', 'نتفاهم بالحوار ونقرر سوا']);
  await asked.nth(2).click();
  await page.locator('.wd-live-who--member', { hasText: 'أنت' }).waitFor();
  await page.locator('.wd-live-agree .wd-live-landed').nth(1).waitFor({ timeout: 15000 });
  assert.equal(await page.locator('.wd-live-match h3').innerText(), 'شخص يشاركك هذا', 'no name, gender or photo is assumed for the visitor');
  assert.equal(await page.locator('.wd-live-match img').count(), 0);
  assert.deepEqual(await page.locator('.wd-live-agree b').allInnerTexts(), ['الحوار', 'القرار المشترك']);
  await page.getByRole('button', { name: 'جرّب إجابة ثانية' }).click();
  await page.getByRole('group', { name: 'اختر إجابتك' }).waitFor();
  await page.screenshot({ path: resolve(output, 'welcome-try.png') });
  await dots.nth(1).click();
  await page.waitForFunction(() => document.querySelector('.wd-live-luna')?.textContent === 'كيف تتخيّل يومكم بعد الزواج؟');
  // The story holds behind the sign-up sheet.
  await page.getByRole('button', { name: 'ابدأ طلب العضوية' }).click();
  const held = await page.locator('.wd-live-thread').innerHTML();
  await page.waitForTimeout(2500);
  assert.equal(await page.locator('.wd-live-thread').innerHTML(), held, 'nothing moves under the open sheet');
  await page.keyboard.press('Escape');
  await page.waitForFunction(html => document.querySelector('.wd-live-thread').innerHTML !== html, held, { timeout: 8000 });
  await page.close();

  // Short screens keep the whole match card inside the conversation window.
  for (const viewport of [{ width: 375, height: 667 }, { width: 393, height: 852 }, { width: 440, height: 956 }]) {
    page = await open('?skip&native', viewport);
    await page.locator('.wd-live-agree .wd-live-landed').nth(1).waitFor({ timeout: 20000 });
    await page.waitForTimeout(600);
    const fit = await page.evaluate(() => {
      const w = document.querySelector('.wd-live-window').getBoundingClientRect();
      const c = document.querySelector('.wd-live-match').getBoundingClientRect();
      const cta = document.querySelector('.wd-live-cta').getBoundingClientRect();
      return { cardBottom: c.bottom, windowBottom: w.bottom, ctaBottom: cta.bottom, height: innerHeight, overflow: document.documentElement.scrollWidth > innerWidth };
    });
    assert.ok(fit.cardBottom <= fit.windowBottom + 1, `card fits at ${viewport.width}: ${JSON.stringify(fit)}`);
    assert.ok(fit.ctaBottom <= fit.height, 'action stays on screen');
    assert.equal(fit.overflow, false);
    await page.screenshot({ path: resolve(output, `welcome-${viewport.width}x${viewport.height}.png`) });
    await page.close();
  }

  // Reduced motion: no arrival, the first example composed and still.
  page = await open('', { width: 390, height: 844 }, 'reduce');
  assert.equal(await page.locator('.wd-live[data-arriving]').count(), 0);
  await page.locator('.wd-live-agree .wd-live-landed').nth(1).waitFor();
  assert.equal(await page.locator('.wd-live-caret, .wd-live-typing, .wd-live-flying').count(), 0);
  await page.screenshot({ path: resolve(output, 'welcome-reduced.png') });
  await page.close();

  // Sign-up sheet: focus, Escape, drag to dismiss, and each method reaching its registration step.
  page = await open('?skip&native');
  const cta = page.getByRole('button', { name: 'ابدأ طلب العضوية' });
  await cta.click();
  const sheet = page.locator('.wd-live-sheet');
  await page.waitForFunction(() => document.activeElement?.matches('[data-provider="apple"]'));
  assert.equal(await cta.getAttribute('aria-expanded'), 'true');
  assert.equal(await page.locator('.wd-live-page').evaluate(el => el.inert), true);
  await page.waitForTimeout(700);
  await page.screenshot({ path: resolve(output, 'welcome-sheet.png') });
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => document.activeElement?.classList.contains('wd-live-cta'));
  assert.equal(await sheet.getAttribute('aria-hidden'), 'true');
  await cta.click();
  await page.waitForTimeout(700);
  const box = await sheet.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + 12); await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y + 160, { steps: 6 }); await page.mouse.up();
  await page.waitForFunction(() => !document.querySelector('.wd-live[data-sheet]'));
  await cta.click();
  await sheet.getByRole('button', { name: 'الشروط والخصوصية' }).click();
  await sheet.getByRole('button', { name: 'المتابعة مع Apple' }).click();
  await page.getByRole('heading', { name: 'قبل إنشاء حسابك' }).waitFor();
  assert.equal(await page.locator('.wd-membership-entry-screen').count(), 0, 'the chosen method skips the old entry page');
  await page.getByRole('button', { name: 'رجوع' }).first().click();
  await page.locator('.wd-live').waitFor();
  assert.equal(await page.locator('.wd-live[data-sheet]').count(), 1, 'Back returns to the open sheet');
  await sheet.getByRole('button', { name: 'المتابعة بالبريد الإلكتروني' }).click();
  await page.locator('input[name=email]').waitFor();
  assert.deepEqual(await page.evaluate(() => window.__actions), ['privacy', 'register:apple', 'back', 'register:email']);
  await page.close();

  // Without native sign-in only email is offered; the member link stays.
  page = await open('?skip');
  await page.getByRole('button', { name: 'ابدأ طلب العضوية' }).click();
  assert.deepEqual(await page.locator('.wd-live-auth button').allInnerTexts(), ['المتابعة بالبريد الإلكتروني']);
  await page.getByRole('button', { name: 'لدي حساب بالفعل' }).click();
  await page.getByRole('button', { name: 'جولة في وُدَين' }).click();
  assert.deepEqual(await page.evaluate(() => window.__actions), ['login', 'guide']);
  await page.close();

  assert.deepEqual(errors, []);
  console.log('welcome-live: ok');
} finally {
  await browser?.close();
  await server.close();
}
