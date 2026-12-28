// node Tools/measure-baseline.cjs http://127.0.0.1:5388 results.json 3
// Requires Playwright + Chrome. Only instrument the in-memory response.
const { chromium } = require('playwright');
const fs = require('node:fs');
const [url, out, count = '3', mode = 'paired'] = process.argv.slice(2);
assertMode();
function assertMode() {
  if (!['paired','touch-720'].includes(mode)) throw Error('Expected paired or touch-720');
}
if (new URL(url).hostname !== '127.0.0.1' || !out || !/^[1-9]\d?$/.test(count))
  throw Error('Expected loopback URL, output file and positive repetition count');
const pose = [-36.5, -22.5, -44, 2, -26];

async function sample(browser, mobile) {
  const page = await browser.newPage({
    viewport: mobile && mode==='paired' ? {width:844,height:390} : {width:1280,height:720},
    isMobile:mobile, hasTouch:mobile, deviceScaleFactor:mobile ? 2 : 1,
    serviceWorkers:'block'
  });
  page.setDefaultTimeout(120000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('response', r => { if (r.status() >= 400) errors.push([r.status(),new URL(r.url()).pathname]); });
  try {
    await page.route('**/*', async route => {
      const req = route.request();
      if (!['GET','HEAD'].includes(req.method())) return route.abort();
      if (new URL(req.url()).pathname !== '/js/main.js') return route.continue();
      const response = await route.fetch();
      const source = await response.text();
      const end = /}\s*finally\s*{\s*if \(shot\.active\)/g;
      if (source.match(end)?.length !== 1) return route.abort();
      // One mark per completed gameplay render, independent of composer pass count.
      const body = source.replace(end, 'window.__recordDraw?.(); $&');
      await route.fulfill({response,body});
    });
    await page.goto(url,{waitUntil:'domcontentloaded'});
    await page.waitForFunction(() => window.__VILLAGE_QA__?.isReady());
    const readyMs = await page.evaluate(() => performance.now());
    await page.waitForFunction(() => window.__VILLAGE_QA__.isStreamComplete());
    await page.evaluate(p => {
      const qa = window.__VILLAGE_QA__;
      qa.setEyeView(...p);
      qa.pauseLoop(false);
    }, pose);
    await page.waitForTimeout(4000);
    const stats = await page.evaluate(async () => {
      const qa = window.__VILLAGE_QA__;
      const gl = document.querySelector('#village-canvas').getContext('webgl2');
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const gpu = ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL);
      const stamps = [];
      const draws = [], triangles = [];
      window.__recordDraw = () => {
        stamps.push(performance.now());
        if (stamps.length % 30 === 1) {
          const stats = qa.getPerfStats();
          draws.push(stats.drawCalls);
          triangles.push(stats.triangles);
        }
      };
      await new Promise(resolve => setTimeout(resolve,5000));
      delete window.__recordDraw;
      if (stamps.length < 3) throw Error('No valid gameplay frame sample');
      const gaps = stamps.slice(1).map((t,i)=>t-stamps[i]).sort((a,b)=>a-b);
      const ms = stamps.at(-1)-stamps[0];
      const median = a => a.sort((a,b)=>a-b)[Math.floor(a.length/2)];
      const low = gaps.slice(-Math.ceil(gaps.length*.01));
      return {gpu,loadMs:performance.getEntriesByType('navigation')[0].loadEventEnd,
        frames:stamps.length,spanMs:ms,renderFps:gaps.length*1000/ms,
        p95Ms:gaps[Math.ceil(gaps.length*.95)-1],
        low1Fps:1000*low.length/low.reduce((a,b)=>a+b),
        sceneCalls:median(draws),sceneTriangles:median(triangles),
        heapBytes:performance.memory?.usedJSHeapSize,quality:qa.getFrameStats()};
    });
    return {profile:mobile?'touch-emulated':'pc',readyMs,...stats,errors};
  } finally { await page.close(); }
}

(async () => {
  const browser = await chromium.launch({channel:'chrome',args:['--mute-audio','--enable-precise-memory-info']});
  try {
    const report = {url,pose,chrome:browser.version(),playwright:require('playwright/package.json').version,runs:[]};
    for (let i=0;i<Number(count);i++) {
      const order = mode==='touch-720' ? [true] : (i%2 ? [true,false] : [false,true]);
      for (const mobile of order) {
        const r = await sample(browser,mobile);
        report.runs.push(r);
        console.log(r.profile,r.readyMs,r.renderFps,r.sceneCalls,r.errors.length);
        fs.writeFileSync(out,JSON.stringify(report,null,2)+'\n',{flag:report.runs.length===1?'wx':'w'});
      }
    }
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
