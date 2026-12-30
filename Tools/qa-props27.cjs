// Chrome with a disposable context. Only send player inputs and observe the UI.
const fs = require('node:fs');
const {chromium} = require('playwright');
const out=process.env.VD27_RETEST ? 'BaoCao/VD27/final/props/' : 'BaoCao/VD27/props/';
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
    p.on('pageerror',e=>log('pageerror',e.message));
    p.on('requestfailed',r=>log('network',r.url().slice(0,135),r.failure()?.errorText));
    p.on('response',r=>{if(r.status()>=400)log('http',r.status(),r.url().slice(0,135))});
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
    async function move(keys,t,action){
      log('move',keys,t);
      for(const k of keys)await p.keyboard.down(k);
      if(action){await wait(270);await press(action)}
      await wait(t);
      for(const k of keys.reverse())await p.keyboard.up(k);
      await wait(140);
    }
    async function door(){
      if(/Mở cửa/i.test(await prompt())){await shot('closed');await press('e');await wait(600);await shot('opened');return true}
      return false;
    }
    await p.goto('http://127.0.0.1:5387/',{waitUntil:'domcontentloaded'});
    await p.locator('#btn-enter').click({timeout:60000});
    await p.locator('#btn-skip-intro').click({timeout:12000});
    await p.locator('#interact-prompt').filter({hasText:'chuôi dao'}).waitFor({timeout:16000});
    await shot('start');
    await press('e');await wait(450);await shot('knife');await press('q');await wait(600);await shot('alarm');
    // Lift view from the body, scan the room and look for an actionable doorway.
    await p.mouse.move(55,25,{steps:5});await wait(350);await shot('look');
    let x=55,y=25;
    const commands=out+'controls.txt';
    fs.writeFileSync(commands,process.env.VD27_RETEST ? 'look,205,-210 w,2100 g look,520,-180 g look,0,130 w,1250 w,260 look,115,140 w,300 look,140,110 e q c w,600 c' : '');
    while(elapsed()<85000){
      const line=fs.readFileSync(commands,'utf8').trim();
      if(!line && process.env.VD27_RETEST)break;
      if(!line){await wait(180);continue}
      fs.writeFileSync(commands,'');
      if(line==='done')break;
      for(const step of line.split(' ')){
        if(elapsed()>=85000)break;
        const [key,a,b]=step.split(',');
        log(step);
        if(key==='look')await p.mouse.move(x+=Number(a),y+=Number(b),{steps:4});
        else if(a)await move(key.split(''),Number(a));
        else if(key==='open')await door();
        else if(key!=='still')await press(key);
        await wait(340);
        await shot(step.replace(/,/g,'_'));
      }
    }
    fs.unlinkSync(commands);
  }finally{await browser.close()}
})().catch(e=>{log(e.stack);process.exitCode=1});
