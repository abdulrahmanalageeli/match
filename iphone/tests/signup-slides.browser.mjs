// Local-only integration check: actual onboarding, interview, fields, and private draft persistence.
// Run: node tests/signup-slides.browser.mjs. No production services or member records.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer, transformWithEsbuild } from 'vite';
import catalog from '../src/compatibility/catalog.json' with { type: 'json' };
import openingPrompts from '../src/interview/opening-prompts.json' with { type: 'json' };
import personality from '../src/compatibility/personality-catalog.json' with { type: 'json' };

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
process.chdir(root);
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.NISFAYN_PLAYWRIGHT_MODULE||'C:/Users/timgo/PycharmProjects/Tracker/.venv/lib/site-packages/playwright/driver/package');
const width=Number(process.env.NISFAYN_QA_WIDTH||390),reducedMotion=process.env.NISFAYN_QA_REDUCED_MOTION==='1';
const artifacts=resolve(root,'.tmp/signup-slides-review',`${width}-${reducedMotion?'reduced':'normal'}`);await mkdir(artifacts,{recursive:true});
const owner='11111111-1111-1111-1111-111111111111',drafts=new Map(),calls=[];
const deviceRecords = new Map();
const simulatedKeychain = {
 name:'simulated-ios-keychain',
 enforce:'pre',
 transform(code,id) {
   if (!id.replaceAll('\\','/').endsWith('/src/session.ts')) return;
   return code.replace('export function privateDraftKeychain() {', `export function privateDraftKeychain() {
     if (new URLSearchParams(location.search).has('recovery')) return {
       read:key=>window.testKeychain('read',key),
       write:(key,value)=>window.testKeychain('write',key,value),
       remove:key=>window.testKeychain('remove',key),
     };`);
 },
};
const quote='أحب الهدوء والوضوح، وتكوين أسرة مستقرة. أفضّل أن نتحدث بصراحة عن اختلافاتنا.';
const proposed=[...catalog.dimensions.flatMap(item=>['self','partner'].map(side=>({id:`preference:${item.id}:${side}`,kind:'preference',fieldId:item.id,side,values:[item.options[0].code]}))),...personality.map(item=>({id:`personality:${item.id}`,kind:'personality',fieldId:item.id,side:'self',values:['C']}))].map(item=>({...item,summary:'من إجابتك',evidence:[{turnId:'t1',quote}],needsClarification:false}));
const base={version:'interview-v1',consentVersion:'wudayn-interview-v1',model:'gpt-6-luna',promptVersion:'wudayn-interview-3',status:'active',turns:[],currentQuestion:{topic:'intent',text:'كيف تتصور حياتك المشتركة؟',suggestions:[]},proposals:[],readiness:[],clarifications:[],confirmed:[],lastRequestId:null,lastMode:'luna',pendingAnalysis:false,draftAnswer:'',reviewSharing:false,confirmedAt:null};
const apiMock=`
let snapshot={document:null,revision:0,coverage:{answered:0,required:44},fallbackAvailable:false};const base=${JSON.stringify(base)},proposals=${JSON.stringify(proposed)};
export class InterviewError extends Error{}
export async function requestInterview(auth,payload){
 (window.__interviewCalls??=[]).push(payload);await new Promise(resolve=>setTimeout(resolve,40));
 if(payload.action==='load' && new URLSearchParams(location.search).has('restore-language')) {
   await new Promise(resolve=>{window.__releaseSignupLuna=resolve});
   const turn={id:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',topic:'intent',question:base.currentQuestion.text,answer:'أتكلم العربية',skipped:false};
   const spoken={id:'profile:marriageBasics.spokenLanguages',fieldId:'marriageBasics.spokenLanguages',values:['العربية'],mode:null,exclude:false,summary:turn.answer,evidence:[{turnId:turn.id,quote:turn.answer}],needsClarification:false};
   return {...snapshot,document:{...base,status:'confirmed',turns:[turn],profileConfirmed:[spoken]}};
 }
 const plan=new URLSearchParams(location.search).get('plan');
 if(payload.action==='load' && plan) return {...snapshot,document:{...base,status:'confirmed',turns:[{id:'step',topic:'intent',question:${JSON.stringify(openingPrompts.nextStep)},answer:plan,skipped:false}]}};
 if(payload.action==='start')snapshot={...snapshot,document:structuredClone(base),revision:1};
 if(payload.action==='draft')snapshot={...snapshot,document:{...snapshot.document,draftAnswer:payload.answer},revision:snapshot.revision+1};
 if(payload.action==='answer')snapshot=new URLSearchParams(location.search).has('failure')?{...snapshot,fallbackAvailable:true,document:{...snapshot.document,pendingAnalysis:true,lastMode:'guided',proposals:proposals.slice(0,3).map((item,index)=>({...item,needsClarification:index===2})),draftAnswer:''},revision:snapshot.revision+1}:{...snapshot,coverage:{answered:44,required:44},document:{...snapshot.document,status:'review',turns:[{id:'t1',topic:'intent',question:base.currentQuestion.text,answer:payload.answer,skipped:false}],currentQuestion:null,proposals,draftAnswer:''},revision:snapshot.revision+1};
 if(payload.action==='confirm')snapshot={...snapshot,document:{...snapshot.document,status:'confirmed',confirmed:payload.choices.map(choice=>({...proposals.find(item=>item.id===choice.id),values:choice.values})),reviewSharing:payload.shareReview},revision:snapshot.revision+1};
 return structuredClone(snapshot);
}`;
const cloudMock=`
export const cloud={},cloudSelected=true,cloudConnection={url:'http://127.0.0.1',key:'mock'},phoneOtpEnabled=false;
export class CloudError extends Error{}
export async function cloudSessionId(){return '${owner}'}
export async function cloudLogout(){}
export async function callRpc(name,params,expectedUser){if(name==='marriage_launch_note')return true;const response=await fetch('/__interview-draft-rpc',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name,params,expectedUser})});if(!response.ok)throw Error('Mock draft failure');return response.json()}
export function createRecoveryClient(){return cloud}
export async function cloudRequest(){throw Error('Submitting a real application is forbidden')}
export async function resendSignupConfirmation(){throw Error('No email in this check')}
export async function sendPhoneOtp(){throw Error('No SMS in this check')}
export async function verifyPhoneOtp(){throw Error('No SMS in this check')}
`;
const fixture=`
import React,{useRef,useState}from'react';import{createRoot}from'react-dom/client';
import'/src/ambient.css';import'/src/home.css';import'/src/design.css';import'/src/flows.css';import'/src/screens.css';import'/src/motion.css';import'/src/onboarding/arrivalJourney.css';import'/src/onboarding/arrivalAssessments.css';import'/src/arrivalSurfaces.css';import'/src/typography.css';import'/src/onboarding/memberRegistrationTheme.css';
import{GuidedApplication}from'/src/onboarding/GuidedApplication';import{initialDraft}from'/src/onboarding/draft';import{initializeDevicePreferences}from'/src/settings/preferences';
initializeDevicePreferences();
function Fixture(){const query=new URLSearchParams(location.search),chapter=query.get('chapter')??'compatibility',live=query.has('interview');const ref=useRef(null);if(!ref.current&&!query.has('recovery')){ref.current=initialDraft('${owner}',null);ref.current.step=chapter;if(chapter!=='identity'){Object.assign(ref.current.answers,{firstName:'سارة',lastName:'الناصر',displayName:'نورة',gender:'woman',birthDate:'1998-05-12',age:'28',city:'الرياض',marriageBasics:{maritalStatus:'never_married',polygynyPreference:'not_open'}});}if(query.has('saved-family'))ref.current.answers.familyPreference='من البداية';if(query.has('saved-criteria'))ref.current.answers.partnerCriteria={profession:{mode:'any'},height:{mode:'prefer',min:160}};if(['criteria','review','readiness'].includes(chapter))ref.current.permissions={version:'2026-11-07-privacy',assessment:true,sensitiveProfile:false,interview:true};}window.__onboardingDraft=ref;return <GuidedApplication initial={null} previouslyApproved={false} busy={false} back={()=>{}} onPrivacy={()=>{}} save={()=>{throw Error('Do not submit')}} demo={!live} preview={!live} startAt={chapter} draftRef={ref} draftOwner='${owner}' accountAgreements={{version:'2026-11-07-privacy',adult:true,terms:true,privacy:true}} interviewAuth={live?{token:'${owner}'}:null}/>}
createRoot(document.getElementById('root')).render(<div className='phone-app' dir='rtl' lang='ar'><Fixture/></div>);
`;
const server=await createServer({root,configFile:resolve(root,'vite.config.ts'),cacheDir:resolve(root,'node_modules/.vite-onboarding-interview'),server:{host:'127.0.0.1',port:5287,strictPort:true},optimizeDeps:{entries:[],include:['react','react-dom/client','react/jsx-runtime','lucide-react','@capacitor/core','react-native-reanimated','react-native-worklets'],esbuildOptions:{resolveExtensions:['.web.tsx','.web.ts','.web.jsx','.web.js','.tsx','.ts','.jsx','.js','.mjs','.json']}},plugins:[simulatedKeychain,{name:'isolated-onboarding-interview',enforce:'pre',resolveId(id){if(id==='virtual:onboarding-interview')return '\0onboarding-interview'},async load(id){const path=id.replaceAll('\\','/');if(path.endsWith('/src/cloud.ts'))return cloudMock;if(path.endsWith('/src/interview/api.ts'))return apiMock;if(path.endsWith('/src/motion/SkiaSurface.tsx'))return `import{createElement}from'react';export function SkiaSurface({className,fallback}){return createElement('div',{className,'aria-hidden':true},fallback)}`;if(id==='\0onboarding-interview')return(await transformWithEsbuild(fixture,'fixture.tsx',{loader:'tsx',jsx:'automatic'})).code},configureServer(dev){dev.middlewares.use(async(req,res,next)=>{
 if(req.url==='/__interview-draft-rpc'&&req.method==='POST'){let body='';for await(const chunk of req)body+=chunk;const input=JSON.parse(body);if(input.name==='marriage_launch_note'){res.setHeader('Content-Type','application/json');res.end('null');return;}assert.equal(input.expectedUser,owner);assert.equal(input.name,'marriage_onboarding_draft');calls.push(input);const{command,payload}=input.params;if(command==='save')drafts.set(owner,structuredClone(payload));if(command==='delete')drafts.delete(owner);res.setHeader('Content-Type','application/json');res.end(JSON.stringify(command==='load'?drafts.get(owner)??null:{saved:true}));return}
 if(req.url?.startsWith('/__onboarding-interview')){const html=await dev.transformIndexHtml('/__onboarding-interview','<!doctype html><html lang="ar" dir="rtl"><head><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"></head><body><div id="root"></div><script type="module" src="/@id/__x00__onboarding-interview"></script></body></html>');res.setHeader('Content-Type','text/html');res.end(html);return}next();
})}}]});await server.listen();
let browser,page;const errors=[],externalRequests=[],checks=[];
try{
 browser=await chromium.launch({headless:true,channel:'chrome'});
 page=await browser.newPage({viewport:{width,height:844},isMobile:true,hasTouch:true,reducedMotion:reducedMotion?'reduce':'no-preference'});page.setDefaultTimeout(10000);page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',route=>{const u=new URL(route.request().url());if(['localhost','127.0.0.1'].includes(u.hostname)||u.protocol==='data:')return route.continue();externalRequests.push(u.origin);return route.abort()});
 await page.exposeFunction('testKeychain',(op,key,value)=>{
   if(op==='read')return deviceRecords.get(key)??null;
   if(op==='write')deviceRecords.set(key,value);
   if(op==='remove')deviceRecords.delete(key);
 });
 const next=()=>page.locator('.nf-intake-actions>button[type=submit]').click();
 async function open(chapter){await page.goto('http://127.0.0.1:5287/__onboarding-interview?chapter='+chapter,{waitUntil:'networkidle',timeout:60000});await page.locator('.wd-signup-slides').waitFor();}
 async function capture(name){await page.evaluate(async()=>{await document.fonts.ready;document.activeElement?.blur();scrollTo(0,0)});await page.waitForTimeout(400);await page.screenshot({path:resolve(artifacts,name+'.png'),fullPage:true});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));}
 const readinessUrl='http://127.0.0.1:5287/__onboarding-interview?chapter=readiness&interview&plan=';
 for(const [plan,explicit] of [['إذا ارتحنا لبعض أكلم أهلي',false],['أقدر أتقدم رسميًا قريب',true]]){
   await page.goto(readinessUrl+encodeURIComponent(plan)+(explicit?'&saved-family':''),{waitUntil:'networkidle',timeout:60000});
   await page.getByText('خطتك من حديثك مع لونا',{exact:true}).click();
   await page.getByText(plan,{exact:true}).waitFor();
   assert.equal(await page.getByText('لو كان التوافق واضحًا، وش الخطوة اللي تقدر تبدأها؟',{exact:true}).count(),0);
   assert.equal(await page.getByText('ومتى تقدر تبدأ الخطوة الرسمية؟',{exact:true}).count(),explicit?0:1);
   if(explicit){
     const agreement=page.getByRole('checkbox',{name:'أوافق على اتفاق العضوية'});
     assert.equal(await agreement.isChecked(),false);
     assert.equal(await page.getByText('أرتاح لإشراك الأهل من البداية',{exact:true}).count(),1);
     assert.equal(await page.getByRole('button',{name:'أرتاح لإشراك الأهل من البداية',exact:true}).count(),0);
     await agreement.check();
     assert.equal(await page.evaluate(()=>window.__onboardingDraft.current.answers.membershipReadiness.nextStep),'soon');
     assert.equal(await page.evaluate(()=>window.__onboardingDraft.current.answers.membershipReadiness.family),'early');
     await page.locator('.nf-readiness-card').filter({hasText:'استعدادك للخطوة الرسمية'}).getByRole('button',{name:'تعديل',exact:true}).click();
     await page.getByRole('button',{name:'ما أقدر أبدأ خطوة رسمية الآن',exact:true}).click();
     assert.equal(await page.evaluate(()=>window.__onboardingDraft.current.answers.membershipReadiness.nextStep),'not_yet');
   }else{
     assert.equal(await page.evaluate(()=>window.__onboardingDraft.current.answers.membershipReadiness?.nextStep),undefined);
   }
 }
 console.log('PASS: private Luna plan on resume, no repeated plan question, timing only if unresolved, editable declaration and explicit agreement');
 if(!process.argv.includes('--readiness-only')){
 await open('identity');assert.equal(await page.locator('.nf-intake-title').isVisible(),false);assert.equal(await page.getByRole('progressbar').count(),1);
 // Gender comes first: one tap answers it and advances without a Continue tap.
 assert.equal(await page.locator('.wd-logo-hero img').first().evaluate(node=>node.complete && node.naturalWidth>0),true);
 assert.equal(await page.locator('.wd-gender-pair img').count(),2);await capture('00-gender');
 await page.getByRole('button',{name:'امرأة',exact:true}).click();assert.equal(await page.evaluate(()=>window.__onboardingDraft.current.answers.gender),'woman');
 await page.locator('[data-field=firstName]').waitFor();
 // Official and public names share one step; each missing field is reported in order.
 await capture('01-name');await next();await page.locator('.wd-slide-error').waitFor();assert.equal(await page.locator('[data-field=city]').count(),0);
 assert.equal(await page.locator('[data-field=firstName]').evaluate(node=>getComputedStyle(node).direction),'rtl');
 await page.getByLabel('الاسم الأول',{exact:true}).fill('سارة');await page.getByLabel('اسم العائلة',{exact:true}).fill('الناصر');
 await next();await page.getByRole('alert').filter({hasText:'وش الاسم اللي تحب يظهر في ملفك؟'}).waitFor();assert.equal(await page.locator('[data-field=displayName]').getAttribute('aria-invalid'),'true');
 await page.locator('[data-field=displayName]').fill('نورة');assert.equal(await page.locator('.wd-slide-content').getAttribute('data-complete'),'true');await capture('01-name-complete');await page.locator('[data-field=displayName]').press('Enter');await page.getByRole('heading',{name:'عمرك وإقامتك',exact:true}).waitFor();assert.equal(await page.locator('.nf-intake').getAttribute('data-chapter'),'identity');
 const birthday=page.getByLabel('تاريخ الميلاد · ميلادي',{exact:true});
 await capture('birthday-empty');
 await birthday.fill('1998-05-12');
 assert.deepEqual(await page.locator('.wd-birthday-parts strong').allTextContents(),['١٢','مايو','١٩٩٨']);
 await capture('birthday-localized');
 await next();await page.getByRole('alert').filter({hasText:'اختر مدينة إقامتك'}).waitFor();assert.equal(await birthday.getAttribute('aria-invalid'),null);assert.equal(await page.evaluate(()=>window.__onboardingDraft.current.answers.city),'');await capture('02-city');
 await page.getByRole('button',{name:'الرياض',exact:true}).click();await next();await page.getByRole('alert').filter({hasText:'اختر جنسيتك'}).waitFor();await page.getByRole('button',{name:/^ما جنسيتك/}).click();await page.getByRole('option',{name:'سعودية',exact:true}).click();assert.equal(await page.evaluate(()=>window.__onboardingDraft.current.answers.marriageBasics.nationality),'سعودي');await next();await page.getByRole('heading',{name:'حالتك الاجتماعية',exact:true}).waitFor();
 await page.locator('.nf-intake-header').getByRole('button',{name:'رجوع',exact:true}).click();assert.equal(await birthday.inputValue(),'1998-05-12');assert.equal(await page.getByRole('button',{name:'الرياض',exact:true}).getAttribute('aria-pressed'),'true');
 await next();await page.getByRole('button',{name:/^لم يسبق.*الزواج$/}).click();assert.equal(await page.getByRole('button',{name:'لا أقبل التعدد',exact:true}).count(),0);await next();const journey=page.getByRole('dialog',{name:'الحين نتعرّف عليك صدق'});await journey.waitFor();assert.ok(await journey.getByRole('img',{name:/الوقت المتوقع/}).isVisible());await capture('03-journey');await journey.getByRole('button',{name:'يلا نبدأ',exact:true}).click();await page.locator('.nf-intake[data-chapter=compatibility]').waitFor();await journey.waitFor({state:'detached'});checks.push('age and residence share a screen, missing facts block progression, Back preserves each answer, and the journey preview leads from eligibility to Luna');await capture('03-assessment');
 await open('details');
 const disclosure=page.locator('.wd-slide-kicker'),processing=page.getByRole('checkbox',{name:/أوافق على معالجة/}),publication=page.getByRole('checkbox',{name:/أوافق على عرض/});
 assert.match(await disclosure.innerText(),/موافقتين منفصلتين للمعالجة والعرض/);
 assert.ok((await disclosure.boundingBox()).y < (await processing.boundingBox()).y);
 assert.equal(await page.getByRole('heading',{name:'خصوصية التفاصيل',exact:true}).count(),1);
 assert.equal(await page.getByRole('spinbutton',{name:/^الطول/}).count(),0);
 await capture('privacy-before-consent');
 const previousViewport=page.viewportSize();
 const previousText=await page.locator('html').getAttribute('data-nf-text');
 await page.setViewportSize({width:320,height:568});
 await page.evaluate(()=>{document.documentElement.dataset.nfText='large';});
 assert.ok(await disclosure.evaluate(el=>parseFloat(getComputedStyle(el).fontSize)>=16));
 assert.ok(await page.locator('.nf-consent-choice small').first().evaluate(el=>parseFloat(getComputedStyle(el).fontSize)>=16));
 await capture('privacy-320-large');
 await page.evaluate(value=>{
   if(value===null)delete document.documentElement.dataset.nfText;
   else document.documentElement.dataset.nfText=value;
 },previousText);
 await page.setViewportSize(previousViewport);
 await processing.click();
 await publication.waitFor();
 assert.equal(await publication.isChecked(),false);
 await next();
 await page.locator('.wd-slide-error').waitFor();
 await publication.click();
 await page.waitForFunction(()=>window.__onboardingDraft.current.permissions?.sensitivePublication === true);
 await next();await page.getByRole('heading',{name:'كم طولك ووزنك؟',exact:true}).waitFor();assert.equal(await page.locator('.nf-marriage-group').count(),1);
 await page.getByRole('spinbutton',{name:/^الطول/}).fill('165');await page.getByRole('spinbutton',{name:/^الوزن/}).fill('60');assert.equal(await page.evaluate(()=>window.__onboardingDraft.current.answers.marriageBasics.heightCm),165);assert.equal(await page.evaluate(()=>window.__onboardingDraft.current.answers.marriageBasics.weightKg),60);await next();await page.getByRole('heading',{name:'وش أقرب درجة للون بشرتك؟',exact:true}).waitFor();assert.equal(await page.getByRole('button',{name:'أفضل عدم الإفصاح',exact:true}).count(),0);
 await next();await page.getByText('اختر درجة البشرة الأقرب لك.',{exact:true}).waitFor();await capture('04-appearance');
 await page.locator('.nf-tone-choices button').nth(2).click();await next();
 // Dress is required for women since 678bdf9: the style and the stance on changing it.
 await page.getByRole('heading',{name:'وش لباسك الحالي؟',exact:true}).waitFor();await page.getByRole('button',{name:'حجاب',exact:true}).click();await page.getByRole('button',{name:'أرغب في الاستمرار باختياري الحالي',exact:true}).click();await next();
 await page.getByRole('heading',{name:/^وش اللغات اللي تتحدث(ها|ينها)؟$/}).waitFor();assert.equal(await page.locator('.nf-marriage-group').count(),1);checks.push('one details question per screen, required skin after consent, publication remains separate');
 await page.locator('.nf-intake-header').getByRole('button',{name:'رجوع',exact:true}).click();await page.getByRole('heading',{name:'وش لباسك الحالي؟',exact:true}).waitFor();
 await page.locator('.nf-intake-header').getByRole('button',{name:'رجوع',exact:true}).click();await page.locator('.nf-tone-choices button[aria-pressed=true]').waitFor();assert.equal(await page.locator('.nf-tone-choices button[aria-pressed=true]').count(),1);assert.equal(await page.evaluate(()=>window.__onboardingDraft.current.permissions.sensitiveProfile),true);
 await next();await page.getByRole('heading',{name:'وش لباسك الحالي؟',exact:true}).waitFor();await next();await page.getByRole('heading',{name:/^وش اللغات اللي تتحدث(ها|ينها)؟$/}).waitFor();await next();await page.getByText('اختر لغة واحدة على الأقل تتحدثها.',{exact:true}).waitFor();
 const languageChips=page.locator('.nf-language-chips');
 await languageChips.getByText('العربية',{exact:true}).click();
 assert.equal(await page.locator('.nf-language-value strong').innerText(),'العربية');
 await page.getByRole('button',{name:/^إضافة لغة/}).click();
 await page.getByRole('combobox',{name:'بحث في إضافة لغة'}).fill('التركية');
 await page.getByRole('option',{name:'التركية',exact:true}).click();
 assert.equal(await languageChips.getByRole('checkbox',{name:'التركية'}).isChecked(),true);
 await page.getByRole('button',{name:/^لغة التواصل المفضّلة/}).click();
 assert.equal(await page.getByRole('option',{name:'الإنجليزية',exact:true}).count(),0);
 await page.getByRole('option',{name:'التركية',exact:true}).click();
 await languageChips.getByText('التركية',{exact:true}).click();
 assert.equal(await page.locator('.nf-language-value strong').innerText(),'العربية');
 await languageChips.getByText('الإنجليزية',{exact:true}).click();
 await capture('languages-compact');
 await next();await page.getByRole('heading',{name:'إذا اختلفت لغتكما، وش يناسبك؟',exact:true}).waitFor();
 await page.getByRole('button',{name:'أفضّل أن نتحدث لغة مشتركة',exact:true}).click();
 await next();checks.push('common and searchable additional languages, automatic single-language preference, and a picker limited to spoken languages');
 await page.getByRole('button',{name:/^جنسيتك/}).click();await page.getByRole('option',{name:/^سعودية?$/}).click();await next();
 // Tribal background is required since 678bdf9 once sensitive details are allowed.
 await page.getByRole('heading',{name:'خلفيتك القبلية',exact:true}).waitFor();await page.getByRole('button',{name:'غير قبلي',exact:true}).click();await next();
 await page.getByRole('button',{name:'خلال ٣–٦ أشهر',exact:true}).click();await next();
 await page.getByRole('button',{name:'أفضل لقاءً بحضور الأهل قبل الخطوة الرسمية',exact:true}).click();await next();assert.equal(await page.getByRole('heading',{name:'حالتك الاجتماعية',exact:true}).count(),0);
 await page.getByRole('heading',{name:'كم عدد أبنائك؟',exact:true}).waitFor();
 const childCount = page.getByRole('button',{name:'دون أبناء',exact:true});
 assert.equal(await childCount.getAttribute('aria-pressed'),'false');
 await capture('child-count-unanswered');
 await next();
 await page.getByRole('alert').filter({hasText:'اختر عدد أبنائك'}).waitFor();
 assert.equal(await page.evaluate(()=>window.__onboardingDraft.current.answers.marriageBasics.childrenCount),undefined);
 await childCount.click();
 assert.equal(await page.evaluate(()=>window.__onboardingDraft.current.answers.marriageBasics.childrenCount),0);
 await capture('child-count-confirmed');
 await next();await page.getByRole('button',{name:'لا أستخدم أيًا منها',exact:true}).click();
 await next();await page.getByRole('heading',{name:'وش هواياتك؟',exact:true}).waitFor();
 await next();await page.getByRole('alert').filter({hasText:'هواية واحدة على الأقل'}).waitFor();
 await page.locator('.nf-hobby-chips').getByRole('button',{name:'القراءة',exact:true}).click();
 await page.getByLabel('أضف هواية بكلماتك').fill('  ركوب   الخيل ');await page.getByRole('button',{name:'إضافة',exact:true}).click();
 assert.deepEqual(await page.evaluate(()=>window.__onboardingDraft.current.answers.marriageBasics.hobbies),['القراءة','ركوب الخيل']);
 await capture('hobbies');
 await next();await page.locator('.nf-intake[data-chapter=criteria]').waitFor();checks.push('hobbies: quick picks plus the member\'s own words, required');checks.push('missing child count stays unanswered and explicit zero unlocks the criteria stage');
 await page.goto('http://127.0.0.1:5287/__onboarding-interview?chapter=criteria',{waitUntil:'networkidle'});
 const criteria = page.locator('[data-field=partnerCriteria]');
 const steps = page.locator('.wd-criteria-steps');
 const onStep = async key => page.waitForFunction(key=>document.querySelector('.wd-criteria-steps')?.dataset.question===key,key);
 // Walk the one-criterion screens forward or back until the named one is showing.
 const goTo = async (key, dir='next') => {
   for(let i=0;await steps.getAttribute('data-question')!==key;i++){
     assert(i<16,'criterion '+key+' must be reachable');
     const before=await steps.getAttribute('data-question');
     if(dir==='next' && requiredCriteria.includes(before) && !await page.evaluate(key=>window.__onboardingDraft.current.answers.partnerCriteria?.[key]?.mode,before))
       await criteria.locator(`[data-criterion=${before}]`).getByRole('button',{name:'لا يهمني',exact:true}).click();
     if(dir==='next') await next(); else await page.locator('.nf-intake-header').getByRole('button',{name:'رجوع',exact:true}).click();
     await page.waitForFunction(before=>document.querySelector('.wd-criteria-steps')?.dataset.question!==before,before);
   }
 };
 const requiredCriteria=['sharedLanguage','education','profession','height','weight','nationality','maritalStatus','children','smoking'];
 await onStep('sharedLanguage');
 assert.equal(await page.getByRole('heading',{name:/^هل تشترط(ين)? لغة مشتركة؟$/}).count(),1);
 for(let i=0;await steps.getAttribute('data-question')!=='maritalStatus';i++){
   assert(i<12);
   const key=await steps.getAttribute('data-question');
   if(requiredCriteria.includes(key)) await criteria.locator(`[data-criterion=${key}]`).getByRole('button',{name:key==='nationality'?'أي جنسية':'لا يهمني',exact:true}).click();
   await next();await page.waitForFunction(key=>document.querySelector('.wd-criteria-steps')?.dataset.question!==key,key);
 }
 const maritalStatus=criteria.locator('[data-criterion=maritalStatus]');
 await maritalStatus.getByRole('button',{name:'شرط أساسي',exact:true}).click();
 assert.equal(await maritalStatus.locator('input:checked').count(),0);
 // A requirement without its target stays on the question.
 await next();
 await maritalStatus.getByRole('alert').waitFor();
 await maritalStatus.getByRole('checkbox',{name:'لم يسبق الزواج',exact:true}).check();
 assert.deepEqual(await page.evaluate(()=>window.__onboardingDraft.current.answers.partnerCriteria.maritalStatus),{mode:'require',values:['never_married']});
 await next();
 await page.waitForFunction(()=>document.querySelector('.wd-criteria-steps')?.dataset.question!=='maritalStatus');
 for(let i=0;await steps.count() && ['children','smoking'].includes(await steps.getAttribute('data-question'));i++){
   assert(i<4);
   const key=await steps.getAttribute('data-question');
   await criteria.locator(`[data-criterion=${key}]`).getByRole('button',{name:'لا يهمني',exact:true}).click();
   await next(); await page.waitForFunction(key=>document.querySelector('.wd-criteria-steps')?.dataset.question!==key,key);
 }
 const modes = await page.evaluate(()=>window.__onboardingDraft.current.answers.partnerCriteria);
 assert.equal(modes.sharedLanguage.mode,'any');
 assert.equal(requiredCriteria.filter(key=>modes[key]?.mode==='any').length,8);
 for(let i=0;!await page.locator('.nf-intake[data-chapter=preferences]').count();i++){assert(i<6);await next();await page.waitForTimeout(250);}
 await page.locator('.nf-intake[data-chapter=preferences]').waitFor();
 checks.push('one criterion per screen; a requirement stays on its question until its target is explicitly selected');
 await page.goto('http://127.0.0.1:5287/__onboarding-interview?chapter=criteria&saved-criteria',{waitUntil:'networkidle'});
 await onStep('sharedLanguage');
 assert.equal(await criteria.locator('details, [data-criterion=profession], [data-criterion=height]').count(),0);
 await next();
 await criteria.locator('[data-criterion=sharedLanguage] [role=alert]').waitFor();
 assert.equal(await page.evaluate(()=>document.activeElement.dataset.criterion),'sharedLanguage');
 await criteria.locator('[data-criterion=sharedLanguage]').getByRole('button').first().click();
 await next();await onStep('education');
 await criteria.locator('[data-criterion=education]').getByRole('button').nth(1).click();
 await next();
 assert.equal(await page.evaluate(()=>document.activeElement.dataset.criterion),'education');
 assert.match(await criteria.locator('[data-criterion=education] [role=alert]').innerText(),/المؤهل التعليمي/);
 const partnerEducation=criteria.locator('[data-criterion=education]');
 await partnerEducation.getByRole('button',{name:'بكالوريوس',exact:true}).click();
 await goTo('sharedLanguage','back');
 await page.getByRole('button',{name:'مراجعة المعايير المحفوظة'}).click();
 await goTo('height');
 assert.equal(await criteria.locator('[data-criterion=height] input').first().inputValue(),'160');
 checks.push('criteria show unresolved fields, preserve saved targets, and identify and focus the exact invalid question');
 await goTo('nationality');
 const nationality=criteria.locator('[data-criterion=nationality]');
 assert.equal(await nationality.getByRole('button',{name:/أضف جنسية|استثنِ جنسية/}).count(),0);
 await nationality.getByRole('button',{name:'جنسيات محددة',exact:true}).click();
 await nationality.getByRole('button',{name:/^أضف جنسية/}).click();
 await page.getByRole('option',{name:'سعودي',exact:true}).click();
 await nationality.getByRole('button',{name:'شرط أساسي',exact:true}).click();
 await nationality.getByRole('button',{name:'أي جنسية ما عدا…',exact:true}).click();
 assert.deepEqual(await page.evaluate(()=>window.__onboardingDraft.current.answers.partnerCriteria.nationality),{mode:'require',values:['سعودي'],exclude:true});
 await page.screenshot({path:resolve(artifacts,'nationality-picker.png')});
 await nationality.getByRole('button',{name:'إزالة سعودي',exact:true}).click();
 await nationality.getByRole('button',{name:'أي جنسية',exact:true}).click();
 assert.deepEqual(await page.evaluate(()=>window.__onboardingDraft.current.answers.partnerCriteria.nationality),{mode:'any'});
 await goTo('education','back');
 await partnerEducation.getByRole('button',{name:'شرط أساسي',exact:true}).click();
 assert.deepEqual(await page.evaluate(()=>window.__onboardingDraft.current.answers.partnerCriteria.education),{mode:'require',values:['بكالوريوس']});
 checks.push('nationality scope and strictness stay independent; education shortcuts preserve the explicit requirement');

 await page.goto('http://127.0.0.1:5287/__onboarding-interview?chapter=review&saved-criteria',{waitUntil:'networkidle'});
 await page.getByText('تحديد عدد الأبناء',{exact:true}).waitFor();
 const criteriaReview = page.locator('.nf-intake-review-group').filter({has:page.locator('summary').getByText('تفضيلات الشريك الخاصة',{exact:true})});
 await criteriaReview.locator('summary').click();
 const review = await criteriaReview.innerText();
 assert.match(review,/تحتاج إجابة · اللغة المشتركة/);
 assert.match(review,/طول الشريك · أفضل · من ١٦٠ سم/);
 assert.match(review,/لا يهمني · مجال العمل/);
 // Required since 678bdf9 once sensitive details are allowed, so it waits under «تحتاج إجابة».
 assert.match(review,/تحتاج إجابة · [^\n]*الخلفية القبلية/);
 await criteriaReview.screenshot({path:resolve(artifacts,'criteria-review-states.png')});
 checks.push('review separates explicit preferences, flexibility, required gaps, and unspecified optional criteria');
 await criteriaReview.locator('summary').click();
 const audienceTitle='ما يراه الآخرون وما يبقى خاصًا';
 const audienceTrigger=page.getByRole('button',{name:audienceTitle,exact:true});
 const audienceSheet=page.getByRole('dialog',{name:audienceTitle,exact:true});
 await audienceTrigger.evaluate(node=>node.scrollIntoView({block:'center'}));
 await page.evaluate(()=>document.fonts.ready);
 await page.screenshot({path:resolve(artifacts,'final-review.png')});
 const reviewAction=page.locator('.nf-intake-actions');
 const actionTop=await reviewAction.evaluate(node=>node.getBoundingClientRect().top);
 await audienceTrigger.click();
 await audienceSheet.getByText('تظهر وسيلة التواصل في الترشيح الخاص بعد موافقتكما معًا.',{exact:true}).waitFor();
 assert.equal(await reviewAction.evaluate(node=>node.getBoundingClientRect().top),actionTop);
 await page.waitForTimeout(reducedMotion ? 0 : 400);
 await page.screenshot({path:resolve(artifacts,'final-review-privacy.png')});
 await page.keyboard.press('Escape');
 await audienceSheet.waitFor({state:'hidden'});
 assert.equal(await audienceTrigger.evaluate(node=>document.activeElement===node),true);
 assert.equal(await reviewAction.evaluate(node=>node.getBoundingClientRect().top),actionTop);
 checks.push('final-review privacy opens in a sheet without moving the submission action and restores focus on dismissal');

 await page.goto('http://127.0.0.1:5287/__onboarding-interview?chapter=preferences',{waitUntil:'networkidle',timeout:60000});await page.locator('.nf-family-choice').waitFor();assert.equal(await page.locator('.nf-family-choice button').count(),3);await page.getByRole('button',{name:'من البداية',exact:true}).click();assert.equal(await page.getByRole('button',{name:'من البداية',exact:true}).getAttribute('aria-pressed'),'true');const mahr=page.getByRole('button',{name:/نطاق المهر/});
 await mahr.click();await page.getByRole('option',{name:'من ٣٠ إلى أقل من ٥٠ ألف ريال',exact:true}).click();assert.match(await mahr.innerText(),/٥٠ ألف/);
 await mahr.click();await page.getByRole('button',{name:'إزالة الاختيار',exact:true}).click();assert.match(await mahr.innerText(),/اختياري/);
 const ageRange=page.locator('.nf-age-range');
 assert.match(await ageRange.locator('summary').innerText(),/أي عمر/);
 await ageRange.locator('summary').click();
 await ageRange.getByRole('button',{name:/^من عمر/}).click();
 await page.getByRole('option',{name:'٢٥ عامًا',exact:true}).click();
 await ageRange.getByRole('button',{name:/^إلى عمر/}).click();
 assert.equal(await page.getByRole('option',{name:'٢٤ عامًا',exact:true}).count(),0);
 await page.getByRole('option',{name:'٣٥ عامًا',exact:true}).click();
 assert.match(await ageRange.locator('summary').innerText(),/٢٥.*٣٥/);
 await capture('age-range-picker');
 await ageRange.getByRole('button',{name:'أي عمر',exact:true}).click();
 assert.match(await ageRange.locator('summary').innerText(),/أي عمر/);
 await ageRange.locator('summary').click();
 await capture('05-preferences');checks.push('family timing keeps all three answers in compact tap cards');
 await open('story');await capture('career-pickers');await page.getByRole('button',{name:'التقنية',exact:true}).click();await page.getByRole('button',{name:/^المؤهل الدراسي/}).click();await page.getByRole('option',{name:'بكالوريوس',exact:true}).click();await next();const generatedBio=await page.locator('[data-field=bio]').inputValue();assert.match(generatedBio,/الرياض/);assert.match(generatedBio,/التقنية والبرمجة/);await page.getByRole('button',{name:'إعادة الصياغة',exact:true}).click();assert.notEqual(await page.locator('[data-field=bio]').inputValue(),generatedBio);
 await next();await page.getByRole('alert').filter({hasText:'اختر ما يعبّر عن استعدادك'}).waitFor();
 await page.getByRole('button',{name:'أبحث عن زواج جاد',exact:true}).click();assert.equal(await page.locator('[data-field=bio]').count(),1);await capture('06-generated-profile');checks.push('biography and readiness share a screen with the factual fallback and explicit rephrase action');
 // Supply a known account draft instead of depending on a prior scenario's autosave race.
 const accountDraft=await page.evaluate(()=>structuredClone(window.__onboardingDraft.current));
 drafts.set(owner,{...accountDraft,version:1,baseline:createHash('sha256').update(accountDraft.baseline).digest('hex')});
 await page.goto('http://127.0.0.1:5287/__onboarding-interview?chapter=identity&interview&recovery',{waitUntil:'networkidle'});
 const nameField=page.locator('input[data-field=displayName]');
 const resumedSlide=page.locator('.wd-signup-slides[data-chapter=identity]');
 async function editSavedName(){
   await resumedSlide.waitFor();
   for(let visits=0; !await nameField.isVisible(); visits++){
     assert.ok(visits < 3,'Back reaches the saved name');
     const prior=await resumedSlide.getAttribute('data-slide-index');
     await page.getByRole('button',{name:'رجوع',exact:true}).click();
     await page.locator(`.wd-signup-slides[data-chapter=identity][data-slide-index="${prior}"]`).waitFor({state:'hidden'});
   }
 }
 assert.equal(await resumedSlide.getAttribute('data-slide-index'),'2');
 assert.equal(await page.locator('[data-field=birthDate]').count(),0,'saved age stays private and is not repeated when residence details are missing');
 await editSavedName();
 await nameField.fill('اسم الحساب');
 const until=async(ok,label)=>{for(let i=0;i<100&&!ok();i++)await page.waitForTimeout(100);assert(ok(),label);};
 // Saving is silent: no status line unless it fails.
 await until(()=>drafts.get(owner)?.answers.displayName==='اسم الحساب','saved to the account');
 assert.equal(await page.locator('.nf-intake-save-status:not(.mi-sr-only)').count(),0,'no visible save line');
 let disconnected=true;
 await page.route('**/__interview-draft-rpc',route=>disconnected ? route.abort() : route.fallback());
 await nameField.fill('تعديل دون اتصال');
 await page.waitForTimeout(1500);
 await page.reload({waitUntil:'networkidle'});
 await editSavedName();
 assert.equal(await nameField.inputValue(),'تعديل دون اتصال');
 assert.equal(drafts.get(owner).answers.displayName,'اسم الحساب');
 disconnected=false;
 // Back online, the device's newer edits reach the account on their own, without asking which copy to keep.
 await page.evaluate(()=>window.dispatchEvent(new Event('online')));
 await until(()=>drafts.get(owner).answers.displayName==='تعديل دون اتصال','offline edits synced automatically');
 assert.equal(await page.getByRole('button',{name:'متابعة تعديلات هذا الجهاز'}).count(),0);
 await until(()=>deviceRecords.size===0,'device checkpoint cleared after sync');
 checks.push('protected checkpoint survives an offline reload and reconciles with the account copy');
 const resumed=structuredClone(drafts.get(owner));
 resumed.permissions={version:'2026-11-07-privacy',assessment:true,sensitiveProfile:true,sensitivePublication:true,interview:true};
 Object.assign(resumed.answers.marriageBasics,{heightCm:165,weightKg:60,skinTone:'tone_4',dressStyle:'hijab',dressFlexibility:'keep'});
 for (const field of ['spokenLanguages','preferredLanguage','languageOpenness']) delete resumed.answers.marriageBasics[field];
 drafts.set(owner,resumed);
 await page.goto('http://127.0.0.1:5287/__onboarding-interview?chapter=details&interview&recovery&restore-language',{waitUntil:'networkidle'});
 await page.getByText('اللغات التي تتحدثها',{exact:true}).waitFor();
 await page.waitForFunction(()=>typeof window.__releaseSignupLuna==='function');
 await page.evaluate(()=>window.__releaseSignupLuna());
 await page.getByText('اللغات التي تتحدثها',{exact:true}).waitFor({state:'hidden'});
 assert.equal(await page.evaluate(()=>window.__onboardingDraft.current.answers.marriageBasics.preferredLanguage),'العربية');
 assert.equal(await page.getByRole('button',{name:/^لغة التواصل المفضّلة/}).count(),0);
 await page.getByRole('heading',{name:'إذا اختلفت لغتكما، وش يناسبك؟',exact:true}).waitFor();
 await page.getByRole('button',{name:'أفضّل أن نتحدث لغة مشتركة',exact:true}).waitFor();
 checks.push('a late confirmed Luna language removes repeated prompts from an untouched resumed slide');
 await page.locator('.nf-intake-save-status[data-state=saved]').waitFor();
 const completedDetails=structuredClone(drafts.get(owner));
 Object.assign(completedDetails.answers.marriageBasics,{
   languageOpenness:'shared_required',nationality:'سعودي',marriageTimeline:'three_to_six_months',
   meetingPreference:'family_before_formal',polygynyPreference:'not_open',childrenCount:0,smoking:'never',tribalBackground:'non_tribal',hobbies:['القراءة'],
 });
 drafts.set(owner,completedDetails);
 await page.goto('http://127.0.0.1:5287/__onboarding-interview?chapter=details&interview&recovery',{waitUntil:'networkidle'});
 await page.getByRole('heading',{name:'اكتملت تفاصيلك الأساسية',exact:true}).waitFor();
 assert.equal(await page.getByRole('button',{name:/جنسيتك/}).count(),0);
 await capture('details-complete');
 await next();
 await page.locator('.nf-intake[data-chapter=criteria]').waitFor();
 checks.push('completed details continue without a blank section or asking for nationality again');
 await page.getByRole('button',{name:'رجوع',exact:true}).click();
 await page.getByText('تعديل التفاصيل المحفوظة وإضافة الاختياري',{exact:true}).click();
 await page.getByRole('button',{name:'عرض كل تفاصيل الملف',exact:true}).click();
 const detailTopics=[];
 for(let i=0;await page.locator('.wd-signup-slides[data-chapter=details]').getAttribute('data-question')!=='plans';i++){
   assert(i<20,'all details questions must lead to marriage plans');
   const slides=page.locator('.wd-signup-slides[data-chapter=details]');
   const before=await slides.getAttribute('data-question');
   const topic=Number(await slides.getAttribute('data-slide-index'));
   if(detailTopics.at(-1)!==topic)detailTopics.push(topic);
   await next();
   await page.waitForFunction(before=>document.querySelector('.wd-signup-slides[data-chapter=details]')?.dataset.question!==before,before);
 }
 assert.deepEqual(detailTopics,[1,2,3,4,5,6,7]);
 await page.getByRole('heading',{name:/^كيف تتخيّل(ين)? حياتكم الزوجية؟$/}).waitFor();
 const housing=page.getByRole('button',{name:/^ترتيب السكن/});
 const housingSheet=page.getByRole('dialog',{name:'ما ترتيب السكن الذي يناسبك بعد الزواج؟',exact:true});
 const homeChoice=housingSheet.getByRole('option',{name:'منزل مستقل عن الأهل',exact:true});
 const nextHomeChoice=housingSheet.getByRole('option',{name:'وحدة مستقلة في مبنى العائلة',exact:true});
 const scrollPosition=await housing.evaluate(node=>Math.round(node.getBoundingClientRect().top));
 await housing.click();
 await housingSheet.waitFor();
 assert.equal(await housingSheet.locator('input').count(),0);
 await housingSheet.evaluate(node=>Promise.all(node.getAnimations({subtree:true}).map(animation=>animation.finished.catch(()=>undefined))));
 const [firstRow,secondRow]=await Promise.all([homeChoice.boundingBox(),nextHomeChoice.boundingBox()]);
 assert.equal(firstRow.width,secondRow.width);
 assert.ok(firstRow.y+firstRow.height<=secondRow.y);
 await page.keyboard.press('Escape');
 await housingSheet.waitFor({state:'hidden'});
 assert.equal(await housing.evaluate(node=>document.activeElement===node),true);
 assert.equal(await housing.evaluate(node=>Math.round(node.getBoundingClientRect().top)),scrollPosition);
 await housing.click();
 await homeChoice.click();
 assert.equal(await page.evaluate(()=>window.__onboardingDraft.current.answers.marriageBasics.housingPlan),'independent');
 await capture('marriage-plan-rows');
 await housing.click();
 assert.equal(await homeChoice.getAttribute('aria-selected'),'true');
 await capture('marriage-plan-picker');
 await housingSheet.getByRole('button',{name:'إزالة الاختيار',exact:true}).click();
 assert.equal(await page.evaluate(()=>window.__onboardingDraft.current.answers.marriageBasics.housingPlan),undefined);
 await housing.click();
 await homeChoice.click();
 await page.getByRole('button',{name:/^توقيت الإنجاب/}).click();
 const timing=page.getByRole('dialog',{name:'إذا كنت ترغب في الإنجاب، متى تفضّل البدء؟',exact:true});
 await timing.waitFor();
 assert.equal(await homeChoice.isVisible(),false);
 await timing.getByRole('button',{name:'إلغاء',exact:true}).click();
 await timing.waitFor({state:'hidden'});
 assert.match(await housing.getAttribute('aria-label'),/منزل مستقل عن الأهل/);
 checks.push('optional public marriage plans use compact value rows, a focused picker with return focus, and clearable saved choices');
 await page.emulateMedia({reducedMotion:'reduce'});await open('identity');await page.waitForTimeout(400);assert.equal(await page.locator('[data-motion-reveal]').last().evaluate(n=>getComputedStyle(n).opacity),'1');assert.deepEqual(errors,[]);assert.deepEqual(externalRequests,[]);await writeFile(resolve(artifacts,'results.json'),JSON.stringify({checks,errors,externalRequests},null,2));console.log(JSON.stringify({checks,artifacts}));
 }
}catch(error){await page?.screenshot({path:resolve(artifacts,'failure.png'),fullPage:true}).catch(()=>{});console.error(await page?.locator('body').innerText().catch(()=>''));throw error;}finally{await browser?.close();await server.close();}
