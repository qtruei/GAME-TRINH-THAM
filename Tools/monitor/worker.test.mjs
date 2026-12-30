import {registerHooks} from 'node:module';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {generateKeyPair,exportJWK,SignJWT} from 'jose';
import test from 'node:test';
import assert from 'node:assert/strict';
registerHooks({load(url,ctx,next){
  if(!url.endsWith('/dashboard.html'))return next(url,ctx);
  return {format:'module',shortCircuit:true,source:'export default '+JSON.stringify(readFileSync(new URL(url),'utf8'))};
}});
const {default:worker,maintain,admin}=await import('./worker.mjs');
const allow={limit:async()=>({success:true})};
const limits={LIMITER:allow,SESSION_LIMIT:allow};
const origin='http://127.0.0.1:8791';
const request=(path,data,host=origin)=>new Request(host+path,data?{
  method:'POST',body:JSON.stringify(data),headers:{Origin:origin,'Content-Type':'application/json',
    'Content-Length':String(Buffer.byteLength(JSON.stringify(data)))}
}:{});
function dbFixture(){
  const db=new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('./schema.sql',import.meta.url),'utf8'));
  return {
    prepare(sql){return {all(){return this.bind().all()},bind(...args){
      const stmt=db.prepare(sql);
      return {first:()=>stmt.get(...args),all:()=>({results:stmt.all(...args)}),run:()=>stmt.run(...args)};
    }}},
    batch:queries=>queries.map(query=>query.all())
  };
}
const p={seq:1,sid:'e4de675c-642c-4850-8612-23e42f90d135',mobile:true,build:'qa',fps:30,samples:6,low:1,
  events:['play/start'],errors:[{kind:'js',message:'QA',count:3}]};
test('Access fails closed, including alternate hosts, when not configured',async()=>{
  for(const path of ['/admin','/admin/live','/admin/report','/admin/logs','/admin/resolve']){
    assert.equal((await worker.fetch(request(path),{})).status,403);
    assert.equal((await worker.fetch(request(path),{LOCAL:'1'})).status,403);
    assert.equal((await worker.fetch(request(path,null,'https://example.com'),{LOCAL:'1'})).status,403);
  }
});
test('Live sessions, summaries, incidents and retention use the production schema',async()=>{
  const DB=dbFixture(),env={DB,...limits};
  const call=(path,data)=>path.startsWith('/admin/') ? admin(request(path,data),DB,new URL(path,origin)) : worker.fetch(request(path,data),env);
  const get=async path=>(await call('/admin/'+path)).json();
  assert.equal((await call('/_metrics',{...p,events:['invalid']})).status,400);
  assert.equal((await call('/_metrics',p)).status,204);
  assert.equal((await call('/_metrics',p)).status,429);
  assert.equal((await call('/_metrics',{...p,seq:3})).status,429);
  assert.equal((await call('/_metrics',{...p,seq:2,events:[],errors:[]})).status,204);
  assert.equal((await get('live')).used,14);
  assert.equal((await get('live')).online,1);
  const summary=(await get('report')).history.at(-1);
  assert.equal(summary.packets,2);
  assert.equal(summary.events['play/start'],1);
  assert.equal(summary.faults,3);
  assert.equal(summary.frames/summary.samples,30);
  assert.equal((await get('logs')).logs.length,1);
  const signature='qa|1|js|QA';
  assert.equal((await call('/admin/resolve',{signature})).status,204);
  assert.ok((await get('logs')).done[signature]);
  await maintain(DB,Date.now()+3600000);
  assert.equal(JSON.parse(DB.prepare('SELECT summary FROM hours').bind().first().summary).packets,2);
  await maintain(DB,Date.now()+31*86400000);
  for(const table of ['pulses','incidents','resolved','write_budget','stream_state'])assert.equal(DB.prepare('SELECT COUNT(*) n FROM '+table).bind().first().n,0);
});
test('Rate limiting and unavailable D1 do not intercept game assets',async()=>{
  const env={LIMITER:{limit:async()=>({success:false})},ASSETS:{fetch:()=>new Response('game')}};
  assert.equal((await worker.fetch(request('/_metrics',p),env)).status,429);
  env.LIMITER=allow;
  env.SESSION_LIMIT={limit:async()=>({success:false})};
  assert.equal((await worker.fetch(request('/_metrics',p),env)).status,429);
  env.SESSION_LIMIT=allow;
  assert.equal((await worker.fetch(request('/_metrics',p),env)).status,503);
  assert.equal(await (await worker.fetch(request('/js/main.js'),env)).text(),'game');
});

