// Local Chrome, fresh temporary profile. All in-game input is touch.
const { chromium } = require('playwright');
const fs = require('node:fs');
const folder = process.argv.includes('--after') ? 'BaoCao/VD19/after/touch/' : 'BaoCao/VD19/touch/';
fs.mkdirSync(folder, { recursive: true });
const t0 = Date.now();
const log = (...fields) => fs.appendFileSync(folder + 'touch.log', JSON.stringify([Date.now()-t0,...fields])+'\n');
async function main() {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] });
  const timer = setTimeout(() => browser.close(), 97000);
  try {
    const portrait = { width: 390, height: 844 }, wide = { width: 844, height: 390 };
    const ctx = await browser.newContext({ viewport:portrait, hasTouch:true, isMobile:true });
    const page = await ctx.newPage();
    page.setDefaultTimeout(2200);
    const cdp = await ctx.newCDPSession(page);
    const sleep = ms => page.waitForTimeout(ms);
    const finger = (x,y,id=1) => ({x,y,id});
    const touch = (type,...touchPoints) => cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
    const pinch = async (x,y) => {
      await touch('touchStart',finger(x-22,y),finger(x+22,y,2));
      for(let s=32;s<=112;s+=10){
        await touch('touchMove',finger(x-s,y),finger(x+s,y,2));await sleep(55);
      }
      await touch('touchEnd');
    };
    const tap = async selector => {
      const el=page.locator(selector).first();
      if (!await el.isVisible()) { log('absent',selector);return false; }
      try { await el.tap();log('tap',selector);await sleep(340);return true; }
      catch(e){log('tap failed',selector,e.message.slice(0,350));return false;}
    };
    const photo = async label => {
      await sleep(430);
      await page.screenshot({path:folder+label+'.jpg',quality:90,timeout:5000});
      log(label,await page.evaluate(()=>({
        scale:visualViewport.scale, size:[innerWidth,innerHeight],
        canvas:document.querySelector('#village-canvas')?.getBoundingClientRect().width,
        hud:document.querySelector('#hud')?.innerText.slice(0,300),
        buttons:[...document.querySelectorAll('button,[role=button]')].flatMap(el=>{
          const r=el.getBoundingClientRect(),s=getComputedStyle(el);
          if(!r.width||!r.height||s.visibility==='hidden')return [];
          return [[el.id||el.getAttribute('aria-label')||el.innerText.slice(0,30),
            ...[r.x,r.y,r.width,r.height].map(Math.round),s.fontSize,
            el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))]];
        })
      })));
    };
    page.on('pageerror',e=>log('error',e.message));
    page.on('requestfailed',r=>log('network',r.url().slice(0,120),r.failure().errorText));
    page.on('response',r=>{if(r.status()>=400)log('status',r.status(),r.url().slice(0,120));});
    await page.goto('http://127.0.0.1:5387',{waitUntil:'domcontentloaded'});
    await sleep(2500);await photo('01-portrait');
    await page.setViewportSize(wide);
    await page.locator('#btn-enter').tap({timeout:48000});log('enter');
    await page.locator('#btn-skip-intro').tap({timeout:12000});
    await sleep(3000);await photo('02-start');
    if(await tap('[aria-label="Quan sát chuôi dao"]')){
      await photo('03-knife');
      await pinch(242,165);await photo('04-pinch');
      await page.setViewportSize(portrait);await photo('05-rotate');
      await page.setViewportSize(wide);await sleep(900);await photo('06-resume');
      await tap('#btn-close-inspector');
    }
    const tray='[aria-label="Mở khay lệnh và túi đồ"]';
    await tap(tray);await photo('07-tray');
    if(await tap('#btn-map')){
      await photo('08-map');await pinch(420,175);await photo('09-zoom');
      await tap('#btn-close-map');
    }
    if(!await page.locator('#btn-notebook').isVisible())await tap(tray);
    if(await tap('#btn-notebook')){
      await photo('10-notebook');await tap('#btn-close-notebook');
    }
    await tap('#btn-pause-menu');await photo('11-pause');
    await tap('#btn-enter');
    if(await page.locator('#btn-map').isVisible())await tap(tray);
    for(const [name,dx,dy] of [['forward',0,-80],['left',-46,0],['back',0,75]]){
      await touch('touchStart',finger(80,280));
      await touch('touchMove',finger(80+dx,280+dy));
      await sleep(1250);await photo('12-'+name);await touch('touchEnd');await sleep(220);
    }
    await photo('13-release');
    await page.setViewportSize({width:667,height:375});await sleep(700);await tap(tray);await photo('14-small');
    if(await tap('#btn-map')){await photo('15-small-map');await tap('#btn-close-map');}
    log('complete');
  } finally { clearTimeout(timer);await browser.close(); }
}
main().catch(e=>{log('runner',e.message);process.exitCode=1;});
