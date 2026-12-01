import asyncio,re
from playwright.async_api import async_playwright
async def m():
    async with async_playwright() as pw:
        b=await pw.chromium.launch(executable_path='/usr/bin/google-chrome')
        ctx=await b.new_context(viewport={'width':402,'height':874},device_scale_factor=2,is_mobile=True,has_touch=True,locale='ar-SA')
        pg=await ctx.new_page(); await pg.goto('http://127.0.0.1:5190/tests/fixtures/registration-qa.html?registration&assessment=current&chapter=review'); await pg.wait_for_selector('main.nf-intake[data-chapter=review]'); await pg.wait_for_timeout(2000)
        k=1;y=0
        H=await pg.evaluate("(()=>{const e=[document.scrollingElement,...document.querySelectorAll('*')].filter(e=>e.scrollHeight>e.clientHeight+40&&(e===document.scrollingElement||/auto|scroll/.test(getComputedStyle(e).overflowY))).sort((a,b)=>b.scrollHeight-a.scrollHeight)[0];e.setAttribute('data-qs','1');return [e.scrollHeight,e.clientHeight]})()")
        print(H)
        import os; os.makedirs('w2-review',exist_ok=True)
        while k<=8:
            await pg.evaluate("y=>document.querySelector('[data-qs]').scrollTo(0,y)",y); await pg.wait_for_timeout(500)
            await pg.screenshot(path=f'w2-review/{k:02d}.png')
            if y+H[1]>=H[0]-2: break
            y+=H[1]-200;k+=1
        await b.close()
asyncio.run(m())
