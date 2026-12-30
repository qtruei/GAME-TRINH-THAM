// Chrome with a disposable context. Only send player inputs and observe the UI.
const fs = require('node:fs');
const {chromium} = require('playwright');
const out='BaoCao/HUD32/dinh/';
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
    async function move(keys,t,action){
      log('move',keys,t);
      for(const k of keys)await p.keyboard.down(k);
      if(action){await wait(270);await press(action)}
      await wait(t);
      for(const k of keys.reverse())await p.keyboard.up(k);
      await wait(140);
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
      await shot('start');await wait(3300);await shot('still');
      await press('e');await wait(450);await shot('knife');await press('q');await wait(600);await shot('alarm');
      let x=0,y=0;
      async function look(dx,dy,label,delay=350) {
        log('look',dx,dy);
        await p.mouse.move(x+=dx,y+=dy,{steps:5});
        await wait(delay);await shot(label);
      }
      await look(55,25,'shirt');
      await wait(3000);await shot('shirt-still');
      await look(205,-210,'door');
      await wait(4500);await shot('door-still');
      await look(-400,0,'left');await look(400,0,'return');
      await look(440,0,'right');await look(-440,0,'return2');
      await move(['w'],2100);await shot('yard');
      await look(520,-180,'kennel');await look(0,130,'kennel-down');
      await move(['w'],1250);await shot('dogs');
      await move(['w'],260);await shot('dogs-still');
      await look(115,140,'dogs-side');await move(['w'],300);
      await look(140,110,'dogs-close');await wait(2600);await shot('dogs-stand');
      await move(['a'],1050);await shot('strafe');await move(['d'],1050);await shot('back');
    }finally{active=false;await sample}
  }finally{await browser.close()}
})().catch(e=>{log(e.stack);process.exitCode=1});
