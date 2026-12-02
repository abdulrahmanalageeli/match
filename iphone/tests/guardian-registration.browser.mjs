// Guardian sign-up from member registration: the real App with local fakes for the member cloud,
// the family account client and the guardian-access function. No live account or backend call.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir,readFile} from 'node:fs/promises';
import {dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createServer,transformWithEsbuild} from 'vite';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.NISFAYN_PLAYWRIGHT_MODULE||'C:/Users/timgo/PycharmProjects/Tracker/.venv/lib/site-packages/playwright/driver/package');
const output=resolve(root,'.tmp/guardian-registration');
await mkdir(output,{recursive:true});
const mainEntry=await readFile(resolve(root,'src/main.tsx'),'utf8');
const appStyles=Array.from(mainEntry.matchAll(/^import\s+['"]\.\/([^'"]+\.css)['"]/gm),match=>"import '/src/"+match[1]+"';").join('\n');

const app=`
import React from 'react';
import {createRoot} from 'react-dom/client';
import App from '/src/App';
import {initializeDevicePreferences} from '/src/settings/preferences';
${appStyles}
initializeDevicePreferences();
const id='33333333-3333-4333-8333-333333333333';
window.__calls=[];
// A member who has just created an account: signed in, no profile, nothing answered yet.
window.__member=sessionStorage.getItem('member-signed-out')?null:{
 user:{id,email:id+'@example.test',applicationStatus:'draft',appAccountToken:'account-'+id,paused:false,
  app_metadata:{signupConsent:{version:'2026-11-07-privacy',registrationVersion:'wudayn-entry-2026-11-23-v3',membershipTermsVersion:'wudayn-membership-safety-v1',recordedAt:new Date().toISOString(),adult:true,terms:true,privacy:true,sensitiveProfile:true,assessment:true,sensitivePublication:true,transcript:true,photo:false}}},
 profile:null,membership:{active:false,canStart:false,tier:'free',connectionLimit:1,status:'free',expiresAt:null},introduction:null
};
createRoot(document.getElementById('root')).render(<App/>);
`;
const fakeMemberCloud=`
function answer(name,params){
 const member=window.__member;
 switch(name){
  case 'marriage_social_onboarding_status':return {required:false};
  case 'marriage_state':if(!member)throw Error('No member session');return structuredClone(member);
  case 'marriage_onboarding_draft':return null;
  case 'marriage_unread_count':return 0;
  case 'marriage_push_privacy':return {preview:'private',configured:true};
  case 'marriage_push_controls':return {};
  case 'marriage_inbox':case 'marriage_notifications':case 'marriage_push_updates':case 'marriage_member_conduct':case 'marriage_conversation_pilot_notices':case 'marriage_request_history':return [];
  default:window.__calls.push({action:'member-rpc',name});return null;
 }
}
export function createClient(){
 return {
  auth:{
   getSession:async()=>({data:{session:window.__member?{user:window.__member.user,access_token:'fixture-only'}:null},error:null}),
   getUser:async()=>({data:{user:window.__member?.user??null}}),
   async signOut(){window.__calls.push({action:'member-signout'});window.__member=null;sessionStorage.setItem('member-signed-out','1');return {error:null};},
  },
  channel:()=>({on(){return this},subscribe(){return this}}),removeChannel:async()=>{},
  rpc(name,params){const result=Promise.resolve().then(async()=>({data:await answer(name,params),error:null}));result.abortSignal=()=>result;return result;},
  functions:{invoke:async name=>{throw Error('Unexpected fixture function '+name);}},
 };
}
`;
const fakeGuardianClient=`
let session=JSON.parse(sessionStorage.getItem('guardian-session')||'null');
const listeners=new Set();
const publish=()=>listeners.forEach(listener=>listener(session?'SIGNED_IN':'SIGNED_OUT',session));
export function createClient(url,key,options){
 if(!options?.auth?.storageKey?.startsWith('nisfayn-family-sb-'))throw Error('The family client must keep its own session.');
 return {
  auth:{
   getSession:async()=>({data:{session},error:null}),
   onAuthStateChange(listener){listeners.add(listener);return {data:{subscription:{unsubscribe(){listeners.delete(listener)}}}};},
   async signInWithPassword({email,password}){
    window.__calls.push({action:'guardian-signin',email,passwordLength:password.length});
    if(!window.__guardian||!email.endsWith('@guardian.nisfayn.invalid'))return {data:{session:null,user:null},error:{code:'invalid_credentials',status:400}};
    session={user:{id:'guardian-fixture',app_metadata:{guardian_account:true}}};
    sessionStorage.setItem('guardian-session',JSON.stringify(session));publish();
    return {data:{session,user:session.user},error:null};
   },
   async signOut(){session=null;sessionStorage.removeItem('guardian-session');publish();return {error:null};},
  },
  rpc(name,params){
   const state={role:'guardian',participantId:'guardian-fixture',account:{displayName:window.__guardian?.displayName??sessionStorage.getItem('guardian-name')},links:[],invites:[],bridge:null,rooms:[]};
   const result=Promise.resolve({data:name==='marriage_family'&&params.action==='state'&&session?state:{error:'غير متاح في هذا الاختبار.'},error:null});
   result.abortSignal=()=>result;return result;
  },
 };
}
`;

