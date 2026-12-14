import { PERF_LOD_CONFIG } from '../config/villageArtConfig.js';

const CORE_STYLE_ID = 'mobile-controls-core-css';
const JOY_MAX_RADIUS_PX = 52;
const JOY_DEADZONE = 0.08;
const JOY_SPRINT_THRESHOLD = 0.86;
const LOOK_RAD_PER_PX = 0.0042;
const AERIAL_ORBIT_RAD_PER_PX = 0.0052;
const AERIAL_ZOOM_M_PER_PX = 0.34;

function injectCoreFallbackStyles() {
  if (typeof document === 'undefined' || document.getElementById(CORE_STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = CORE_STYLE_ID;
  style.textContent = `
    .mobile-rotate-overlay,
    .mobile-touch-layer {
      display: none;
    }
    html.is-mobile-touch .mobile-rotate-overlay.is-visible {
      display: flex !important;
      position: fixed;
      inset: 0;
      z-index: 120000;
      align-items: center;
      justify-content: center;
      padding: 20px;
      background: radial-gradient(circle at center, rgba(24, 18, 13, 0.96), rgba(8, 6, 4, 0.99));
      color: #efe4ce;
      touch-action: none;
      user-select: none;
      -webkit-user-select: none;
    }
    html.is-mobile-touch:not(.is-mobile-portrait) .mobile-touch-layer:not(.is-hidden) {
      display: block;
      position: fixed;
      inset: 0;
      z-index: 18;
      pointer-events: none;
      touch-action: none;
      user-select: none;
      -webkit-user-select: none;
      -webkit-touch-callout: none;
    }
    .mobile-rotate-card {
      max-width: 420px;
      width: 100%;
      padding: 24px 26px;
      text-align: center;
      background: rgba(20, 15, 11, 0.96);
      border: 1px solid rgba(218, 174, 96, 0.78);
      box-shadow: 0 20px 50px rgba(0, 0, 0, 0.75);
    }
    .mobile-rotate-icon {
      width: 58px;
      height: 58px;
      margin: 0 auto 12px;
      color: #dfb05b;
      animation: mobileRotatePulse 2.1s ease-in-out infinite;
    }
    @keyframes mobileRotatePulse {
      0%, 20% { transform: rotate(0deg); }
      60%, 85% { transform: rotate(-90deg); }
      100% { transform: rotate(0deg); }
    }
    .mobile-rotate-btn {
      margin-top: 16px;
      min-height: 46px;
      padding: 10px 20px;
      cursor: pointer;
      font-weight: 600;
      color: #fbf2e1;
      background: #9e3826;
      border: 1px solid #dfb05b;
    }
    .mobile-joy-zone {
      position: fixed;
      left: 0;
      top: calc(56px + env(safe-area-inset-top, 0px));
      bottom: 0;
      width: 44vw;
      pointer-events: auto;
      touch-action: none;
    }
    .mobile-look-zone {
      position: fixed;
      right: 0;
      top: calc(56px + env(safe-area-inset-top, 0px));
      bottom: 0;
      width: 56vw;
      pointer-events: auto;
      touch-action: none;
    }
    .mobile-touch-layer.is-aerial .mobile-joy-zone {
      display: none !important;
    }
    .mobile-touch-layer.is-aerial .mobile-look-zone {
      left: 0;
      width: 100vw;
    }
    .mobile-joy-base {
      position: fixed;
      left: calc(28px + env(safe-area-inset-left, 0px));
      bottom: calc(26px + env(safe-area-inset-bottom, 0px));
      width: 112px;
      height: 112px;
      border-radius: 50%;
      background: radial-gradient(circle, rgba(26, 20, 14, 0.42) 0%, rgba(15, 12, 9, 0.72) 100%);
      border: 1.5px solid rgba(218, 174, 96, 0.52);
      box-shadow: inset 0 0 14px rgba(0, 0, 0, 0.55);
      pointer-events: none;
      contain: layout paint;
    }
    .mobile-joy-base.is-sprinting {
      border-color: rgba(245, 186, 81, 0.95);
      box-shadow: 0 0 14px rgba(223, 176, 91, 0.35), inset 0 0 14px rgba(158, 56, 38, 0.35);
    }
    .mobile-joy-knob {
      position: absolute;
      left: 50%;
      top: 50%;
      width: 46px;
      height: 46px;
      margin-left: -23px;
      margin-top: -23px;
      border-radius: 50%;
      background: radial-gradient(circle at 35% 35%, rgba(228, 184, 104, 0.92), rgba(92, 62, 28, 0.94));
      border: 1.5px solid rgba(248, 224, 172, 0.88);
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.6);
      will-change: transform;
    }
    .mobile-action-cluster {
      position: fixed;
      right: calc(18px + env(safe-area-inset-right, 0px));
      bottom: calc(20px + env(safe-area-inset-bottom, 0px));
      z-index: 20;
      display: flex;
      align-items: flex-end;
      gap: 10px;
      pointer-events: none;
    }
    .mobile-seal-btn {
      pointer-events: auto;
      touch-action: manipulation;
      min-width: 50px;
      min-height: 50px;
      border-radius: 50%;
      display: inline-flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 1px;
      padding: 6px;
      color: #efe4ce;
      background: rgba(18, 14, 10, 0.88);
      border: 1.5px solid rgba(196, 154, 82, 0.66);
      box-shadow: 0 6px 18px rgba(0, 0, 0, 0.58);
      font-family: inherit;
      font-size: 0.64rem;
      font-weight: 600;
      cursor: pointer;
    }
    .mobile-seal-btn.is-active {
      background: rgba(112, 68, 24, 0.94);
      border-color: #f5c972;
      color: #fff6e3;
    }
    .mobile-seal-btn.is-interact {
      min-width: 64px;
      min-height: 64px;
      padding: 8px 10px;
      border-radius: 32px;
      background: rgba(158, 56, 38, 0.95);
      border: 1.5px solid #f4c873;
      color: #fff8eb;
      font-size: 0.72rem;
    }
    .mobile-seal-btn.is-cooldown {
      opacity: 0.44;
      filter: saturate(0.45);
    }
  `;
  document.head.appendChild(style);
}

/**
 * Self-mounting Mandatory Mobile Landscape Gate & Heritage Multi-Touch Split-Zone Controller.
 * Strictly isolated to coarse-pointer touch devices (`0.00%` Desktop PC UI impact).
 */
export function createMobileControls({
  canvas = null,
  onInteract = null,
  onToggleCrouch = null,
  onJump = null,
  onToggleLantern = null,
  onThrowShard = null,
  onToggleAerial = null,
  onOpenMap = null,
  onOpenClues = null,
  onOpenMenu = null,
  onToggleAudio = null,
  onToggleQuality = null,
  onUserGesture = null,
} = {}) {
  const analogOut = { right: 0, forward: 0, magnitude: 0, sprinting: false };
  const lookOut = { yawDelta: 0, pitchDelta: 0 };
  const aerialOut = { orbitDelta: 0, zoomDelta: 0 };

  if (typeof window === 'undefined' || typeof document === 'undefined' || PERF_LOD_CONFIG.mobileTouchUi === false) {
    return {
      isTouchActive: () => false,
      isPortraitBlocked: () => false,
      tryLockLandscapeFullscreen: () => Promise.resolve(false),
      getAnalogMove: () => analogOut,
      consumeLookDelta: () => lookOut,
      consumeAerialGesture: () => aerialOut,
      setShardCooldown() {},
      syncHudState() {},
      setVisible() {},
      dispose() {},
    };
  }

  injectCoreFallbackStyles();

  const abortCtrl = new AbortController();
  const { signal } = abortCtrl;

  const coarseMq = window.matchMedia ? window.matchMedia('(hover: none) and (pointer: coarse)') : null;
  const fineHoverMq = window.matchMedia ? window.matchMedia('(hover: hover) and (pointer: fine)') : null;
  let touchActive = Boolean(coarseMq && coarseMq.matches);
  let portraitBlocked = false;
  let layerVisible = false;

  const hudState = {
    hasCandidate: false,
    promptText: '',
    isCrouched: false,
    lanternOn: true,
    isAerial: false,
    isModalOpen: false,
    isEditorOpen: false,
    audioOn: true,
    qualityLabel: '',
    shardCooldown: 0,
  };
  let localShardCooldownUntil = 0;
  let shardCooldownTimer = 0;

  // 1. Build Mandatory Portrait Rotate Blocker (`#mobile-rotate-overlay`)
  let rotateOverlay = document.getElementById('mobile-rotate-overlay');
  if (!rotateOverlay) {
    rotateOverlay = document.createElement('aside');
    rotateOverlay.id = 'mobile-rotate-overlay';
    rotateOverlay.className = 'mobile-rotate-overlay';
    rotateOverlay.setAttribute('role', 'dialog');
    rotateOverlay.setAttribute('aria-live', 'assertive');
    rotateOverlay.innerHTML = `
      <div class="mobile-rotate-card">
        <div class="mobile-rotate-icon" aria-hidden="true">
          <svg viewBox="0 0 64 64" width="56" height="56" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
            <rect x="18" y="8" width="28" height="48" rx="4.5" />
            <line x1="29" y1="13" x2="35" y2="13" />
            <circle cx="32" cy="50" r="1.6" fill="currentColor" />
            <path d="M51 22a20 20 0 0 1 0 20" stroke-dasharray="3 3" />
            <polyline points="47 39 51 43 55 39" />
          </svg>
        </div>
        <p class="eyebrow" style="font-size:0.7rem;letter-spacing:0.14em;color:#dfb05b;margin-bottom:6px;">ĐỒNG BẰNG BẮC BỘ · MÀN HÌNH NGANG</p>
        <h2 style="font-family:'Noto Serif',Georgia,serif;font-size:1.25rem;color:#f6ead2;">Xoay Ngang Điện Thoại Để Vào Làng</h2>
        <p style="margin-top:8px;font-size:0.84rem;line-height:1.5;color:#bfb198;">Làng Vũ Đại 3D yêu cầu màn hình ngang để điều khiển hai tay và giữ trọn tầm nhìn điện ảnh.</p>
        <button type="button" class="mobile-rotate-btn">Toàn màn hình &amp; Khóa ngang</button>
      </div>
    `;
    document.body.appendChild(rotateOverlay);
  }
  const rotateBtn = rotateOverlay.querySelector('.mobile-rotate-btn');

  // 2. Build Heritage Sơn Mài – Đồng Thau Multi-Touch Layer (`#mobile-touch-controls`)
  let touchLayer = document.getElementById('mobile-touch-controls');
  if (!touchLayer) {
    touchLayer = document.createElement('div');
    touchLayer.id = 'mobile-touch-controls';
    touchLayer.className = 'mobile-touch-layer is-hidden';
    touchLayer.setAttribute('aria-hidden', 'true');
    touchLayer.innerHTML = `
      <div class="mobile-joy-zone">
        <div class="mobile-joy-base">
          <div class="mobile-joy-knob"></div>
        </div>
      </div>
      <div class="mobile-look-zone"></div>
      <div class="mobile-action-cluster">
        <button type="button" class="mobile-seal-btn is-interact hidden" data-mobile-action="interact" aria-label="Tương tác">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M12 3v4M5.6 5.6l2.8 2.8M18.4 5.6l-2.8 2.8M4 13h4m8 0h4M9 21h6l1-7H8l1 7z"/>
          </svg>
          <span class="mobile-interact-text">Khám xét</span>
        </button>
        <button type="button" class="mobile-seal-btn hidden" data-mobile-action="aerial-exit" aria-label="Về góc nhìn 1:1">
          <span>1:1</span>
          <span>Đi bộ</span>
        </button>
        <button type="button" class="mobile-seal-btn" data-mobile-action="shard" aria-label="Ném mảnh sành đánh lạc hướng">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <polygon points="14 4 20 9 13 15 8 11 14 4"/><path d="M4 20c2-3.5 5-6 8-7.5"/>
          </svg>
          <span>Ném</span>
        </button>
        <button type="button" class="mobile-seal-btn" data-mobile-action="crouch" aria-label="Cúi bò">
          <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <circle cx="12" cy="6" r="2.2"/><path d="M7 15c1.5-2.5 3.5-3.5 5-3.5s3.5 1 5 3.5M8 20h8"/>
          </svg>
          <span>Cúi</span>
        </button>
        <button type="button" class="mobile-seal-btn" data-mobile-action="jump" aria-label="Nhảy">
          <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <polyline points="7 13 12 8 17 13"/><line x1="12" y1="8" x2="12" y2="20"/><line x1="6" y1="4" x2="18" y2="4"/>
          </svg>
          <span>Nhảy</span>
        </button>
        <button type="button" class="mobile-seal-btn is-active" data-mobile-action="lantern" aria-label="Đèn bão">
          <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M9 4h6M8 7h8l1 6-1 5H8l-1-5 1-6z"/><path d="M12 10.5c1 1.2 1 2.8 0 3.8-1-1-1-2.6 0-3.8z"/>
          </svg>
          <span>Đèn</span>
        </button>
      </div>
    `;
    document.body.appendChild(touchLayer);
  }

  const joyZone = touchLayer.querySelector('.mobile-joy-zone');
  const joyBase = touchLayer.querySelector('.mobile-joy-base');
  const joyKnob = touchLayer.querySelector('.mobile-joy-knob');
  const lookZone = touchLayer.querySelector('.mobile-look-zone');
  const btnInteract = touchLayer.querySelector('[data-mobile-action="interact"]');
  const interactTextEl = touchLayer.querySelector('.mobile-interact-text');
  const btnAerialExit = touchLayer.querySelector('[data-mobile-action="aerial-exit"]');
  const btnShard = touchLayer.querySelector('[data-mobile-action="shard"]');
  const btnCrouch = touchLayer.querySelector('[data-mobile-action="crouch"]');
  const btnJump = touchLayer.querySelector('[data-mobile-action="jump"]');
  const btnLantern = touchLayer.querySelector('[data-mobile-action="lantern"]');

  let moveTouchId = null;
  let joyOriginX = 0;
  let joyOriginY = 0;

  let lookTouchId = null;
  let lastLookX = 0;
  let lastLookY = 0;
  let accumLookDX = 0;
  let accumLookDY = 0;
  let inertiaVelX = 0;
  let inertiaVelY = 0;
  let lastConsumeTs = 0;

  // Aerial 1-finger orbit + 2-finger pinch zoom state
  const aerialTouches = new Map();
  let prevPinchDist = 0;
  let accumAerialOrbit = 0;
  let accumAerialZoom = 0;

  function resetActiveTouches() {
    moveTouchId = null;
    lookTouchId = null;
    aerialTouches.clear();
    prevPinchDist = 0;
    analogOut.right = 0;
    analogOut.forward = 0;
    analogOut.magnitude = 0;
    analogOut.sprinting = false;
    accumLookDX = 0;
    accumLookDY = 0;
    inertiaVelX = 0;
    inertiaVelY = 0;
    accumAerialOrbit = 0;
    accumAerialZoom = 0;
    if (joyKnob) joyKnob.style.transform = 'translate3d(0px, 0px, 0px)';
    if (joyBase) {
      joyBase.classList.remove('is-sprinting');
      joyBase.style.left = '';
      joyBase.style.top = '';
      joyBase.style.bottom = '';
    }
  }

  function refreshDomVisibility() {
    const htmlEl = document.documentElement;
    if (!touchActive) {
      portraitBlocked = false;
      htmlEl.classList.remove('is-mobile-touch', 'is-mobile-portrait');
      rotateOverlay.classList.remove('is-visible');
      touchLayer.classList.add('is-hidden');
      return;
    }

    htmlEl.classList.add('is-mobile-touch');
    const isPortrait = window.innerHeight > window.innerWidth;
    if (isPortrait && !portraitBlocked) {
      resetActiveTouches();
    }
    portraitBlocked = isPortrait;
    htmlEl.classList.toggle('is-mobile-portrait', portraitBlocked);
    rotateOverlay.classList.toggle('is-visible', portraitBlocked);

    const shouldShowControls =
      layerVisible &&
      !portraitBlocked &&
      !hudState.isModalOpen &&
      !hudState.isEditorOpen;
    touchLayer.classList.toggle('is-hidden', !shouldShowControls);
    touchLayer.classList.toggle('is-aerial', Boolean(hudState.isAerial));

    if (btnAerialExit) btnAerialExit.classList.toggle('hidden', !hudState.isAerial);
    if (btnShard) {
      btnShard.classList.toggle('hidden', Boolean(hudState.isAerial));
      const inCd =
        (hudState.shardCooldown || 0) > 0.02 || performance.now() < localShardCooldownUntil;
      btnShard.classList.toggle('is-cooldown', inCd);
    }
    if (btnCrouch) {
      btnCrouch.classList.toggle('hidden', Boolean(hudState.isAerial));
      btnCrouch.classList.toggle('is-active', Boolean(hudState.isCrouched));
    }
    if (btnJump) btnJump.classList.toggle('hidden', Boolean(hudState.isAerial));
    if (btnLantern) {
      btnLantern.classList.toggle('hidden', Boolean(hudState.isAerial));
      btnLantern.classList.toggle('is-active', Boolean(hudState.lanternOn));
    }
    if (btnInteract) {
      const showInteract = Boolean(hudState.hasCandidate && !hudState.isAerial);
      btnInteract.classList.toggle('hidden', !showInteract);
      if (showInteract && interactTextEl) {
        const raw = (hudState.promptText || 'Khám xét').trim();
        interactTextEl.textContent = raw.length > 14 ? `${raw.slice(0, 13)}…` : raw;
      }
    }
  }

  function enableTouchMode() {
    if (!touchActive) {
      touchActive = true;
      refreshDomVisibility();
    }
  }

  async function tryLockLandscapeFullscreen() {
    onUserGesture?.();
    let locked = false;
    try {
      const rootEl = document.documentElement;
      if (!document.fullscreenElement && rootEl.requestFullscreen) {
        await rootEl.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
      }
    } catch {
      // iOS Safari iPhone lacks Fullscreen API; safe no-op
    }
    try {
      if (screen.orientation && typeof screen.orientation.lock === 'function') {
        await screen.orientation.lock('landscape').catch(() => {});
        locked = true;
      }
    } catch {
      // Orientation lock requires fullscreen or PWA context on some browsers
    }
    refreshDomVisibility();
    return locked;
  }

  function updateThumbstickFromPoint(clientX, clientY) {
    const dx = clientX - joyOriginX;
    const dy = clientY - joyOriginY;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(JOY_MAX_RADIUS_PX, dist);
    const inv = dist > 1e-4 ? 1 / dist : 0;
    const kx = dx * inv * clamped;
    const ky = dy * inv * clamped;
    if (joyKnob) {
      joyKnob.style.transform = `translate3d(${kx.toFixed(1)}px, ${ky.toFixed(1)}px, 0px)`;
    }

    const norm = clamped / JOY_MAX_RADIUS_PX;
    if (norm <= JOY_DEADZONE) {
      analogOut.right = 0;
      analogOut.forward = 0;
      analogOut.magnitude = 0;
      analogOut.sprinting = false;
      joyBase?.classList.remove('is-sprinting');
      return;
    }

    const remapped = Math.min(1.0, (norm - JOY_DEADZONE) / (1.0 - JOY_DEADZONE));
    const ux = dx * inv;
    const uy = -dy * inv; // Screen up (-Y) => +1 forward
    analogOut.right = +(ux * remapped).toFixed(4);
    analogOut.forward = +(uy * remapped).toFixed(4);
    analogOut.magnitude = +remapped.toFixed(4);
    analogOut.sprinting = norm >= JOY_SPRINT_THRESHOLD && uy > 0.35;
    joyBase?.classList.toggle('is-sprinting', analogOut.sprinting);
  }

  // Left floating analog thumbstick listeners
  joyZone.addEventListener(
    'touchstart',
    (e) => {
      enableTouchMode();
      onUserGesture?.();
      if (portraitBlocked || hudState.isAerial || moveTouchId !== null) return;
      const t = e.changedTouches[0];
      if (!t) return;
      e.preventDefault();
      moveTouchId = t.identifier;
      const pad = 68;
      joyOriginX = Math.max(pad, Math.min(window.innerWidth * 0.38, t.clientX));
      joyOriginY = Math.max(115, Math.min(window.innerHeight - pad, t.clientY));
      if (joyBase) {
        joyBase.style.left = `${(joyOriginX - 56).toFixed(0)}px`;
        joyBase.style.top = `${(joyOriginY - 56).toFixed(0)}px`;
        joyBase.style.bottom = 'auto';
      }
      updateThumbstickFromPoint(t.clientX, t.clientY);
    },
    { passive: false, signal }
  );

  joyZone.addEventListener(
    'touchmove',
    (e) => {
      if (moveTouchId === null) return;
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        if (t.identifier === moveTouchId) {
          e.preventDefault();
          updateThumbstickFromPoint(t.clientX, t.clientY);
          break;
        }
      }
    },
    { passive: false, signal }
  );

  const onJoyTouchEnd = (e) => {
    if (moveTouchId === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === moveTouchId) {
        moveTouchId = null;
        analogOut.right = 0;
        analogOut.forward = 0;
        analogOut.magnitude = 0;
        analogOut.sprinting = false;
        if (joyKnob) joyKnob.style.transform = 'translate3d(0px, 0px, 0px)';
        if (joyBase) {
          joyBase.classList.remove('is-sprinting');
          joyBase.style.left = '';
          joyBase.style.top = '';
          joyBase.style.bottom = '';
        }
        break;
      }
    }
  };
  joyZone.addEventListener('touchend', onJoyTouchEnd, { passive: true, signal });
  joyZone.addEventListener('touchcancel', onJoyTouchEnd, { passive: true, signal });

  // Right drag-look & Aerial pinch/orbit listeners (bound on both lookZone and canvas fallback for synthetic/direct touch tests)
  function handleLookTouchStart(e) {
    enableTouchMode();
    onUserGesture?.();
    if (portraitBlocked || hudState.isModalOpen || hudState.isEditorOpen) return;

    if (hudState.isAerial) {
      e.preventDefault();
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        aerialTouches.set(t.identifier, { x: t.clientX, y: t.clientY });
      }
      if (aerialTouches.size >= 2) {
        const pts = [...aerialTouches.values()];
        prevPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      }
      return;
    }

    if (lookTouchId !== null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === moveTouchId) continue;
      // If event originated directly on canvas while touch layer wasn't hit, ensure right-half or single look touch
      if (e.currentTarget === canvas && t.clientX < window.innerWidth * 0.44 && !touchLayer.classList.contains('is-hidden')) {
        continue;
      }
      e.preventDefault();
      lookTouchId = t.identifier;
      lastLookX = t.clientX;
      lastLookY = t.clientY;
      inertiaVelX = 0;
      inertiaVelY = 0;
      break;
    }
  }

  function handleLookTouchMove(e) {
    if (portraitBlocked) return;
    if (hudState.isAerial && aerialTouches.size > 0) {
      e.preventDefault();
      if (aerialTouches.size === 1) {
        const t = e.changedTouches[0];
        const prev = t ? aerialTouches.get(t.identifier) : null;
        if (t && prev) {
          accumAerialOrbit -= (t.clientX - prev.x) * AERIAL_ORBIT_RAD_PER_PX;
          accumAerialZoom -= (t.clientY - prev.y) * (AERIAL_ZOOM_M_PER_PX * 0.55);
          prev.x = t.clientX;
          prev.y = t.clientY;
        }
      } else {
        for (let i = 0; i < e.changedTouches.length; i++) {
          const t = e.changedTouches[i];
          const rec = aerialTouches.get(t.identifier);
          if (rec) {
            rec.x = t.clientX;
            rec.y = t.clientY;
          }
        }
        const pts = [...aerialTouches.values()];
        if (pts.length >= 2) {
          const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
          if (prevPinchDist > 4) {
            accumAerialZoom += (dist - prevPinchDist) * AERIAL_ZOOM_M_PER_PX;
          }
          prevPinchDist = dist;
        }
      }
      return;
    }

    if (lookTouchId === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === lookTouchId) {
        e.preventDefault();
        const dx = t.clientX - lastLookX;
        const dy = t.clientY - lastLookY;
        lastLookX = t.clientX;
        lastLookY = t.clientY;
        accumLookDX += dx;
        accumLookDY += dy;
        inertiaVelX = dx;
        inertiaVelY = dy;
        break;
      }
    }
  }

  function handleLookTouchEnd(e) {
    if (hudState.isAerial) {
      for (let i = 0; i < e.changedTouches.length; i++) {
        aerialTouches.delete(e.changedTouches[i].identifier);
      }
      if (aerialTouches.size < 2) prevPinchDist = 0;
    }
    if (lookTouchId === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === lookTouchId) {
        lookTouchId = null;
        break;
      }
    }
  }

  lookZone.addEventListener('touchstart', handleLookTouchStart, { passive: false, signal });
  lookZone.addEventListener('touchmove', handleLookTouchMove, { passive: false, signal });
  lookZone.addEventListener('touchend', handleLookTouchEnd, { passive: true, signal });
  lookZone.addEventListener('touchcancel', handleLookTouchEnd, { passive: true, signal });

  if (canvas) {
    canvas.addEventListener('touchstart', handleLookTouchStart, { passive: false, signal });
    canvas.addEventListener('touchmove', handleLookTouchMove, { passive: false, signal });
    canvas.addEventListener('touchend', handleLookTouchEnd, { passive: true, signal });
    canvas.addEventListener('touchcancel', handleLookTouchEnd, { passive: true, signal });
  }

  // Action buttons (pointerdown / touchstart immediate zero-delay response)
  function bindActionBtn(btn, handler) {
    if (!btn) return;
    let lastFireMs = -500;
    const fire = (e) => {
      e.preventDefault();
      e.stopPropagation();
      const now = performance.now();
      if (now - lastFireMs < 110) return;
      lastFireMs = now;
      enableTouchMode();
      onUserGesture?.();
      handler?.();
    };
    btn.addEventListener('touchstart', fire, { passive: false, signal });
    btn.addEventListener('click', fire, { signal });
  }

  bindActionBtn(rotateBtn, () => {
    tryLockLandscapeFullscreen();
  });
  bindActionBtn(btnInteract, () => onInteract?.());
  bindActionBtn(btnAerialExit, () => onToggleAerial?.());
  bindActionBtn(btnShard, () => {
    const now = performance.now();
    if ((hudState.shardCooldown || 0) > 0.02 || now < localShardCooldownUntil) return;
    const res = onThrowShard?.();
    if (res !== false) {
      localShardCooldownUntil = now + 4500;
      refreshDomVisibility();
      if (shardCooldownTimer) clearTimeout(shardCooldownTimer);
      shardCooldownTimer = setTimeout(() => {
        shardCooldownTimer = 0;
        refreshDomVisibility();
      }, 4550);
    }
  });
  bindActionBtn(btnCrouch, () => onToggleCrouch?.());
  bindActionBtn(btnJump, () => onJump?.());
  bindActionBtn(btnLantern, () => onToggleLantern?.());

  // Dynamic coarse-pointer / orientation listeners (strictly preserving PC isolation!)
  window.addEventListener(
    'pointerdown',
    (e) => {
      if (e.pointerType === 'touch') {
        enableTouchMode();
        onUserGesture?.();
      }
    },
    { passive: true, capture: true, signal }
  );

  if (coarseMq && typeof coarseMq.addEventListener === 'function') {
    coarseMq.addEventListener(
      'change',
      (e) => {
        if (e.matches) {
          touchActive = true;
        } else if (fineHoverMq && fineHoverMq.matches) {
          touchActive = false;
          resetActiveTouches();
        }
        refreshDomVisibility();
      },
      { signal }
    );
  }

  window.addEventListener('resize', refreshDomVisibility, { passive: true, signal });
  window.addEventListener('orientationchange', refreshDomVisibility, { passive: true, signal });
  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.hidden) resetActiveTouches();
    },
    { signal }
  );

  refreshDomVisibility();

  // Keep references to optional callbacks so future mobile drawer extensions remain wired cleanly
  const _optionalCallbacks = {
    onOpenMap,
    onOpenClues,
    onOpenMenu,
    onToggleAudio,
    onToggleQuality,
  };
  void _optionalCallbacks;

  return {
    isTouchActive: () => touchActive,
    isPortraitBlocked: () => Boolean(touchActive && portraitBlocked),
    tryLockLandscapeFullscreen,
    getAnalogMove() {
      if (!touchActive || portraitBlocked) {
        analogOut.right = 0;
        analogOut.forward = 0;
        analogOut.magnitude = 0;
        analogOut.sprinting = false;
      }
      return analogOut;
    },
    consumeLookDelta() {
      const now = performance.now();
      const dtSec = lastConsumeTs > 0 ? Math.min(0.05, Math.max(0.001, (now - lastConsumeTs) * 0.001)) : 0.016;
      lastConsumeTs = now;

      if (!touchActive || portraitBlocked) {
        accumLookDX = 0;
        accumLookDY = 0;
        inertiaVelX = 0;
        inertiaVelY = 0;
        lookOut.yawDelta = 0;
        lookOut.pitchDelta = 0;
        return lookOut;
      }

      let dx = accumLookDX;
      let dy = accumLookDY;
      accumLookDX = 0;
      accumLookDY = 0;

      // Short critically-damped 38ms release micro-inertia when thumb lifts mid-flick
      if (lookTouchId === null && (Math.abs(inertiaVelX) > 0.08 || Math.abs(inertiaVelY) > 0.08)) {
        const decay = Math.exp(-dtSec / 0.038);
        inertiaVelX *= decay;
        inertiaVelY *= decay;
        dx += inertiaVelX * 0.55;
        dy += inertiaVelY * 0.55;
        if (Math.abs(inertiaVelX) <= 0.08) inertiaVelX = 0;
        if (Math.abs(inertiaVelY) <= 0.08) inertiaVelY = 0;
      }

      // Signed Three.js YXZ Euler radian deltas: swipe right (dx > 0) -> negative euler.y (turn right); swipe up (dy < 0) -> positive euler.x (look up)
      lookOut.yawDelta = -dx * LOOK_RAD_PER_PX;
      lookOut.pitchDelta = -dy * LOOK_RAD_PER_PX;
      return lookOut;
    },
    consumeAerialGesture() {
      if (!touchActive || portraitBlocked) {
        accumAerialOrbit = 0;
        accumAerialZoom = 0;
        aerialOut.orbitDelta = 0;
        aerialOut.zoomDelta = 0;
        return aerialOut;
      }
      aerialOut.orbitDelta = accumAerialOrbit;
      aerialOut.zoomDelta = accumAerialZoom;
      accumAerialOrbit = 0;
      accumAerialZoom = 0;
      return aerialOut;
    },
    setShardCooldown(ratio = 0) {
      const nextRatio = Math.max(0, Math.min(1, Number(ratio) || 0));
      if (Math.abs((hudState.shardCooldown || 0) - nextRatio) > 0.015 || nextRatio === 0) {
        hudState.shardCooldown = nextRatio;
        if (nextRatio <= 0.01) localShardCooldownUntil = 0;
        refreshDomVisibility();
      }
    },
    syncHudState(next = {}) {
      if (next.hasCandidate !== undefined) hudState.hasCandidate = Boolean(next.hasCandidate);
      if (next.promptText !== undefined) hudState.promptText = String(next.promptText || '');
      if (next.isCrouched !== undefined) hudState.isCrouched = Boolean(next.isCrouched);
      if (next.lanternOn !== undefined) hudState.lanternOn = Boolean(next.lanternOn);
      if (next.isAerial !== undefined) hudState.isAerial = Boolean(next.isAerial);
      if (next.isModalOpen !== undefined) hudState.isModalOpen = Boolean(next.isModalOpen);
      if (next.isEditorOpen !== undefined) hudState.isEditorOpen = Boolean(next.isEditorOpen);
      if (next.audioOn !== undefined) hudState.audioOn = Boolean(next.audioOn);
      if (next.qualityLabel !== undefined) hudState.qualityLabel = String(next.qualityLabel || '');
      if (next.shardCooldown !== undefined) {
        hudState.shardCooldown = Math.max(0, Math.min(1, Number(next.shardCooldown) || 0));
      }
      refreshDomVisibility();
    },
    setVisible(vis) {
      layerVisible = Boolean(vis);
      if (!layerVisible) resetActiveTouches();
      refreshDomVisibility();
    },
    dispose() {
      if (shardCooldownTimer) {
        clearTimeout(shardCooldownTimer);
        shardCooldownTimer = 0;
      }
      resetActiveTouches();
      abortCtrl.abort();
      document.documentElement.classList.remove('is-mobile-touch', 'is-mobile-portrait');
      rotateOverlay?.remove?.();
      touchLayer?.remove?.();
    },
  };
}
