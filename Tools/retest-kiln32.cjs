const {chromium}=require('playwright');
const fs=require('node:fs');
const dir='BaoCao/HUD32/after/kiln/';
fs.mkdirSync(dir,{recursive:true});
(async()=>{
  const start=Date.now(), elapsed=()=>Date.now()-start;
  const b=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
  const timer=setTimeout(()=>b.close(),115000);
  try {
    const p=await b.newPage({viewport:{width:1280,height:720}});
    const wait=t=>p.waitForTimeout(t);
    fs.writeFileSync(dir+'steps.log',new Date().toISOString()+' Chrome 1280x720\n');
    let i=0;
    const prompt=p.locator('#interact-prompt:visible');
    async function sample(tag){
      const label=(await prompt.allInnerTexts()).join(' ').replace(/\s+/g,' ').trim();
      const box=label ? await prompt.boundingBox({timeout:150}).catch(()=>null) : null;
      fs.appendFileSync(dir+'steps.log',[elapsed()+'ms',tag,box ? Math.round(box.width)+'x'+Math.round(box.height):'-',label||'(ẩn)'].join(' ')+'\n');
    }
    async function snap(name){
      const file=String(i++).padStart(2,'0')+'-'+name+'.jpg';
      await sample(file);
      await p.screenshot({path:dir+file,quality:92});
    }
    async function observe(name){
      await snap(name);
      const t=elapsed();
      for(let n=1;n<=8;n++){
        await wait(Math.max(0,t+500*n-elapsed()));
        await sample('still-'+name);
      }
      await snap(name+'-4s');
    }
    await p.goto('http://127.0.0.1:5387',{waitUntil:'domcontentloaded'});
    await p.locator('#btn-enter').click({timeout:60000});
    await p.locator('#btn-skip-intro').click();
    await prompt.waitFor({timeout:12000}).catch(()=>{});
    await p.keyboard.press('1');
    await p.getByText('Vẫn uống',{exact:true}).click();
    await p.locator('#zone-name').filter({hasText:'Lò Gạch'}).waitFor({timeout:35000});
    await wait(650);await p.keyboard.press('b');
    await wait(150);
    await observe('kiln');
    for(const [key,ms,name] of [['w',1600,'wall'],['w',1100,'closer'],['s',850,'back'],['d',900,'right'],['d',600,'further'],['a',1350,'return'],['s',1600,'exit']]){
      await p.keyboard.down(key);
      const t=elapsed();
      while(elapsed()-t<ms){
        await sample('hold-'+key);
        await wait(Math.max(0,Math.min(130,t+ms-elapsed())));
      }
      await p.keyboard.up(key);
      await wait(440);
      if(name==='wall'||name==='back')await observe(name);
      else await snap(name);
    }
  }finally{clearTimeout(timer);await b.close()}
})().catch(e=>{process.stderr.write(e.stack);process.exitCode=1});
