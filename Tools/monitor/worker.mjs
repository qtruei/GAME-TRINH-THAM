import {createRemoteJWKSet, jwtVerify} from 'jose';
import dashboard from './dashboard.html';

const hour = 3600000, day = hour * 24, scale = 2048;
const budget = 78000;
const headers = {'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff',
  'Referrer-Policy':'no-referrer','X-Frame-Options':'DENY','Cross-Origin-Resource-Policy':'same-origin'};
const json = data => Response.json(data,{headers});
const status = code => new Response(null,{status:code,headers});
let keys, keyIssuer;
// Pin one mailbox in the Worker only. Never accept a client-supplied email header.
const ownerDigest = 'a72250408e9468818d691f341d82994849454d771bdc99b2a829911e360de7dc';
export async function isOwner(email) {
  if (typeof email !== 'string' || !/^[a-z0-9.]+@gmail\.com$/i.test(email)) return false;
  const bytes = new TextEncoder().encode(email.toLowerCase());
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
  return Array.from(hash,b=>b.toString(16).padStart(2,'0')).join('') === ownerDigest;
}
async function authorized(request, env) {
  if (new URL(request.url).protocol !== 'https:') return false;
  const token = request.headers.get('Cf-Access-Jwt-Assertion');
  if (!env.ACCESS_AUD || !token || !/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/.test(env.ACCESS_ISSUER)) return false;
  try {
    if (keyIssuer !== env.ACCESS_ISSUER) {
      keys = createRemoteJWKSet(new URL(env.ACCESS_ISSUER + '/cdn-cgi/access/certs'));
      keyIssuer = env.ACCESS_ISSUER;
    }
    const {payload} = await jwtVerify(token, keys, {
      issuer:env.ACCESS_ISSUER, audience:env.ACCESS_AUD, algorithms:['RS256'], requiredClaims:['exp','sub','email']
    });
    if (!await isOwner(payload.email)) return false;
    return {email:payload.email.toLowerCase(),expiresAt:payload.exp*1000};
  } catch { return false; }
}

