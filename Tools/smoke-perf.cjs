// Run against a fresh local static bundle. No writes to the game server.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const url = new URL(process.argv[2]);
assert.equal(url.hostname,'127.0.0.1');

async function smoke(browser,mobile) {
  const page = await browser.newPage({
    viewport: mobile ? {width:844,height:390} : {width:1280,height:720},
    isMobile:mobile,hasTouch:mobile,deviceScaleFactor:mobile?2:1
  });
  const errors = [];
  page.setDefaultTimeout(120000);
  page.on('pageerror', e=>errors.push(e.message));
  page.on('console', m=>{
    if (/Shader Error|THREE.WebGLProgram|WebGL: INVALID/.test(m.text())) errors.push(m.text());
  });
  page.on('response', r=>{ if (r.status()>=400) errors.push([r.status(),r.url()]); });
  await page.route('**/*',async route=>{
    const req=route.request(),target=new URL(req.url());
    if (target.origin!==url.origin || !['GET','HEAD'].includes(req.method())) return route.abort();
    if (target.pathname!=='/js/main.js') return route.continue();
    const response=await route.fetch();
    const body=(await response.text()).replace('window.__VILLAGE_QA__ = {',`window.__VILLAGE_QA__ = {
      testFilm(id) {
        introDirector.abortToIdle();
        endingDirector.stop(false);
        endingDirector.play(id,mysteryCtrl.exportRun(),ecoSystem.npcSystem,()=>{});
      },
      filmActive:()=>endingDirector.active,
      stopFilm:()=>endingDirector.stop(false),`);
    return route.fulfill({response,body});
  });
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__VILLAGE_QA__?.isReady());
  const counts=await page.evaluate(()=>window.__VILLAGE_QA__.getCounts());
  assert(counts.standaloneMode && counts.npcs && counts.clues);
  await page.evaluate(()=>window.__VILLAGE_QA__.playIntro());
  await page.waitForTimeout(1000);
  await page.evaluate(()=>window.__VILLAGE_QA__.skipIntro());
  for(const pose of [[-36.5,-22.5,-44,2,-26],[-52.6,-13.8,-54,1,-15],[23,-8,24,2,-15]]) {
    await page.evaluate(p=>{
      const qa=window.__VILLAGE_QA__;
      qa.setEyeView(...p);
      qa.pauseLoop(false);
    },pose);
    await page.waitForTimeout(600);
    assert(await page.evaluate(()=>window.__VILLAGE_QA__.getPerfStats().drawCalls>0));
  }
  if(mobile) {
    const [moved,reset]=await page.evaluate(async()=>{
      const zone=document.querySelector('.mobile-joy-zone'),knob=document.querySelector('.mobile-joy-knob');
      const send=(type,y)=>zone.dispatchEvent(new TouchEvent(type,{cancelable:true,
        changedTouches:[new Touch({identifier:33,target:zone,clientX:110,clientY:y})]}));
      send('touchstart',280);
      for(let i=1;i<=12;i++)send('touchmove',280-i*4);
      await new Promise(requestAnimationFrame);
      const moving=knob.style.transform;
      send('touchmove',211);
      send('touchend',211);
      await new Promise(requestAnimationFrame);
      return [moving,knob.style.transform];
    });
    assert.notEqual(moved,reset);
    assert.equal(reset,'translate3d(0px, 0px, 0px)');
  }
  for(const id of ['public-trial','ending-4-muon-dao','ending-7-escape']) {
    await page.evaluate(id=>window.__VILLAGE_QA__.testFilm(id),id);
    await page.waitForTimeout(900);
    assert(await page.evaluate(()=>window.__VILLAGE_QA__.filmActive()),id);
  }
  await page.evaluate(async()=>{
    const qa=window.__VILLAGE_QA__;
    qa.stopFilm();
    if (!qa.disposeSession().disposed) throw Error('dispose failed');
    await qa.reenterSession();
  });
  await page.waitForFunction(()=>window.__VILLAGE_QA__.isReady());
  const after=await page.evaluate(()=>window.__VILLAGE_QA__.getCounts());
  assert.equal(after.clues,counts.clues);
  assert.deepEqual(errors,[]);
  console.log(mobile?'touch':'pc',counts,after);
  await page.close();
}
(async()=>{
  const browser=await chromium.launch({channel:'chrome',args:['--mute-audio']});
  try { for(const mobile of [false,true]) await smoke(browser,mobile); }
  finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
