// Count presented loop intervals, never issue extra renders for telemetry.
export function createFrameMeter(qualityButton, hud, signal) {
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.id = 'pill-fps';
  toggle.className = 'secondary-btn';
  qualityButton?.after(toggle);
  const output = document.createElement('span');
  output.className = 'frame-meter';
  output.setAttribute('aria-live', 'off');
  hud.append(output);
  let enabled = false, last = null, frames = 0, elapsed = 0, fps = null;
  let restores = 0;
  function reset() {
    last = null;
    frames = elapsed = 0;
    fps = null;
    output.hidden = true;
  }
  function setEnabled(value) {
    enabled = value;
    toggle.textContent = value ? 'FPS · Bật' : 'FPS · Tắt';
    toggle.setAttribute('aria-pressed', String(value));
    reset();
  }
  setEnabled(false);
  toggle.addEventListener('click', () => setEnabled(!enabled), {signal});
  document.addEventListener('visibilitychange', reset, {signal});
  signal.addEventListener('abort', () => {
    toggle.remove();
    output.remove();
  }, {once:true});
  return {
    markRestored() { restores++; },
    tick(now, playing) {
      if (!enabled) return;
      if (!playing || document.hidden) {
        if (last !== null) reset();
        return;
      }
      if (last !== null && now > last) {
        elapsed += now - last;
        frames++;
        if (elapsed >= 1000) {
          fps = Math.round(10000 * frames / elapsed) / 10;
          output.textContent = fps.toFixed(1).replace('.', ',') + ' FPS' +
            (restores ? ' · Khôi phục ' + restores : '');
          output.hidden = false;
          elapsed = frames = 0;
        }
      }
      last = now;
    },
    get fps() { return fps; },
  };
}
