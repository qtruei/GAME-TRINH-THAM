import { PERF_LOD_CONFIG } from '../config/villageArtConfig.js';

const CORE_STYLE_ID = 'mobile-controls-core-css';
const JOY_MAX_RADIUS_PX = 48;
const JOY_KNOB_TRAVEL_PX = 28;
const JOY_DEADZONE = 0.10;
const JOY_SPRINT_THRESHOLD = 0.80;
const LOOK_YAW_RAD_PER_PX = 0.0058;
const LOOK_PITCH_RAD_PER_PX = 0.0044;
const TOUCH_SENS_STORAGE_KEY = 'vu-dai-touch-sens';
const TOUCH_SENS_DEFAULT = 1.35;
const TOUCH_SENS_MIN = 0.5;
const TOUCH_SENS_MAX = 3.0;
const AERIAL_ORBIT_RAD_PER_PX = 0.0062;
const AERIAL_ZOOM_M_PER_PX = 0.36;

function readSavedTouchSens() {
  try {
    const raw = Number(localStorage.getItem(TOUCH_SENS_STORAGE_KEY));
    if (Number.isFinite(raw) && raw >= TOUCH_SENS_MIN && raw <= TOUCH_SENS_MAX) {
      return Math.round(raw * 20) / 20;
    }
  } catch { /* ignore storage restrictions */ }
  return TOUCH_SENS_DEFAULT;
}

