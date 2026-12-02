import { launch, shot, makeMock, initialInterviewDocument, expectedIds, opening } from './lib.mjs';
const F='01-Luna-conversation';
const state = { snapshot: { document: null, revision: 0 }, calls: [], suggestions: 0 };
let release; state.openingGate = new Promise(r => release = r);
const { browser, context } = await launch();
await context.route('**/*', makeMock(state));
const page = await context.newPage(); page.on('pageerror', e => console.log('PAGEERR', e.message.slice(0,150)));
await page.goto('http://127.0.0.1:5190/tests/fixtures/registration-qa.html?registration&assessment=current&chapter=compatibility');
await page.waitForTimeout(2500);
await shot(page,F,'01-luna-welcome-and-consent');
await page.getByRole('button',{name:/يلا نبدأ/}).tap(); await page.waitForTimeout(1800);
await shot(page,F,'03-opening-question',{wait:2500});
const ex=page.getByRole('button',{name:'شوف كيف تختصر الأسئلة'}); 
if(await ex.count()){ await ex.tap(); await shot(page,F,'04-how-luna-carries-answers-forward',{wait:1200}); await ex.tap(); await page.waitForTimeout(600);} else console.log('no example button');
await page.locator('#wi-answer').fill(opening); await shot(page,F,'05-introduction-entered',{wait:600});
await page.getByRole('button',{name:'إرسال الرسالة',exact:true}).tap(); await page.locator('.wi-typing').waitFor(); await shot(page,F,'06-luna-reading-your-answer',{wait:700});
release(); await page.getByRole('heading',{name:'كيف تتصوّر التعارف الجاد؟'}).waitFor(); await shot(page,F,'07-optional-next-step-question',{wait:2200});

const how=page.getByRole('button',{name:'كيف أبدأ؟'});
if(await how.count()){await how.tap(); await shot(page,F,'07a-example-for-the-optional-reply',{wait:1200}); await how.tap(); await page.waitForTimeout(500);}
await page.locator('#wi-answer').fill('أتصور تعارفًا جادًا يبدأ بمحادثة بسيطة، ثم لقاء بحضور الأهل إذا حصل توافق.'); await shot(page,F,'08-next-step-reply-entered',{wait:600});
await page.locator('#wi-answer').fill('');
await page.getByRole('button',{name:'تخطّي السؤال'}).tap(); await page.waitForTimeout(2500);
await shot(page,F,'09-handoff-to-structured-questions',{wait:1500});

