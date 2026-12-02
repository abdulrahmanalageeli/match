import os
import asyncio,re,sys
from playwright.async_api import async_playwright
B='http://127.0.0.1:5190/tests/fixtures/registration-qa.html?registration&assessment=current&chapter=identity'
async def walk(pg):
    nxt=pg.locator('.nf-intake-actions button[type=submit]')
    await pg.goto(B); await pg.wait_for_selector('.wd-gender-pair'); await pg.wait_for_timeout(1200)
    await pg.locator('.wd-gender-pair button[data-gender="woman"]').click(); await pg.wait_for_timeout(900)
    await pg.fill('[data-field=firstName]','سارة'); await pg.fill('[data-field=lastName]','الناصر'); await pg.fill('[data-field=displayName]','ورد'); await pg.locator('[data-field=displayName]').blur()
    await nxt.click(); await pg.wait_for_timeout(900)
    await pg.fill('[data-field=birthDate]','1998-05-12'); await pg.get_by_role('button',name='الرياض',exact=True).click()
    await pg.get_by_role('button',name='ما جنسيتك',exact=False).click(); await pg.wait_for_timeout(500); await pg.get_by_role('option',name=re.compile('^سعودي')).first.click(); await pg.wait_for_timeout(500)
    await nxt.click(); await pg.wait_for_timeout(900)
    await pg.get_by_role('button',name=re.compile('عزباء|لم يسبق')).first.click(); await pg.wait_for_timeout(300)
    await nxt.click()

async def main():
    async with async_playwright() as pw:
        b=await pw.chromium.launch(executable_path='/usr/bin/google-chrome')
        ctx=await b.new_context(viewport={'width':402,'height':874},device_scale_factor=2,is_mobile=True,has_touch=True,locale='ar-SA')
        pg=await ctx.new_page(); await walk(pg); await pg.wait_for_timeout(3200)
        await pg.screenshot(path=os.path.join(os.environ.get('OUTD','.'),'journey.png')); print(await pg.evaluate("document.querySelector('h1,h2')?.innerText")); await b.close()
asyncio.run(main())