function writeSavedTouchSens(val) {
  try {
    localStorage.setItem(TOUCH_SENS_STORAGE_KEY, String(val));
  } catch { /* ignore storage restrictions */ }
}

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
      top: calc(98px + env(safe-area-inset-top, 0px));
      bottom: 0;
      width: 44vw;
      pointer-events: auto;
      touch-action: none;
    }
    .mobile-look-zone {
      position: fixed;
      right: 0;
      top: calc(98px + env(safe-area-inset-top, 0px));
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
      --joy-edge-left: calc(62px + env(safe-area-inset-left, 0px));
      --joy-edge-bottom: calc(62px + env(safe-area-inset-bottom, 0px));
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
    html.is-mobile-touch .mobile-action-cluster .is-interact {
      position: absolute;
      right: 0;
      bottom: calc(100% + 10px);
      width: max-content;
      max-width: min(42vw, 224px);
      flex-direction: row;
      gap: 7px;
      padding: 9px 14px;
      border-radius: 24px;
      font-size: 12px;
      line-height: 1.35;
    }
    .mobile-interact-text {
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
      white-space: normal;
    }
    .mobile-seal-btn.is-interact svg { flex: none; }
    @media (max-height: 430px) {
      html.is-mobile-touch .mobile-joy-base {
        width: 96px;
        height: 96px;
        left: calc(18px + env(safe-area-inset-left, 0px));
        bottom: calc(14px + env(safe-area-inset-bottom, 0px));
      }
      html.is-mobile-touch .mobile-joy-knob {
        width: 40px;
        height: 40px;
        margin-left: -20px;
        margin-top: -20px;
      }
      html.is-mobile-touch .mobile-action-cluster {
        bottom: calc(12px + env(safe-area-inset-bottom, 0px));
        right: calc(12px + env(safe-area-inset-right, 0px));
        gap: 7px;
      }
      html.is-mobile-touch .mobile-seal-btn {
        min-width: 46px;
        min-height: 46px;
        font-size: 0.62rem;
      }
    }
    .mobile-sens-control {
      display: none;
      margin: 10px 0 6px;
      padding: 8px 12px;
      border-radius: 6px;
      background: rgba(24, 18, 12, 0.9);
      border: 1px solid rgba(196, 154, 82, 0.45);
      color: #f3e4c8;
      font-size: 13px;
    }
    html.is-mobile-touch #start-overlay:not(.is-boot-mode) .mobile-sens-control {
      display: block;
    }
    .mobile-sens-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 6px;
      font-weight: 600;
    }
    .mobile-sens-val {
      color: #f2c572;
      font-variant-numeric: tabular-nums;
    }
    .mobile-sens-slider {
      width: 100%;
      height: 28px;
      accent-color: #dfb05b;
      cursor: pointer;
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
  };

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
  const btnCrouch = touchLayer.querySelector('[data-mobile-action="crouch"]');
  const btnJump = touchLayer.querySelector('[data-mobile-action="jump"]');
  const btnLantern = touchLayer.querySelector('[data-mobile-action="lantern"]');

  let moveTouchId = null;
  let joyOriginX = 0;
  let joyOriginY = 0;

  let lookTouchId = null;
  let lastLookX = 0;
  let lastLookY = 0;
  let lastLookTs = 0;
  let accumLookDX = 0;
  let accumLookDY = 0;
  let inertiaVelX = 0;
  let inertiaVelY = 0;
  let lastConsumeTs = 0;
  let touchSensitivity = readSavedTouchSens();

  // Mount mobile-only touch sensitivity slider in Pause Menu (hidden on desktop PC)
  const pauseDialog = document.querySelector('#start-overlay .parchment-dialog');
  const pauseActions = pauseDialog?.querySelector('.dialog-actions');
  let sensControlEl = document.getElementById('mobile-sens-control');
  if (pauseDialog && pauseActions && !sensControlEl) {
    sensControlEl = document.createElement('div');
    sensControlEl.id = 'mobile-sens-control';
    sensControlEl.className = 'mobile-sens-control';
    sensControlEl.innerHTML = `
      <div class="mobile-sens-head">
        <label for="mobile-sens-slider">Độ nhạy cảm ứng xoay góc nhìn</label>
        <span id="mobile-sens-val" class="mobile-sens-val">${touchSensitivity.toFixed(2).replace('.', ',')}×</span>
      </div>
      <input id="mobile-sens-slider" class="mobile-sens-slider" type="range" min="${TOUCH_SENS_MIN}" max="${TOUCH_SENS_MAX}" step="0.05" value="${touchSensitivity}" />
    `;
    pauseDialog.insertBefore(sensControlEl, pauseActions);
    const sliderEl = sensControlEl.querySelector('#mobile-sens-slider');
    const valEl = sensControlEl.querySelector('#mobile-sens-val');
    sliderEl?.addEventListener('input', () => {
      const next = Math.max(TOUCH_SENS_MIN, Math.min(TOUCH_SENS_MAX, Number(sliderEl.value) || TOUCH_SENS_DEFAULT));
      touchSensitivity = Math.round(next * 20) / 20;
      writeSavedTouchSens(touchSensitivity);
      if (valEl) valEl.textContent = `${touchSensitivity.toFixed(2).replace('.', ',')}×`;
    }, { signal });
  }

  // Aerial 1-finger orbit + 2-finger pinch zoom state
  const aerialTouches = new Map();
  let prevPinchDist = 0;
  let accumAerialOrbit = 0;
  let accumAerialZoom = 0;

  // Keep input synchronous, coalesce high-frequency touch events into one DOM update.
  let knobFrame = 0, knobX = 0, knobY = 0;
  function paintKnob() {
    knobFrame = 0;
    if (joyKnob) joyKnob.style.transform = `translate3d(${knobX.toFixed(1)}px, ${knobY.toFixed(1)}px, 0px)`;
    joyBase?.classList.toggle('is-sprinting', analogOut.sprinting);
  }
  function cancelKnobPaint() {
    if (knobFrame) cancelAnimationFrame(knobFrame);
    knobFrame = 0;
  }
  signal.addEventListener('abort', cancelKnobPaint, { once: true });

  function resetActiveTouches() {
    cancelKnobPaint();
    lastConsumeTs = 0;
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

  // Move the original controls, keeping their listeners and live inventory counts.
  const belt = document.getElementById('survival-belt');
  const mapButton = document.getElementById('btn-map');
  const menuButton = document.getElementById('btn-pause-menu');
  const beltParent = belt?.parentElement;
  const bagButton = document.createElement('button');
  bagButton.type = 'button';
  bagButton.id = 'btn-quick-bag';
  bagButton.className = 'status-pill interactive-pill';
  bagButton.textContent = 'Túi';
  bagButton.setAttribute('aria-controls', 'survival-belt');
  bagButton.setAttribute('aria-expanded', 'false');
  let bagMobile = false;
  function closeBag() {
    if (!belt?.classList.contains('is-open')) return;
    belt.classList.remove('is-open');
    bagButton.setAttribute('aria-expanded', 'false');
  }
  function quickBag(mobile) {
    if (mobile === bagMobile || !beltParent || !menuButton || !mapButton) return;
    closeBag();
    bagMobile = mobile;
    if (mobile) {
      mapButton.before(bagButton);
      menuButton.after(belt);
      belt.prepend(mapButton);
    } else {
      bagButton.replaceWith(mapButton);
      beltParent.append(belt);
    }
  }
  bagButton.addEventListener('click', () => {
    const open = belt.classList.toggle('is-open');
    bagButton.setAttribute('aria-expanded', String(open));
  }, {signal});
  document.addEventListener('pointerdown', event => {
    if (bagMobile && !bagButton.contains(event.target) && !belt.contains(event.target)) closeBag();
  }, {capture:true,signal});
  belt?.addEventListener('click', event => {
    if (bagMobile && event.target.closest('button')) closeBag();
  }, {capture:true,signal});
  window.addEventListener('blur', closeBag, {signal});

  function refreshDomVisibility() {
    quickBag(touchActive);
    if (!layerVisible || hudState.isModalOpen || window.innerHeight > window.innerWidth) closeBag();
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
    if ((!shouldShowControls && !touchLayer.classList.contains('is-hidden')) ||
        touchLayer.classList.contains('is-aerial') !== Boolean(hudState.isAerial)) {
      resetActiveTouches();
    }
    touchLayer.setAttribute('aria-hidden', String(!shouldShowControls));
    touchLayer.classList.toggle('is-hidden', !shouldShowControls);
    touchLayer.classList.toggle('is-aerial', Boolean(hudState.isAerial));

    if (btnAerialExit) btnAerialExit.classList.toggle('hidden', !hudState.isAerial);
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
        if (interactTextEl.textContent !== raw) {
          interactTextEl.textContent = raw;
          btnInteract.setAttribute('aria-label', raw);
        }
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
        await screen.orientation.lock('landscape');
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
    const travel = clamped * JOY_KNOB_TRAVEL_PX / JOY_MAX_RADIUS_PX;
    knobX = dx * inv * travel;
    knobY = dy * inv * travel;
    if (!knobFrame) knobFrame = requestAnimationFrame(paintKnob);

    const norm = clamped / JOY_MAX_RADIUS_PX;
    if (norm <= JOY_DEADZONE) {
      analogOut.right = 0;
      analogOut.forward = 0;
      analogOut.magnitude = 0;
      analogOut.sprinting = false;
      return;
    }

    const remapped = Math.min(1.0, (norm - JOY_DEADZONE) / (1.0 - JOY_DEADZONE));
    const ux = dx * inv;
    const uy = -dy * inv; // Screen up (-Y) => +1 forward
    analogOut.right = +(ux * remapped).toFixed(4);
    analogOut.forward = +(uy * remapped).toFixed(4);
    analogOut.magnitude = +remapped.toFixed(4);
    analogOut.sprinting = norm >= JOY_SPRINT_THRESHOLD && uy > 0.25;
  }

  // Left floating analog thumbstick listeners
  joyZone.addEventListener(
    'touchstart',
    (e) => {
      enableTouchMode();
      onUserGesture?.();
      if (touchLayer.classList.contains('is-hidden') || hudState.isAerial || moveTouchId !== null) return;
      const t = e.changedTouches[0];
      if (!t) return;
      e.preventDefault();
      moveTouchId = t.identifier;
      // Clamp only the drawing: a tap near a screen edge must never start a sprint.
      joyOriginX = t.clientX;
      joyOriginY = t.clientY;
      if (joyBase) {
        joyBase.style.left = `calc(clamp(var(--joy-edge-left), ${joyOriginX}px, 38vw) - 56px)`;
        joyBase.style.top = `calc(clamp(115px, ${joyOriginY}px, 100dvh - var(--joy-edge-bottom)) - 56px)`;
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
        cancelKnobPaint();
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
    if (touchLayer.classList.contains('is-hidden') || portraitBlocked || hudState.isModalOpen || hudState.isEditorOpen) return;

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
      lastLookTs = performance.now();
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
        const nowTs = performance.now();
        const moveDtMs = Math.max(4, Math.min(48, nowTs - (lastLookTs || nowTs - 16)));
        const dx = t.clientX - lastLookX;
        const dy = t.clientY - lastLookY;
        lastLookX = t.clientX;
        lastLookY = t.clientY;
        lastLookTs = nowTs;
        // Subtle velocity-based flick acceleration: precise slow aim, snappy 180° turns
        const speedPxPerMs = Math.hypot(dx, dy) / moveDtMs;
        const flickBoost = 1.0 + Math.min(0.85, speedPxPerMs * 0.42);
        const scaledDX = dx * flickBoost;
        const scaledDY = dy * flickBoost;
        accumLookDX += scaledDX;
        accumLookDY += scaledDY;
        // Store normalized px/frame (16ms baseline) so release inertia is identical on 60Hz & 120Hz phones
        const normScale = 16 / moveDtMs;
        inertiaVelX = Math.max(-42, Math.min(42, scaledDX * normScale));
        inertiaVelY = Math.max(-42, Math.min(42, scaledDY * normScale));
        break;
      }
    }
  }

  function handleLookTouchEnd(e) {
    if (hudState.isAerial) {
      for (let i = 0; i < e.changedTouches.length; i++) {
        aerialTouches.delete(e.changedTouches[i].identifier);
      }
      prevPinchDist = 0;
    }
    if (lookTouchId === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === lookTouchId) {
        lookTouchId = null;
        if (e.type === 'touchcancel') {
          accumLookDX = accumLookDY = inertiaVelX = inertiaVelY = 0;
        }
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
  window.addEventListener('orientationchange', () => {
    resetActiveTouches();
    refreshDomVisibility();
  }, { passive: true, signal });
  window.addEventListener('blur', resetActiveTouches, { signal });
  window.addEventListener('pagehide', resetActiveTouches, { signal });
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

      // Short critically-damped 52ms release micro-inertia when thumb lifts mid-flick
      if (lookTouchId === null && (Math.abs(inertiaVelX) > 0.08 || Math.abs(inertiaVelY) > 0.08)) {
        const decay = Math.exp(-dtSec / 0.052);
        inertiaVelX *= decay;
        inertiaVelY *= decay;
        const stepRatio = Math.min(1.5, dtSec / 0.016);
        dx += inertiaVelX * 0.48 * stepRatio;
        dy += inertiaVelY * 0.48 * stepRatio;
        if (Math.abs(inertiaVelX) <= 0.08) inertiaVelX = 0;
        if (Math.abs(inertiaVelY) <= 0.08) inertiaVelY = 0;
      }

      // Signed Three.js YXZ Euler radian deltas with user-adjustable sensitivity multiplier
      lookOut.yawDelta = -dx * LOOK_YAW_RAD_PER_PX * touchSensitivity;
      lookOut.pitchDelta = -dy * LOOK_PITCH_RAD_PER_PX * touchSensitivity;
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
      refreshDomVisibility();
    },
    setVisible(vis) {
      layerVisible = Boolean(vis);
      if (!layerVisible) resetActiveTouches();
      refreshDomVisibility();
    },
    dispose() {
      quickBag(false);
      bagButton.remove();
      resetActiveTouches();
      abortCtrl.abort();
      document.documentElement.classList.remove('is-mobile-touch', 'is-mobile-portrait');
      rotateOverlay?.remove?.();
      touchLayer?.remove?.();
    },
  };
}