const virtualApp='\0guardian-app',virtualCloud='\0guardian-member-cloud',virtualFamily='\0guardian-family-client';
const server=await createServer({root,configFile:resolve(root,'vite.config.ts'),cacheDir:resolve(root,'node_modules/.vite-guardian-registration-qa'),
 define:{'import.meta.env.VITE_MARRIAGE_ENV':JSON.stringify('staging'),'import.meta.env.VITE_MARRIAGE_SUPABASE_URL':JSON.stringify('https://fixturetest.supabase.co'),'import.meta.env.VITE_MARRIAGE_SUPABASE_PUBLISHABLE_KEY':JSON.stringify('sb_publishable_fixture_only')},
 server:{host:'127.0.0.1',port:5296,strictPort:true},
 plugins:[{name:'local-guardian-boundaries',enforce:'pre',
  resolveId(id,importer=''){
   const file=importer.replaceAll('\\','/');
   if(id==='virtual:guardian-app')return virtualApp;
   if(id==='@supabase/supabase-js'&&file.endsWith('/src/cloud.ts'))return virtualCloud;
   if(id==='@supabase/supabase-js'&&file.endsWith('/src/family/client.ts'))return virtualFamily;
  },
  async load(id){
   if(id===virtualCloud)return fakeMemberCloud;
   if(id===virtualFamily)return fakeGuardianClient;
   if(id===virtualApp)return (await transformWithEsbuild(app,'guardian-app.tsx',{loader:'tsx',jsx:'automatic'})).code;
   if(id.replaceAll('\\','/').endsWith('/src/motion/SkiaSurface.tsx'))return "import{createElement}from'react';export function SkiaSurface({className,fallback}){return createElement('div',{className,'aria-hidden':true},fallback)}";
  },
  configureServer(dev){
   dev.middlewares.use('/__guardian',async(req,res)=>{
    res.setHeader('Content-Type','text/html');
    res.end(await dev.transformIndexHtml('/__guardian','<!doctype html><html lang="ar" dir="rtl"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><div id="root"></div><script type="module" src="/@id/__x00__guardian-app"></script></html>'));
   });
  }
 }]});