const E='02-Every-question', R='03-Review-and-confirmation';
const kebab=id=>id.replace(/:self$/,'-self').replace(/:partner$/,'-partner').replace(/:/g,'-').replace(/_/g,'-');
const active=()=>page.locator('.wi-question-route').getAttribute('data-active-field');
const first=await active(); console.log('first',first);
await shot(page,E,'01-'+kebab(first),{wait:500});
// 10 navigator
await page.locator('button.wi-question-route-trigger').tap(); await page.locator('dialog.wi-question-sheet[open]').waitFor(); await shot(page,F,'10-question-navigator',{wait:900});
await page.keyboard.press('Escape'); await page.waitForTimeout(600);
{const d=page.getByRole('button',{name:'أختار لنفسي ولشريكي بشكل مختلف'}); if(await d.count()){await d.tap(); await page.waitForTimeout(500);}}
// help
await page.getByRole('button',{name:'مساعدة لونا',exact:true}).first().tap(); const hs=page.getByRole('dialog',{name:'مساعدة لونا',exact:true}); await hs.waitFor(); await shot(page,F,'11-luna-question-help',{wait:900});
await hs.getByRole('button',{name:'اشرحي الخيارات'}).tap(); await hs.getByText('الإنجاب جزء من خطتك.').waitFor(); await shot(page,F,'12-luna-explains-the-choices',{wait:900});
await hs.getByLabel('أو قلها بطريقتك').fill('ما أدري'); await hs.getByRole('button',{name:'اقترحي أقرب خيار'}).tap(); await hs.getByText('تقصد إنك محتار أو إنك ما تبي أطفال؟').waitFor(); await shot(page,F,'13-luna-asks-for-clarification',{wait:900});
await hs.getByLabel('ردّ على لونا').fill('ممكن، لكن لسه ما حسمت قراري'); await hs.getByRole('button',{name:'إرسال التوضيح'}).tap(); const acc=hs.getByRole('button',{name:/^(استخدم هذا الخيار|اعتمد هذا الخيار لنا)/}); await acc.waitFor(); await shot(page,F,'14-luna-suggests-an-answer',{wait:900});
await acc.tap(); await hs.waitFor({state:'hidden'}); await page.waitForTimeout(700);
let n=2;
while(await page.locator('.wi-hybrid-card').count()){ if(await page.locator('.wi-reveal').count()) break;
  { const d=page.getByRole('button',{name:'أختار لنفسي ولشريكي بشكل مختلف'}); if(await d.count()){ await d.first().tap(); await page.waitForTimeout(600);} }
  const id=await active(); await shot(page,E,String(n).padStart(2,'0')+'-'+kebab(id),{wait:450}); n++;
  const group=page.locator('.wi-hybrid-card .wi-hybrid-field[data-field-id="'+id+'"]');
  const options=group.locator(':is(.wi-hybrid-option,.wi-answer-segment)');
  if(await group.getAttribute('data-compact')==='true') await options.last().tap(); else await options.first().tap();
  await page.waitForTimeout(700);
  if(await page.locator('.wi-reveal').count()) break;
  if(n>60) break;
}
console.log('questions',n-1);
{ const rv=page.locator('.wi-reveal'); if(await rv.count()){ await page.waitForTimeout(1200); await shot(page,R,'00a-luna-reading-night-sky',{wait:200});
  const nx=page.locator('.wi-reveal-next'); await nx.waitFor({timeout:20000}); await shot(page,R,'00b-luna-reading-complete',{wait:600}); await nx.tap(); await rv.waitFor({state:'detached',timeout:10000}).catch(()=>{}); } }
await page.waitForTimeout(1500);
await shot(page,R,'01-review-overview',{wait:1200});


const scrollerH=()=>page.evaluate(()=>{const els=[document.scrollingElement,...document.querySelectorAll('*')].filter(e=>e&&e.scrollHeight>e.clientHeight+40&&(e===document.scrollingElement||/auto|scroll/.test(getComputedStyle(e).overflowY)));els.forEach(e=>e.removeAttribute('data-qs-scroll'));const e=els.sort((a,b)=>b.scrollHeight-a.scrollHeight)[0];if(!e)return null;e.setAttribute('data-qs-scroll','1');return [e.scrollHeight,e.clientHeight]});
async function pages(folder,prefix){const sc=await scrollerH();console.log('scroll',folder,sc);if(!sc)return;let k=1,y=0;const step=sc[1]-200;while(k<=12){await page.evaluate(y=>document.querySelector('[data-qs-scroll]').scrollTo(0,y),y);await shot(page,folder,prefix+String(k).padStart(2,'0'),{wait:450});if(y+sc[1]>=sc[0]-2)break;y+=step;k++;}await page.evaluate(()=>document.querySelector('[data-qs-scroll]').scrollTo(0,0));}
await page.locator('.wi-hybrid-review summary').first().tap(); await page.waitForTimeout(900);
await pages(R,'02-expanded-review-');
await page.evaluate(()=>document.querySelector('[data-qs-scroll]')?.scrollTo(0,0));
await page.getByRole('button',{name:/^(اعتماد إجاباتي|هذا يمثّلني)/}).tap(); await page.waitForTimeout(450); await shot(page,R,'03-luna-confirms-your-answers',{wait:200});
await page.locator('.wi-complete').waitFor(); await page.waitForTimeout(1500);
await page.evaluate(()=>{document.querySelectorAll('[data-qs-scroll]').forEach(e=>e.scrollTo(0,0))});
await shot(page,R,'04-continue-to-registration-details',{wait:900});
const sm=page.locator('.wi-complete summary').first(); if(await sm.count()){await sm.tap(); await page.waitForTimeout(800); await pages(R,'03a-confirmed-receipt-');}
await browser.close();
