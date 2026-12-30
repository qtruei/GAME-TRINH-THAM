// Run from the project root. Optional arguments: mobile, mobile screen, drop, route, route quick river.
const assert = require('node:assert/strict');
const {chromium}=require('playwright'),fs=require('fs'),out='BaoCao/UX-VD-run-'+Date.now()+'/';
fs.mkdirSync(out,{recursive:true});
const mobile=process.argv.includes('mobile'),log=(...a)=>fs.appendFileSync(out+(mobile?'mobile':'desktop')+'.log',a.join(' ')+'\n');
(async()=>{
const b=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
try{
const session=await b.newContext({viewport:mobile?{width:390,height:844}:{width:1366,height:768},isMobile:mobile,hasTouch:mobile});
const p=await session.newPage();p.setDefaultTimeout(6000);
const wait=t=>p.waitForTimeout(t),key=k=>p.keyboard.press(k),loc=s=>p.locator(s),txt=async s=>(await loc(s).allTextContents()).join(' ').trim().replace(/\s+/g,' '),
shot=async n=>{await wait(450);await p.screenshot({path:out+n+'.jpg',quality:76})},
state=async n=>log(n,await txt('#survival-watch-pill,#belt-wine-count,#belt-bait-count,#meter-sobriety,#meter-suspicion,#zone-name,#compass-heading,#clue-counter'),await txt('#pill-lantern,#pill-quality'),await loc('#map-modal:visible,#notebook-modal:visible,#start-overlay:visible,#inspector-panel:visible,dialog[open]').evaluateAll(es=>es.map(e=>e.id)),await txt('#npc-whisper-strip.is-visible,#interact-prompt:visible'));
p.on('pageerror',e=>log('error',e.message));p.on('requestfailed',r=>log('failed',r.url().slice(0,95),r.failure().errorText));p.on('response',r=>{if(r.status()>=400)log('http',r.status(),r.url().slice(0,95))});
async function load(re=false){
let t=Date.now(),last='',dropped=false;
if(process.argv.includes('drop') && !process.argv.includes('natural')) await p.route('**/npc_ba_kien_rigged.glb*', route => route.abort('internetdisconnected'));
if(re)await p.reload({waitUntil:'domcontentloaded'});else await p.goto('http://127.0.0.1:5387',{waitUntil:'domcontentloaded'});
for(let i=0;i<500;i++){const x=await txt('#loading-percent');if(await loc('.world-load-failure').isVisible()){
  log('blocked',x,await txt('.world-load-failure'));await shot('blocked');
  if(!process.argv.includes('drop')||!dropped)throw Error('unexpected load failure');
  await p.unroute('**/npc_ba_kien_rigged.glb*');
  await loc('.world-load-failure button').click();await p.waitForLoadState('domcontentloaded');t=Date.now();continue
}
if(process.argv.includes('drop')&&!dropped&&i===7){dropped=true;await session.setOffline(true);log('network-off',x);await wait(2800);await session.setOffline(false);log('network-on',await txt('#loading-percent'))}
if(process.argv.includes('drop')&&Date.now()-t>40000){await shot('stalled');return}
if(mobile&&i===24){await shot("portrait-first");await p.setViewportSize({width:844,height:390})}if(x!==last)log(Date.now()-t,x);last=x;if(await loc('#btn-enter').isVisible() && await loc('#btn-enter').isEnabled() && await loc('#btn-enter').evaluate(e=>{let r=e.getBoundingClientRect();return e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}))break;await wait(200)}
log('enabled',Date.now()-t,await txt('#btn-enter'),last);await shot(re?'reload':mobile?'portrait':'ready');
if(mobile){await p.setViewportSize({width:844,height:390});await shot('landscape')}
log('before input',Date.now()-t,await txt('#loading-percent'));await loc('#btn-enter')[mobile?'tap':'click']({timeout:60000});log('clicked',Date.now()-t);await wait(950);
if(await loc('#btn-skip-intro').isVisible())await loc('#btn-skip-intro')[mobile?'tap':'click']();
await wait(1500);await state('enter')
}
if(process.argv.includes('drop')){
  await load();
  await loc('#interact-prompt').waitFor({timeout:15000});
  await shot('drop');
  if(!process.argv.includes('natural'))assert.ok(fs.existsSync(out+'blocked.jpg'));
  return
}
await load();
if(process.argv.includes('screen')){
for(let i=0;i<3;i++){
await wait(3200);log('viewport',await p.evaluate(()=>[innerWidth,innerHeight,document.querySelector('canvas#village-canvas').getBoundingClientRect().width,document.querySelector('meta[name=viewport]').content]));await shot('screen'+i);
assert.equal((await loc('#village-canvas').boundingBox()).width,844);
if(i===1){await p.setViewportSize({width:390,height:844});await wait(900);await p.setViewportSize({width:844,height:390})}
}return}
if(process.argv.includes('route')){
if(!process.argv.includes('quick')){
await loc('#interact-prompt').filter({hasText:'chuôi dao'}).waitFor({timeout:20000});
await state('initial');
const ctx=session;
await ctx.setOffline(true);await key('e');await loc('#save-warning').waitFor();await state('offline');await shot('offline');
for(const k of ['Tab','m','p'])await key(k);await state('stack');
for(const [width,height] of [[390,844],[844,390],[1920,1080],[1366,768]]){await p.setViewportSize({width,height});await wait(650);await shot('knife'+width);
const warning=await loc('#save-warning').boundingBox(),zone=await loc('.zone-card').boundingBox();
assert.ok(warning && zone && warning.y+warning.height<=zone.y,'save notice covers zone at '+width)}
await key('Escape');await ctx.setOffline(false);await wait(1100);await key('e');await wait(500);await state('again');await key('q');await wait(700);
await key('p');await wait(1000);await state('pause2');
await loc('#save-warning').waitFor({state:'hidden'});log('save warning cleared');
await key('p');
if(process.argv.includes('notice'))return;await wait(600);
}if(!process.argv.includes('quick')){let another=await session.newPage();await another.bringToFront();log('hidden?',await p.evaluate(()=>document.visibilityState));await wait(8200);await p.bringToFront();await another.close();await state('tabback');}
if(await loc('#start-overlay').isVisible())await key('p');
await key('1');await p.getByText('Vẫn uống',{exact:true}).click();
for(let j=0;j<6;j++){await wait(700);await shot('wake'+j);await state('wake'+j)}
await loc('#interact-prompt').filter({hasText:'Ổ Rơm'}).waitFor({timeout:35000}).catch(()=>{});await wait(1800);if(process.argv.includes('river')){
await state('camp');await key('x');await wait(850);await state('X');await shot('feign');await wait(3200);
for(let i=0;i<8;i++){await key('1');await wait(200)}await state('emptyWine');await shot('emptyWine');
assert.equal(await txt('#belt-wine-count'),'0');
assert.match(await txt('dialog[open]'), /Rượu lò miễn phí/);
const cancel=p.getByText('Cất bầu rượu',{exact:true});if(await cancel.isVisible())await cancel.click();
for(const [i,k] of [...'dddsaaasswww'].entries()){
await p.keyboard.down(k);await p.keyboard.down('Shift');await wait(500);await key('Space');await wait(2800);await p.keyboard.up(k);await p.keyboard.up('Shift');await wait(300);
await state('bank'+i);await shot('bank'+i);
if((await txt('#interact-prompt:visible')).includes('đò'))await key('e');
if((await txt('#hud')).toLowerCase().includes('đang bơi')){await key('x');await shot('swim'+i)}
}return}
await state('kiln');await shot('kiln');await key('e');await wait(600);await shot('kilnpanel');
let wall=p.getByText('Xem tường ký họa',{exact:true});if(await wall.isVisible()){
await wall.click();await wait(600);await state('wall');await shot('wall');if(!process.argv.includes('quick'))await wait(9500);await state('wallend');await key('Escape')}else await key('q');
await wait(900);
for(const [i,k,d] of [[0,'w',2300],[1,'d',2400],[2,'w',4000],[3,'w',4200],[4,'a',3200],[5,'s',4800],[6,'s',5500],[7,'s',4800]]){
await p.keyboard.down(k);if(i%2)await p.keyboard.down('Shift');if(i===1||i===4)await key('Space');await wait(d);await p.keyboard.up(k);await p.keyboard.up('Shift');await state('path'+i);await shot('path'+i);if((await txt('#interact-prompt:visible')).includes('đò'))await key('e');if(i===4)await key('x')}
return
}
if(mobile){await wait(4500);await shot('touch2');await state('touch2');
await loc('[aria-label="Quan sát chuôi dao"]').tap();await wait(900);await shot('touchDao');await state('dao');
await p.setViewportSize({width:390,height:844});await shot('rotate');await p.setViewportSize({width:844,height:390});await wait(1600);await shot('back');
if(await loc('#btn-close-inspector').isVisible())await loc('#btn-close-inspector').tap();await wait(900);await loc('[aria-label="Mở khay lệnh và túi đồ"]').tap();await shot('bag');log('buttons',await loc('button:visible').evaluateAll(es=>es.map(e=>[e.id,e.title,e.innerText,e.getAttribute('aria-label')].join('/'))));return}
async function measure(n){const sample=await p.evaluate(async()=>{let a=[],t=performance.now(),prev=t;while(prev-t<3500){let now=await new Promise(r=>requestAnimationFrame(r));if(now>prev)a.push(now-prev);prev=now}return [a.length,Math.round(prev-t),Math.round(Math.max(...a))]});log('frames ms worst-ms',n,sample);await state(n)}
await shot('light0');await measure('A');
for(let i=1;i<=3;i++){await key('f');await shot('light'+i);await state('F'+i)}
await key('g');await wait(1200);await shot('quality');await measure('B');
for(const k of ['Tab','m','p']){await key(k);await wait(400);await state(k);await shot('panel'+k);await wait(5200);await state(k+'wait');await key('Escape');await wait(300);await state('esc');if(await loc('#start-overlay').isVisible())await key('p')}
for(const k of ['n','v','g','b','b','Tab','m','p','Escape','m','q']){await key(k);await wait(200);await state(k);log(await txt('#pill-voice,#pill-audio'))}
for(let i=0;i<8;i++){await key('r');await wait(380)}await state('8R');
await p.keyboard.down('e');await wait(1200);await p.keyboard.up('e');await shot('heldE');await state('heldE');await key('q');
await p.keyboard.down('Shift');await p.keyboard.down('w');await wait(400);await key('Space');await key('x');await wait(1100);await p.keyboard.up('w');await p.keyboard.up('Shift');await state('jumpX');await shot('run');
await key('p');await wait(900);await state('save');await load(true);await state('reloaded');await shot('restored');
for(let i=0;i<5;i++){await key('1');await wait(450);const yes=p.getByText('Vẫn uống',{exact:true});if(await yes.isVisible())await yes.click();await wait(850);await state('wine'+i);if(i<2)await wait(8000)}
await shot('wine');
}finally{await b.close()}
})().catch(e=>{log(e.stack);process.exitCode=1})
