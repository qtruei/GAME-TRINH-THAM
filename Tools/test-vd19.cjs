// Regression scenes. Supply a disposable starting pose, never read or write player saves.
const fs = require('node:fs');
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const {createMysteryDeductionController} = require('../wwwroot/js/gameplay/mysteryDeductionSystem.js');
const {KHUNG_MAP_SKELETON} = require('../wwwroot/js/config/khungMapSkeletonData.js');
const out = 'BaoCao/VD19/after/';
fs.mkdirSync(out,{recursive:true});
const rot = 65*Math.PI/180;
function local(x,z,ox,oz,angle,pitch) {
  return {x:ox+x*Math.cos(rot)+z*Math.sin(rot),z:oz-x*Math.sin(rot)+z*Math.cos(rot),
    yaw:rot+angle,pitch,crouch:false};
}
const boat = KHUNG_MAP_SKELETON.boats[2];
const points = {
 npc: local(0,1.55,-37.6,-23.9,0,-0.13),
 up: local(0,1.55,-37.6,-23.9,0,1.4),
 hall: local(0,4.65,-44.84,-26.39,4*Math.PI/180,-0.06),
 pot: local(5.2,4.15,-36.5,-22.5,0,-0.31),
 sky: local(0,4.65,-44.84,-26.39,0,1.36),
 boat: {x:boat.x,z:boat.z+1.6,yaw:0,pitch:-0.33,crouch:false},
 rice: {x:-52.8,z:-14.1,yaw:-2.34,pitch:-0.9,crouch:false}
};
(async()=>{
 const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
 try {
 const page=await browser.newPage({viewport:{width:1366,height:768}});
 let pose;
 await page.route('**/api/world/save*',route=>route.fulfill({json:{runId:'fixture',revision:0,
   snapshot:{version:1,game:{...createMysteryDeductionController().exportRun(),lanternMode:2},pose,notes:[],talks:[],fieldNotes:[],drafts:[],alarm:false}}}));
 const wait=t=>page.waitForTimeout(t), key=k=>page.keyboard.press(k);
 const log=(...args)=>fs.appendFileSync(out+'scenes.log',args.join(' ')+'\n');
 page.on('pageerror',e=>log('ERROR',e.message));
 async function shot(id){
   await wait(150);
   log(id,await page.locator('#hud').innerText().then(t=>t.replace(/\s+/g,' ')),
     await page.locator('#npc-whisper-strip.is-visible').allTextContents());
   await page.screenshot({path:out+id+'.jpg',quality:90});
 }
 for(const id of process.argv.slice(2)){
   pose=points[id];
   log('fixture',id,JSON.stringify(pose));
   await page.goto('http://127.0.0.1:5387/',{waitUntil:'domcontentloaded'});
   await page.locator('#btn-enter').click({timeout:100000});
   await wait(900); await shot(id);
   if(id==='hall'){
     await key('r');await shot('blocked-bait');
     assert.equal(await page.locator('#belt-bait-count').innerText(),'2');
     await key('e');await wait(700);await shot('open');
     await page.keyboard.down('Shift');await page.keyboard.down('w');
     for(let j=0;j<6;j++){await wait(85);await shot('sprint'+j)}
     await page.keyboard.up('w');await page.keyboard.up('Shift');await shot('stop');
   }else if(id==='boat'){
     await key('e');await wait(500);await shot('rowing');
     await page.keyboard.down('w');await key('Space');await wait(1500);await page.keyboard.up('w');await shot('jump');
   }else if(id==='rice'){
     await key('r');await shot('bait');
     assert.equal(await page.locator('#belt-bait-count').innerText(),'1');
     await key('p');await wait(4500);await key('p');await shot('after-pause');
     assert.match(await page.locator('#stealth-alert-pill').innerText(),/Mồi dụ chó · 2[34]s/);
   }
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
