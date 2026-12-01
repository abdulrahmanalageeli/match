// Interruption, editable partial suggestions and signed-in draft recovery on the current form.
// The complete routes are covered by registration-matching.browser.mjs.
// Run: node tests/onboarding-interview.browser.mjs. No production services or member records.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer, transformWithEsbuild } from 'vite';
import catalog from '../src/compatibility/catalog.json' with { type: 'json' };
import { initialInterviewDocument } from '../api/_lib/interview.mjs';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
process.chdir(root);
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.NISFAYN_PLAYWRIGHT_MODULE||'playwright');
const artifacts=resolve(root,'.tmp/onboarding-interview-review');await mkdir(artifacts,{recursive:true});
const owner='11111111-1111-1111-1111-111111111111',drafts=new Map(),calls=[];
const quote='أرغب في الإنجاب وأفضّل شريكًا يرغب في الإنجاب. لم أحسم بعد أين سأعيش.';
const children = catalog.dimensions.find(d => d.id === 'children_plan');
const proposed = [
  {fieldId:children.id,side:'self'},
  {fieldId:children.id,side:'partner'},
  {fieldId:'residence_plan',side:'self'},
].map(({fieldId,side}) => ({id:['preference',fieldId,side].join(':'),kind:'preference',fieldId,side,values:['A'],
  summary:'من الإجابة التجريبية',evidence:[{turnId:'t1',quote}],needsClarification:fieldId === 'residence_plan'}));
