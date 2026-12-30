const {chromium}=require("playwright"),fs=require("fs"),o="BaoCao/VD19/boat/";
fs.mkdirSync(o,{recursive:true});
(async()=>{
const b=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
try{
const p=await b.newPage({viewport:{width:1280,height:720}});
const wait=t=>p.waitForTimeout(t), key=k=>p.keyboard.press(k),log=s=>fs.appendFileSync(o+'steps.log',s+'\n');
const snap=async n=>{
 await wait(180);
 log(n+' '+(await p.locator('#zone-name,#compass-heading,#survival-watch-pill,#stealth-alert-pill,#interact-prompt:visible,#npc-whisper-strip.is-visible,#meter-stamina').allTextContents()).join(' ').replace(/\s+/g,' '));
 await p.screenshot({path:o+n+'.jpg',quality:77});
}
await p.goto('http://127.0.0.1:5387',{waitUntil:'domcontentloaded'});
await p.locator('#btn-enter').click({timeout:60000});await p.locator('#btn-skip-intro').click();
await p.locator('#interact-prompt').waitFor({timeout:12000}).catch(()=>{});
await key('1');await p.getByText('Vẫn uống',{exact:true}).click();
await p.locator('#interact-prompt').filter({hasText:'Ổ Rơm'}).waitFor({timeout:35000}).catch(()=>{});
await wait(1500);await snap('kiln');
let n=0,index=0,t=Date.now();
const file=o+'keys.txt';
while(Date.now()-t<125000){
const actions=fs.readFileSync(file,'utf8').trim().split(/\s+/);
if(index>=actions.length){await wait(250);continue}
const cmd=actions[index++]; if(cmd==='stop')break;
const [keys,ms]=cmd.split(':');
if(ms){
for(const k of keys.split('+'))await p.keyboard.down(k);
await wait(Number(ms));
for(const k of keys.split('+'))await p.keyboard.up(k)
}else if(keys!=='snap')await key(keys);
await snap(++n+'-'+cmd.replace(':','_'));
}
}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
