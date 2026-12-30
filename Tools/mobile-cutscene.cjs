// Run against a local static build. The witness shortcut exists only in this test.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const url = new URL(process.argv[2] || 'http://127.0.0.1:8791/');
assert.equal(url.hostname, '127.0.0.1');

(async()=>{
  const browser = await chromium.launch({channel:'chrome',args:['--mute-audio']});
  try {
    const page = await browser.newPage({viewport:{width:844,height:390},isMobile:true,hasTouch:true,deviceScaleFactor:2});
    const errors=[];
    page.on('pageerror',e=>{errors.push(e.message);console.log(e.message)});
    await page.route('**/*',async route=>{
      const req=route.request(),target=new URL(req.url());
      if(target.origin!==url.origin || req.method()!=='GET') return route.abort();
      if(target.pathname!=='/js/main.js') return route.continue();
      const response=await route.fetch();
      const body=(await response.text()).replace('window.__VILLAGE_QA__ = {',
        'window.__VILLAGE_QA__ = { witness(id){openWitnessInspector({id},id,"","");},');
      return route.fulfill({response,body});
    });
    await page.goto(url.href,{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.__VILLAGE_QA__?.isReady(),null,{timeout:90000});
    const controls=page.locator('.mobile-touch-layer[aria-hidden="false"]:not(.is-hidden)');
    const visible=()=>controls.waitFor({state:'visible',timeout:6000});
    await page.evaluate(()=>window.__VILLAGE_QA__.playIntro());
    await page.locator('#btn-skip-intro').tap({timeout:10000});
    await page.waitForFunction(()=>!window.__VILLAGE_QA__.getIntroState().isInCutsceneCameraControl);
    await visible();
    console.log('Intro controls restored');
    for (const [id,label,skip] of [['npc-doi-tao','Ăn vạ Đội Tảo',true],['npc-tu-lang','Ép Tự Lãng khai',false]]) {
      await page.evaluate(id=>window.__VILLAGE_QA__.witness(id),id);
      await page.getByText(label,{exact:false}).first().tap({timeout:5000});
      await page.waitForFunction(()=>window.__VILLAGE_QA__.getIntroState().isExtortActive,null,{timeout:4000});
      assert.equal(await controls.count(),0);
      if(skip)await page.evaluate(()=>window.__VILLAGE_QA__.skipIntro());
      await page.waitForFunction(()=>!window.__VILLAGE_QA__.getIntroState().isExtortActive,null,{timeout:60000});
      if(await page.locator('#inspector-panel:not(.hidden)').count()){
        await page.locator('#btn-close-inspector').tap({timeout:5000});
      }
      await visible();
      console.log(id,skip?'skipped':'completed','controls restored');
      const zone=await page.locator('.mobile-joy-zone').boundingBox();
      const x=zone.x+zone.width/2,y=zone.y+zone.height*.7;
      const cdp=await page.context().newCDPSession(page);
      const touch=(type,points)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:points});
      const before=await page.evaluate(()=>window.__VILLAGE_QA__.getPlayerPose());
      await touch('touchStart',[{x,y}]);
      await touch('touchMove',[{x,y:y-60}]);
      try {
        await page.waitForFunction(p=>{
          const now=window.__VILLAGE_QA__.getPlayerPose();
          return Math.hypot(now.x-p.x,now.z-p.z)>.1;
        },before,{timeout:3000});
      }finally{await touch('touchEnd',[])}
      const yaw=await page.evaluate(()=>window.__VILLAGE_QA__.getPlayerPose().yaw);
      await touch('touchStart',[{x:560,y:165}]);
      await touch('touchMove',[{x:625,y:165}]);
      try{
        await page.waitForFunction(y=>Math.abs(window.__VILLAGE_QA__.getPlayerPose().yaw-y)>.01,yaw,{timeout:3000});
      }finally{await touch('touchEnd',[]);await cdp.detach()}
      console.log('Joystick and camera OK');
    }
    assert.deepEqual(errors,[]);
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
