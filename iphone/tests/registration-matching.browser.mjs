// Two isolated synthetic accounts. Chrome operates the real registration screens.
// SMS, portrait processing, and interview transport are local fixtures.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { confirmProfileChoices, initialInterviewDocument } from '../api/_lib/interview.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(root);
const { chromium } = createRequire(import.meta.url)(process.env.NISFAYN_PLAYWRIGHT_MODULE || 'playwright');
const output = resolve(root, '.tmp/registration-matching');
await mkdir(output, { recursive: true });
const cloud = `
  const account = () => JSON.parse(sessionStorage.getItem('qa-account') || 'null');
  export const cloudSelected = true, cloudConnection = {url:location.origin,key:'local-only'}, phoneOtpEnabled = false;
  export const cloud = {auth: {getSession: async () => ({data:{session:{user:{id:account()?.id},access_token:'synthetic'}}})}};
  export class CloudError extends Error {}
  export async function cloudSessionId() { return account()?.id; }
  export async function callRpc(name, {command, payload}, owner) {
    if (name !== 'marriage_onboarding_draft' || owner !== account().id) throw Error('Unexpected fixture RPC');
    if (command === 'load') return JSON.parse(sessionStorage.getItem('qa-draft') || 'null');
    if (command === 'save') sessionStorage.setItem('qa-draft', JSON.stringify(payload));
    if (command === 'delete') sessionStorage.removeItem('qa-draft');
    return {saved:true};
  }
  export function createRecoveryClient() {return cloud}
  export function cloudLogout() {}
  export function cloudRequest() {throw Error('Unexpected external request')}
  export {cloudRequest as resendSignupConfirmation,cloudRequest as sendPhoneOtp,cloudRequest as verifyPhoneOtp};
`;
const portrait = `
  export async function stageOnboardingPortrait(draft, gender, consent) {
    if (!consent || !draft) throw Error('Missing consent or portrait');
    return {...draft, staged:{id:'synthetic-photo',status:gender==='woman'?'ready':'uploaded',portrait:{id:'synthetic-photo',path:'local-only',blur:draft.blur,revealPolicy:draft.revealPolicy}}};
  }
  export async function retryStagedPortrait(draft) {return {...draft,staged:{...draft.staged,status:'verified'}}}
  export async function requestPortraitModeration(draft) {return {...draft,staged:{...draft.staged,status:'moderation'}}}
  export async function resumeStagedPortrait() {return null}
  export async function finalizeStagedPortrait(draft) {return draft.staged.portrait}
  export async function discardStagedPortrait() {}
`;
const server = await createServer({ root, configFile: resolve(root,'vite.config.ts'), cacheDir: resolve(root,'node_modules/.vite-registration-matching'),
  server: {host:'127.0.0.1',port:0}, optimizeDeps:{ entries:[], include:['react','react-dom/client','react/jsx-runtime','lucide-react','@capacitor/core','react-native-reanimated','react-native-worklets'] },
  plugins:[{name:'local-registration', enforce:'pre', load(id) {
    const file = id.replaceAll('\\','/');
    if (file.endsWith('/src/cloud.ts')) return cloud;
    if (file.endsWith('/src/photos/stagedPortrait.ts')) return portrait;
    if (file.endsWith('/src/auth/SignupSms.tsx')) return "export async function confirmSignupSms(){return {phoneProof:'synthetic-proof',deviceId:'test-device'}}";
    if (file.endsWith('/src/motion/SkiaSurface.tsx')) return "import {createElement} from 'react';export function SkiaSurface({fallback}){return createElement('div',{'aria-hidden':true},fallback)}";
  }, configureServer(dev) {
    dev.middlewares.use(async (req,res,next) => {
      if (req.url !== '/__registration') return next();
      res.setHeader('Content-Type','text/html');
      res.end(await dev.transformIndexHtml('/__registration','<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><div id="root"></div><script type="module" src="/tests/registration-matching-fixture.tsx"></script></html>'));
    });
  } }]
});

