// Chrome with a disposable context. Only send player inputs and observe the UI.
const fs = require('node:fs');
const {chromium} = require('playwright');
const out='BaoCao/HUD32/after/focus/';
fs.mkdirSync(out,{recursive:true});
const start=Date.now();
const elapsed=()=>Date.now()-start;
function log(...parts){fs.appendFileSync(out+'session.log',[elapsed(),...parts].join(' ')+'\n')}
(async()=>{
  const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
  try {
    const context=await browser.newContext({viewport:{width:1280,height:720}});
    const p=await context.newPage();
    p.setDefaultTimeout(6500);
    const wait=t=>p.waitForTimeout(t);
    const press=async k=>{log('press',k);await p.keyboard.press(k);await wait(170)};
    const txt=async s=>(await p.locator(s).allInnerTexts()).join(' ').replace(/\s+/g,' ').trim();
    const prompt=()=>txt('#interact-prompt:visible');
    let seq=0;
    async function shot(label){
      const name=String(seq++).padStart(2,'0')+'-'+label;
      log(name,await txt('#hud:visible,#inspector-panel:visible,#npc-whisper-strip.is-visible,#intro-alarm-banner.is-visible,.intro-subtitle.is-visible,dialog[open]'));
      await p.screenshot({path:out+name+'.jpg',quality:93});
    }
    await p.goto('http://127.0.0.1:5387/',{waitUntil:'domcontentloaded'});
    await p.locator('#btn-enter').click({timeout:60000});
    await p.locator('#btn-skip-intro').click({timeout:12000});
    await p.locator('#interact-prompt').filter({hasText:'chuôi dao'}).waitFor({timeout:16000});

    let active=true;
    const sample=(async()=>{while(active){
       log('sample', (await prompt())||'-');await wait(85);
    }})().catch(()=>{});
    try{
      await press('b');
      await shot('focus');
      log('center',JSON.stringify(await p.locator('#reticle').boundingBox()));
      await wait(3300);
      await shot('held');
      log('center',JSON.stringify(await p.locator('#reticle').boundingBox()));
      await press('e');await wait(500);await shot('inspect');
    }finally{active=false;await sample}
  }finally{await browser.close()}
})().catch(e=>{log(e.stack);process.exitCode=1});
