// node Tools/summarize-baseline.cjs BaoCao/phase1-mvc.json BaoCao/phase1-cf.json
const fs = require('node:fs');
const assert = require('node:assert/strict');
const metrics = ['loadMs','readyMs','renderFps','low1Fps','p95Ms','sceneCalls','sceneTriangles','heapBytes'];
const fmt = x => Number(x.toFixed(1)).toLocaleString('vi-VN');
function summary(runs, key) {
  const values = runs.map(r => key === 'heapBytes' ? r[key]/1048576 : r[key]).sort((a,b)=>a-b);
  const i = Math.floor(values.length/2);
  const mid = values.length%2 ? values[i] : (values[i-1]+values[i])/2;
  return values[0]===values.at(-1) ? fmt(mid) : fmt(mid)+' ['+fmt(values[0])+'–'+fmt(values.at(-1))+']';
}
let reference;
for (const input of process.argv.slice(2)) {
  const standalone = input.startsWith('static:');
  const file = standalone ? input.slice(7) : input;
  const report = JSON.parse(fs.readFileSync(file,'utf8'));
  const profiles = ['pc','touch-emulated'];
  assert(report.runs.length >= 6 && report.runs.length%2===0, 'Need at least three paired runs');
  for (const profile of profiles) {
    const runs = report.runs.filter(r=>r.profile===profile);
    assert.equal(runs.length,report.runs.length/2);
    for (const r of runs) {
      const signature = [report.pose,report.chrome,report.playwright,r.gpu];
      reference ??= signature;
      assert.deepEqual(signature,reference,'Incompatible environment');
      // Static-only server lacks MVC endpoints. main.js falls back to /data/.
      const expected = standalone ? ['layout','manifest','save'].map(k=>[404,'/api/world/'+k]) : [];
      assert.deepEqual([...r.errors].sort(),expected,'Review HTTP/JS errors before comparison');
      assert(r.spanMs>=4500 && r.spanMs<=5500,'Unexpected sample duration');
      assert(Math.abs((r.frames-1)*1000/r.spanMs-r.renderFps)<.001);
      for (const key of metrics) assert(Number.isFinite(r[key]) && r[key]>0,key);
      const q = r.quality;
      assert.deepEqual([q.tier,q.width,q.height,q.scale],
        profile==='pc' ? ['cinematic',1280,720,1] : ['light',844,390,1]);
    }
    console.log('| '+[file,profile,...metrics.map(key=>summary(runs,key))].join(' | ')+' |');
  }
}