await server.listen();
let browser;
try{
 browser=await chromium.launch({headless:true,channel:'chrome'});
 for(const [width,height] of [[390,844],[375,667]]){
  const context=await browser.newContext({viewport:{width,height},isMobile:true,hasTouch:true,deviceScaleFactor:2,locale:'ar-SA'});
  const page=await context.newPage();
  const errors=[],external=[],registrations=[];
  page.setDefaultTimeout(30000);page.setDefaultNavigationTimeout(90000);
  page.on('pageerror',error=>errors.push(error.message));
  await page.route('**/*',async route=>{
   const request=route.request(),url=new URL(request.url());
   if(url.origin==='https://fixturetest.supabase.co'&&url.pathname==='/functions/v1/guardian-access'){
    const body=request.postDataJSON();registrations.push(body);
    if(body.username==='taken_name')return route.fulfill({status:409,json:{error:'اسم المستخدم مستخدم. اختر اسمًا آخر.'}});
    await page.evaluate(guardian=>{window.__guardian=guardian;sessionStorage.setItem('guardian-name',guardian.displayName);},{displayName:body.displayName});
    return route.fulfill({json:{ok:true,recoveryCode:'0123456789abcdef0123456789abcdef'}});
   }
   if(url.hostname==='127.0.0.1'&&url.pathname==='/api/interview')return route.fulfill({json:{document:null,revision:0,fallbackAvailable:true}});
   if(url.hostname==='127.0.0.1'||['blob:','data:'].includes(url.protocol))return route.continue();
   external.push(url.href);return route.abort();
  });
  const shot=name=>page.screenshot({path:resolve(output,`${width}-${name}.png`),animations:'disabled'});
  const next=page.getByRole('button',{name:'متابعة',exact:true});
  const alert=page.locator('#wd-slide-error');

  await page.goto('http://127.0.0.1:5296/__guardian');
  // A returning draft may pass the tour and the notification choice before its form.
  const tour=page.getByRole('button',{name:'تخطّي الجولة'}),entry=page.getByRole('button',{name:/وليّ أمر أو أحد الأهل؟/});
  for(let step=0;step<60&&!await entry.isVisible();step++){ if(await tour.isVisible())await tour.tap(); await page.waitForTimeout(250); }
  await entry.waitFor();
  await page.evaluate(()=>document.fonts.ready);

  // The entry sits under the two choices, on screen without scrolling, with a full touch target.
  const pair=await page.locator('.wd-gender-pair').boundingBox(),entryBox=await entry.boundingBox();
  assert(entryBox.y>=pair.y+pair.height&&entryBox.y+entryBox.height<=height,JSON.stringify({width,pair,entryBox}));
  assert(entryBox.height>=44);
  await shot('0-gender');

  await entry.tap();
  const heading=page.getByRole('heading',{level:1});
  await heading.filter({hasText:'وش اسمك؟'}).waitFor();
  assert.equal(await page.locator('.wd-gender-pair').count(),0);
  // Back returns to the member question; nothing was created.
  await page.getByRole('button',{name:'رجوع',exact:true}).tap();
  await page.locator('.wd-gender-pair').waitFor();
  assert.deepEqual(registrations,[]);
  await entry.tap();
  await heading.filter({hasText:'وش اسمك؟'}).waitFor();

  await next.tap();
  assert.match(await alert.innerText(),/اكتب اسمك/);
  await page.getByLabel('اسمك كما يعرفك الأهل').fill('أم سارة الناصر');
  await shot('1-name');
  await next.tap();

  await heading.filter({hasText:'بيانات دخولك'}).waitFor();
  const username=page.getByLabel(/اسم المستخدم/),password=page.getByLabel('كلمة المرور',{exact:true}),confirmation=page.getByLabel('تأكيد كلمة المرور');
  await username.fill('1bad');await next.tap();
  assert.match(await alert.innerText(),/اسم المستخدم من ٣ إلى ٢٤/);
  await username.fill('Um_Sara');await password.fill('short');await next.tap();
  assert.match(await alert.innerText(),/١٢ حرفًا على الأقل/);
  await password.fill('a-long-family-phrase');await confirmation.fill('a-long-family-phras');await next.tap();
  assert.match(await alert.innerText(),/غير متطابقتين/);
  await confirmation.fill('a-long-family-phrase');
  assert.equal(await password.getAttribute('type'),'password');
  await page.getByRole('button',{name:'إظهار كلمة المرور'}).tap();
  assert.equal(await password.getAttribute('type'),'text');
  await page.getByRole('button',{name:'إخفاء كلمة المرور'}).tap();
  // Icons, text and the reveal control do not overlap inside a field.
  const overlap=await page.locator('.nf-name-rows label').evaluateAll(labels=>labels.map(label=>{
   const input=label.querySelector('input'),style=getComputedStyle(input),box=input.getBoundingClientRect(),reveal=label.querySelector('.wd-guardian-reveal')?.getBoundingClientRect();
   return {right:parseFloat(style.paddingRight),left:parseFloat(style.paddingLeft),revealInside:!reveal||reveal.right<=box.left+parseFloat(style.paddingLeft)+1};
  }));
  assert(overlap.every(item=>item.right>=44&&item.revealInside),JSON.stringify(overlap));
  await shot('2-login');
  await next.tap();

  await heading.filter({hasText:'قبل إنشاء الحساب'}).waitFor();
  const create=page.getByRole('button',{name:'إنشاء حساب الأهل',exact:true});
  await create.tap();
  assert.match(await alert.innerText(),/١٨ عامًا/);
  await page.getByRole('checkbox',{name:/عمري ١٨ عامًا/}).check({force:true});
  await create.tap();
  assert.match(await alert.innerText(),/الموافقة مطلوبة/);
  assert.deepEqual(registrations,[]);
  await page.getByRole('checkbox',{name:/أوافق على شروط الاستخدام/}).check({force:true});
  await shot('3-consent');
  // The member's unfinished draft stays signed in until the family account exists.
  assert.equal(await page.evaluate(()=>window.__calls.some(call=>call.action==='member-signout')),false);
  await create.tap();

  await heading.filter({hasText:'احفظ مفتاح الاسترداد'}).waitFor();
  assert.deepEqual(registrations,[{action:'register',username:'um_sara',password:'a-long-family-phrase',displayName:'أم سارة الناصر',adult:true,consentVersion:'family-v1'}]);
  // The whole key is on screen: two rows that fit inside their box.
  const key=page.locator('.wd-guardian-key-code code');
  assert.equal((await key.innerText()).replace(/\s/g,''),'0123-4567-89ab-cdef0123-4567-89ab-cdef');
  assert(await key.evaluate(node=>node.scrollWidth<=node.clientWidth+1&&[...node.children].every(row=>row.getBoundingClientRect().right<=node.getBoundingClientRect().right+1&&row.getBoundingClientRect().left>=node.getBoundingClientRect().left-1)));
  assert.equal(await page.getByRole('button',{name:'رجوع',exact:true}).count(),0,'no way back once the account exists');
  const enter=page.getByRole('button',{name:'متابعة إلى جسر الأهل',exact:true});
  await enter.tap();
  assert.match(await alert.innerText(),/أكّد أنك حفظت/);
  assert.equal(await page.evaluate(()=>window.__calls.some(call=>call.action==='guardian-signin')),false);
  await page.getByRole('checkbox',{name:/حفظت اسم المستخدم والمفتاح/}).check({force:true});
  await shot('4-recovery');
  await enter.tap();

  // The family space opens, and the unused membership draft is signed out on this device.
  await page.getByText('حساب أهل مستقل').waitFor();
  await page.waitForFunction(()=>window.__calls.some(call=>call.action==='member-signout'));
  const calls=await page.evaluate(()=>window.__calls);
  const signIn=calls.find(call=>call.action==='guardian-signin');
  assert.match(signIn.email,/^[0-9a-f]{64}@guardian\.nisfayn\.invalid$/);
  assert.equal(signIn.passwordLength,20);
  await page.waitForTimeout(500);
  await page.getByText('حساب أهل مستقل').waitFor();
  await shot('5-portal');

  // Reopening the app returns a signed-in relative to the family space, not to member registration.
  await page.reload();
  await page.getByText('حساب أهل مستقل').waitFor();
  assert.equal(await page.locator('.wd-gender-pair').count(),0);

  // Signing out leaves the welcome screen; the member login offers the way back to the family account.
  await page.getByRole('button',{name:'خروج'}).tap();
  await page.getByRole('button',{name:'لدي حساب',exact:true}).first().tap();
  const familyLogin=page.getByRole('button',{name:'دخول حساب الأهل',exact:true});
  await familyLogin.waitFor();
  await shot('6-member-login');
  await familyLogin.tap();
  await page.getByRole('heading',{name:'جسر الأهل',exact:true}).waitFor();
  await page.getByRole('button',{name:'دخول',exact:true}).waitFor();
  assert.equal(await page.evaluate(()=>sessionStorage.getItem('guardian-session')),null);

  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  await context.close();
 }
 console.log('PASS: guardian entry under the gender choice, back, validation, account creation, recovery key, member draft sign-out, family space, reopening and the login link at 390 and 375.');
} finally { await browser?.close(); await server.close(); }