test('Budget blocks writes across sessions, without recording rejected data',async()=>{
  const DB=dbFixture(), env={DB,...limits};
  DB.prepare('INSERT INTO write_budget VALUES (?,77992)').bind(Math.floor(Date.now()/86400000)).run();
  assert.equal((await worker.fetch(request('/_metrics',p),env)).status,204);
  const other={...p,sid:crypto.randomUUID()};
  assert.equal((await worker.fetch(request('/_metrics',other),env)).status,429);
  for(const table of ['pulses','incidents','stream_state'])assert.equal(DB.prepare('SELECT COUNT(*) n FROM '+table).bind().first().n,1);
});

test('Reject cross-origin and oversize packets, redact sensitive details',async()=>{
  const DB=dbFixture(),env={DB,...limits};
  const foreign=request('/_metrics',p);
  foreign.headers.set('Origin','https://example.com');
  assert.equal((await worker.fetch(foreign,env)).status,400);
  assert.equal((await worker.fetch(request('/_metrics',{...p,padding:'a'.repeat(8192)}),env)).status,400);
  const errors=[
    {kind:'js',message:'token=example foo@example.com https://example.com 550e8400-e29b-41d4-a716-446655440000',count:1},
    {kind:'asset',message:'link:/fonts/be-vietnam-pro-400-normal-vietnamese.woff2',count:1}
  ];
  assert.equal((await worker.fetch(request('/_metrics',{...p,errors}),env)).status,204);
  const stored=DB.prepare('SELECT errors FROM incidents').bind().first().errors;
  assert.doesNotMatch(stored,/example|550e8400/);
  assert.match(stored,/be-vietnam-pro-400-normal-vietnamese\.woff2/);
});

test('Signed Access JWT requires the pinned mailbox, correct audience and valid expiry',async t=>{
  const {publicKey,privateKey}=await generateKeyPair('RS256');
  const key={...await exportJWK(publicKey),kid:'qa',alg:'RS256'};
  const env={ACCESS_ISSUER:'https://test.cloudflareaccess.com',ACCESS_AUD:'test-audience',DB:dbFixture()};
  t.mock.method(globalThis,'fetch',async url=>{
    assert.equal(String(url),env.ACCESS_ISSUER+'/cdn-cgi/access/certs');
    return Response.json({keys:[key]});
  });
  async function access(email,aud=env.ACCESS_AUD,exp='5m',path='/admin'){
    const token=await new SignJWT({email}).setProtectedHeader({alg:'RS256',kid:'qa'})
      .setSubject('qa').setIssuer(env.ACCESS_ISSUER).setAudience(aud).setExpirationTime(exp).sign(privateKey);
    const req=new Request('https://example.com'+path,{headers:{'Cf-Access-Jwt-Assertion':token}});
    return worker.fetch(req,env);
  }
  assert.equal((await access('other@gmail.com')).status,403);
  for(const path of ['/admin/session','/admin/live','/admin/logs','/admin/report','/admin/resolve']){
    assert.equal((await access('other@gmail.com',env.ACCESS_AUD,'5m',path)).status,403);
  }
  if(process.env.TEST_OWNER){
    const res=await access(process.env.TEST_OWNER);
    assert.equal(res.status,200);
    assert.match(res.headers.get('Content-Security-Policy'),/script-src 'nonce-/);
    assert.match(await res.text(),/<script nonce=/);
    const session=await access(process.env.TEST_OWNER,env.ACCESS_AUD,'5m','/admin/session');
    assert.match(session.headers.get('Cache-Control'),/no-store/);
    const data=await session.json();
    assert.deepEqual(Object.keys(data).sort(),['email','remainingMs']);
    assert.equal(data.email,process.env.TEST_OWNER.toLowerCase());
    assert.ok(data.remainingMs>0&&data.remainingMs<=300000);
    assert.equal((await access(process.env.TEST_OWNER,env.ACCESS_AUD,1,'/admin/session')).status,403);
    assert.equal((await access(process.env.TEST_OWNER,'wrong')).status,403);
    assert.equal((await access(process.env.TEST_OWNER,env.ACCESS_AUD,1)).status,403);
  }
});
