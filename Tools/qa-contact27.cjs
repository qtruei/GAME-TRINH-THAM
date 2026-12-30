const {chromium}=require('playwright'), fs=require('fs'), dir=process.env.VD27_RETEST ? 'BaoCao/VD27/final/contact/' : 'BaoCao/VD27/contact/';
fs.mkdirSync(dir,{recursive:true});
(async()=>{
 const start=Date.now(), elapsed=()=>Date.now()-start;
 const b=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
 const timer=setTimeout(()=>b.close(),90000);
 try {
  const p=await b.newPage({viewport:{width:1280,height:720}});
  const wait=t=>p.waitForTimeout(t);
  fs.writeFileSync(dir+'steps.log',new Date().toISOString()+'\n');
  let i=0;
  async function snap(name){
   await wait(220);
   const hud=await p.locator('#zone-name:visible,#compass-heading:visible,#survival-watch-pill:visible,#stealth-alert-pill:visible,#interact-prompt:visible,#npc-whisper-strip.is-visible,#meter-stamina:visible').allTextContents();
   const file=String(i++).padStart(2,'0')+'-'+name+'.jpg';
   await p.screenshot({path:dir+file,quality:88});
   fs.appendFileSync(dir+'steps.log',elapsed()+'ms '+file+' '+hud.join(' ').replace(/\s+/g,' ')+'\n');
  }
  await p.goto('http://127.0.0.1:5387',{waitUntil:'domcontentloaded'});
  await p.locator('#btn-enter').click({timeout:60000});
  await p.locator('#btn-skip-intro').click();
  await p.locator('#interact-prompt').waitFor({timeout:12000}).catch(()=>{});
  await p.keyboard.press('1');
  await p.getByText('Vẫn uống',{exact:true}).click();
  await p.locator('#interact-prompt').filter({hasText:'Ổ Rơm'}).waitFor({timeout:35000}).catch(()=>{});
  await wait(1300);
  await snap('kiln');
  const actions='w:1600 w:1100 s:850 d:900 d:600 a:1350 s:1600 s:1300 Shift+d+Space:3000 Shift+d+Space:3000 Shift+d+Space:3000 Shift+s+Space:3000 Shift+a+Space:3000 Shift+a+Space:3000 Shift+a+Space:3000 a:1200 a:900 w:1300 w:1000';
  for(const cmd of actions.split(' ')){
   const [keys,duration]=cmd.split(':');
   if(elapsed()+Number(duration)>87000)break;
   for(const k of keys.split('+'))await p.keyboard.down(k);
   await wait(Number(duration));
   for(const k of keys.split('+').reverse())await p.keyboard.up(k);
   await snap(cmd.replace(':','_'));
  }
 }finally{clearTimeout(timer);await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
