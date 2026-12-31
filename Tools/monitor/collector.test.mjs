import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {setImmediate as settle} from 'node:timers/promises';

function run(response) {
  const listeners = {}, requests = [];
  let now=1000000, timer, reads=0;
  const context={
    crypto, navigator:{}, document:{documentElement:{dataset:{build:'qa'}}},
    matchMedia:()=>({matches:false}), AbortSignal, Date:{now:()=>now},
    setInterval(fn, delay){assert.equal(delay,5000);timer=fn;return 1},
    clearInterval(){timer=null},
    addEventListener(name,fn){listeners[name]=fn},
    villageReadFrames(){reads++;return 48},
    fetch:async (url, options)=>{
      assert.equal(url,'/_metrics');
      requests.push(JSON.parse(options.body));
      if(response instanceof Error)throw response;
      return {status:response};
    }
  };
  context.window=context;
  vm.runInNewContext(readFileSync(new URL(process.env.TEST_DIST ? '../../dist-cf/js/monitor.js':'../../wwwroot/js/monitor.js',import.meta.url),'utf8'),context);
  return {context,listeners,requests,reads:()=>reads,async tick(n=1){
    for(let i=0;i<n;i++){now+=5000;timer?.();await settle()}
  }};
}

for(const code of [429,503,404,new Error('offline')]){
  test('Game sampling stops cleanly after '+code,async()=>{
    const r=run(code);
    await r.tick(80);
    r.listeners.webglcontextlost();
    r.context.villageMonitor.event('ending','test');
    r.listeners.pagehide();
    assert.equal(r.requests.length,1);
    assert.equal(r.reads(),1);
  });
}
test('Visible sessions aggregate errors and FPS, pause when hidden and send at 3 min intervals',async()=>{
  const r=run(204);
  await r.tick();
  assert.deepEqual(r.requests[0].events,['play/start']);
  r.context.villageMonitor.event('gate','g1');
  for(let n=0;n<5000;n++)r.listeners.webglcontextlost();
  await r.tick(35);
  assert.equal(r.requests.length,1);
  await r.tick();
  const p=r.requests[1];
  assert.deepEqual(r.requests.map(r=>r.seq),[1,2]);
  assert.equal(p.samples,36);
  assert.equal(p.fps,48);
  assert.deepEqual(p.events,['gate/g1']);
  assert.equal(p.errors.length,1);
  assert.equal(p.errors[0].count,999);
  r.context.document.hidden=true;
  await r.tick(80);
  assert.equal(r.reads(),37);
  assert.equal(r.requests.length,2);
});
test('Only admin and collection routes run the worker ahead of static game files',()=>{
  const config=JSON.parse(readFileSync(new URL('./wrangler.json',import.meta.url)));
  assert.deepEqual(config.assets.run_worker_first,['/admin','/admin/*','/_metrics']);
  assert.equal(config.vars?.LOCAL,undefined);
});
test('Collector skips blob/foreign assets, keeps same-origin asset paths and logs WebGL statusMessage',async()=>{
  const r=run(204);
  r.context.location={origin:'https://kyanvudai.example'};
  r.listeners.error({target:{tagName:'IMG',src:'blob:https://kyanvudai.example/550e8400-e29b-41d4-a716-446655440000'}});
  r.listeners.error({target:{tagName:'SCRIPT',src:'https://thirdparty.example/tracker.js'}});
  r.listeners.error({target:{tagName:'IMG',src:'https://kyanvudai.example/textures/clues/clue.webp?v=1'}});
  r.listeners.webglcontextcreationerror({statusMessage:'Hardware acceleration disabled'});
  await r.tick();
  assert.deepEqual(r.requests[0].errors,[
    {kind:'asset',message:'img:/textures/clues/clue.webp',count:1},
    {kind:'webgl',message:'Creation failed: Hardware acceleration disabled',count:1}
  ]);
});
test('Collector filters WebView/cross-origin JS noise and distinguishes hidden vs active WebGL context loss',async()=>{
  const r=run(204);
  r.context.location={origin:'https://kyanvudai.example'};
  // Noise: cross-origin Script error., Android WebView Java bridge, foreign script, extension script
  r.listeners.error({filename:'',lineno:0,message:'Script error.'});
  r.listeners.error({filename:'https://kyanvudai.example/abcdef0123456789abcdef0123456789',lineno:1,message:'Uncaught Error: Error invoking postMessage: Java object is gone'});
  r.listeners.error({filename:'https://external.example/injected.js',lineno:12,message:'External failure'});
  r.listeners.error({filename:'chrome-extension://abcdef/content.js',lineno:3,message:'Ext failure'});
  // Real same-origin JS error + active/hidden WebGL context loss
  r.listeners.error({filename:'https://kyanvudai.example/js/main.js?v=abc',lineno:42,message:'Real game bug'});
  r.listeners.webglcontextlost();
  r.context.document.hidden=true;
  r.listeners.webglcontextlost();
  r.context.document.hidden=false;
  await r.tick();
  assert.deepEqual(r.requests[0].errors,[
    {kind:'js',message:'main.js:42 Real game bug',count:1},
    {kind:'webgl',message:'Context lost (active)',count:1},
    {kind:'webgl',message:'Context lost (hidden)',count:1}
  ]);
});