const base = initialInterviewDocument(true);
const apiMock=`
let snapshot=JSON.parse(sessionStorage.getItem('local-qa-interview') || 'null') ?? {document:null,revision:0,fallbackAvailable:false};
const base=${JSON.stringify(base)},proposals=${JSON.stringify(proposed)};
export class InterviewError extends Error{}
export async function requestInterview(auth,payload){
 (window.__interviewCalls??=[]).push(payload);
 if(payload.action==='start') snapshot={document:structuredClone(base),revision:1};
 else if(payload.action==='draft') snapshot={...snapshot,document:{...snapshot.document,draftAnswer:payload.answer},revision:snapshot.revision+1};
 else if(payload.action==='answer'){
   snapshot={...snapshot,fallbackAvailable:true,document:{...snapshot.document,pendingAnalysis:true,lastMode:'guided',proposals,draftAnswer:'',
     turns:[{id:'t1',topic:'intent',question:base.currentQuestion.text,answer:payload.answer,skipped:false}]},revision:snapshot.revision+1};
 } else if(payload.action!=='load') throw Error('Unexpected interview request '+payload.action);
 sessionStorage.setItem('local-qa-interview',JSON.stringify(snapshot));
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
import'/src/ambient.css';import'/src/home.css';import'/src/design.css';import'/src/flows.css';import'/src/screens.css';import'/src/motion.css';import'/src/onboarding/arrivalJourney.css';import'/src/onboarding/arrivalAssessments.css';import'/src/arrivalSurfaces.css';import'/src/typography.css';import'/src/onboarding/memberRegistrationTheme.css';import'/src/typography.css';
import{GuidedApplication}from'/src/onboarding/GuidedApplication';import{initialDraft}from'/src/onboarding/draft';import{initializeDevicePreferences}from'/src/settings/preferences';
import { dimensionsForVersion, practicalAnswerKeys } from '/src/compatibility/practical-catalog';
import { personalityQuestionsFor } from '/src/compatibility/personality';
initializeDevicePreferences();
function seededAssessment(query) {
  const pair = query.get('catalog');
  if (!pair) return {};
  const [assessmentVersion,personalityVersion] = pair.split(',');
  const topics = dimensionsForVersion(assessmentVersion), traits = personalityQuestionsFor(personalityVersion);
  window.__expectedQuestions = [
    ...topics.flatMap(topic => practicalAnswerKeys(topic,assessmentVersion).map((_,side) => 'preference:'+topic.id+':'+(side?'partner':'self'))),
    ...traits.map(q => 'personality:'+q.id+':self'),
  ];
  const surveyAnswers = Object.fromEntries(topics.flatMap(topic =>
    practicalAnswerKeys(topic,assessmentVersion).map(key => [key,topic.options[0].code])));
  const personalityAnswers = Object.fromEntries(traits.map(q => [q.id,'C']));
  delete surveyAnswers.marriage_timeline;
  if (['marriage-v1','marriage-v2','legacy-v0'].includes(assessmentVersion)) delete surveyAnswers.shared_budget;
  delete personalityAnswers[personalityVersion === 'personality-v1' ? 'social_energy' : 'group_energy'];
  return {assessmentVersion,personalityVersion,surveyAnswers,personalityAnswers:{...personalityAnswers,partner_openness:'E'},
    interestIds:['reading'],priorityCategories:['plans'],hardRequirements:['children_plan']};
}
function Fixture(){const query=new URLSearchParams(location.search),chapter=query.get('chapter')??'compatibility',live=query.has('interview');const ref=useRef(null);if(!ref.current && !sessionStorage.getItem('restore-private-draft')){ref.current=initialDraft('${owner}',null);Object.assign(ref.current.answers,{firstName:'نورة',lastName:'العلي',displayName:'نورة',gender:'woman',birthDate:'1998-05-12',age:'28',city:'الرياض',profession:'مهندسة',bio:'أحب الهدوء والقراءة والوقت مع العائلة.',contact:'qa@example.invalid',marriageBasics:{nationality:'سعودي',maritalStatus:'never_married',polygynyPreference:'not_open'},...seededAssessment(query)});ref.current.step=chapter;if(['criteria','review'].includes(chapter))ref.current.permissions={version:'2026-11-07-privacy',assessment:true,sensitiveProfile:false,interview:true};}window.__onboardingDraft=ref;return <GuidedApplication initial={null} previouslyApproved={false} busy={false} back={()=>{}} onPrivacy={()=>{}} save={()=>{throw Error('Do not submit')}} demo={!live} preview={!live} startAt={chapter} draftRef={ref} draftOwner='${owner}' accountAgreements={{version:'2026-11-07-privacy',adult:true,terms:true,privacy:true}} interviewAuth={live?{token:'${owner}'}:null}/>}
createRoot(document.getElementById('root')).render(<div className='phone-app' dir='rtl' lang='ar'><Fixture/></div>);
`;
const server=await createServer({root,configFile:resolve(root,'vite.config.ts'),cacheDir:resolve(root,'node_modules/.vite-onboarding-interview'),server:{host:'127.0.0.1',port:5279,strictPort:true},optimizeDeps:{entries:[],include:['react','react-dom/client','react/jsx-runtime','lucide-react','@capacitor/core','react-native-reanimated','react-native-worklets'],esbuildOptions:{resolveExtensions:['.web.tsx','.web.ts','.web.jsx','.web.js','.tsx','.ts','.jsx','.js','.mjs','.json']}},plugins:[{name:'isolated-onboarding-interview',enforce:'pre',resolveId(id){if(id==='virtual:onboarding-interview')return '\0onboarding-interview'},async load(id){const path=id.replaceAll('\\','/');if(path.endsWith('/src/cloud.ts'))return cloudMock;if(path.endsWith('/src/interview/api.ts'))return apiMock;if(path.endsWith('/src/motion/SkiaSurface.tsx'))return `import{createElement}from'react';export function SkiaSurface({className,fallback}){return createElement('div',{className,'aria-hidden':true},fallback)}`;if(id==='\0onboarding-interview')return(await transformWithEsbuild(fixture,'fixture.tsx',{loader:'tsx',jsx:'automatic'})).code},configureServer(dev){dev.middlewares.use(async(req,res,next)=>{
 if(req.url==='/__interview-draft-rpc'&&req.method==='POST'){let body='';for await(const chunk of req)body+=chunk;const input=JSON.parse(body);if(input.name==='marriage_launch_note'){res.setHeader('Content-Type','application/json');res.end('null');return;}assert.equal(input.expectedUser,owner);assert.equal(input.name,'marriage_onboarding_draft');calls.push(input);const{command,payload}=input.params;if(command==='save')drafts.set(owner,structuredClone(payload));if(command==='delete')drafts.delete(owner);res.setHeader('Content-Type','application/json');res.end(JSON.stringify(command==='load'?drafts.get(owner)??null:{saved:true}));return}
 if(req.url?.startsWith('/__onboarding-interview')){const html=await dev.transformIndexHtml('/__onboarding-interview','<!doctype html><html lang="ar" dir="rtl"><head><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"></head><body><div id="root"></div><script type="module" src="/@id/__x00__onboarding-interview"></script></body></html>');res.setHeader('Content-Type','text/html');res.end(html);return}next();
})}}]});await server.listen();
let browser,page;const errors=[],externalRequests=[],checks=[];
try{
 browser=await chromium.launch({headless:true,channel:'chrome'});page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true,locale:'ar-SA',reducedMotion:'reduce'});page.setDefaultTimeout(30000);page.on('pageerror',error=>errors.push(error.message));
 await page.route('**/*',route=>{const url=new URL(route.request().url());if(['localhost','127.0.0.1'].includes(url.hostname)||url.protocol==='data:')return route.continue();externalRequests.push(url.origin);return route.abort()});

 async function open(query){await page.goto('http://127.0.0.1:5279/__onboarding-interview?'+query,{waitUntil:'networkidle',timeout:60000});await page.locator('.nf-intake').waitFor();}
 async function capture(name){await page.evaluate(async()=>{await document.fonts.ready;document.activeElement?.blur();scrollTo(0,0)});await page.waitForTimeout(200);await page.screenshot({path:resolve(artifacts,name+'.png'),fullPage:true})}
 const menu=page.locator('.nf-session-fallback .wi-question-route');
 const trigger=menu.getByRole('button',{name:/كل الأسئلة/});
 const navigator=page.getByRole('dialog',{name:'كل الأسئلة',exact:true});
 async function openNavigator() {
   await trigger.click();
   await navigator.waitFor();
 }
 async function pickQuestion(id) {
   const question='[data-question-id="'+id+'"]';
   const row=navigator.locator(question);
   if (!await row.isVisible()) {
     await navigator.locator('.wi-question-topic').filter({has:page.locator(question)}).locator('summary').click();
   }
   await row.click();
   await navigator.waitFor({state:'hidden'});
 }
 for (const version of ['marriage-v4','marriage-v3','marriage-v2','marriage-v1','legacy-v0']) for (const traitVersion of ['personality-v2','personality-v1']) {
   const trait = traitVersion === 'personality-v2' ? 'group_energy' : 'social_energy';
   const earlyCatalog = ['marriage-v1','marriage-v2','legacy-v0'].includes(version);
   await open('catalog='+version+','+traitVersion);
   assert.equal(await page.locator('.wi-question-route').count(),0);
   await page.getByRole('checkbox',{name:/أوافق على جلسة التوافق/}).click();
   await openNavigator();
   assert.equal(await navigator.locator('[data-question-id="preference:residence_plan:partner"]').count(),version==='marriage-v4'?0:1);
   assert.deepEqual(await navigator.locator('[data-question-id]').evaluateAll(nodes=>nodes.map(el=>el.dataset.questionId).sort()),
     await page.evaluate(()=>[...window.__expectedQuestions].sort()));
   assert.equal(await navigator.locator('[data-question-id="preference:wife_work:self"]').count(),['legacy-v0','marriage-v1'].includes(version)?0:1);
   if (version === 'marriage-v4' && traitVersion === 'personality-v2') {
     const previous=await menu.getAttribute('data-active-field');
     const draft=await page.evaluate(()=>window.__onboardingDraft.current.answers);
     await navigator.getByRole('button',{name:'إغلاق',exact:true}).click();
     await navigator.waitFor({state:'hidden'});
     assert.equal(await trigger.evaluate(button=>button===document.activeElement),true);
     assert.equal(await menu.getAttribute('data-active-field'),previous);
     assert.deepEqual(await page.evaluate(()=>window.__onboardingDraft.current.answers),draft);
     await page.locator('main[data-chapter="compatibility"]').waitFor();
     await openNavigator();
     const handle=await navigator.locator('[data-sheet-grab]').boundingBox();
     assert.ok(handle,'the question sheet exposes its drag handle');
     const touch=await page.context().newCDPSession(page);
     const point={x:handle.x+handle.width/2,y:handle.y+handle.height/2};
     try {
       await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
       await touch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{...point,y:point.y+108}]});
       await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
     } finally {await touch.detach()}
     await navigator.waitFor({state:'hidden'});
     assert.equal(await trigger.evaluate(button=>button===document.activeElement),true);
     assert.equal(await menu.getAttribute('data-active-field'),previous);
     assert.deepEqual(await page.evaluate(()=>window.__onboardingDraft.current.answers),draft);
     checks.push('Close and drag dismissal preserve the fallback question, opener focus, and draft answers');
     await page.emulateMedia({reducedMotion:'no-preference'});
     await openNavigator();
     await navigator.evaluate(dialog=>Promise.allSettled(dialog.getAnimations().map(animation=>animation.finished)));
     const animatedTouch=await page.context().newCDPSession(page);
     const sendTouch=(type,point)=>animatedTouch.send('Input.dispatchTouchEvent',{type,touchPoints:point?[point]:[]});
     const grabPoint=async()=>{
       const box=await navigator.locator('[data-sheet-grab]').boundingBox();
       assert.ok(box);
       return {x:box.x+box.width/2,y:box.y+box.height/2};
     };
     try {
       const first=await grabPoint();
       await sendTouch('touchStart',first);
       await sendTouch('touchMove',{...first,y:first.y+23});
       await sendTouch('touchEnd');
       // Pause a real return animation so runner speed cannot hide the interrupted gesture.
       await navigator.evaluate(dialog=>{
         const returning=dialog.getAnimations().find(animation=>animation.effect?.getTiming().duration===195);
         if(!returning) throw Error('Expected an animated return after the short pull');
         returning.pause();
         returning.currentTime=32;
       });
       const second=await grabPoint();
       await sendTouch('touchStart',second);
       await sendTouch('touchMove',{...second,y:second.y+44});
       assert.ok((await grabPoint()).y>=second.y+40,'a second pull takes over the pending return');
       await sendTouch('touchCancel');
       await navigator.evaluate(dialog=>Promise.allSettled(dialog.getAnimations().map(animation=>animation.finished)));
       assert.ok(Math.abs((await grabPoint()).y-first.y)<1,'canceling the new pull restores the original position');
     } finally {
       await animatedTouch.detach();
       await page.emulateMedia({reducedMotion:'reduce'});
     }
     checks.push('A returning question sheet tracks a second pull and resets after cancellation');
   }
   await pickQuestion('personality:'+trait+':self');
   assert.equal(await page.evaluate(()=>document.activeElement?.matches('.wi-hybrid-card legend')),true);
   await page.locator('.wi-hybrid-card :is(.wi-hybrid-option,.wi-answer-segment)').first().press('Space');
   if (await page.locator('.wi-hybrid-actions button').count()) await page.locator('.wi-hybrid-actions button').first().click();
   const state=await page.evaluate(()=>window.__onboardingDraft.current.answers);
   assert.equal(state.personalityAnswers[trait],'A'); assert.equal(state.personalityAnswers.partner_openness,'E');
   assert.deepEqual(state.interestIds,['reading']); assert.deepEqual(state.priorityCategories,['plans']);
   assert.deepEqual(state.hardRequirements,['children_plan']); assert.equal(state.surveyAnswers.marriage_timeline,undefined);
   const card=page.locator('.wi-hybrid-card');
   async function openQuestion(id) {
     if (await menu.getAttribute('data-active-field') === id) return;
     await openNavigator();
     await pickQuestion(id);
   }
   if (earlyCatalog) {
     await openQuestion('preference:shared_budget:self');
     await card.locator(':is(.wi-hybrid-option,.wi-answer-segment)').nth(1).press('Space');
     assert.equal(await page.evaluate(()=>window.__onboardingDraft.current.answers.surveyAnswers.shared_budget),'B');
     assert.equal(await page.evaluate(()=>window.__onboardingDraft.current.answers.surveyAnswers.partner_shared_budget),'A');
   }
   await openQuestion('preference:marriage_timeline:self');
   const confirm=card.locator('.wi-button-primary');
   if (await confirm.count()) await confirm.click();
   else {
     const options = card.locator(':is(.wi-hybrid-option,.wi-answer-segment)');
     if (earlyCatalog) {
       assert.equal(await options.count(),version==='marriage-v2'?6:4);
       assert.match(await options.nth(3).innerText(),/لم أحدد وقتًا بعد/);
     }
     await options.first().press('Space');
   }
   if (version === 'marriage-v4' && traitVersion === 'personality-v2') {
     await page.getByText('من اختياراتك في جلسة التوافق',{exact:true}).click();
     const housing = page.getByRole('checkbox',{name:/ترتيب السكن.*منزل مستقل/});
     const expenses = page.getByRole('checkbox',{name:/توزيع مصاريف البيت/});
     assert.equal(await housing.isChecked(),false);
     assert.equal(await expenses.isChecked(),false);
     await housing.check();
     await expenses.check();
     await expenses.uncheck();
     assert.deepEqual(await page.evaluate(() => {
       const {housingPlan,expenseSharing} = window.__onboardingDraft.current.answers.marriageBasics;
       return [housingPlan,expenseSharing ?? null];
     }), ['independent',null]);
     await capture('03-public-plan-choices');
   }
   await page.getByRole('button',{name:'اعتماد إجاباتي',exact:true}).click();
   await page.locator('main[data-chapter="details"]').waitFor();
   assert.equal(await page.evaluate(()=>window.__interviewCalls?.length??0),0);
   checks.push(version+'/'+traitVersion+' uses the saved catalogs and completes without an interview receipt');
 }
 await open('interview');
 // Luna's step is the conversation itself: consent is her first card, and agreeing starts the chat.
 await page.locator('dialog[open][data-registration]').getByRole('button',{name:'أوافق، يلا نبدأ',exact:true}).click();
 await page.locator('#wi-answer').fill(quote);
 await page.getByRole('button',{name:'إرسال الرسالة',exact:true}).click();
 await page.getByRole('button',{name:'إكمال الأسئلة مباشرة',exact:true}).click();
 await page.getByRole('heading',{name:'نكمل من حيث وصلنا.',exact:true}).waitFor();
 const proposals=page.locator('.wi-proposal-topics > .wi-review-group');
 assert.equal(await proposals.count(),1);
 const first=proposals.locator('.wi-proposal').first();
 await first.locator(':scope > summary').click();
 await first.locator('select').selectOption('C');
 await capture('01-corrected-partial-review');
 await page.getByRole('button',{name:'اعتماد ما راجعته وإكمال المتبقي',exact:true}).click();
 await page.locator('.nf-session-fallback .wi-question-route').waitFor();
 const expected={children_plan:'C',partner_children_plan:'A'};
 assert.deepEqual(await page.evaluate(()=>window.__onboardingDraft.current.answers.surveyAnswers),expected);
 assert.notEqual(await page.locator('.nf-session-fallback .wi-question-route').getAttribute('data-active-field'), 'preference:children_plan:self');
 assert.equal(await page.getByRole('button',{name:'اعتماد إجاباتي',exact:true}).count(),0);
 assert.equal(await page.evaluate(()=>window.__interviewCalls.some(call=>['confirm','structuredConfirm','directConfirm'].includes(call.action))),false);
 await new Promise((resolve,reject)=>{
   const until=Date.now()+10000;
   const interval=setInterval(()=>{
     if(drafts.get(owner)?.answers.surveyAnswers?.children_plan==='C'){clearInterval(interval);resolve();}
     else if(Date.now()>until){clearInterval(interval);reject(Error('Corrected choices were not saved to the account draft'));}
   },50);
 });
 checks.push('Corrected one self answer, kept the reviewed partner choice, left the uncertain residence question unanswered');
 await page.evaluate(()=>sessionStorage.setItem('restore-private-draft','1'));
 await page.reload({waitUntil:'networkidle'});
 await page.waitForFunction(()=>window.__onboardingDraft?.current?.answers.surveyAnswers?.children_plan==='C');
 assert.deepEqual(await page.evaluate(()=>window.__onboardingDraft.current.answers.surveyAnswers),expected);
 assert.equal(drafts.get(owner).permissions.assessment,true);
 checks.push('Reload recovered the same private draft and two exact answers after the synthetic provider interruption');
 await capture('02-recovered-partial-assessment');
 assert.deepEqual(errors,[],'no browser rendering errors');assert.deepEqual(externalRequests,[],'no external service access');await writeFile(resolve(artifacts,'results.json'),JSON.stringify({checks,errors,externalRequests,artifacts},null,2));console.log(JSON.stringify({checks,artifacts}));
}catch(error){await page?.screenshot({path:resolve(artifacts,'failure.png'),fullPage:true}).catch(()=>{});await writeFile(resolve(artifacts,'failure.json'),JSON.stringify({error:error.message,dom:await page?.locator('body').innerText(),errors,externalRequests},null,2));throw error}
finally{await browser?.close();await server.close()}