async function readBody(request) {
  if (request.headers.get('Origin') !== new URL(request.url).origin ||
      !/^application\/json(?:;|$)/i.test(request.headers.get('Content-Type') || '')) return null;
  const size = Number(request.headers.get('Content-Length'));
  if (!Number.isSafeInteger(size) || size < 2 || size > 8192 || request.headers.has('Content-Encoding')) return null;
  return request.json().catch(() => null);
}
function valid(p) {
  return p && typeof p.sid === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(p.sid) &&
    Number.isSafeInteger(p.seq) && p.seq > 0 && p.seq <= 1000000 &&
    typeof p.mobile === 'boolean' && typeof p.build === 'string' && /^[a-zA-Z0-9_-]{1,32}$/.test(p.build) &&
    [p.samples,p.low,p.fps].every(n => Number.isInteger(n) && n >= 0 && n <= 500) && p.low <= p.samples &&
    Array.isArray(p.events) && p.events.length <= 16 &&
    p.events.every(e => typeof e === 'string' && /^(play\/start|(?:gate|experiment|ending)\/[\w.-]{1,60})$/.test(e)) &&
    Array.isArray(p.errors) && p.errors.length <= 4 && (p.samples || p.events.length || p.errors.length) &&
    p.errors.every(e =>
      e && Object.keys(e).length === 3 && ['js','webgl','asset','promise'].includes(e.kind) && typeof e.message === 'string' &&
      e.message.length <= 140 && Number.isInteger(e.count) && e.count > 0 && e.count <= 999);
}
async function collect(request, env) {
  if (!(await env.LIMITER.limit({key:request.headers.get('CF-Connecting-IP') || 'unknown'})).success) return status(429);
  const p = await readBody(request);
  if (!valid(p)) return status(400);
  if (!(await env.SESSION_LIMIT.limit({key:p.sid})).success) return status(429);
  for (const e of p.errors) {
    e.message = e.message.replace(/https?:\/\/\S+|[\w.+-]+@[\w.-]+|(?:bearer|token|password|secret|api[_-]?key)[\s=:]+\S+|(?<![\w-])[\w-]{32,}(?![\w-]|\.(?:m?js|css|json|glb|ktx2|webp|png|jpe?g|svg|mp3|wav|ogg|woff2?)\b)/gi,'[redacted]')
      .replace(/[\x00-\x1f\u202a-\u202e\u2066-\u2069]/g,' ').slice(0,140);
  }
  const now = Date.now(), utc = Math.floor(now/day);
  const id = now * scale + Math.floor(Math.random() * scale);
  const faults = p.errors.reduce((n,e) => n + e.count,0);
  // Reserve writes for retention as well. D1 executes a batch as one transaction.
  const cost = faults ? 8 : 6;
  const sql = s => env.DB.prepare(s);
  const receipt = crypto.randomUUID();
  const queries = [
    sql(`INSERT INTO stream_state SELECT ?,?,?,?
      WHERE COALESCE((SELECT used FROM write_budget WHERE utc_day=?),0) <= ?
        AND COALESCE((SELECT seq FROM stream_state WHERE sid=?),0)=?
      ON CONFLICT(sid) DO UPDATE SET seq=excluded.seq,seen=excluded.seen,receipt=excluded.receipt
      RETURNING seq`).bind(p.sid,p.seq,now,receipt,utc,budget-cost,p.sid,p.seq-1),
    sql('INSERT INTO pulses SELECT ?,sid,?,?,?,?,?,?,? FROM stream_state WHERE sid=? AND receipt=?')
      .bind(id,+p.mobile,p.fps,p.samples,p.low,JSON.stringify(p.events),faults,p.build,p.sid,receipt),
    sql(`INSERT INTO write_budget SELECT ?,? FROM stream_state WHERE sid=? AND receipt=?
      ON CONFLICT(utc_day) DO UPDATE SET used=used+excluded.used`).bind(utc,cost,p.sid,receipt)
  ];
  if (faults) queries.push(sql('INSERT INTO incidents SELECT ?,?,?,? FROM stream_state WHERE sid=? AND receipt=?')
    .bind(id,+p.mobile,p.build,JSON.stringify(p.errors),p.sid,receipt));
  const [result] = await env.DB.batch(queries);
  return status(result.results.length ? 204 : 429);
}
async function summarize(db,from,to) {
  const bounds = [from * scale, to * scale];
  const [stats, events] = await db.batch([
    db.prepare('SELECT count(*) packets, sum(faults) faults,sum(fps*samples) frames,sum(samples) samples,sum(low) low,sum(mobile*samples) touch,sum(mobile*fps*samples) touchFrames FROM pulses WHERE id>=? AND id<?').bind(...bounds),
    db.prepare("SELECT j.value name,count(*) n FROM pulses p,json_each(p.events) j WHERE p.id>=? AND p.id<? GROUP BY j.value ORDER BY n DESC LIMIT 100").bind(...bounds)
  ]);
  return {...stats.results[0],events:Object.fromEntries(events.results.map(e => [e.name,e.n]))};
}
export async function maintain(db, now) {
  const end = Math.floor(now/hour)*hour;
  const summary = await summarize(db,end-hour,end);
  const queries = [db.prepare('INSERT OR REPLACE INTO hours VALUES (?,?)').bind(end-hour,JSON.stringify(summary))];
  for (const table of ['pulses','incidents']) {
    queries.push(db.prepare('DELETE FROM '+table+' WHERE id IN (SELECT id FROM '+table+' WHERE id<? LIMIT 3000)').bind((now-30*day)*scale));
  }
  queries.push(db.prepare('DELETE FROM write_budget WHERE utc_day<?').bind(Math.floor(now/day)-2),
    db.prepare('DELETE FROM stream_state WHERE sid IN (SELECT sid FROM stream_state WHERE seen<? LIMIT 1200)').bind(now-2*day),
    db.prepare('DELETE FROM hours WHERE id<?').bind(end-30*day),
    db.prepare('DELETE FROM resolved WHERE until_ms<?').bind(now-30*day));
  await db.batch(queries);
}
export async function admin(request, db, url, identity) {
  const now = Date.now(), start = Math.floor(now/hour)*hour;
  if (url.pathname === '/admin/resolve' && request.method === 'POST') {
    const data = await readBody(request);
    if (!data || typeof data.signature !== 'string' || data.signature.length > 200) return status(400);
    await db.prepare('INSERT OR REPLACE INTO resolved VALUES (?,?)').bind(data.signature,now).run();
    return status(204);
  }
  if (request.method !== 'GET') return status(405);
  if (url.pathname === '/admin/session') {
    if (!identity || identity.expiresAt <= now) return status(403);
    return json({email:identity.email,remainingMs:identity.expiresAt-now});
  }
  if (url.pathname === '/admin' || url.pathname === '/admin/') {
    const nonce = crypto.randomUUID();
    return new Response(dashboard.replace('<script>',`<script nonce="${nonce}">`),{headers:{...headers,'Content-Type':'text/html; charset=utf-8',
      'Content-Security-Policy':`default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-${nonce}'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'`}});
  }
  if (url.pathname === '/admin/live') {
    const live=await db.prepare(`SELECT count(DISTINCT sid) online,
      COALESCE((SELECT used FROM write_budget WHERE utc_day=?),0) used
      FROM pulses WHERE id>=? AND samples>0`).bind(Math.floor(now/day),(now-300000)*scale).first();
    return json({...live,budget});
  }
  if (url.pathname === '/admin/report') {
    const rows = await db.prepare('SELECT * FROM hours WHERE id>=? ORDER BY id').bind(start-30*day).all();
    const history = rows.results.map(r => ({at:r.id,...JSON.parse(r.summary)}));
    history.push({at:start,...await summarize(db,start,now+1)});
    return json({now,history});
  }
  if (url.pathname === '/admin/logs') {
    const before = Number(url.searchParams.get('before')) || now*scale+scale;
    const [logs,done] = await db.batch([
      db.prepare('SELECT * FROM incidents WHERE id>=? AND id<? ORDER BY id DESC LIMIT 100').bind((now-30*day)*scale,before),
      db.prepare('SELECT * FROM resolved LIMIT 1000')
    ]);
    return json({logs:logs.results.map(r => ({...r,at:Math.floor(r.id/scale),errors:JSON.parse(r.errors)})),
      done:Object.fromEntries(done.results.map(r => [r.signature,r.until_ms]))});
  }
  return status(404);
}
export default {
  async fetch(request,env) {
    const url = new URL(request.url);
    try {
      if (url.pathname === '/_metrics') return request.method === 'POST' ? await collect(request,env) : status(405);
      if (url.pathname === '/admin' || url.pathname.startsWith('/admin/')) {
        const identity=await authorized(request,env);
        if (!identity) return status(403);
        return await admin(request,env.DB,url,identity);
      }
      return env.ASSETS.fetch(request);
    } catch { return status(503); }
  },
  async scheduled(controller,env) { await maintain(env.DB,controller.scheduledTime); }
};
