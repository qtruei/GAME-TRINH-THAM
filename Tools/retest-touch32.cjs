const {chromium}=require('playwright');
const fs=require('node:fs');
const assert=require('node:assert/strict');
const dir='BaoCao/HUD32/after/touch/';
fs.mkdirSync(dir,{recursive:true});
(async()=>{
  const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:844,height:390},hasTouch:true,isMobile:true});
    await page.goto('http://127.0.0.1:5387/',{waitUntil:'domcontentloaded'});
    await page.locator('#btn-enter').tap({timeout:60000});
    await page.locator('#btn-skip-intro').tap({timeout:15000});
    const button=page.locator('[data-mobile-action="interact"]:visible');
    await button.waitFor({timeout:18000});
    await page.waitForTimeout(3200);
    await page.screenshot({path:dir+'held.jpg'});
    assert.equal(await page.locator('#interact-prompt').isVisible(),false);
    assert.match(await button.innerText({timeout:3000}),/chuôi dao/i);
    await button.tap({timeout:4000});
    await page.locator('#inspector-panel:visible').waitFor({timeout:4000});
    await page.waitForTimeout(500);
    await page.screenshot({path:dir+'inspect.jpg'});
  } finally {await browser.close()}
})().catch(e=>{process.stderr.write(e.stack);process.exitCode=1});
