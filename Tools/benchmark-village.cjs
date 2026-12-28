// Run against the local MVC build. Install Playwright and Chrome first.
// node Tools/benchmark-village.cjs before OUTPUT_DIRECTORY
const {chromium} = require('playwright');
const fs = require('node:fs'), path = require('node:path');
const [label, dir] = process.argv.slice(2);
const out = suffix => path.join(dir, label + suffix);
const views = [[-52.6,-13.8,-54,1,-15],[-36,-20,-36,2,-30],[23,-8,24,2,-15],[21,12,21,2,7],[48,30,48,2,36]];
(async () => {
  const browser = await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
  try {
    const page = await browser.newPage({viewport:{width:1366,height:768},deviceScaleFactor:1});
    page.setDefaultTimeout(180000);
    page.on('pageerror',e=>console.error(e.message));
    await page.addInitScript(()=>{
      let seed = 7241;
      Math.random = () => ((seed = (Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    });
    await page.route('**/js/main.js*',async route=>{
      const response = await route.fetch();
      const body = (await response.text()).replace('let qaPaused = false;', 'let qaPaused = true;')
        .replace('let dynamicResScale = 1.0;', 'let dynamicResScale = 1.0; PERF_LOD_CONFIG.dynamicResScaler = false;')
        .replace('window.__VILLAGE_QA__ = {','window.__VILLAGE_QA__ = { frames:()=>renderer.info.render.frame,');
      await route.fulfill({response,body});
    });
    await page.goto('http://127.0.0.1:5387/', {waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.__VILLAGE_QA__?.isReady());
    const result = {readyMs:await page.evaluate(()=>performance.now())};
    console.log('ready', result.readyMs);
    await page.waitForFunction(()=>window.__VILLAGE_QA__.isStreamComplete());
    Object.assign(result, await page.evaluate(()=>{
      const qa=window.__VILLAGE_QA__,gl=document.querySelector('canvas').getContext('webgl2');
      return {streamMs:performance.now(),gpu:gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),
        counts:qa.getCounts(), quality:qa.getFrameStats()};
    }));
    console.log(result.quality);
    for (const [i,pose] of views.entries()) {
      const image = await page.evaluate(pose=>{
        window.__VILLAGE_QA__.setEyeView(...pose);
        return document.getElementById('village-canvas').toDataURL();
      },pose);
      fs.writeFileSync(out(i+'.png'),Buffer.from(image.split(',')[1],'base64'));
    }
    result.live = await page.evaluate(async pose=>{
      const qa=window.__VILLAGE_QA__;
      qa.setEyeView(...pose);
      qa.pauseLoop(false);
      const times=[];
      for(let i=0;i<331;i++){
        await new Promise(requestAnimationFrame);
        times.push(performance.now());
      }
      const ms=times.slice(31).map((v,i)=>v-times[i+30]).sort((a,b)=>a-b);
      return {fps:300000/ms.reduce((a,b)=>a+b),p50:ms[149],p95:ms[284],ms,quality:qa.getFrameStats()};
    },views[1]);
    console.log('live',result.live.fps);
    fs.writeFileSync(out('.json'),JSON.stringify(result,null,2));
    await page.keyboard.press('m');
    await page.locator('#map-modal').waitFor({timeout:10000});
    await page.waitForTimeout(1200);
    result.map = await page.evaluate(async()=>{
      const qa=window.__VILLAGE_QA__, start=qa.frames(),t=performance.now();
      await new Promise(r=>setTimeout(r,4000));
      return {passes:qa.frames()-start,ms:performance.now()-t};
    });
    await page.keyboard.press('Escape');
    await page.locator('#map-modal').waitFor({state:'hidden',timeout:10000});
    await page.waitForFunction(()=>window.__VILLAGE_QA__.getFrameStats().samples>1,null,{timeout:15000});
    fs.writeFileSync(out('.json'),JSON.stringify(result,null,2));
    console.log('map',result.map);
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});

