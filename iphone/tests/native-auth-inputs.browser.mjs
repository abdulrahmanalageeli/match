// Actual registration and support dialogs. The SMS provider and member support source are local fixtures.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer, transformWithEsbuild } from 'vite';

const root = fileURLToPath(new URL('../', import.meta.url));
const {chromium} = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const routeName = '/__native_auth_inputs';
const fixture = `
import {createRoot} from 'react-dom/client';
import {SupportContact, SupportProvider} from '/src/help/SupportContact.tsx';
import {confirmSignupSms} from '/src/auth/SignupSms.tsx';
const ticket={id:'local',subject:'طلب تجريبي',body:'اختبار محلي',status:'open',needsVerification:true,createdAt:new Date().toISOString()};
const source={list:async()=>({items:[ticket],nextCursor:null}),verifyCase:async()=>'authPhone',
  sendAuthPhone:async()=>{},confirmAuthPhone:async(id,phone,otp)=>{window.testCode=otp;}};
createRoot(document.querySelector('#root')).render(<><button onClick={()=>void confirmSignupSms('qa@example.invalid')}>SMS</button>
  <SupportProvider source={source}><SupportContact subject="مساعدة"/></SupportProvider></>);
`;
const server = await createServer({root, mode:'demo', envFile:false, configLoader:'runner', cacheDir:resolve(root,'.tmp/native-edge-audit/node_modules/.vite-inputs'),
  optimizeDeps:{entries:[],include:['react','react-dom/client','react/jsx-runtime','@capacitor/core','@supabase/supabase-js']},server:{host:'127.0.0.1',port:0,hmr:false},plugins:[{
    name:'local-native-inputs',resolveId(id){if(id==='edge-inputs-fixture')return '\0edge-inputs-fixture';},
    async load(id){if(id==='\0edge-inputs-fixture')return (await transformWithEsbuild(fixture,'fixture.tsx',{loader:'tsx',jsx:'automatic'})).code;},
    configureServer(vite){vite.middlewares.use(async (req,res,next)=>{
      if(req.url!==routeName)return next();
      res.setHeader('Content-Type','text/html');res.end(await vite.transformIndexHtml(routeName,'<html lang="ar" dir="rtl"><head><meta name="viewport" content="width=device-width, initial-scale=1"></head><body><div id="root"></div><script type="module" src="/@id/__x00__edge-inputs-fixture"></script></body></html>'));
    });}}]});
let browser;
try {
  await server.listen();
  browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHANNEL||'chrome'});
  const page=await browser.newPage({isMobile:true,hasTouch:true,viewport:{width:390,height:844},locale:'ar-SA'});
  page.on('pageerror', error=>console.error(error.message));
  const sends=[], verifications=[];
  await page.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(url.hostname==='127.0.0.1')return route.continue();
    if(url.href==='https://nisfayn-admin.vercel.app/api/signup-sms'){
      const data=route.request().postDataJSON();
      if(data.action==='send'){sends.push(data.phone);return route.fulfill({json:{proof:'synthetic'}});}
      verifications.push(data.otp);return route.fulfill({json:{verified:true}});
    }
    return route.abort();
  });
  await page.goto(new URL(routeName,server.resolvedUrls.local[0]).href);
  await page.getByRole('button',{name:'SMS',exact:true}).click();
  await page.locator('input[autocomplete=tel]').fill('۰۵۵۱۲۳۴۵۶۷');
  await page.getByRole('button',{name:'إرسال رمز التحقق'}).click();
  const code=page.locator('input[autocomplete=one-time-code]');
  await code.waitFor();assert.deepEqual(sends,['+966551234567']);
  const resend=page.getByRole('button',{name:/إعادة الإرسال بعد/});
  assert(await resend.isDisabled());
  await page.evaluate(()=>{
    const original=Date.now; let elapsed=0; Date.now=()=>original()+elapsed;
    Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'));
    elapsed=65_000;
    Object.defineProperty(document,'hidden',{configurable:true,value:false});document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.getByRole('button',{name:'إرسال رمز جديد',exact:true}).waitFor({timeout:3000});
  assert.equal(sends.length,1,'Resuming never sends another SMS');
  await code.fill('۰١۲٣۴٥');
  await page.getByRole('button',{name:'تأكيد وإنشاء حسابي'}).click();
  await code.waitFor({state:'detached'});assert.deepEqual(verifications,['012345']);
  await page.getByRole('button',{name:/المساعدة وطلباتي/}).click();
  await page.getByRole('button',{name:'التحقق من ملكية الحساب'}).click();
  const phone=page.locator('dialog input[type=tel][autocomplete=tel]');
  await phone.fill('0551234567'); await phone.press('Enter');
  const support=page.locator('dialog input[autocomplete=one-time-code][inputmode=numeric]');
  await support.fill('۰١۲٣۴٥');
  await support.press('Enter');
  await page.waitForFunction(()=>window.testCode==='012345');
  const evidence=resolve(root,'.tmp/native-edge-audit');
  await mkdir(evidence,{recursive:true});
  await writeFile(resolve(evidence,'auth-inputs.json'),JSON.stringify({
    engine:browser.version(),simulatedSuspensionMs:65000,smsRequests:sends.length,signupVerifications:verifications.length,
    leadingZeroAndBothDigitSetsPreserved:true,supportKeyboardSubmission:true,source:'Local dialogs and synthetic SMS service',
  },null,2)+'\n');
  console.log('Passed SMS resume after 65s without an unsolicited send, both Arabic digit sets, leading zero retention, support OTP and phone autofill markup.');
} finally { await browser?.close(); await server.close(); }
