import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('../',import.meta.url));
const output = new URL('../.tmp/demo-chat-media/',import.meta.url);
await mkdir(output,{recursive:true});
const {chromium}=createRequire(import.meta.url)(process.env.NISFAYN_PLAYWRIGHT_MODULE || 'playwright');
const server=await createServer({root,mode:'demo',cacheDir:'node_modules/.vite-demo-chat-media',
  plugins:[{name:'qa-demo-clock',enforce:'pre',transform(code,id) {
    if (id.endsWith('/tests/fixtures/explore-qa.tsx')) return code.replace('const noop =', 'window.qaStep = () => source.simulation.step(); const noop =')
      .replace("('discover');","('chats');");
  }}],optimizeDeps:{entries:['tests/fixtures/explore-qa.html']},server:{host:'127.0.0.1',port:0,hmr:false}});
let browser,page;
try {
  await server.listen();
  browser=await chromium.launch({channel:'chrome',args:['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream']});
  page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,locale:'ar-SA',permissions:['microphone']});
  page.setDefaultTimeout(15_000);
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.goto(server.resolvedUrls.local[0]+'tests/fixtures/explore-qa.html',{timeout:100_000,waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:'فتح محادثة أمل'}).click({timeout:100_000});
  const input=page.getByRole('textbox',{name:'رسالتك'}), send=page.getByRole('button',{name:'إرسال الرسالة'});
  const step=()=>page.evaluate(async()=>{for(let i=0;i<7;i++) await window.qaStep();});
  async function ask(text) {
    await input.fill(text);await send.click();
    await page.getByText(text,{exact:true}).first().waitFor();
    await step();
  }
  await input.waitFor();
  await page.screenshot({path:fileURLToPath(new URL('conversation.png',output))});
  await ask('ممكن ترسلين صورة من يومك؟');
  await page.getByRole('button',{name:'فتح الصورة بحجمها الكامل'}).last().click();
  const photo=page.getByRole('dialog',{name:'صورة المحادثة'}).locator('img');
  await photo.waitFor();
  assert(await photo.evaluate(async img=>{await img.decode();return img.naturalWidth>=150;}));
  await page.getByRole('button',{name:'إغلاق الصورة'}).click();
  await ask('وش قصة الصورة؟');
  await page.getByText('الحوش الداخلي من زيارة متحف في يوم هادي.').first().waitFor();
  await ask('ممكن ترسلين فويس؟');
  await page.getByRole('button',{name:'تشغيل التسجيل الصوتي'}).last().click();
  await page.waitForFunction(()=>Array.from(document.querySelectorAll('audio')).some(audio=>Number.isFinite(audio.duration) && audio.currentTime>.1));
  const duration=await page.locator('audio').last().evaluate(audio=>audio.duration);
  await page.screenshot({path:fileURLToPath(new URL('photo-and-voice.png',output))});
  const image=await page.evaluate(()=>{
    const canvas=document.createElement('canvas');canvas.width=128;canvas.height=128;
    const ctx=canvas.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,128,128);ctx.fillStyle='black';ctx.fillRect(0,0,64,128);
    return canvas.toDataURL('image/png').split(',')[1];
  });
  await page.getByLabel('اختيار صورة للمحادثة').setInputFiles({name:'monochrome.png',mimeType:'image/png',buffer:Buffer.from(image,'base64')});
  const sendMedia=page.getByRole('button',{name:'إرسال المرفق',exact:true});
  await sendMedia.click();
  await page.locator('.cm-message-row').last().getByRole('button',{name:'فتح الصورة بحجمها الكامل'}).waitFor();
  await step();await page.getByText('تصوير بالأبيض والأسود؟ وش قصة اللقطة؟',{exact:true}).waitFor();
  await page.getByRole('button',{name:'رسالة صوتية',exact:true}).click();
  const stop=page.getByRole('button',{name:'إنهاء التسجيل ومعاينته'});await stop.waitFor();
  await page.waitForTimeout(1250);await stop.click();await sendMedia.click();
  await page.locator('.cm-message-row').last().locator('audio').waitFor({state:'attached'});
  await step();await page.getByText(/وصلني التسجيل. ممكن تكتب لي آخر نقطة/).waitFor();
  await page.screenshot({path:fileURLToPath(new URL('receiving-media.png',output))});
  assert.deepEqual(errors,[]);
  console.log('Demo conversation decoded its full-size gallery photo, answered a follow-up, played '+duration.toFixed(2)+' seconds of Arabic audio, and responded locally to a member photo and recorded voice note.');
} catch(error) {
  if (page) console.error((await page.locator('body').innerText().catch(()=>'' )).slice(-800));
  throw error;
} finally {await browser?.close();await server.close();}
