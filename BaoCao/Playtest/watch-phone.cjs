const fs = require('node:fs');
const path = require('node:path');
const file = path.join(__dirname,'iphone-live.log');
let previous = -1;
function summarize(){
  const log = fs.readFileSync(file,'utf8');
  if(log.length===previous) return;
  previous=log.length;
  const sessions = new Map();
  for(const row of log.split(/\r?\n/)){
    if(!row.includes('?id=')) continue;
    const time = row.slice(0,8);
    const q = Object.fromEntries(new URLSearchParams(row.slice(9)));
    if(!sessions.has(q.id)) sessions.set(q.id,{first:time,frames:0,ms:0,over50:0,over100:0,max:0,lost:0,events:[]});
    const s = sessions.get(q.id);
    s.last=time;
    s.lost=Math.max(s.lost,+q.lost||0);
    s.gpuLost=q.gpu==='1';
    if (+q.n && +q.fps) {
      s.frames+=+q.n;
      s.ms+=1000*q.n/q.fps;
      s.avgFps=+(1000*s.frames/s.ms).toFixed(1);
      s.over50+=+q.slow50;
      s.over100+=+q.freeze100;
      s.max=Math.max(s.max,+q.max);
    }
    if(q.event!=='tick'||+q.max>50||(+q.n>10&&+q.fps<40))
      s.events.push({time,event:q.event,phase:q.phase,zone:q.zone,fps:q.fps,max:q.max,p95:q.p95});
  }
  fs.writeFileSync(path.join(__dirname,'iphone-summary.json'),JSON.stringify(Object.fromEntries(sessions),null,2));
}
summarize();
const timer=setInterval(summarize,4000);
setTimeout(()=>{clearInterval(timer);summarize()},3600000);
