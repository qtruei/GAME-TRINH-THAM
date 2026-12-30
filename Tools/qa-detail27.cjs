// Chrome with a disposable context. Only send player inputs and observe the UI.
const fs = require('node:fs');
const {chromium} = require('playwright');
const out=process.env.VD27_RETEST ? 'BaoCao/VD27/final/detail/' : 'BaoCao/VD27/detail/';
fs.mkdirSync(out,{recursive:true});
const start=Date.now();
const elapsed=()=>Date.now()-start;
function log(...parts){fs.appendFileSync(out+'session.log',[elapsed(),...parts].join(' ')+'\n')}
(async()=>{
  const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
  try {
    const context=await browser.newContext({viewport:{width:1366,height:768}});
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
      await p.screenshot({path:out+name+'.jpg',quality:94});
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
      if(/Mở cửa|Đẩy cửa/i.test(await prompt())){await shot('closed');await press('e');await wait(600);await shot('opened');return true}
      return false;
    }
    await p.goto('http://127.0.0.1:5387/',{waitUntil:'domcontentloaded'});
    await p.locator('#btn-enter').click({timeout:60000});
    await p.locator('#btn-skip-intro').click({timeout:12000});
    await p.locator('#interact-prompt').filter({hasText:'chuôi dao'}).waitFor({timeout:16000});
    await shot('start');
    await press('e');await wait(450);await shot('knife');await press('q');await wait(600);await shot('alarm');
    // Lift view from the body, scan the room and look for an actionable doorway.
    await p.mouse.move(55,25,{steps:5});await wait(350);await shot('look');await press('g');await shot('detail-g');await press('g');await shot('detail-restored');
    let opened=await door();
    for(let i=0;!opened&&i<10&&elapsed()<38000;i++){
      const heading=await txt('#compass-heading');
      const degree=Number(heading.match(/(\d+)°/)?.[1]||0);
      if(i===0||i===4){await p.mouse.move(55-((degree+180)%360-180)*7,5,{steps:4})}
      await move([['w','a','s','d','w','w','a','s','d','d'][i]],820);
      await shot('door-search');opened=await door();
    }
    if(opened){await move(['w'],1600);await shot('outside')}
    if(process.env.VD27_RETEST)return;
    await press('f');await press('c');await wait(1350);await shot('crouch');
    await move(['a'],1600);await shot('cover');await press('c');await press('f');await press('f');
    await move(['Shift','w'],2250,'Space');await shot('sprint');
    await press('g');await shot('sprint-g');await press('g');await shot('sprint-restored');
    for(let i=0;i<16&&elapsed()<70000;i++){
      if(/Lò Gạch/i.test(await txt('#zone-name:visible')))break;
      if(await p.locator('#hud').isVisible()){
        await door();
        await move(['Shift',['w','a','a','s','d','w'][i%6]],1750,i%3===1?'Space':null);
      }else await wait(1600);
      await shot('patrol');
    }
    await shot('end');
    await press('Tab');await wait(500);await shot('notebook');
  }finally{await browser.close()}
})().catch(e=>{log(e.stack);process.exitCode=1});


