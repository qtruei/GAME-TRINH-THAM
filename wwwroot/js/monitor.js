/* Optional collector. No imports, render callbacks, durable identifiers or game dependencies. */
(() => {
  if (window.villageMonitor || !window.crypto?.randomUUID || navigator.globalPrivacyControl) return;
  const sid = crypto.randomUUID();
  const build = document.documentElement.dataset.build || 'local';
  const mobile = matchMedia('(pointer: coarse)').matches;
  const period = 180000;
  let stopped = false, busy = false, started = false, sent = 0, last = 0;
  let samples = 0, total = 0, low = 0, events = [], errors = [], next = 0;
  const clean = value => String(value || '').replace(/https?:\/\/[^\s]+/gi,'[url]')
    .replace(/[\w.+-]+@[\w.-]+/g,'[email]').slice(0,140);
  function event(kind, id) {
    if (!stopped && events.length < 16 && typeof id === 'string' && /^[\w.-]{1,60}$/.test(id)) events.push(kind + '/' + id);
  }
  function fault(kind, detail) {
    if (stopped) return;
    const message = clean(detail);
    const item = errors.find(e => e.kind === kind && e.message === message);
    if (item) item.count = Math.min(999, item.count + 1);
    else if (errors.length < 4) errors.push({kind, message, count:1});
  }
  window.villageMonitor = {event};
  addEventListener('error', e => {
    if ((typeof ErrorEvent !== 'undefined' && e instanceof ErrorEvent) || typeof e?.message === 'string') {
      const msg = String(e.message || '');
      const rawFile = String(e.filename || '');
      const lineno = Number(e.lineno) || 0;
      // Ignore cross-origin masked "Script error." and WebView/extension injected bridge noise.
      if (!rawFile && lineno === 0 && /^Script error\.?$/i.test(msg.trim())) return;
      if (/Java object is gone|webkit\.messageHandlers/i.test(msg)) return;
      if (/^(?:chrome-extension|moz-extension|safari-web-extension|safari-extension|webkit-masked-url|blob|data):/i.test(rawFile)) return;
      const origin = window.location?.origin;
      if (origin && /^https?:/i.test(rawFile) && !rawFile.startsWith(origin + '/')) return;
      const file = rawFile.split(/[?#]/)[0].split('/').pop() || 'inline';
      fault('js', file + ':' + lineno + ' ' + msg);
    } else {
      const raw = String(e?.target?.src || e?.target?.href || '');
      if (!raw || /^(?:data|blob|chrome-extension|moz-extension|safari-web-extension):/i.test(raw)) return;
      const origin = window.location?.origin;
      if (origin && /^https?:/i.test(raw) && !raw.startsWith(origin + '/')) return;
      const path = raw.split(/[?#]/)[0].replace(/^https?:\/\/[^/]+/i, '');
      const tag = String(e?.target?.tagName || 'asset').toLowerCase();
      const shortPath = path.length > 96 ? '.../' + path.split('/').slice(-2).join('/') : path;
      if (shortPath) fault('asset', tag + ':' + shortPath);
    }
  }, true);
  addEventListener('unhandledrejection', e => fault('promise', e?.reason?.message || 'Unhandled rejection'));
  addEventListener('webglcontextlost', () => {
    fault('webgl', document.hidden ? 'Context lost (hidden)' : 'Context lost (active)');
  }, true);
  addEventListener('webglcontextcreationerror', e => {
    const detail = String(e?.statusMessage || '').trim();
    fault('webgl', detail ? 'Creation failed: ' + detail : 'Creation failed');
  }, true);

  async function flush(leaving = false) {
    if (busy || stopped || (!samples && !events.length && !errors.length)) return;
    busy = true;
    last = Date.now();
    const body = JSON.stringify({sid,seq:sent+1,build,mobile,events,errors,low,samples,
      fps:samples ? Math.round(total / samples) : 0});
    samples = total = low = 0;
    events = [];
    errors = [];
    try {
      const res = await fetch('/_metrics', {
        method:'POST', headers:{'Content-Type':'application/json'}, body,
        credentials:'omit', referrerPolicy:'origin', redirect:'error', keepalive:leaving, signal:AbortSignal.timeout(5000)
      });
      if (res.status !== 204) stopped = true;
      else sent++;
    } catch {
      stopped = true;
    } finally {
      busy = false;
      if (stopped) clearInterval(timer);
    }
  }
  function tick() {
    if (stopped || document.hidden) return;
    const now = Date.now();
    const fps = window.villageReadFrames?.() || 0;
    if (fps > 0 && fps <= 500) {
      if (!started) {
        started = true;
        next = 0;
        event('play','start');
      }
      samples++;
      total += fps;
      if (fps < 25) low++;
    }
    if ((started || errors.length || events.length) && now >= next) {
      next = now + period;
      void flush();
    }
  }
  const timer = setInterval(tick, 5000);
  addEventListener('pagehide', () => {
    if (!sent || errors.length || events.length || Date.now() - last > 60000) void flush(true);
  });
})();
