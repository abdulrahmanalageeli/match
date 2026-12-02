import { launch, shot, makeMock, expectedIds, opening, supported } from './lib.mjs';
const F='04-Luna-suggestion-path';
const state = { snapshot: { document: null, revision: 0 }, calls: [], suggestions: 3 };
let release; state.openingGate = new Promise(r => release = r);
const { browser, context } = await launch();
await context.route('**/*', makeMock(state));
const page = await context.newPage(); page.on('pageerror', e => console.log('PAGEERR', e.message.slice(0,150)));
await page.goto('http://127.0.0.1:5190/tests/fixtures/registration-qa.html?registration&assessment=current&chapter=compatibility&gender=woman');
await page.waitForTimeout(2500);
await page.getByRole('button',{name:/يلا نبدأ/}).tap(); await page.waitForTimeout(2200);
await page.locator('#wi-answer').fill(opening); await shot(page,F,'05-introduction-entered',{wait:600});
await page.getByRole('button',{name:'إرسال الرسالة',exact:true}).tap(); await page.locator('.wi-typing').waitFor(); await shot(page,F,'06-luna-reading-your-answer',{wait:700});
release(); await page.getByRole('heading',{name:'كيف تتصوّر التعارف الجاد؟'}).waitFor(); await shot(page,F,'07-optional-next-step-question',{wait:2200});
const how=page.getByRole('button',{name:'كيف أبدأ؟'}); if(await how.count()){await how.tap(); await shot(page,F,'07a-example-for-the-optional-reply',{wait:1200}); await how.tap(); await page.waitForTimeout(500);}
const ins=page.locator('.wi-opening-insights'); await ins.locator('summary').tap(); await page.waitForTimeout(900); await shot(page,F,'08-transcript-and-highlighted-suggestions',{wait:700});
await ins.locator('.wi-opening-phrase').nth(2).tap(); await page.waitForTimeout(1200); await shot(page,F,'09-opening-evidence-and-edit',{wait:900});
const ev=page.locator('[data-opening-field]').first(); 
const accept=page.getByRole('button',{name:'اعتماد الاقتراح'}).first(); if(await accept.count()){await accept.tap(); await page.waitForTimeout(900); await shot(page,F,'09a-suggestion-accepted',{wait:700});}
await page.keyboard.press('Escape'); await page.waitForTimeout(700);
await page.getByRole('button',{name:'تخطّي السؤال'}).tap(); await page.waitForTimeout(2500);
await shot(page,F,'10-questionnaire-with-carried-forward-answers',{wait:1200});
const E='x';
let guard=0;
while(await page.locator('.wi-hybrid-card').count() && guard++<60){ if(await page.locator('.wi-reveal').count()) break;
  { const d=page.getByRole('button',{name:'أختار لنفسي ولشريكي بشكل مختلف'}); if(await d.count()){ await d.first().tap(); await page.waitForTimeout(400);} }
  const id=await page.locator('.wi-question-route').getAttribute('data-active-field');
  const group=page.locator('.wi-hybrid-card .wi-hybrid-field[data-field-id="'+id+'"]');
  const options=group.locator(':is(.wi-hybrid-option,.wi-answer-segment)');
  if(await group.getAttribute('data-compact')==='true') await options.last().tap(); else await options.first().tap();
  await page.waitForTimeout(600);
  if(await page.locator('.wi-reveal').count()) break;
}
{ const nx=page.locator('.wi-reveal-next'); if(await page.locator('.wi-reveal').count()){ await nx.waitFor({timeout:20000}); await page.waitForTimeout(500); await nx.tap(); await page.locator('.wi-reveal').waitFor({state:'detached',timeout:10000}).catch(()=>{}); } }
await shot(page,F,'11-review-and-save-suggested-answers',{wait:1200});
await page.getByRole('button',{name:/^(اعتماد إجاباتي|هذا يمثّلني)/}).tap(); await page.waitForTimeout(450); await shot(page,F,'12-save-suggestions-action',{wait:200});
await page.locator('.wi-complete').waitFor(); await shot(page,F,'13-suggestions-saved',{wait:1600});
await browser.close();
