import re
import asyncio,sys,json,os
from playwright.async_api import async_playwright
B='http://127.0.0.1:5190/tests/fixtures/registration-qa.html?registration&assessment=current&chapter='
FILL="""()=>{const out=[];const m=document.querySelector('.wd-signup-slides')||document.querySelector('main.nf-intake');
for(const i of m.querySelectorAll('input:not([type=checkbox]):not([type=radio]):not([type=hidden]),textarea')){if(!i.offsetParent||i.value)continue;out.push([i.name||i.dataset.field||i.id,i.type,i.inputMode,i.getAttribute('role')]);}
return out}"""
INFO="""()=>{const h=document.querySelector('.wd-slide-heading h1');const pr=document.querySelector('.wd-step-count');const e=document.querySelector('.nf-intake [role=alert],.nf-intake .nf-error,.nf-intake [data-error]');
const q=document.querySelector('[data-question]');const opts=[...document.querySelectorAll('.wd-signup-slides button, .wd-signup-slides [role=radio], .wd-signup-slides label')].filter(b=>b.offsetParent).map(b=>b.innerText.trim().slice(0,24)).filter(Boolean).slice(0,14);
return {q:q&&q.dataset.question,h:h&&h.innerText,p:pr&&pr.getAttribute('aria-valuenow')+'/'+pr.getAttribute('aria-valuemax'),err:e&&e.innerText,opts}}"""
async def m():
    ch=sys.argv[1]; maxn=int(sys.argv[2]) if len(sys.argv)>2 else 40
    out=os.environ.get('OUTD','walk')+f'-{ch}'; os.makedirs(out,exist_ok=True)
    async with async_playwright() as pw:
        b=await pw.chromium.launch(executable_path='/usr/bin/google-chrome')
        ctx=await b.new_context(viewport={'width':402,'height':874},device_scale_factor=2,is_mobile=True,has_touch=True,locale='ar-SA')
        pg=await ctx.new_page(); await pg.goto(B+ch); await pg.wait_for_selector(f'main.nf-intake[data-chapter="{ch}"]'); await pg.wait_for_timeout(1200)
        last=None;stuck=0;log=[]
        for i in range(maxn):
            info=await pg.evaluate(INFO); key=(info['h'],info['p'])
            await pg.wait_for_timeout(500)
            await pg.screenshot(path=f'{out}/{i:02d}-{info["q"] or "x"}.png'); log.append(info); print(i,info['q'],info['p'],info['h'],'|',info['err'],'|',info['opts'][:8])
            stuck = stuck+1 if key==last else 0; last=key
            if stuck>=3:
                print('STUCK'); print(await pg.evaluate("document.querySelector('.wd-slide-content').innerHTML.replace(/<svg.*?<\\/svg>/g,'').slice(0,1500)")); break
            # act: checkboxes
            cbs=pg.locator('.nf-intake input[type=checkbox]:not(:checked)')
            for k in range(await cbs.count()):
                try: await cbs.nth(0).tap(timeout=1200)
                except: pass
            empt=await pg.evaluate(FILL)
            for e in empt:
                loc=pg.locator('.wd-signup-slides input:not([type=checkbox]):not([type=radio]):not([type=hidden])').filter(has_not=pg.locator('[value]:not([value=""])')) 
            # fill numeric inputs
            ins=pg.locator('.wd-signup-slides input:not([type=checkbox]):not([type=radio]):not([type=hidden])')
            for k in range(await ins.count()):
                el=ins.nth(k)
                if await el.is_visible() and not await el.input_value():
                    role=await el.get_attribute('role'); mode=await el.get_attribute('inputmode')
                    try:
                        if role=='combobox':
                            await el.tap(timeout=1200); await pg.wait_for_timeout(300)
                            op=pg.locator('[role=option]:visible').first
                            if await op.count(): await op.tap(timeout=1200)
                        else: await el.fill('170' if k==0 else '65')
                    except Exception as ex: print('  fillfail',str(ex)[:80])
            sel=pg.locator('.wd-signup-slides [aria-pressed=true], .wd-signup-slides input[type=radio]:checked, .wd-signup-slides [aria-checked=true]')
            if await sel.count()==0:
                cand=pg.locator('.wd-signup-slides button[aria-pressed=false], .wd-signup-slides [role=radio], .wd-signup-slides input[type=radio]')
                n=await cand.count()
                if n:
                    try: await cand.nth(min(int(os.environ.get('CI','1')),n-1)).tap(timeout=1500)
                    except Exception as ex: print('  choicefail',str(ex)[:80])
            if info['err'] and stuck>=1:
                alt=pg.locator('.nf-intake [role=radio], .nf-intake button[aria-pressed]').filter(has_text=re.compile('^(لا يهمني|أقبل الحالتين|من البداية)$'))
                if await alt.count():
                    try: await alt.first.tap(timeout=1500); await pg.wait_for_timeout(400)
                    except Exception as ex: print('  altfail',str(ex)[:80])
            pk=pg.locator('.wd-signup-slides button:has-text("اختر")')
            if await pk.count() and info['err']:
                try:
                    await pk.first.tap(timeout=1500); await pg.wait_for_timeout(900)
                    await pg.screenshot(path=f'{out}/{i:02d}-{info["q"]}-picker.png')
                    print('  PICKER', await pg.evaluate("[...document.querySelectorAll('dialog[open] *,[role=dialog] *,[role=listbox] *')].filter(e=>e.offsetParent&&(e.tagName=='BUTTON'||e.getAttribute('role')=='option')).slice(0,8).map(e=>e.tagName+'|'+(e.getAttribute('aria-label')||e.innerText).slice(0,25)).join(' ; ')"))
                    op=pg.locator('dialog[open] [role=option], [role=dialog] [role=option], [role=listbox] [role=option]')
                    if await op.count(): await op.first.tap(timeout=1500); await pg.wait_for_timeout(500)
                except Exception as ex: print('  pickfail',str(ex)[:100])
            await pg.wait_for_timeout(250)
            btn=pg.locator('.nf-intake-actions button[type=submit]')
            await btn.first.tap(); await pg.wait_for_timeout(900)
            if (await pg.evaluate("document.querySelector('main.nf-intake')?.dataset.chapter"))!=ch: print('chapter changed'); break
        json.dump(log,open(f'{out}/log.json','w'),ensure_ascii=False)
        await b.close()
asyncio.run(m())