const opening = 'أعمل في التقنية والبرمجة. يناسبني الزواج خلال ثلاثة إلى ستة أشهر. أبحث عن حياة مستقرة وأفضّل إشراك الأهل من البداية.';
const profileFacts = [
  { fieldId: 'profession', value: 'التقنية والبرمجة', quote: 'أعمل في التقنية والبرمجة' },
  { fieldId: 'familyPreference', value: 'من البداية', quote: 'أفضّل إشراك الأهل من البداية' },
  { fieldId: 'marriageBasics.marriageTimeline', value: 'three_to_six_months', quote: 'يناسبني الزواج خلال ثلاثة إلى ستة أشهر' },
];
function interviewTransport() {
  let snapshot = {document:null,revision:0};
  return async route => {
    const p = route.request().postDataJSON();
    if (p.action === 'start') snapshot = {revision:1,document:initialInterviewDocument(true)};
    else if (p.action === 'draft') snapshot.document.draftAnswer = p.answer;
    else if (p.action === 'answer') {
      const doc = snapshot.document;
      assert.equal(p.answer, opening);
      const profileProposals = profileFacts.map(({fieldId,value,quote}) => ({
        id:'profile:'+fieldId,fieldId,values:[value],mode:null,exclude:false,
        evidence:[{turnId:'opening',quote}],summary:quote,needsClarification:false,
      }));
      snapshot = {revision:snapshot.revision+1,carryForwardIds:[],coverage:{answered:0,required:47},
        document:{...doc,profileProposals,status:'review',currentQuestion:null,lastMode:'luna',pendingAnalysis:false,draftAnswer:'',turns:[{id:'opening',topic:'intent',question:doc.currentQuestion.text,answer:p.answer,skipped:false}]}};
    } else if (p.action === 'structuredConfirm') {
      const confirmed = p.choices.map(choice => {
        const [kind,fieldId,side] = choice.id.split(':');
        return {...choice,kind,fieldId,side,summary:'',evidence:[],needsClarification:false};
      });
      const doc = p.profileChoices?.length ? confirmProfileChoices(snapshot.document,p.profileChoices) : snapshot.document;
      snapshot = {revision:snapshot.revision+1,structuredConfirmation:true,coverage:{answered:confirmed.length,required:confirmed.length},document:{...doc,status:'confirmed',confirmed}};
    } else if (p.action !== 'load') throw Error('Unexpected interview action '+p.action);
    return route.fulfill({json:snapshot});
  };
}

