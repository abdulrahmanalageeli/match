import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createServer} from 'vite';
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.NISFAYN_PLAYWRIGHT_MODULE||'C:/Users/timgo/PycharmProjects/Tracker/.venv/lib/site-packages/playwright/driver/package');
const reactionCapture=process.argv.find(value=>/^--reactions=(before|after)$/.test(value))?.split('=')[1];
const output=resolve('.tmp/accepted-thread',reactionCapture??'');await mkdir(output,{recursive:true});
const server=await createServer({server:{host:'127.0.0.1',port:5283,strictPort:true}});await server.listen();
let browser,page;const errors=[],external=[];
try {
 browser=await chromium.launch({headless:true,channel:'chrome',args:['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream']});
 page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,permissions:['microphone']});
 page.setDefaultTimeout(30000);page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',r=>{const url=new URL(r.request().url());if(url.hostname==='127.0.0.1'||url.protocol==='blob:'||url.protocol==='data:')return r.continue();external.push(url.origin);return r.abort();});
 await page.goto('http://127.0.0.1:5283/tests/fixtures/chat-privacy-qa.html?actor=abdulrahman&case='+Date.now());
 await page.getByRole('button',{name:/فتح المحادثة مع/}).click();
 await page.getByRole('textbox',{name:'رسالتك'}).waitFor();await page.evaluate(()=>document.fonts.ready);
 await page.screenshot({path:resolve(output,'thread.png')});
 if(reactionCapture){
   const message=page.locator('[data-server-id="hello"]');
   await message.locator('.cm-swipe-message').press('Enter');
   await page.getByRole('button',{name:'تفاعل قلب',exact:true}).click();
   const reaction=message.locator('.cm-reaction-chip');
   await reaction.screenshot({path:resolve(output,'heart-chip.png'),animations:'disabled'});
   const sent=page.locator('[data-server-id="reply"]');
   if (reactionCapture==='after') {
     await sent.locator('.cm-swipe-message').press('Enter');
     await page.getByRole('button',{name:'تفاعل قلب',exact:true}).click();
     await sent.locator('.cm-reaction-chip').waitFor();
     for(const width of [390,320]){
       await page.setViewportSize({width,height:844});
       for(const [row,self] of [[message,false],[sent,true]]){
         const rects=await row.evaluate(node=>{
           const get=selector=>node.querySelector(selector).getBoundingClientRect().toJSON();
           return {bubble:get('.cm-bubble'),stamp:get('.cm-message-meta'),badge:get('.cm-reaction-pill'),tap:get('.cm-reaction-chip')};
         });
         const {bubble,stamp,badge,tap}=rects;
         assert(tap.width>=44&&tap.height>=44);
         // The tapback straddles the bubble's top edge on the corner facing the centre, clear of the timestamp.
         assert(badge.top<bubble.top&&badge.bottom>bubble.top,JSON.stringify({width,self,rects}));
         assert(badge.bottom<=stamp.top||badge.top>=stamp.bottom||badge.right<=stamp.left||badge.left>=stamp.right,JSON.stringify({width,self,rects}));
         assert(self ? Math.abs(badge.left-bubble.left)<=16 : Math.abs(badge.right-bubble.right)<=16,JSON.stringify({width,self,rects}));
         assert(badge.left>=0&&badge.right<=width,JSON.stringify({width,self,rects}));
       }
     }
     await page.setViewportSize({width:390,height:844});
     await reaction.scrollIntoViewIfNeeded();
   }
   await page.screenshot({path:resolve(output,'heart-in-chat.png'),animations:'disabled'});
   await reaction.click();
   const picked=page.getByRole('button',{name:'إزالة تفاعل قلب',exact:true});
   assert.equal(await picked.getAttribute('aria-pressed'),'true');
   if (reactionCapture==='after') {
     assert.equal(await picked.innerText(),'❤️');
     const badge=reaction.locator('[data-heart]');
     assert.equal(await badge.textContent(),'❤️','the thread keeps the badge (hidden while its message is lifted into the menu)');
     assert.equal(await badge.evaluate(node=>getComputedStyle(node).backgroundColor),'rgb(255, 255, 255)','the tapback is a white disc on either bubble colour');
   }
   await page.locator('.cm-reaction-options').screenshot({path:resolve(output,'heart-picker.png'),animations:'disabled'});
   await picked.click();
   await reaction.waitFor({state:'detached'});
   assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
   console.log('PASS: heart reaction, picker, chip, and removal.');
 } else {
 const sizes=await page.locator('.cm-media-tools button,.cm-chat-head > button,.cm-chat-compose form > button').evaluateAll(els=>els.map(e=>({label:e.getAttribute('aria-label'),w:e.getBoundingClientRect().width,h:e.getBoundingClientRect().height})));
 assert(sizes.some(s=>s.label==='إرسال الرسالة'&&s.w>=44&&s.h>=44),JSON.stringify(sizes));
 assert(sizes.filter(s=>s.label==='إرفاق صورة'||s.label==='رسالة صوتية').every(s=>s.w>=34&&s.h>=38),JSON.stringify(sizes));
 const input=page.getByRole('textbox',{name:'رسالتك'});
 await input.fill('يسعدني أن نبدأ حديثنا بهدوء.');await page.getByRole('button',{name:'إرسال الرسالة',exact:true}).click();
 assert(await input.evaluate(e=>document.activeElement===e),'composer retains focus');
 await page.getByLabel('جارٍ الإرسال',{exact:true}).waitFor();
 await page.getByLabel('تم التسليم',{exact:true}).last().waitFor();
 await page.locator('.cm-message-row').last().getByLabel('قُرئت',{exact:true}).waitFor();
 await page.screenshot({path:resolve(output,'receipt.png')});
 const openActions = row => row.locator('.cm-swipe-message').press('Enter');
 await openActions(page.locator('[data-server-id="hello"]'));await page.getByRole('button',{name:'تفاعل قلب',exact:true}).click();await page.locator('[data-server-id="hello"] .cm-reaction-chip').waitFor();
 await openActions(page.locator('[data-server-id="hello"]'));await page.waitForTimeout(400);await page.screenshot({path:resolve(output,'actions.png')});await page.getByRole('button',{name:'الرد على الرسالة',exact:true}).click();await page.locator('.cm-reply-draft').waitFor();
 await input.fill('شكرًا، وأنا أيضًا.');await page.getByRole('button',{name:'إرسال الرسالة',exact:true}).click();await page.waitForTimeout(1100);
 await openActions(page.locator('.cm-message-row').last());await page.getByRole('button',{name:'حذف لدى الجميع',exact:true}).click();
 await page.screenshot({path:resolve(output,'delete.png')});
 await page.getByRole('button',{name:'حذف لدى الجميع',exact:true}).click();await page.locator('.cm-message-row').last().getByText('تم حذف هذه الرسالة',{exact:true}).waitFor();
 await page.getByLabel('اختيار صورة للمحادثة').setInputFiles(resolve('public/brand/arrival/riyadh-sunset.webp'));
 await page.getByRole('button',{name:'إرسال المرفق',exact:true}).waitFor();await page.screenshot({path:resolve(output,'photo-preview.png')});await page.getByRole('button',{name:'إرسال المرفق',exact:true}).click();await page.waitForTimeout(700);
 await page.getByRole('button',{name:'رسالة صوتية',exact:true}).click();await page.waitForTimeout(1300);await page.getByRole('button',{name:'إنهاء التسجيل ومعاينته'}).click();await page.getByRole('button',{name:'إرسال المرفق',exact:true}).waitFor();await page.waitForTimeout(400);await page.screenshot({path:resolve(output,'voice-preview.png')});await page.getByRole('button',{name:'إرسال المرفق',exact:true}).click();await page.waitForTimeout(700);
 const voice = page.locator('.cm-message-row').last();
 await voice.locator('.cm-audio-wave i').first().waitFor();
 await voice.getByRole('button',{name:/سرعة التشغيل/}).click();
 assert.equal(await voice.locator('audio').evaluate(node=>node.playbackRate),1.5);
 await voice.getByRole('slider').focus();
 await voice.getByRole('slider').press('ArrowRight');
 assert(await voice.locator('audio').evaluate(node=>node.currentTime>0),'keyboard seeking updates the recording');
 await voice.getByRole('slider').press('Home');
 await voice.getByRole('slider').blur();
 await page.screenshot({path:resolve(output,'conversation-media.png'),style:'#qa-result{display:none}'});
 const photo = await page.locator('.cm-message-photo').last().boundingBox();
 await page.screenshot({path:resolve(output,'conversation-media-detail.png'),clip:{x:0,y:Math.floor(photo.y)-5,width:390,height:844-Math.floor(photo.y)+5},style:'#qa-result{display:none}'});
 await voice.getByRole('button',{name:'تشغيل التسجيل الصوتي'}).click();await page.waitForTimeout(300);
 await page.getByRole('button',{name:'إذن المكالمات',exact:true}).click();await page.getByRole('button',{name:'إرسال دعوة للمكالمات'}).click();await page.getByRole('heading',{name:'الدعوة وصلت'}).waitFor();await page.screenshot({path:resolve(output,'call-request.png')});await page.getByRole('button',{name:'إغلاق',exact:true}).click();
 await input.focus();await page.setViewportSize({width:390,height:480});await page.waitForTimeout(150);
 assert(await page.locator('html[data-nf-chat-keyboard]').count(), 'keyboard geometry is active');
 const composerBounds=await input.boundingBox(), logBounds=await page.getByRole('log').boundingBox(), headerBounds=await page.locator('.cm-chat-head').boundingBox(), planBounds=await page.locator('.cm-chat-plan[data-ready]').boundingBox();
 assert(headerBounds.y>=0&&headerBounds.y+headerBounds.height<=logBounds.y+1,'identity header remains visible above the keyboard');
 assert.equal(planBounds,null,'the idle relationship panel yields to the keyboard');
 assert(logBounds.height>0 && logBounds.y+logBounds.height<=composerBounds.y+1, 'history and composer fit above the keyboard');await page.screenshot({path:resolve(output,'keyboard-simulation.png')});
 await page.setViewportSize({width:320,height:667});await input.blur();await page.waitForTimeout(150);assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.screenshot({path:resolve(output,'small-phone.png')});
 await page.getByRole('button',{name:/مسار التعارف:/}).waitFor();
 for(const mode of ['os','app']){await page.emulateMedia({reducedMotion:mode==='os'?'reduce':'no-preference'});if(mode==='app')await page.evaluate(()=>document.documentElement.dataset.nfMotion='reduced');await input.fill('فحص تقليل الحركة '+mode);await page.getByRole('button',{name:'إرسال الرسالة',exact:true}).click();assert.equal(await page.locator('.cm-bubble[data-composed]').evaluate(e=>getComputedStyle(e).animationName),'none');await page.waitForTimeout(900);}
 await page.goto('http://127.0.0.1:5283/tests/fixtures/chat-privacy-qa.html?actor=abdulrahman&renew&case='+Date.now());
 await page.getByRole('button',{name:/فتح المحادثة مع/}).click();
 await page.locator('.cm-agreement-slot').getByRole('heading',{name:'انتهت مدة ميثاق التعارف'}).waitFor();
 await page.getByRole('button',{name:'اختيار الخطوة التالية'}).click();
 const expiry=page.locator('.cm-agreement-slot .cm-agreement-inline');
 await expiry.getByRole('heading',{name:'اكتملت مدة التعارف'}).waitFor();
 assert.match(await expiry.locator('.cm-expiry-next').innerText(),/إذا وافقتوا أنتم الاثنين[\s\S]+تُغلق المحادثات والطلبات الأخرى/);
 assert.equal(await expiry.getByRole('button',{name:'مشاركة رقم الأهل'}).count(),0);
 assert.equal(await page.getByRole('dialog').count(),0,'agreement expands inside the chat');
 await page.getByRole('button',{name:'إغلاق تفاصيل الاتفاق'}).click();
 await page.locator('[data-server-id="hello"]').waitFor();
 await input.fill('مسودة محفوظة أثناء التجديد');
 assert(await page.getByRole('button',{name:'إرسال الرسالة',exact:true}).isDisabled());
 await input.press('Control+Enter');assert.equal(await input.inputValue(),'مسودة محفوظة أثناء التجديد');
 await page.screenshot({path:resolve(output,'agreement-renewal.png')});
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 console.log('PASS: accepted entry, compact media controls, optimistic text/focus, sent/delivered/read, keyboard actions for reaction/reply/delete, photo upload, fake microphone recording/playback, call request, keyboard geometry, 320px overflow, OS/app reduced motion; zero external requests.');
 }
}catch(error){await page?.screenshot({path:resolve(output,'failure.png')}).catch(()=>{});console.error({errors,external});throw error;}finally{await browser?.close();await server.close();}

