const { chromium } = require('playwright');
const fs = require('fs');
const dir='BaoCao/VD19/wall/';
fs.mkdirSync(dir,{recursive:true});
const log=(...a)=>fs.appendFileSync(dir+'run.log',a.join(' ')+'\n');
(async()=>{
 const b=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
 try {
 const ctx=await b.newContext({viewport:{width:1366,height:768}});
 const page=await ctx.newPage();
 page.setDefaultTimeout(6500);
 const el=s=>page.locator(s), key=k=>page.keyboard.press(k), wait=n=>page.waitForTimeout(n);
 page.on('pageerror',e=>log('JS',e.message));
 page.on('requestfailed',r=>log(r.url().slice(0,95),r.failure().errorText));
 const snap=async name=>{
   await wait(450);
   await page.screenshot({path:dir+name+'.jpg',quality:84});
   log(name,(await el('body').innerText()).replace(/\s+/g,' ').slice(0,1300));
 };
 async function enter(reload){
   if(reload)await page.reload({waitUntil:'domcontentloaded'});
   else await page.goto('http://127.0.0.1:5387',{waitUntil:'domcontentloaded'});
   await el('#btn-enter').click({timeout:100000});
   if(!reload)await el('#btn-skip-intro').click({timeout:15000});
   await wait(2300);
 }
 await enter(false);
 await key('e');await snap('dao');
 await key('q');await wait(1200);await key('1');
 await page.getByText('Vẫn uống',{exact:true}).click();
 await el('#interact-prompt').filter({hasText:'Ổ Rơm'}).waitFor({timeout:38000});
 await wait(650);await key('e');await snap('rơm'.normalize('NFC'));
 const wall=page.getByText('Xem tường ký họa',{exact:true});
 await ctx.setOffline(true);
 await wall.click();await wait(1200);await snap('wall-offline');
 const selectors=el('select:visible');
 for(let i=0;i<Math.min(3,await selectors.count());i++){
   const s=selectors.nth(i), options=await s.locator('option').allTextContents();
   log('selector',i,options);
   if(options.length>1)await s.selectOption({index:1},{timeout:1000}).catch(()=>log('blocked',i));
 }
 await snap('repeat');
 for(const k of ['m','Tab','p','1','r','f'])await key(k);
 await snap('keys');
 await ctx.setOffline(false);await key('Escape');await wait(900);
 await key('p');await wait(1500);await snap('online');
 await enter(true);await snap('reload');
 await key('Tab');await snap('book');
 }finally{await b.close()}
})().catch(e=>{log(e.message);process.exitCode=1});