async function register(browser, gender) {
  const page = await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,locale:'ar-SA',reducedMotion:'reduce'});
  const errors = [], external = [];
  page.setDefaultTimeout(10000);
  page.on('pageerror', event => {errors.push(event.message); console.error(event.message)});
  const interview = interviewTransport();
  await page.route('**/*', route => {
    const u = new URL(route.request().url());
    if (u.hostname !== '127.0.0.1') {external.push(u.origin);return route.abort()}
    return u.pathname === '/api/interview' ? interview(route) : route.continue();
  });
  const button = name => page.getByRole('button',{name,exact:typeof name === 'string'});
  const next = () => page.locator('.nf-intake-actions > button[type=submit]').click();
  const chapter = async key => {
    await page.locator('main[data-chapter='+key+']').waitFor();
    await page.waitForFunction(() => {
      const content = document.querySelector('[data-nf-intake-scroll]');
      if (content) return content.scrollTop < 2;
      const form = document.querySelector('[data-nf-keyboard-form]');
      return window.scrollY < 2 && (!form || form.scrollTop < 2);
    }, null, {timeout:5000});
  };
  const select = async (label,value) => {await button(label).click();await page.getByRole('option',{name:value,exact:true}).click()};
  const person = gender==='man'?'خالد':'سارة';
  try {
    await page.goto(server.resolvedUrls.local[0]+'__registration',{waitUntil:'domcontentloaded',timeout:60000});
    await page.getByRole('button',{name:'المتابعة بالبريد الإلكتروني',exact:true}).click();
    await page.locator('input[name=email]').fill(gender+'@example.test');
    await page.locator('input[name=password]').fill('synthetic-password-only');
    const agreements = page.locator('.wd-entry-agreements input[type=checkbox]');
    assert.equal(await agreements.count(),3);
    for (const agreement of await agreements.all()) {
      assert(await agreement.evaluate(input=>input.required));
      await agreement.check();
    }
    await button('تأكيد الجوال وإنشاء الحساب').click();
    await chapter('identity');
    await button(gender==='man'?'رجل':'امرأة').click();
    await page.getByLabel('الاسم الأول',{exact:true}).fill(person);
    await page.getByLabel('اسم العائلة',{exact:true}).fill('الناصر');
    await page.locator('[data-field=displayName]').fill(person);
    await next();
    await page.locator('[data-field=birthDate]').fill(gender==='man'?'1995-03-02':'1997-04-15');
    await button('الرياض').click(); await select(/^ما جنسيتك/,gender==='man'?'سعودي':'سعودية'); await next();
    await button(/^لم يسبق.*الزواج$/).click(); await next();
    // The finished basics hand over through the journey preview.
    await page.getByRole('dialog',{name:'الحين نتعرّف عليك صدق'}).getByRole('button',{name:'يلا نبدأ',exact:true}).click();
    await chapter('compatibility');
    assert.equal(await page.getByRole('checkbox',{name:/أوافق على جلسة التوافق/}).count(),0);
    // Luna's opening night greets every new session; one tap starts the conversation.
    await page.locator('dialog[open][data-registration] .wi-moon-start').click();
    await page.locator('dialog[open][data-registration] #wi-answer').fill(opening);
    await button('إرسال الرسالة').click();
    const card = page.locator('.wi-hybrid-card');
    await card.waitFor();
    // Luna opens the questions by the member's first name.
    assert.match(await page.locator('.wi-luna-says .mi-sr-only').innerText(), /^لونا: حيّاك يا \S+\. /);
    // «لوحتك» is a sheet under the questions: it follows a drag to its stops, and a tap or Escape works without one.
    {
      const dash = page.locator('.wi-dash'), head = page.locator('.wi-portrait-card');
      const top = () => dash.evaluate(node => Math.round(node.getBoundingClientRect().top));
      const box = await head.boundingBox(), rest = await top();
      assert.equal(await dash.getAttribute('data-detent'), '0');
      assert.ok(await page.locator('.wi-dash-body').evaluate(node => node.inert), 'the collapsed list is out of reach');
      // On a short screen the answers scroll; the last one still comes to rest above the sheet.
      await page.locator('.wi-hybrid-option').last().evaluate(node => node.scrollIntoView({ block: 'end' }));
      const lastOption = await page.locator('.wi-hybrid-option').last().boundingBox();
      assert.ok(lastOption.y + lastOption.height <= rest, 'the collapsed sheet covers no answer');
      await page.locator('.wi-content').evaluate(node => node.scrollTo(0, 0));
      const x = box.x + box.width / 2, y = box.y + 20;
      await page.mouse.move(x, y); await page.mouse.down();
      for (let step = 1; step <= 8; step++) await page.mouse.move(x, y - step * 70, { steps: 2 });
      assert.ok(await top() < rest - 400, 'the sheet follows the finger');
      await page.mouse.up();
      await page.waitForFunction(() => document.querySelector('.wi-dash')?.getAnimations().length === 0);
      assert.equal(await dash.getAttribute('data-detent'), '2');
      assert.equal(await head.getAttribute('aria-expanded'), 'true');
      assert.ok(await top() < page.viewportSize().height * .2, 'full height');
      // A short drag down settles on the middle stop.
      const open = await head.boundingBox();
      await page.mouse.move(x, open.y + 20); await page.mouse.down();
      for (let step = 1; step <= 6; step++) await page.mouse.move(x, open.y + 20 + step * 50, { steps: 2 });
      await page.waitForTimeout(150);
      await page.mouse.up();
      await page.waitForFunction(() => document.querySelector('.wi-dash')?.getAnimations().length === 0);
      assert.equal(await dash.getAttribute('data-detent'), '1');
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => document.querySelector('.wi-dash')?.getAnimations().length === 0);
      assert.equal(await dash.getAttribute('data-detent'), '0');
      assert.equal(await top(), rest, 'the sheet returns to rest');
      assert.ok(await page.locator('dialog[open][data-registration]').count(), 'Escape closes the sheet, not Luna');
      await head.click();
      assert.equal(await dash.getAttribute('data-detent'), '1', 'a tap opens it without a gesture');
      await page.locator('.wi-dash-veil').click({ position: { x: 20, y: 20 } });
      assert.equal(await dash.getAttribute('data-detent'), '0');
      await page.waitForFunction(() => document.querySelector('.wi-dash')?.getAnimations().length === 0);
    }
    for (let i=0;await card.count();i++) {
      assert(i<65,'assessment must advance');
      const id = await page.locator('.wi-question-route').getAttribute('data-active-field');
      await card.locator('.wi-hybrid-field[data-field-id="' + id + '"] :is(.wi-hybrid-option,.wi-answer-segment)').first().press('Space');
    }
    // Luna first reads the member back on the night sky, then the review opens with the same reading.
    const reveal = page.getByRole('dialog',{name:/^قراءتي لك يا /});
    await reveal.waitFor();
    await reveal.getByRole('button',{name:/لوحتك كاملة$/}).click();
    await reveal.waitFor({state:'detached'});
    // The review opens with Luna's reading, addressed to the member.
    await page.locator('.wi-portrait-closing[data-reading]').getByText(/^قراءتي لك يا /).waitFor();
    const carryProfile = page.locator('.wi-profile-carry-choice input');
    assert(await carryProfile.isVisible(),'the profile opt-in must be visible without opening a disclosure');
    assert.equal(await carryProfile.isChecked(),false);
    const carry = gender==='woman';
    if(carry) await carryProfile.check();
    await button(/^(هذا يمثّلني|اعتماد إجاباتي)$/).click();
    // Luna's closing message hands straight on to the next registration step.
    await page.locator('dialog[open][data-registration]').getByRole('button',{name:'متابعة إلى تفاصيلك',exact:true}).click();
    await chapter('details');
    assert.equal(await page.getByRole('checkbox',{name:/أوافق على معالجة التفاصيل الحساسة/}).count(),0);
    assert.equal(await page.getByRole('checkbox',{name:/أوافق على عرض التفاصيل الحساسة/}).count(),0);
    await page.reload();
    await chapter('details');
    assert.equal(await page.getByRole('checkbox',{name:/أوافق على معالجة التفاصيل الحساسة/}).count(),0);
    const slides = page.locator('.wd-signup-slides[data-chapter=details]');
    for(let i=0;await slides.count();i++) {
      assert(i<20,'details must advance');
      const question=await slides.getAttribute('data-question');
      if(question==='body') {
        await page.getByRole('spinbutton',{name:/^الطول/}).fill(gender==='man'?'178':'165');
        await page.getByRole('spinbutton',{name:/^الوزن/}).fill(gender==='man'?'75':'60');
      } else if(question==='skinTone') {
        await page.locator('.nf-tone-choices button').nth(2).click();
      } else if(question==='languages') {
        await page.locator('.nf-language-chips').getByText('العربية',{exact:true}).click();
      } else if(question==='languageOpenness') {
        await button('أفضّل أن نتحدث لغة مشتركة').click();
      } else if(question==='marriageTimeline') {
        assert(!carry,'accepted marriage timing must not be asked again');
        await button('خلال ٣–٦ أشهر').click();
      } else if(question==='meetingPreference') {
        await button('أفضل لقاءً بحضور الأهل قبل الخطوة الرسمية').click();
      } else if(question==='polygynyPreference') {
        await button(/لا (أرغب|أقبل|أفضل|أفكر).*التعدد/).click();
      } else if(question==='childrenCount') {
        await button('دون أبناء').click();
      } else if(question==='smoking') {
        await button('لا أستخدم أيًا منها').click();
      }
      await next();
    }
    await chapter('criteria');
    await button(/لا تفضيل لديّ في المعايير التي لم أجب عنها/).click(); await next();
    await chapter('preferences');
    if(carry) {
      const savedFamily = page.locator('details').filter({has:page.locator('summary',{hasText:'وقت إشراك الأهل: من البداية'})});
      assert.equal(await savedFamily.evaluate(node=>node.open),false);
      await savedFamily.locator('summary').click();
      assert.equal(await button('من البداية').getAttribute('aria-pressed'),'true');
      await savedFamily.locator('summary').click();
    } else await button('من البداية').click();
    await next();
    await chapter('story');
    if(carry) assert.equal(await button(/^مجال العمل أو الوضع المهني/).count(),0,'accepted profession must not be asked alongside missing education');
    else await select(/^مجال العمل أو الوضع المهني/,'التقنية والبرمجة');
    await select(/^المؤهل الدراسي/,'بكالوريوس'); await next();
    assert(await page.locator('[data-field=bio]').inputValue());
    await button('أبحث عن زواج جاد').click(); await next();
    for(const choice of await page.locator('.nf-prompt-choices button').all()) {
      await choice.click(); await page.locator('.nf-prompt-editor textarea').fill('التفاهم والاحترام مهمان في حياتي.');
    }
    await next();
    await chapter('avatar');
    if(gender==='woman') await page.getByRole('tab',{name:/صورة بتمويه اختياري/}).click();
    const png=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=500;c.height=600;const ctx=c.getContext('2d');ctx.fillStyle='#bd9a9a';ctx.fillRect(0,0,500,600);return c.toDataURL().split(',')[1]});
    await page.locator('input[type=file]').setInputFiles({name:'fictional.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
    await button('اعتماد الإطار').click();
    if(gender==='woman') {
      await page.locator('#portrait-blur:enabled').press('End');
      await page.locator('.nf-photo-reveal select').selectOption('family');
    }
    const photoPermission=page.locator('.nf-photo-consent input');
    await photoPermission.waitFor();
    assert.equal(await photoPermission.isChecked(),false);
    await photoPermission.check();
    await page.getByText(gender==='man'?'صورتك جاهزة، اكتملت مطابقة الصورة.':'صورتك جاهزة بإعدادات الخصوصية التي اخترتِها.',{exact:true}).waitFor();
    await next(); await chapter('readiness');
    await page.getByText('أرتاح لإشراك الأهل من البداية',{exact:true}).waitFor();
    assert.equal(await button('أرتاح لإشراك الأهل من البداية').count(),0,'readiness carries forward the family timing');
    await button('أقدر أبدأ خطوة رسمية قريب').click();
    await page.getByRole('checkbox',{name:'أوافق على اتفاق العضوية'}).check(); await next();
    await chapter('review');
    const integrity = page.getByRole('checkbox',{name:/أقرّ بصدق إجاباتي/});
    assert.equal(await integrity.isChecked(),false);
    await next();
    await page.getByRole('alert').filter({hasText:'إقرار صدق الإجابات'}).waitFor();
    assert.equal(await integrity.evaluate(node=>node===document.activeElement),true);
    assert.equal(await page.evaluate(()=>Boolean(window.__submitted)),false);
    if(carry) {
      await integrity.check();
      const personal = page.locator('.nf-intake-review-group').filter({has:page.locator('summary',{hasText:'تفاصيلك الشخصية'})});
      if(!await personal.evaluate(node => node.open)) await personal.locator('summary').click();
      await personal.getByRole('button',{name:'تعديل تفاصيلك الشخصية'}).click();
      await chapter('details');
      // Corrections walk every details question once, topic by topic, ending with marriage plans.
      const topics=[];
      for (let i=0;await slides.getAttribute('data-question')!=='plans';i++) {
        assert(i<20,'details corrections must reach the plans question');
        const topic=Number(await slides.getAttribute('data-slide-index'));
        if(topics.at(-1)!==topic) topics.push(topic);
        const before=await slides.getAttribute('data-question');
        await next();
        await page.waitForFunction(previous=>document.querySelector('.wd-signup-slides[data-chapter=details]')?.dataset.question!==previous,before);
      }
      assert.deepEqual(topics,[1,2,3,4,5,6,7]);
      await page.getByRole('heading',{name:/^كيف تتخيّل(ين)? حياتكم الزوجية؟$/}).waitFor();
      await next(); await chapter('review');
      assert.equal(await integrity.isChecked(),false,'returning from corrections requires a fresh acknowledgment');
    }
    await integrity.check();
    await next(); await page.getByRole('heading',{name:'تم إرسال الملف'}).waitFor();
    const {account,profile,photo,photoStatus}=await page.evaluate(()=>window.__submitted);
    assert.equal(profile.displayName,person);assert.equal(profile.gender,gender);
    assert.equal(profile.profession,'التقنية والبرمجة');
    assert.equal(profile.marriageBasics.marriageTimeline,'three_to_six_months');
    assert.equal(photoStatus,gender==='man'?'verified':'ready');
    assert.equal(Object.keys(profile.personalityAnswers).length,15);
    assert(profile.signupConsents.assessment);assert.equal(profile.signupConsents.sensitivePublication,false);
    assert.equal(profile._applicationIntegrity,'wudayn-application-integrity-v1');
    assert.equal(profile._membershipReadiness.family,'early');
    assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
    console.log('PASS',gender,'account entry, identity, assessment, sensitive draft recovery, photo, readiness and application submission');
    if(gender==='woman') assert.deepEqual(photo,{blur:100,revealPolicy:'family'});
    return {profile,account,photo};
  } catch(error) {
    await page.screenshot({path:resolve(output,gender+'-failure.png')}).catch(()=>{});
    console.error(gender,(await page.locator('body').innerText()).slice(-2500));throw error;
  } finally {await page.close()}
}

let browser;
try {
  await server.listen();
  browser=await chromium.launch({headless:true,channel:'chrome'});
  const profiles=[], identities={}, portraits={};
  for(const gender of ['man','woman']) {
    const {profile,account,photo}=await register(browser,gender);
    profiles.push(profile);
    identities[gender]=account;
    portraits[gender]=photo;
  }
  const {runRegistrationMatching}=await import('../supabase/tests/registration-matching-journey.mjs');
  console.log('PASS',await runRegistrationMatching(profiles,identities,portraits));
} finally {await browser?.close();await server.close()}
