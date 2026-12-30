import { VILLAGE_PONDS } from '../config/villageConfig.js';
import { createAudioDirector, resolveMusicStateFromContext } from './audioDirector.js';
import { AUDIO_RANGE_PRESETS, computeDistanceAttenuation } from './spatialAttenuation.js';

const AUDIO_MIXER_STORAGE_KEY = 'vudai_audio_mixer_v1';

function readStoredMixerVolumes() {
  const defaults = { music: 0.75, ambience: 0.85, sfx: 1.0 };
  try {
    if (typeof localStorage === 'undefined') return defaults;
    const raw = localStorage.getItem(AUDIO_MIXER_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    const clamp = (v, fallback) => {
      const n = Number(v);
      return Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : fallback;
    };
    return {
      music: clamp(parsed?.music, defaults.music),
      ambience: clamp(parsed?.ambience, defaults.ambience),
      sfx: clamp(parsed?.sfx, defaults.sfx),
    };
  } catch {
    return defaults;
  }
}

function saveStoredMixerVolumes(vols) {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(AUDIO_MIXER_STORAGE_KEY, JSON.stringify(vols));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

/**
 * Hybrid Northern Vietnamese Rural Horror Soundscape with 3D Binaural HRTF Spatialization,
 * 4-Bus Mixing (Music / Ambience / SFX / Voice), 2D/3D Wall Occlusion, 9-Surface Footsteps,
 * Water Immersion, and 7-Zone Ambient + 10-State Adaptive Music Director.
 */
export function createVillageAudio() {
  /** @type {AudioContext | null} */
  let ctx = null;
  /** @type {GainNode | null} */
  let outputGain = null;
  /** @type {GainNode | null} */
  let worldDuckGain = null;
  /** @type {BiquadFilterNode | null} */
  let underwaterFilter = null;
  /** @type {GainNode | null} */
  let musicBusGain = null;
  /** @type {GainNode | null} */
  let ambienceBusGain = null;
  /** @type {GainNode | null} */
  let sfxBusGain = null;
  /** @type {GainNode | null} */
  let masterGain = null;
  /** @type {BiquadFilterNode | null} */
  let windFilterNode = null;
  /** @type {GainNode | null} */
  let windGainNode = null;
  const busVolumes = readStoredMixerVolumes();
  let pauseMenuOpen = false;
  function mixedVolume(bus) {
    const factor = !pauseMenuOpen ? 1 : bus === 'music' ? 0.30 : bus === 'ambience' ? 0.20 : 1;
    return busVolumes[bus] * factor;
  }
  function setPauseMenuOpen(open) {
    if (pauseMenuOpen === open) return;
    pauseMenuOpen = open;
    if (!ctx) return;
    const now = ctx.currentTime;
    const fade = open ? 0.08 : 0.16;
    musicBusGain?.gain.setTargetAtTime(mixedVolume('music'), now, fade);
    ambienceBusGain?.gain.setTargetAtTime(mixedVolume('ambience'), now, fade);
  }
  let isMuted = false;
  let isVoiceDucked = false;
  let isStarted = false;
  let stepAccumulator = 0;
  let wetClothesRemainSec = 0;
  let nextWetDripAt = 0;
  let underwaterEndAt = 0;
  let surfaceGaspTimer = 0;
  const isMobileLike =
    typeof window !== 'undefined' &&
    Boolean(window.matchMedia?.('(pointer: coarse)')?.matches || (navigator?.maxTouchPoints || 0) > 1);
  const maxActiveClips = isMobileLike ? 12 : 20;
  const lowPriorityClipLimit = Math.max(4, maxActiveClips - 4);
  // Seconds in village-v1.mp3. Keep the quiet gaps between clips out of playback.
  const clips = {
    grass: [0, .51], mudA: [.61, .72], mudB: [1.43, .79],
    wadeA: [2.32, .97], wadeB: [3.39, .98], strokeA: [4.47, 1.3],
    strokeB: [5.87, 1.66], splash: [7.63, 1.02], open: [8.75, 1.17],
    close: [10.02, 1.13], boltOut: [11.25, .76], boltIn: [12.12, .83],
    dip: [13.05, .63],
  };
  let recordings = null, recordingRequest = null;
  let wetStep = 0, swimStroke = 0;
  const activeClips = new Set();
  async function loadRecordings(context) {
    const request = new AbortController();
    recordingRequest = request;
    try {
      const response = await fetch('/audio/foley/village-v1.mp3', { signal: request.signal });
      if (!response.ok) return;
      const buffer = await context.decodeAudioData(await response.arrayBuffer());
      if (context === ctx && buffer.duration >= 13.68) recordings = buffer;
    } catch {
      // Offline, aborted session or unsupported decoder: retain synthesized effects.
    }
  }

  function playClip(name, volume, dest = masterGain, delay = 0, rate = 1, priority = 1, pan = 0) {
    if (!recordings || !ctx || !dest || isMuted) return false;
    const cap = priority <= 0 ? lowPriorityClipLimit : maxActiveClips;
    if (activeClips.size >= cap) return true; // Don't start a fallback on overload.
    const entry = clips[name];
    if (!entry) return false;
    const [offset, duration] = entry;
    const source = ctx.createBufferSource();
    const gain = ctx.createGain();
    source.buffer = recordings;
    source.playbackRate.value = rate;
    gain.gain.value = volume;
    let panner = null;
    if (pan !== 0 && typeof ctx.createStereoPanner === 'function') {
      panner = ctx.createStereoPanner();
      panner.pan.value = Math.max(-1, Math.min(1, pan));
      source.connect(panner);
      panner.connect(gain);
    } else {
      source.connect(gain);
    }
    gain.connect(dest);
    activeClips.add(source);
    source.onended = () => {
      activeClips.delete(source);
      source.disconnect();
      if (panner) panner.disconnect();
      gain.disconnect();
    };
    source.start(ctx.currentTime + delay, offset, duration);
    return true;
  }
  let nextBambooClapAt = 5.5;
  let nextCricketAt = 1.5;
  let nextFrogAt = 4.0;
  let nextOwlHootAt = 10.5;

  const listenerPos = { x: 15.0, y: 1.7, z: 58.0 };
  const watchmanPos = { x: -11.0, y: 1.5, z: 15.0 };

  const OWL_PERCHES = [
    { x: 15.2, y: 8.5, z: 58.0 },   // Tán đa Cổng Làng
    { x: 22.0, y: 9.2, z: -12.0 },  // Mái Đình Vũ Đại
    { x: -60.5, y: 6.8, z: -6.5 },  // Lò Gạch Cũ Bỏ Hoang
    { x: 24.5, y: 6.2, z: -58.5 },  // Miếu Thổ Thần Cổ
    { x: 80.9, y: 7.4, z: -42.0 },  // Lò Gạch Đồng Lúa
  ];

  // Pre-baked zero-hitch AudioBuffer caches & reusable HRTF PannerNode pool (with occlusion LowPass)
  const HRTF_POOL_SIZE = isMobileLike ? 8 : 12;
  /** @type {Array<{ panner: PannerNode, filter: BiquadFilterNode, gain: GainNode, busyUntil: number, destBus: AudioNode | null }>} */
  const hrtfPool = [];
  let hrtfCursor = 0;

  let footstepBrickBufs = [];
  let footstepWoodBufs = [];
  let footstepDirtBufs = [];
  let footstepLeavesBufs = [];
  let footstepGravelBufs = [];
  let footstepVarIdx = 0;
  let paperRustleBuf = null;
  let waterSplashBufs = [];
  let splashVarIdx = 0;
  let dogBreathBufs = [];
  let thunderBufs = [];
  let thunderShortFallbackBuf = null;
  let thunderBakeTimer = 0;
  let silentUnlockBuf = null;
  let lifecycleAbort = null;
  let prologueMusicState = null;
  let lastBreathEndTime = 0;

  function playSilentUnlockPulse() {
    if (!ctx) return;
    try {
      if (!silentUnlockBuf) {
        silentUnlockBuf = ctx.createBuffer(1, 1, ctx.sampleRate);
      }
      const src = ctx.createBufferSource();
      src.buffer = silentUnlockBuf;
      src.connect(ctx.destination);
      src.onended = () => {
        src.disconnect();
      };
      src.start(0);
    } catch {
      // Ignore transient WebKit unlock pulse errors
    }
  }

  function resumeIfSuspendedOrInterrupted() {
    if (!ctx) return;
    if (ctx.state === 'suspended' || ctx.state === 'interrupted') {
      ctx.resume().catch(() => {});
    }
  }

  function attachMobileLifecycleAutoResume() {
    if (lifecycleAbort || typeof window === 'undefined' || typeof document === 'undefined') return;
    lifecycleAbort = new AbortController();
    const { signal } = lifecycleAbort;
    const onResumeGesture = () => {
      if (!ctx || isMuted) return;
      if (ctx.state === 'suspended' || ctx.state === 'interrupted') {
        playSilentUnlockPulse();
        ctx.resume().catch(() => {});
      }
    };
    window.addEventListener('touchend', onResumeGesture, { passive: true, capture: true, signal });
    window.addEventListener('pointerup', onResumeGesture, { passive: true, capture: true, signal });
    document.addEventListener(
      'visibilitychange',
      () => {
        if (!document.hidden) resumeIfSuspendedOrInterrupted();
      },
      { signal }
    );
  }

  // 30Hz dirty-checked WebAudio listener state (prevents 1,296/s AudioParamTimeline flooding)
  let lastListenerSyncMs = -100;
  let lastLx = NaN;
  let lastLy = NaN;
  let lastLz = NaN;
  let lastFx = NaN;
  let lastFy = NaN;
  let lastFz = NaN;
  let lastUx = NaN;
  let lastUy = NaN;
  let lastUz = NaN;

  // Zero-GC scratch objects for 30Hz HRTF distance & occlusion updates
  const _slotAttenOpts = { refDistance: 2.0, maxDistance: 16.0, power: 1.75, minLowpassHz: 1400 };
  const _slotAttenOut = { dist: 0, inRange: true, gain: 1.0, airLowpassHz: 20000, normDist: 0 };
  const _slotOccOut = { occluded: false, lowpassHz: 20000, gainScale: 1.0 };

  function applySlotAttenuation(slot, now, smooth = false) {
    _slotAttenOpts.refDistance = slot.refDist;
    _slotAttenOpts.maxDistance = slot.maxDist;
    _slotAttenOpts.power = slot.power;
    _slotAttenOpts.minLowpassHz = slot.minLowpassHz;
    const atten = computeDistanceAttenuation(
      slot.wx - listenerPos.x,
      slot.wy - listenerPos.y,
      slot.wz - listenerPos.z,
      _slotAttenOpts,
      _slotAttenOut
    );
    let occLowpassHz = 20000;
    let occGainScale = 1.0;
    if (slot.occlusionOverride === true) {
      occLowpassHz = 760;
      occGainScale = 0.52;
    } else if (slot.occlusionOverride !== false) {
      const occ = director.evaluateOcclusion(slot.wx, slot.wy, slot.wz, _slotOccOut);
      occLowpassHz = occ.lowpassHz;
      occGainScale = occ.gainScale;
    }
    const targetGain = atten.inRange ? atten.gain * occGainScale : 0.0;
    const targetFreq = Math.min(atten.airLowpassHz, occLowpassHz);
    if (!atten.inRange) {
      // Hard zero cutoff beyond maxDistance (exact 0.0 with click-free short linear ramp)
      if (slot.gain.gain.cancelScheduledValues) slot.gain.gain.cancelScheduledValues(now);
      if (smooth && slot.gain.gain.linearRampToValueAtTime && slot.gain.gain.setValueAtTime) {
        const curG = Number.isFinite(slot.gain.gain.value) ? Math.max(0, slot.gain.gain.value) : 0;
        slot.gain.gain.setValueAtTime(curG, now);
        slot.gain.gain.linearRampToValueAtTime(0.0, now + 0.03);
      } else if (slot.gain.gain.setValueAtTime) {
        slot.gain.gain.setValueAtTime(0.0, now);
      } else {
        slot.gain.gain.value = 0.0;
      }
      if (slot.filter.frequency.setTargetAtTime && smooth) {
        slot.filter.frequency.setTargetAtTime(targetFreq, now, 0.04);
      } else if (slot.filter.frequency.setValueAtTime) {
        slot.filter.frequency.setValueAtTime(targetFreq, now);
      }
    } else if (smooth && slot.filter.frequency.setTargetAtTime && slot.gain.gain.setTargetAtTime) {
      slot.filter.frequency.setTargetAtTime(targetFreq, now, 0.04);
      slot.gain.gain.setTargetAtTime(targetGain, now, 0.04);
    } else {
      if (slot.filter.frequency.cancelScheduledValues) slot.filter.frequency.cancelScheduledValues(now);
      if (slot.gain.gain.cancelScheduledValues) slot.gain.gain.cancelScheduledValues(now);
      slot.filter.frequency.setValueAtTime(targetFreq, now);
      slot.gain.gain.setValueAtTime(targetGain, now);
    }
    return atten;
  }

  function acquireHrtfPanner(
    wx,
    wy,
    wz,
    refDist = 2.0,
    maxDist = 16.0,
    powerOrRolloff = 1.75,
    holdSec = 0.5,
    targetBus = null,
    occlusionOverride = null
  ) {
    const fallbackBus = targetBus || masterGain;
    if (!ctx || !fallbackBus || hrtfPool.length === 0) return fallbackBus;
    const effPower = Number.isFinite(powerOrRolloff) ? Math.max(1.2, powerOrRolloff) : 1.75;
    // Hard distance cull BEFORE acquiring an HRTF slot or creating any AudioNodes!
    _slotAttenOpts.refDistance = refDist;
    _slotAttenOpts.maxDistance = maxDist;
    _slotAttenOpts.power = effPower;
    _slotAttenOpts.minLowpassHz = 1400;
    const initialAtten = computeDistanceAttenuation(
      wx - listenerPos.x,
      wy - listenerPos.y,
      wz - listenerPos.z,
      _slotAttenOpts,
      _slotAttenOut
    );
    if (!initialAtten.inRange) {
      return null;
    }
    const now = ctx.currentTime;
    let chosen = null;
    for (let i = 0; i < hrtfPool.length; i++) {
      const idx = (hrtfCursor + i) % hrtfPool.length;
      if (hrtfPool[idx].busyUntil <= now) {
        chosen = hrtfPool[idx];
        hrtfCursor = (idx + 1) % hrtfPool.length;
        break;
      }
    }
    if (!chosen) {
      chosen = hrtfPool[hrtfCursor];
      hrtfCursor = (hrtfCursor + 1) % hrtfPool.length;
    }
    chosen.busyUntil = now + holdSec;
    chosen.wx = wx;
    chosen.wy = wy;
    chosen.wz = wz;
    chosen.refDist = refDist;
    chosen.maxDist = maxDist;
    chosen.power = effPower;
    chosen.minLowpassHz = 1400;
    chosen.occlusionOverride = occlusionOverride;

    const panner = chosen.panner;
    // Pure 3D HRTF directional panning; exact bounded rolloff-to-zero is driven by chosen.gain
    panner.distanceModel = 'linear';
    panner.refDistance = refDist;
    panner.maxDistance = maxDist;
    panner.rolloffFactor = 0.0;
    if (panner.positionX) {
      panner.positionX.setValueAtTime(wx, now);
      panner.positionY.setValueAtTime(wy, now);
      panner.positionZ.setValueAtTime(wz, now);
    } else {
      panner.setPosition(wx, wy, wz);
    }
    const desiredBus = targetBus || masterGain;
    if (desiredBus && chosen.destBus !== desiredBus) {
      try {
        chosen.gain.disconnect();
      } catch {
        // Ignore disconnect race
      }
      chosen.gain.connect(desiredBus);
      chosen.destBus = desiredBus;
    }
    applySlotAttenuation(chosen, now, false);
    return panner;
  }

  const director = createAudioDirector({
    getContext: () => ctx,
    getMusicBus: () => musicBusGain,
    getAmbienceBus: () => ambienceBusGain,
    acquireHrtfPanner,
    getListenerPos: () => listenerPos,
    getWindNodes: () => ({ windFilter: windFilterNode, windGain: windGainNode }),
    isMuted: () => isMuted,
  });

  function syncListener(camPos, camDir, camUp) {
    if (
      !camPos ||
      !Number.isFinite(camPos.x) ||
      !Number.isFinite(camPos.y) ||
      !Number.isFinite(camPos.z)
    ) {
      return;
    }
    listenerPos.x = camPos.x;
    listenerPos.y = camPos.y;
    listenerPos.z = camPos.z;
    if (!ctx || isMuted) return;

    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (nowMs - lastListenerSyncMs < 33.0) return;

    const dpx = camPos.x - lastLx;
    const dpy = camPos.y - lastLy;
    const dpz = camPos.z - lastLz;
    const posMoved = !(dpx * dpx + dpy * dpy + dpz * dpz < 0.000225);

    const hasFiniteOri = Boolean(
      camDir &&
        camUp &&
        Number.isFinite(camDir.x) &&
        Number.isFinite(camDir.y) &&
        Number.isFinite(camDir.z) &&
        Number.isFinite(camUp.x) &&
        Number.isFinite(camUp.y) &&
        Number.isFinite(camUp.z)
    );
    let oriMoved = false;
    if (hasFiniteOri) {
      const dfx = camDir.x - lastFx;
      const dfy = camDir.y - lastFy;
      const dfz = camDir.z - lastFz;
      const dux = camUp.x - lastUx;
      const duy = camUp.y - lastUy;
      const duz = camUp.z - lastUz;
      oriMoved = !(dfx * dfx + dfy * dfy + dfz * dfz + dux * dux + duy * duy + duz * duz < 0.0002);
    }

    if (!posMoved && !oriMoved) return;
    // Read the Web Audio clock only when scheduling an actual listener update.
    const t = ctx.currentTime;
    if (!Number.isFinite(t)) return;
    lastListenerSyncMs = nowMs;

    const l = ctx.listener;
    if (posMoved) {
      lastLx = camPos.x;
      lastLy = camPos.y;
      lastLz = camPos.z;
      if (l.positionX) {
        l.positionX.setTargetAtTime(camPos.x, t, 0.035);
        l.positionY.setTargetAtTime(camPos.y, t, 0.035);
        l.positionZ.setTargetAtTime(camPos.z, t, 0.035);
      } else {
        l.setPosition(camPos.x, camPos.y, camPos.z);
      }
      // Continuously update distance attenuation & air-absorption for all active 3D slots
      for (let i = 0; i < hrtfPool.length; i++) {
        const slot = hrtfPool[i];
        if (slot.busyUntil > t && Number.isFinite(slot.wx)) {
          applySlotAttenuation(slot, t, true);
        }
      }
    }
    if (oriMoved && hasFiniteOri) {
      lastFx = camDir.x;
      lastFy = camDir.y;
      lastFz = camDir.z;
      lastUx = camUp.x;
      lastUy = camUp.y;
      lastUz = camUp.z;
      if (l.forwardX) {
        l.forwardX.setTargetAtTime(camDir.x, t, 0.035);
        l.forwardY.setTargetAtTime(camDir.y, t, 0.035);
        l.forwardZ.setTargetAtTime(camDir.z, t, 0.035);
        l.upX.setTargetAtTime(camUp.x, t, 0.035);
        l.upY.setTargetAtTime(camUp.y, t, 0.035);
        l.upZ.setTargetAtTime(camUp.z, t, 0.035);
      } else {
        l.setOrientation(camDir.x, camDir.y, camDir.z, camUp.x, camUp.y, camUp.z);
      }
    }
  }

  function buildDecayingNoiseBuffer(audioCtx, durSec, decayFrac = 0.35, bellEnvelope = false) {
    const len = Math.max(64, Math.floor(audioCtx.sampleRate * durSec));
    const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const env = bellEnvelope
        ? Math.sin((i / len) * Math.PI) * Math.exp(-i / (len * decayFrac))
        : Math.exp(-i / (len * decayFrac));
      data[i] = (Math.random() * 2 - 1) * env;
    }
    return buf;
  }

  function scheduleAsyncThunderBake(audioCtx) {
    const dur = 3.85;
    const len = Math.floor(audioCtx.sampleRate * dur);
    const chunkSamples = 20000;
    let variantIdx = 0;
    let curBuf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
    let curData = curBuf.getChannelData(0);
    let sampleCursor = 0;
    let brown = 0;

    function pumpSlice() {
      if (!ctx || ctx !== audioCtx) return;
      const end = Math.min(len, sampleCursor + chunkSamples);
      const sr = audioCtx.sampleRate;
      const phaseSeed = variantIdx * 1.9;
      for (let i = sampleCursor; i < end; i++) {
        const sec = i / sr;
        const white = Math.random() * 2 - 1;
        brown = (brown + 0.045 * white) / 1.045;
        const crack = sec < 0.28 ? Math.exp(-sec * 14.0) * 0.85 : 0.0;
        const roll1 = Math.exp(-Math.pow((sec - 0.35) / 0.55, 2)) * 0.95;
        const roll2 = Math.exp(-Math.pow((sec - 1.15) / 0.95, 2)) * 0.62;
        const tail = Math.exp(-sec / 1.45) * 0.42;
        const flutter = 0.72 + 0.28 * Math.sin(sec * 19.0 + phaseSeed + Math.sin(sec * 7.3) * 2.0);
        curData[i] = (brown * 3.1 * (roll1 + roll2 + tail) + white * crack) * flutter;
      }
      sampleCursor = end;
      if (sampleCursor >= len) {
        thunderBufs.push(curBuf);
        variantIdx++;
        if (variantIdx < 2) {
          curBuf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
          curData = curBuf.getChannelData(0);
          sampleCursor = 0;
          brown = 0;
          thunderBakeTimer = setTimeout(pumpSlice, 8);
        } else {
          thunderBakeTimer = 0;
        }
      } else {
        thunderBakeTimer = setTimeout(pumpSlice, 8);
      }
    }

    thunderBakeTimer = setTimeout(pumpSlice, 12);
  }

  function ensureStarted() {
    if (isStarted) {
      resumeIfSuspendedOrInterrupted();
      return;
    }

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    ctx = new AudioCtx();
    outputGain = ctx.createGain();
    outputGain.gain.value = isMuted ? 0.0 : 1.0;
    outputGain.connect(ctx.destination);

    worldDuckGain = ctx.createGain();
    worldDuckGain.gain.value = isVoiceDucked ? 0.196 : 0.44;
    worldDuckGain.connect(outputGain);

    underwaterFilter = ctx.createBiquadFilter();
    underwaterFilter.type = 'lowpass';
    underwaterFilter.frequency.value = 20000;
    underwaterFilter.Q.value = 0.7;
    underwaterFilter.connect(worldDuckGain);

    musicBusGain = ctx.createGain();
    musicBusGain.gain.value = mixedVolume('music');
    musicBusGain.connect(worldDuckGain);

    ambienceBusGain = ctx.createGain();
    ambienceBusGain.gain.value = mixedVolume('ambience');
    ambienceBusGain.connect(underwaterFilter);

    sfxBusGain = ctx.createGain();
    sfxBusGain.gain.value = busVolumes.sfx;
    sfxBusGain.connect(underwaterFilter);

    masterGain = sfxBusGain;
    void loadRecordings(ctx);
    attachMobileLifecycleAutoResume();
    playSilentUnlockPulse();
    resumeIfSuspendedOrInterrupted();

    // Initialize reusable HRTF PannerNode pool with per-voice bounded distance & occlusion LowPass
    hrtfPool.length = 0;
    for (let i = 0; i < HRTF_POOL_SIZE; i++) {
      const panner = ctx.createPanner();
      panner.panningModel = 'HRTF';
      panner.distanceModel = 'linear';
      panner.refDistance = 2.0;
      panner.maxDistance = 16.0;
      panner.rolloffFactor = 0.0;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 20000;
      filter.Q.value = 0.75;
      const gain = ctx.createGain();
      gain.gain.value = 1.0;
      panner.connect(filter);
      filter.connect(gain);
      gain.connect(sfxBusGain);
      hrtfPool.push({
        panner,
        filter,
        gain,
        busyUntil: 0,
        destBus: sfxBusGain,
        wx: NaN,
        wy: 0,
        wz: NaN,
        refDist: 2.0,
        maxDist: 16.0,
        power: 1.75,
        minLowpassHz: 1400,
        occlusionOverride: null,
      });
    }

    // Pre-bake reusable transient SFX AudioBuffers once (0.0ms synthesis during gameplay!)
    footstepBrickBufs = [
      buildDecayingNoiseBuffer(ctx, 0.055, 0.35, false),
      buildDecayingNoiseBuffer(ctx, 0.052, 0.33, false),
    ];
    footstepWoodBufs = [
      buildDecayingNoiseBuffer(ctx, 0.068, 0.38, false),
      buildDecayingNoiseBuffer(ctx, 0.064, 0.36, false),
    ];
    footstepDirtBufs = [
      buildDecayingNoiseBuffer(ctx, 0.085, 0.35, false),
      buildDecayingNoiseBuffer(ctx, 0.082, 0.34, false),
    ];
    footstepLeavesBufs = [
      buildDecayingNoiseBuffer(ctx, 0.115, 0.42, true),
      buildDecayingNoiseBuffer(ctx, 0.105, 0.38, true),
    ];
    footstepGravelBufs = [
      buildDecayingNoiseBuffer(ctx, 0.095, 0.32, false),
      buildDecayingNoiseBuffer(ctx, 0.088, 0.30, false),
    ];

    {
      const pLen = Math.floor(ctx.sampleRate * 0.09);
      paperRustleBuf = ctx.createBuffer(1, pLen, ctx.sampleRate);
      const pData = paperRustleBuf.getChannelData(0);
      for (let i = 0; i < pLen; i++) {
        pData[i] = (Math.random() * 2 - 1) * Math.sin((i / pLen) * Math.PI);
      }
    }

    waterSplashBufs = [
      buildDecayingNoiseBuffer(ctx, 0.25, 0.45, true),
      buildDecayingNoiseBuffer(ctx, 0.27, 0.44, true),
    ];
    dogBreathBufs = [
      buildDecayingNoiseBuffer(ctx, 0.16, 0.38, false),
      buildDecayingNoiseBuffer(ctx, 0.16, 0.36, false),
    ];
    thunderShortFallbackBuf = buildDecayingNoiseBuffer(ctx, 0.42, 0.42, false);
    thunderBufs = [];
    scheduleAsyncThunderBake(ctx);

    // Continuous cold bamboo wind rustle bed (1.6s seamless pink-noise loop: -47% first-tap mobile init samples!)
    const bufferSize = Math.floor(ctx.sampleRate * 1.6);
    const noiseBuf = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const out = noiseBuf.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      out[i] = (b0 + b1 + b2) * 0.35;
    }

    const windSrc = ctx.createBufferSource();
    windSrc.buffer = noiseBuf;
    windSrc.loop = true;

    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 295;
    windFilter.Q.value = 1.3;

    const windGain = ctx.createGain();
    windGain.gain.value = 0.22;

    windSrc.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(ambienceBusGain);
    windFilterNode = windFilter;
    windGainNode = windGain;
    windSrc.start();

    // Continuous subtle nocturnal rural insect bed (dế đêm râm ran hậu cảnh)
    const insectLen = Math.floor(ctx.sampleRate * 2.0);
    const insectBuf = ctx.createBuffer(1, insectLen, ctx.sampleRate);
    const iOut = insectBuf.getChannelData(0);
    const sr = ctx.sampleRate;
    for (let i = 0; i < insectLen; i++) {
      const t = i / sr;
      // Layered amplitude-modulated cricket shimmer (~4.25 kHz + ~5.1 kHz, 18 Hz & 24 Hz wing-pulse)
      const pulseA = 0.5 + 0.5 * Math.sin(2 * Math.PI * 18.0 * t);
      const pulseB = 0.5 + 0.5 * Math.sin(2 * Math.PI * 24.0 * t + 1.1);
      const slowSwell = 0.65 + 0.35 * Math.sin(2 * Math.PI * 0.5 * t);
      const toneA = Math.sin(2 * Math.PI * 4260 * t) * pulseA * 0.55;
      const toneB = Math.sin(2 * Math.PI * 5120 * t) * pulseB * 0.32;
      iOut[i] = (toneA + toneB) * slowSwell * 0.35;
    }
    const insectSrc = ctx.createBufferSource();
    insectSrc.buffer = insectBuf;
    insectSrc.loop = true;
    const insectBp = ctx.createBiquadFilter();
    insectBp.type = 'bandpass';
    insectBp.frequency.value = 4550;
    insectBp.Q.value = 1.4;
    const insectGain = ctx.createGain();
    insectGain.gain.value = 0.032;
    insectSrc.connect(insectBp);
    insectBp.connect(insectGain);
    insectGain.connect(ambienceBusGain);
    insectSrc.start();

    isStarted = true;
  }

  function playCricketChirp() {
    if (!ctx || !ambienceBusGain || isMuted) return;
    const now = ctx.currentTime;
    const isTrillSpecies = Math.random() < 0.42;
    const bursts = isTrillSpecies ? 2 : 1;
    const pulsesPerBurst = isTrillSpecies ? 4 + Math.floor(Math.random() * 3) : 4 + Math.floor(Math.random() * 4);
    const baseFreq = isTrillSpecies ? 4750 + Math.random() * 520 : 3880 + Math.random() * 460;
    const ang = Math.random() * Math.PI * 2;
    const dist = 3.8 + Math.random() * 8.0;
    const totalDur = bursts * (pulsesPerBurst * 0.052 + 0.14) + 0.12;
    const dest = acquireHrtfPanner(
      listenerPos.x + Math.cos(ang) * dist,
      listenerPos.y - 1.0,
      listenerPos.z + Math.sin(ang) * dist,
      AUDIO_RANGE_PRESETS.natureLocal.refDistance,
      AUDIO_RANGE_PRESETS.natureLocal.maxDistance,
      AUDIO_RANGE_PRESETS.natureLocal.power,
      totalDur,
      ambienceBusGain,
      false
    );
    if (!dest) return;

    const peak = isTrillSpecies ? 0.088 : 0.108;
    for (let b = 0; b < bursts; b++) {
      const burstStart = now + b * (pulsesPerBurst * 0.052 + 0.13);
      for (let i = 0; i < pulsesPerBurst; i++) {
        const t = burstStart + i * 0.050;
        const osc = ctx.createOscillator();
        const overtone = ctx.createOscillator();
        const g = ctx.createGain();
        const og = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(baseFreq, t);
        overtone.type = 'triangle';
        overtone.frequency.setValueAtTime(baseFreq * 1.498, t);
        og.gain.value = 0.22;

        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(peak, t + 0.009);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.041);

        osc.connect(g);
        overtone.connect(og);
        og.connect(g);
        g.connect(dest);
        osc.onended = () => {
          osc.disconnect();
          overtone.disconnect();
          og.disconnect();
          g.disconnect();
        };
        osc.start(t);
        overtone.start(t);
        osc.stop(t + 0.045);
        overtone.stop(t + 0.045);
      }
    }
  }

  function playPaddyFrog() {
    if (!ctx || !ambienceBusGain || isMuted) return;
    const now = ctx.currentTime;

    // Directional 3D azimuth toward nearest village pond/river, clamped to audible countryside radius (8..20m)
    let dirX = 0.72;
    let dirZ = -0.68;
    let bestD = Infinity;
    for (const p of VILLAGE_PONDS) {
      if (p.cx < -500) continue;
      const dx = p.cx - listenerPos.x;
      const dz = p.cz - listenerPos.z;
      const d = Math.hypot(dx, dz);
      if (d < bestD && d > 0.5) {
        bestD = d;
        dirX = dx / d;
        dirZ = dz / d;
      }
    }
    const spreadAng = (Math.random() - 0.5) * 0.85;
    const cosS = Math.cos(spreadAng);
    const sinS = Math.sin(spreadAng);
    const rx = dirX * cosS - dirZ * sinS;
    const rz = dirX * sinS + dirZ * cosS;
    const effDist = Math.max(7.5, Math.min(18.5, Number.isFinite(bestD) ? bestD * 0.45 : 13.0));
    const nearWaterBoost = bestD < 24.0 ? 1.25 : 1.0;

    // 3 authentic Vietnamese rural night amphibians: 0 = Ễnh ương trầm, 1 = Ếch đồng, 2 = Chẫu chuộc / nhái bén
    const speciesRoll = Math.random();
    const species = speciesRoll < 0.36 ? 'bullfrog' : speciesRoll < 0.72 ? 'paddy' : 'treefrog';
    const calls = species === 'bullfrog' ? 2 : species === 'paddy' ? 2 + Math.floor(Math.random() * 2) : 3;
    const callGap = species === 'bullfrog' ? 0.52 : species === 'paddy' ? 0.30 : 0.17;
    const callDur = species === 'bullfrog' ? 0.36 : species === 'paddy' ? 0.21 : 0.11;

    const dest = acquireHrtfPanner(
      listenerPos.x + rx * Math.min(effDist, 14.5),
      0.25,
      listenerPos.z + rz * Math.min(effDist, 14.5),
      AUDIO_RANGE_PRESETS.natureLocal.refDistance,
      AUDIO_RANGE_PRESETS.natureLocal.maxDistance,
      AUDIO_RANGE_PRESETS.natureLocal.power,
      calls * callGap + callDur + 0.15,
      ambienceBusGain,
      false
    );
    if (!dest) return;

    for (let i = 0; i < calls; i++) {
      const t = now + i * callGap;
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = 'sawtooth';

      if (species === 'bullfrog') {
        // Ễnh ương: "ồm... ộp!" trầm ấm đặc trưng đêm mưa Bắc Bộ
        const base = 92 + Math.random() * 18;
        osc.frequency.setValueAtTime(base, t);
        osc.frequency.exponentialRampToValueAtTime(base * 1.42, t + callDur * 0.45);
        osc.frequency.exponentialRampToValueAtTime(base * 0.86, t + callDur);
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(340, t);
        filter.frequency.exponentialRampToValueAtTime(460, t + callDur * 0.5);
        filter.Q.value = 4.2;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.22 * nearWaterBoost, t + 0.045);
        g.gain.exponentialRampToValueAtTime(0.0001, t + callDur);
      } else if (species === 'paddy') {
        // Ếch đồng: "ộp! ộp! ộp!" giòn rền ngoài bờ ruộng
        const base = 165 + Math.random() * 35;
        osc.frequency.setValueAtTime(base, t);
        osc.frequency.exponentialRampToValueAtTime(base * 1.52, t + callDur * 0.4);
        osc.frequency.exponentialRampToValueAtTime(base * 0.88, t + callDur);
        filter.type = 'bandpass';
        filter.frequency.value = 640 + Math.random() * 140;
        filter.Q.value = 3.4;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.19 * nearWaterBoost, t + 0.025);
        g.gain.exponentialRampToValueAtTime(0.0001, t + callDur);
      } else {
        // Chẫu chuộc / nhái bén: "chẫu-chuộc!" cao gọn ven bụi chuối
        const base = 520 + Math.random() * 110;
        osc.frequency.setValueAtTime(base, t);
        osc.frequency.exponentialRampToValueAtTime(base * 1.62, t + callDur * 0.55);
        osc.frequency.exponentialRampToValueAtTime(base * 1.15, t + callDur);
        filter.type = 'bandpass';
        filter.frequency.value = 1280 + Math.random() * 220;
        filter.Q.value = 3.2;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.135 * nearWaterBoost, t + 0.014);
        g.gain.exponentialRampToValueAtTime(0.0001, t + callDur);
      }

      osc.connect(filter);
      filter.connect(g);
      g.connect(dest);
      osc.onended = () => {
        osc.disconnect();
        filter.disconnect();
        g.disconnect();
      };
      osc.start(t);
      osc.stop(t + callDur + 0.03);
    }
  }

  function playBambooClapper() {
    if (!ctx || !masterGain || isMuted) return;
    const now = ctx.currentTime;
    // 3D HRTF positioned directly at Trương Tuần's live patrol coordinate!
    const dest = acquireHrtfPanner(
      watchmanPos.x,
      watchmanPos.y,
      watchmanPos.z,
      AUDIO_RANGE_PRESETS.watchmanMo.refDistance,
      AUDIO_RANGE_PRESETS.watchmanMo.maxDistance,
      AUDIO_RANGE_PRESETS.watchmanMo.power,
      0.55
    );
    if (!dest) return;

    [0, 0.28].forEach((offset, idx) => {
      const t = now + offset;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(idx === 0 ? 740 : 690, t);
      osc.frequency.exponentialRampToValueAtTime(420, t + 0.09);

      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.085, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);

      osc.connect(g);
      g.connect(dest);
      osc.onended = () => {
        osc.disconnect();
        g.disconnect();
      };
      osc.start(t);
      osc.stop(t + 0.16);
    });
  }

  function playDistantNightOwl() {
    if (!ctx || !masterGain || isMuted) return;
    const now = ctx.currentTime;
    const perch = OWL_PERCHES[Math.floor(Math.random() * OWL_PERCHES.length)];
    const dest = acquireHrtfPanner(
      perch.x,
      perch.y,
      perch.z,
      AUDIO_RANGE_PRESETS.distantLandmark.refDistance,
      AUDIO_RANGE_PRESETS.distantLandmark.maxDistance,
      AUDIO_RANGE_PRESETS.distantLandmark.power,
      1.3,
      ambienceBusGain,
      false
    );
    if (!dest) return;

    [0, 0.62].forEach((offset, idx) => {
      const t = now + offset;
      const dur = idx === 0 ? 0.36 : 0.58;
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(idx === 0 ? 430 : 395, t);
      osc.frequency.exponentialRampToValueAtTime(idx === 0 ? 375 : 318, t + dur);
      filter.type = 'lowpass';
      filter.frequency.value = 620;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.046, t + 0.08);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(filter);
      filter.connect(g);
      g.connect(dest);
      osc.onended = () => {
        osc.disconnect();
        filter.disconnect();
        g.disconnect();
      };
      osc.start(t);
      osc.stop(t + dur + 0.04);
    });
  }

  function playFootstep(surfaceOrHard = false, intensity = 1, exhausted = false) {
    if (!ctx || !masterGain || isMuted) return;
    const stepScale = exhausted ? intensity * 1.12 : intensity;
    const rate = (exhausted ? 0.84 : 0.90) + Math.random() * 0.20;
    const surface =
      typeof surfaceOrHard === 'string'
        ? surfaceOrHard
        : surfaceOrHard === true
          ? 'brick'
          : 'dirt';

    // Wet shoe overlay for 9s after exiting river/pond
    if (wetClothesRemainSec > 0 && surface !== 'puddle' && surface !== 'mud') {
      playClip('dip', 0.14 * stepScale, masterGain, 0.02, 1.18 + Math.random() * 0.16, 0);
    }

    if (surface === 'grass' && playClip('grass', 0.23 * stepScale, masterGain, 0, rate, 0)) return;
    if (surface === 'mud' && playClip(wetStep++ % 2 ? 'mudB' : 'mudA', 0.32 * stepScale, masterGain, 0, rate, 0)) return;
    if (surface === 'puddle' && playClip(wetStep++ % 2 ? 'wadeB' : 'wadeA', 0.28 * stepScale, masterGain, 0, rate, 0)) return;
    if (surface === 'paddy') {
      playClip(wetStep++ % 2 ? 'mudB' : 'mudA', 0.28 * stepScale, masterGain, 0, rate, 0);
      playClip('grass', 0.16 * stepScale, masterGain, 0.03, 1.04 + Math.random() * 0.14, 0);
      return;
    }

    const isWood = surface === 'wood';
    const isBrick = surface === 'brick';
    const isLeaves = surface === 'leaves';
    const isGravel = surface === 'gravel';
    const pool = isWood
      ? footstepWoodBufs
      : isBrick
        ? footstepBrickBufs
        : isLeaves
          ? footstepLeavesBufs
          : isGravel
            ? footstepGravelBufs
            : footstepDirtBufs;
    if (!pool || pool.length === 0) return;

    const now = ctx.currentTime;
    const buf = pool[footstepVarIdx++ & 1] || pool[0];
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = (exhausted ? 0.88 : 0.94) + Math.random() * 0.14;

    const filter = ctx.createBiquadFilter();
    filter.type = isWood || isLeaves || isGravel ? 'bandpass' : 'lowpass';
    filter.frequency.value = isWood
      ? 360
      : isBrick
        ? 950
        : isLeaves
          ? 2450 + Math.random() * 480
          : isGravel
            ? 1480 + Math.random() * 360
            : 420;
    if (isWood) filter.Q.value = 1.6;
    if (isLeaves) filter.Q.value = 1.1;
    if (isGravel) filter.Q.value = 1.35;

    const g = ctx.createGain();
    g.gain.value =
      stepScale *
      (isWood ? 0.082 : isBrick ? 0.075 : isLeaves ? 0.072 : isGravel ? 0.078 : 0.055);

    src.connect(filter);
    filter.connect(g);
    g.connect(masterGain);
    src.onended = () => {
      src.disconnect();
      filter.disconnect();
      g.disconnect();
    };
    src.start(now);

    // Subtle wooden plank weight creak on wood floors
    if (isWood && Math.random() < 0.38) {
      const creak = ctx.createOscillator();
      const cg = ctx.createGain();
      creak.type = 'triangle';
      creak.frequency.setValueAtTime(140 + Math.random() * 45, now + 0.02);
      creak.frequency.linearRampToValueAtTime(102, now + 0.14);
      cg.gain.setValueAtTime(0.0001, now + 0.02);
      cg.gain.exponentialRampToValueAtTime(0.018 * stepScale, now + 0.05);
      cg.gain.exponentialRampToValueAtTime(0.0001, now + 0.15);
      creak.connect(cg);
      cg.connect(masterGain);
      creak.onended = () => {
        creak.disconnect();
        cg.disconnect();
      };
      creak.start(now + 0.02);
      creak.stop(now + 0.16);
    }
  }

  function playDoorCreak(worldPos = null, opening = true) {
    ensureStarted();
    if (!ctx || !masterGain || isMuted) return;
    const now = ctx.currentTime;
    const dest = worldPos
      ? acquireHrtfPanner(
          worldPos.x,
          worldPos.y ?? 1.4,
          worldPos.z,
          AUDIO_RANGE_PRESETS.doorInteract.refDistance,
          AUDIO_RANGE_PRESETS.doorInteract.maxDistance,
          AUDIO_RANGE_PRESETS.doorInteract.power,
          1.65
        )
      : masterGain;
    if (!dest) return;
    if (playClip(opening ? 'open' : 'close', .24, dest, opening ? .24 : 0, 1.18)) {
      playClip(opening ? 'boltOut' : 'boltIn', .22, dest, opening ? 0 : .71);
      return;
    }

    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const g = ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(165, now);
    osc.frequency.linearRampToValueAtTime(112, now + 0.22);
    osc.frequency.linearRampToValueAtTime(148, now + 0.42);

    filter.type = 'bandpass';
    filter.frequency.value = 460;
    filter.Q.value = 4.4;

    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.065, now + 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.44);

    osc.connect(filter);
    filter.connect(g);
    g.connect(dest);
    osc.onended = () => {
      osc.disconnect();
      filter.disconnect();
      g.disconnect();
    };
    osc.start(now);
    osc.stop(now + 0.46);
  }

  function playWallSound(stamp = false) {
    ensureStarted();
    if (!ctx || !masterGain || isMuted) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(stamp ? 180 : 310, t);
    osc.frequency.exponentialRampToValueAtTime(stamp ? 53 : 265, t + 0.06);
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(stamp ? 0.52 : 0.23, t + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + (stamp ? 0.15 : 0.36));
    osc.connect(gain).connect(masterGain);
    osc.onended = () => { osc.disconnect(); gain.disconnect(); };
    osc.start(t);
    osc.stop(t + 0.38);
  }

  function playPaperRustle() {
    ensureStarted();
    if (!ctx || !masterGain || isMuted || !paperRustleBuf) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = paperRustleBuf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 1400;
    const g = ctx.createGain();
    g.gain.value = 0.05;
    src.connect(filter);
    filter.connect(g);
    g.connect(masterGain);
    src.onended = () => {
      src.disconnect();
      filter.disconnect();
      g.disconnect();
    };
    src.start(now);
  }

  function playWaterSplash(strength = 0.6) {
    ensureStarted();
    if (!ctx || !masterGain || isMuted || waterSplashBufs.length === 0) return;
    const now = ctx.currentTime;
    const clampedS = Math.max(0.25, Math.min(1.2, strength));
    if (playClip(clampedS < .5 ? 'dip' : 'splash', .46 * clampedS, masterGain, 0, 1.14 - .22 * clampedS)) return;
    const buf = waterSplashBufs[splashVarIdx++ & 1] || waterSplashBufs[0];
    const rate = Math.max(0.75, 1.25 - clampedS * 0.35);
    const dur = buf.duration / rate;

    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(520 + clampedS * 260, now);
    filter.frequency.exponentialRampToValueAtTime(240, now + dur);
    filter.Q.value = 1.4;

    const g = ctx.createGain();
    g.gain.value = 0.065 * clampedS;
    src.connect(filter);
    filter.connect(g);
    g.connect(masterGain);
    src.onended = () => {
      src.disconnect();
      filter.disconnect();
      g.disconnect();
    };
    src.start(now);
  }

  function playSwimStroke() {
    const isRight = swimStroke++ % 2 === 1;
    const pan = isRight ? 0.24 : -0.24;
    if (!playClip(isRight ? 'strokeB' : 'strokeA', 0.23, masterGain, 0, 1.12 + Math.random() * 0.08, 1, pan)) {
      playWaterSplash(0.45);
    }
  }

  function playSurfaceGasp() {
    if (!ctx || !masterGain || isMuted) return;
    const now = ctx.currentTime;
    const len = Math.max(64, Math.floor(ctx.sampleRate * 0.42));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const env = Math.sin((i / len) * Math.PI) * Math.exp(-i / (len * 0.62));
      data[i] = (Math.random() * 2 - 1) * env;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(760, now);
    bp.frequency.exponentialRampToValueAtTime(1450, now + 0.34);
    bp.Q.value = 2.1;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.14, now + 0.07);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.40);
    src.connect(bp);
    bp.connect(g);
    g.connect(masterGain);
    src.onended = () => {
      src.disconnect();
      bp.disconnect();
      g.disconnect();
    };
    src.start(now);
  }

  function triggerWaterPlunge(strength = 0.72) {
    ensureStarted();
    playWaterSplash(strength);
    if (!ctx || !underwaterFilter || isMuted) return;
    if (strength < 0.56) return;
    const now = ctx.currentTime;
    const plungeDur = 0.9 + Math.min(0.6, (strength - 0.5) * 0.9);
    underwaterEndAt = now + plungeDur;
    underwaterFilter.frequency.cancelScheduledValues(now);
    underwaterFilter.frequency.setValueAtTime(20000, now);
    underwaterFilter.frequency.exponentialRampToValueAtTime(360, now + 0.14);
    underwaterFilter.frequency.setValueAtTime(360, now + plungeDur * 0.72);
    underwaterFilter.frequency.exponentialRampToValueAtTime(20000, now + plungeDur);
    if (surfaceGaspTimer) clearTimeout(surfaceGaspTimer);
    surfaceGaspTimer = setTimeout(() => {
      surfaceGaspTimer = 0;
      playSurfaceGasp();
    }, Math.round(plungeDur * 820));
  }

  function playLanternDouseSizzle() {
    ensureStarted();
    if (!ctx || !masterGain || isMuted) return;
    const now = ctx.currentTime;
    const len = Math.max(64, Math.floor(ctx.sampleRate * 0.38));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.34));
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(3200, now);
    hp.frequency.exponentialRampToValueAtTime(1400, now + 0.36);
    const g = ctx.createGain();
    g.gain.value = 0.11;
    src.connect(hp);
    hp.connect(g);
    g.connect(masterGain);
    src.onended = () => {
      src.disconnect();
      hp.disconnect();
      g.disconnect();
    };
    src.start(now);
  }

  function notifyExitedWater() {
    wetClothesRemainSec = 9.0;
    nextWetDripAt = 0;
  }

  function playLanternLight() {
    ensureStarted();
    if (!ctx || !masterGain || isMuted) return;
    const now = ctx.currentTime;
    // Match strike + soft wick flame whoosh
    const len = Math.max(64, Math.floor(ctx.sampleRate * 0.24));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const t = i / len;
      const strike = t < 0.22 ? Math.exp(-t * 16) : 0;
      const flame = t > 0.18 ? Math.sin(((t - 0.18) / 0.82) * Math.PI) * 0.65 : 0;
      data[i] = (Math.random() * 2 - 1) * (strike + flame);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2800, now);
    bp.frequency.exponentialRampToValueAtTime(620, now + 0.22);
    bp.Q.value = 1.2;
    const g = ctx.createGain();
    g.gain.value = 0.095;
    src.connect(bp);
    bp.connect(g);
    g.connect(masterGain);
    src.onended = () => {
      src.disconnect();
      bp.disconnect();
      g.disconnect();
    };
    src.start(now);
  }

  function playBottleSlosh() {
    ensureStarted();
    if (!ctx || !masterGain || isMuted) return;
    const now = ctx.currentTime;
    [0, 0.16].forEach((offset, idx) => {
      const t = now + offset;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(idx === 0 ? 310 : 390, t);
      osc.frequency.exponentialRampToValueAtTime(idx === 0 ? 540 : 280, t + 0.11);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.045, t + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);
      osc.connect(g);
      g.connect(masterGain);
      osc.onended = () => {
        osc.disconnect();
        g.disconnect();
      };
      osc.start(t);
      osc.stop(t + 0.14);
    });
  }

  function playChestOpen(worldPos = null) {
    ensureStarted();
    if (!ctx || !masterGain || isMuted) return;
    const dest = worldPos
      ? acquireHrtfPanner(
          worldPos.x,
          worldPos.y ?? 0.9,
          worldPos.z,
          AUDIO_RANGE_PRESETS.doorInteract.refDistance,
          AUDIO_RANGE_PRESETS.doorInteract.maxDistance,
          AUDIO_RANGE_PRESETS.doorInteract.power,
          1.3
        )
      : masterGain;
    if (!dest) return;
    playClip('boltOut', 0.24, dest, 0, 1.28, 1);
    playClip('open', 0.22, dest, 0.16, 0.86, 1);
  }

  function playMetalPickup() {
    ensureStarted();
    if (!ctx || !masterGain || isMuted) return;
    const now = ctx.currentTime;
    [1680, 2640].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.025);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.92, now + 0.22);
      g.gain.setValueAtTime(0.0001, now + idx * 0.025);
      g.gain.exponentialRampToValueAtTime(idx === 0 ? 0.048 : 0.026, now + idx * 0.025 + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
      osc.connect(g);
      g.connect(masterGain);
      osc.onended = () => {
        osc.disconnect();
        g.disconnect();
      };
      osc.start(now + idx * 0.025);
      osc.stop(now + 0.26);
    });
  }

  function playClothRustle() {
    ensureStarted();
    if (!ctx || !masterGain || isMuted || !paperRustleBuf) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = paperRustleBuf;
    src.playbackRate.value = 0.68 + Math.random() * 0.14;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 980;
    const g = ctx.createGain();
    g.gain.value = 0.068;
    src.connect(lp);
    lp.connect(g);
    g.connect(masterGain);
    src.onended = () => {
      src.disconnect();
      lp.disconnect();
      g.disconnect();
    };
    src.start(now);
  }

  function playEvidenceInspect(material = 'paper') {
    const kind = String(material || 'paper').toLowerCase();
    if (kind === 'metal' || kind === 'knife' || kind === 'key' || kind === 'coin') {
      playMetalPickup();
      return;
    }
    if (kind === 'cloth' || kind === 'fabric') {
      playClothRustle();
      return;
    }
    if (kind === 'bottle' || kind === 'wine') {
      playBottleSlosh();
      return;
    }
    if (kind === 'wood' || kind === 'chest') {
      playChestOpen();
      return;
    }
    playPaperRustle();
  }

  function playWatchmanFootstep(worldPos, isChasing = false, occluded = null) {
    if (!ctx || !masterGain || isMuted || !worldPos) return;
    const pool = footstepBrickBufs.length ? footstepBrickBufs : footstepDirtBufs;
    if (!pool.length) return;
    const now = ctx.currentTime;
    const dest = acquireHrtfPanner(
      worldPos.x,
      (worldPos.y ?? 0) + 0.25,
      worldPos.z,
      AUDIO_RANGE_PRESETS.watchmanFootstep.refDistance,
      AUDIO_RANGE_PRESETS.watchmanFootstep.maxDistance,
      AUDIO_RANGE_PRESETS.watchmanFootstep.power,
      0.24,
      sfxBusGain,
      occluded
    );
    if (!dest) return;
    const buf = pool[footstepVarIdx++ & 1] || pool[0];
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = (isChasing ? 0.96 : 0.84) + Math.random() * 0.12;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = isChasing ? 1120 : 820;
    const g = ctx.createGain();
    g.gain.value = isChasing ? 0.24 : 0.16;
    src.connect(lp);
    lp.connect(g);
    g.connect(dest);
    src.onended = () => {
      src.disconnect();
      lp.disconnect();
      g.disconnect();
    };
    src.start(now);
  }

  function playOarStroke() {
    ensureStarted();
    if (!ctx || !masterGain || isMuted) return;
    playWaterSplash(0.55);
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.linearRampToValueAtTime(98, now + 0.22);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.028, now + 0.04);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
    osc.connect(g);
    g.connect(masterGain);
    osc.onended = () => {
      osc.disconnect();
      g.disconnect();
    };
    osc.start(now);
    osc.stop(now + 0.26);
  }

  function playJumpSound() {
    if (!ctx || !masterGain || isMuted) return;
    playFootstep(false);
  }

  function playLandThud(strength = 0.6) {
    if (!ctx || !masterGain || isMuted) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(105, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.12);
    g.gain.setValueAtTime(0.08 * Math.min(1.0, strength), now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);
    osc.connect(g);
    g.connect(masterGain);
    osc.onended = () => {
      osc.disconnect();
      g.disconnect();
    };
    osc.start(now);
    osc.stop(now + 0.14);
  }

  function playDogBark(worldPos = null, aggressive = false) {
    ensureStarted();
    if (!ctx || !masterGain || isMuted || dogBreathBufs.length === 0) return;
    const now = ctx.currentTime;
    const bus = sfxBusGain || masterGain;
    const dogPreset = aggressive ? AUDIO_RANGE_PRESETS.dogAggressive : AUDIO_RANGE_PRESETS.dogCalm;
    const dest = worldPos
      ? acquireHrtfPanner(
          worldPos.x,
          worldPos.y ?? 0.65,
          worldPos.z,
          dogPreset.refDistance,
          dogPreset.maxDistance,
          dogPreset.power,
          1.35,
          bus,
          null
        )
      : bus;
    if (!dest) return;
    const bursts = aggressive ? [0, 0.21, 0.45, 0.74] : [0, 0.28];
    bursts.forEach((off, idx) => {
      const t = now + off;
      const dur = aggressive ? 0.21 : 0.17;
      // 1. Chest resonance + vocal cord bark (dual detuned sawtooth -> dual formant)
      const oscA = ctx.createOscillator();
      const oscB = ctx.createOscillator();
      const noise = ctx.createBufferSource();
      noise.buffer = dogBreathBufs[idx & 1] || dogBreathBufs[0];

      const f1 = ctx.createBiquadFilter();
      f1.type = 'bandpass';
      f1.frequency.setValueAtTime(aggressive ? 520 : 620, t);
      f1.frequency.exponentialRampToValueAtTime(aggressive ? 290 : 370, t + dur);
      f1.Q.value = 1.9;

      const f2 = ctx.createBiquadFilter();
      f2.type = 'peaking';
      f2.frequency.setValueAtTime(aggressive ? 1180 : 1320, t);
      f2.Q.value = 1.6;
      f2.gain.value = aggressive ? 7.5 : 4.5;

      const basePitch = (aggressive ? 172 : 225) - idx * 9 + (Math.random() - 0.5) * 14;
      oscA.type = 'sawtooth';
      oscA.frequency.setValueAtTime(basePitch * 0.82, t);
      oscA.frequency.exponentialRampToValueAtTime(basePitch * 1.48, t + 0.036);
      oscA.frequency.exponentialRampToValueAtTime(basePitch * 0.64, t + dur);

      oscB.type = 'triangle';
      oscB.frequency.setValueAtTime(basePitch * 1.62, t);
      oscB.frequency.exponentialRampToValueAtTime(basePitch * 0.92, t + dur);

      const nGain = ctx.createGain();
      nGain.gain.value = aggressive ? 0.65 : 0.42;

      const g = ctx.createGain();
      const peak = aggressive ? (idx === 0 || idx === 2 ? 0.42 : 0.34) : 0.24;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(peak, t + 0.016);
      g.gain.exponentialRampToValueAtTime(peak * 0.45, t + dur * 0.58);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      oscA.connect(f1);
      oscB.connect(f1);
      noise.connect(nGain);
      nGain.connect(f1);
      f1.connect(f2);
      f2.connect(g);
      g.connect(dest);
      oscA.onended = () => {
        oscA.disconnect();
        oscB.disconnect();
        noise.disconnect();
        nGain.disconnect();
        f1.disconnect();
        f2.disconnect();
        g.disconnect();
      };
      oscA.start(t);
      oscB.start(t);
      noise.start(t);
      oscA.stop(t + dur + 0.02);
      oscB.stop(t + dur + 0.02);
      noise.stop(t + dur + 0.02);
    });
    // Low aggressive snarl/growl tail on guard-dog alert
    if (aggressive) {
      const gt = now + 0.88;
      const gOsc = ctx.createOscillator();
      const gMod = ctx.createOscillator();
      const gModGain = ctx.createGain();
      const gFilt = ctx.createBiquadFilter();
      const gOut = ctx.createGain();
      gOsc.type = 'sawtooth';
      gOsc.frequency.setValueAtTime(92, gt);
      gOsc.frequency.exponentialRampToValueAtTime(74, gt + 0.38);
      gMod.type = 'sine';
      gMod.frequency.value = 26;
      gModGain.gain.value = 18;
      gFilt.type = 'lowpass';
      gFilt.frequency.value = 420;
      gOut.gain.setValueAtTime(0.0001, gt);
      gOut.gain.exponentialRampToValueAtTime(0.18, gt + 0.05);
      gOut.gain.exponentialRampToValueAtTime(0.0001, gt + 0.40);
      gMod.connect(gModGain);
      gModGain.connect(gOsc.frequency);
      gOsc.connect(gFilt);
      gFilt.connect(gOut);
      gOut.connect(dest);
      gOsc.onended = () => {
        gOsc.disconnect();
        gMod.disconnect();
        gModGain.disconnect();
        gFilt.disconnect();
        gOut.disconnect();
      };
      gOsc.start(gt);
      gMod.start(gt);
      gOsc.stop(gt + 0.42);
      gMod.stop(gt + 0.42);
    }
  }

  function playPigOink(worldPos = null) {
    ensureStarted();
    if (!ctx || !masterGain || isMuted) return;
    const now = ctx.currentTime;
    const bus = sfxBusGain || masterGain;
    const dest = worldPos
      ? acquireHrtfPanner(
          worldPos.x,
          worldPos.y ?? 0.45,
          worldPos.z,
          AUDIO_RANGE_PRESETS.pig.refDistance,
          AUDIO_RANGE_PRESETS.pig.maxDistance,
          AUDIO_RANGE_PRESETS.pig.power,
          0.7,
          bus,
          null
        )
      : bus;
    if (!dest) return;
    [0, 0.24].forEach((off, idx) => {
      const t = now + off;
      const osc = ctx.createOscillator();
      const mod = ctx.createOscillator();
      const modG = ctx.createGain();
      const bp = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      const p0 = idx === 0 ? 118 : 136;
      osc.frequency.setValueAtTime(p0, t);
      osc.frequency.exponentialRampToValueAtTime(p0 * 1.45, t + 0.07);
      osc.frequency.exponentialRampToValueAtTime(p0 * 0.88, t + 0.17);
      mod.type = 'sine';
      mod.frequency.value = 34;
      modG.gain.value = 24;
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(520, t);
      bp.frequency.exponentialRampToValueAtTime(340, t + 0.17);
      bp.Q.value = 2.4;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.16, t + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
      mod.connect(modG);
      modG.connect(osc.frequency);
      osc.connect(bp);
      bp.connect(g);
      g.connect(dest);
      osc.onended = () => {
        osc.disconnect();
        mod.disconnect();
        modG.disconnect();
        bp.disconnect();
        g.disconnect();
      };
      osc.start(t);
      mod.start(t);
      osc.stop(t + 0.19);
      mod.stop(t + 0.19);
    });
  }

  function playBuffaloMoo(worldPos = null) {
    ensureStarted();
    if (!ctx || !masterGain || isMuted) return;
    const now = ctx.currentTime;
    const bus = sfxBusGain || masterGain;
    const dest = worldPos
      ? acquireHrtfPanner(
          worldPos.x,
          worldPos.y ?? 1.1,
          worldPos.z,
          AUDIO_RANGE_PRESETS.buffalo.refDistance,
          AUDIO_RANGE_PRESETS.buffalo.maxDistance,
          AUDIO_RANGE_PRESETS.buffalo.power,
          1.4,
          bus,
          null
        )
      : bus;
    if (!dest) return;
    const osc = ctx.createOscillator();
    const sub = ctx.createOscillator();
    const lp = ctx.createBiquadFilter();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(98, now);
    osc.frequency.exponentialRampToValueAtTime(124, now + 0.28);
    osc.frequency.exponentialRampToValueAtTime(76, now + 1.05);
    sub.type = 'triangle';
    sub.frequency.setValueAtTime(49, now);
    sub.frequency.exponentialRampToValueAtTime(38, now + 1.05);
    lp.type = 'bandpass';
    lp.frequency.setValueAtTime(260, now);
    lp.frequency.exponentialRampToValueAtTime(190, now + 1.05);
    lp.Q.value = 1.8;
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.18, now + 0.18);
    g.gain.exponentialRampToValueAtTime(0.12, now + 0.72);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 1.12);
    osc.connect(lp);
    sub.connect(lp);
    lp.connect(g);
    g.connect(dest);
    osc.onended = () => {
      osc.disconnect();
      sub.disconnect();
      lp.disconnect();
      g.disconnect();
    };
    osc.start(now);
    sub.start(now);
    osc.stop(now + 1.15);
    sub.stop(now + 1.15);
  }

  function playStingSlurp(worldPos = null) {
    ensureStarted();
    if (!ctx || !masterGain || isMuted) return;
    const now = ctx.currentTime;
    const dest = worldPos
      ? acquireHrtfPanner(worldPos.x, worldPos.y ?? 0.55, worldPos.z, 1.5, 12.0, 1.85, 0.35)
      : masterGain;
    if (!dest) return;
    // Playful straw slurp bubble + happy Shiba yip!
    [0, 0.16].forEach((off, idx) => {
      const t = now + off;
      const osc = ctx.createOscillator();
      const bp = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(idx === 0 ? 320 : 410, t);
      osc.frequency.exponentialRampToValueAtTime(idx === 0 ? 680 : 860, t + 0.11);
      bp.type = 'bandpass';
      bp.frequency.value = 780;
      bp.Q.value = 4.5;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.065, t + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);
      osc.connect(bp);
      bp.connect(g);
      g.connect(dest);
      osc.onended = () => {
        osc.disconnect();
        bp.disconnect();
        g.disconnect();
      };
      osc.start(t);
      osc.stop(t + 0.14);
    });
  }

  function playThunderRumble(worldPos = null, intensity = 1.0) {
    if (!ctx || !ambienceBusGain || isMuted) return;
    const chosenBuf =
      thunderBufs.length > 0
        ? thunderBufs[Math.floor(Math.random() * thunderBufs.length)]
        : thunderShortFallbackBuf;
    if (!chosenBuf) return;

    const now = ctx.currentTime;
    const clampedI = Math.max(0.55, Math.min(1.4, Number(intensity) || 1.0));
    const rate = Math.max(0.80, Math.min(1.10, 1.04 - clampedI * 0.14));
    const dur = chosenBuf.duration / rate;

    const src = ctx.createBufferSource();
    src.buffer = chosenBuf;
    src.playbackRate.value = rate;

    // Open filter high on initial lightning crack ("đùng!"), then roll down into deep storm rumble
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1450 + clampedI * 650, now);
    lp.frequency.exponentialRampToValueAtTime(340, now + 0.42);
    lp.frequency.exponentialRampToValueAtTime(105, now + dur * 0.9);

    const subOsc = ctx.createOscillator();
    const subGain = ctx.createGain();
    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(64, now);
    subOsc.frequency.exponentialRampToValueAtTime(28, now + 2.2);
    subGain.gain.setValueAtTime(0.0001, now);
    subGain.gain.exponentialRampToValueAtTime(0.28 * clampedI, now + 0.08);
    subGain.gain.exponentialRampToValueAtTime(0.0001, now + 2.5);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.58 * clampedI, now + 0.045);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    // Sky thunder must NOT be occluded by ground-level walls (occlusionOverride = false)
    const dest = worldPos
      ? acquireHrtfPanner(
          worldPos.x,
          worldPos.y ?? 65.0,
          worldPos.z,
          95.0,
          380.0,
          0.35,
          dur + 0.15,
          ambienceBusGain,
          false
        )
      : ambienceBusGain;
    if (!dest) return;
    src.connect(lp);
    lp.connect(g);
    g.connect(dest);
    subOsc.connect(subGain);
    subGain.connect(ambienceBusGain);

    src.onended = () => {
      src.disconnect();
      lp.disconnect();
      g.disconnect();
    };
    subOsc.onended = () => {
      subOsc.disconnect();
      subGain.disconnect();
    };

    src.start(now);
    subOsc.start(now);
    subOsc.stop(now + 2.6);
  }

  function stopPrologueMusic(fadeSec = 1.4) {
    if (!prologueMusicState) return;
    const st = prologueMusicState;
    prologueMusicState = null;
    if (st.timer) {
      clearInterval(st.timer);
      st.timer = 0;
    }
    if (!ctx || !st.bus) return;
    const now = ctx.currentTime;
    const dur = Math.max(0.08, Number(fadeSec) || 1.4);
    try {
      st.bus.gain.cancelScheduledValues(now);
      st.bus.gain.setValueAtTime(Math.max(0.0001, st.bus.gain.value || 0.12), now);
      st.bus.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    } catch {
      // Ignore parameter ramp race on closed context
    }
    const stopAt = now + dur + 0.06;
    for (const node of st.sources) {
      try {
        node.stop(stopAt);
      } catch {
        // Already stopped
      }
    }
    setTimeout(() => {
      for (const n of st.allNodes) {
        try {
          n.disconnect();
        } catch {
          // Ignore disconnect errors
        }
      }
    }, Math.ceil((dur + 0.15) * 1000));
  }

  function startPrologueMusic() {
    ensureStarted();
    resumeIfSuspendedOrInterrupted();
    if (!ctx || !masterGain) return;
    stopPrologueMusic(0.25);

    const now = ctx.currentTime;
    const bus = ctx.createGain();
    bus.gain.setValueAtTime(0.0001, now);
    bus.gain.exponentialRampToValueAtTime(isMuted ? 0.0001 : 0.24, now + 1.8);
    bus.connect(musicBusGain || masterGain);

    // Dark 1941 Bắc Bộ folk-horror drone (bowed đàn nhị / trầm địa ngục D2 + A2 + LFO lowpass)
    const droneLp = ctx.createBiquadFilter();
    droneLp.type = 'lowpass';
    droneLp.frequency.setValueAtTime(195, now);
    droneLp.Q.value = 1.8;
    droneLp.connect(bus);

    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.type = 'sine';
    lfo.frequency.value = 0.14;
    lfoGain.gain.value = 68;
    lfo.connect(lfoGain);
    lfoGain.connect(droneLp.frequency);

    const droneA = ctx.createOscillator();
    const droneAGain = ctx.createGain();
    droneA.type = 'sawtooth';
    droneA.frequency.setValueAtTime(73.42, now); // D2
    droneAGain.gain.value = 0.34;
    droneA.connect(droneAGain);
    droneAGain.connect(droneLp);

    const droneB = ctx.createOscillator();
    const droneBGain = ctx.createGain();
    droneB.type = 'triangle';
    droneB.frequency.setValueAtTime(109.6, now); // Detuned A2 fifth
    droneBGain.gain.value = 0.26;
    droneB.connect(droneBGain);
    droneBGain.connect(droneLp);

    const subDrone = ctx.createOscillator();
    const subGain = ctx.createGain();
    subDrone.type = 'sine';
    subDrone.frequency.setValueAtTime(36.71, now); // D1 sub
    subGain.gain.value = 0.42;
    subDrone.connect(subGain);
    subGain.connect(bus);

    lfo.start(now);
    droneA.start(now);
    droneB.start(now);
    subDrone.start(now);

    // Authentic 1938 Bắc Bộ night drizzle pattering on banana leaves & thatched eaves (looping 3s organic rain bed)
    const sr = ctx.sampleRate;
    const rainLen = Math.floor(sr * 3.0);
    const rainBuf = ctx.createBuffer(1, rainLen, sr);
    const rainCh = rainBuf.getChannelData(0);
    let lpState = 0;
    for (let i = 0; i < rainLen; i++) {
      const white = Math.random() * 2 - 1;
      lpState = lpState * 0.82 + white * 0.18;
      // Sparse organic water-droplet micro-impulses on broad banana leaves
      const drop = Math.random() < 0.0024 ? (Math.random() * 2 - 1) * 0.95 : 0;
      rainCh[i] = lpState * 0.42 + drop;
    }
    const rainSrc = ctx.createBufferSource();
    rainSrc.buffer = rainBuf;
    rainSrc.loop = true;
    const rainBp = ctx.createBiquadFilter();
    rainBp.type = 'bandpass';
    rainBp.frequency.setValueAtTime(1480, now);
    rainBp.Q.value = 0.78;
    const rainGain = ctx.createGain();
    rainGain.gain.setValueAtTime(0.16, now);
    rainSrc.connect(rainBp);
    rainBp.connect(rainGain);
    rainGain.connect(bus);
    rainSrc.start(now);

    // Mournful bowed đàn nhị / đàn bầu pentatonic ghost phrases (cung Oán Bắc Bộ with wood-body formant resonance)
    const motifNotes = [
      [293.66, 311.13, 2.5], // D4 -> Eb4 cung Oán
      [220.0, 207.65, 2.6],  // A3 -> Ab3
      [261.63, 293.66, 2.4], // C4 -> D4
      [174.61, 164.81, 2.7], // F3 -> E3
      [220.0, 146.83, 3.0],  // A3 -> D3
    ];
    let noteIdx = 0;

    const playGhostNote = () => {
      if (!ctx || !prologueMusicState || isMuted) return;
      const t = ctx.currentTime + 0.03;
      const [fStart, fBend, nDur] = motifNotes[noteIdx % motifNotes.length];
      noteIdx++;

      const osc = ctx.createOscillator();
      const harmonicOsc = ctx.createOscillator();
      const vib = ctx.createOscillator();
      const vibG = ctx.createGain();
      const bp = ctx.createBiquadFilter();
      const woodFormant = ctx.createBiquadFilter();
      const g = ctx.createGain();
      const harmG = ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(fStart, t);
      osc.frequency.exponentialRampToValueAtTime(fBend, t + nDur * 0.64);

      harmonicOsc.type = 'triangle';
      harmonicOsc.frequency.setValueAtTime(fStart * 2.0, t);
      harmonicOsc.frequency.exponentialRampToValueAtTime(fBend * 2.0, t + nDur * 0.64);
      harmG.gain.value = 0.28;

      vib.type = 'sine';
      vib.frequency.value = 5.4;
      vibG.gain.setValueAtTime(0.4, t);
      vibG.gain.linearRampToValueAtTime(4.8, t + nDur * 0.72);
      vib.connect(vibG);
      vibG.connect(osc.frequency);

      bp.type = 'bandpass';
      bp.frequency.value = fStart * 2.15;
      bp.Q.value = 2.6;

      woodFormant.type = 'peaking';
      woodFormant.frequency.value = 920;
      woodFormant.Q.value = 2.2;
      woodFormant.gain.value = 4.5;

      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.16, t + 0.34);
      g.gain.exponentialRampToValueAtTime(0.0001, t + nDur);

      osc.connect(bp);
      harmonicOsc.connect(harmG);
      harmG.connect(bp);
      bp.connect(woodFormant);
      woodFormant.connect(g);
      g.connect(bus);
      osc.onended = () => {
        osc.disconnect();
        harmonicOsc.disconnect();
        harmG.disconnect();
        vib.disconnect();
        vibG.disconnect();
        bp.disconnect();
        woodFormant.disconnect();
        g.disconnect();
      };
      vib.start(t);
      osc.start(t);
      harmonicOsc.start(t);
      vib.stop(t + nDur + 0.05);
      osc.stop(t + nDur + 0.05);
      harmonicOsc.stop(t + nDur + 0.05);
    };

    playGhostNote();
    const timer = setInterval(playGhostNote, 3200);
    prologueMusicState = {
      bus,
      timer,
      sources: [lfo, droneA, droneB, subDrone, rainSrc],
      allNodes: [
        bus,
        droneLp,
        lfo,
        lfoGain,
        droneA,
        droneAGain,
        droneB,
        droneBGain,
        subDrone,
        subGain,
        rainSrc,
        rainBp,
        rainGain,
      ],
    };
  }

  function playPrologueStep(onBrick = true, intensity = 0.7) {
    ensureStarted();
    if (!ctx || !masterGain || isMuted) return;
    const pool = onBrick ? footstepBrickBufs : footstepDirtBufs;
    if (!pool || pool.length === 0) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = pool[footstepVarIdx++ % pool.length];
    src.playbackRate.value = 0.86 + (footstepVarIdx % 3) * 0.06;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = onBrick ? 1350 : 920;
    const g = ctx.createGain();
    g.gain.setValueAtTime(Math.max(0.05, Math.min(0.45, intensity * 0.28)), now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
    src.connect(lp);
    lp.connect(g);
    g.connect(masterGain);
    src.onended = () => {
      src.disconnect();
      lp.disconnect();
      g.disconnect();
    };
    src.start(now);
  }

  function playPoisonWineGulp() {
    ensureStarted();
    if (!ctx || !masterGain || isMuted) return;
    const now = ctx.currentTime;
    // Two visceral throat swallows + liquid slosh
    [0.0, 0.42].forEach((off, idx) => {
      const t = now + off;
      const osc = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(idx === 0 ? 210 : 192, t);
      osc.frequency.exponentialRampToValueAtTime(98, t + 0.14);
      lp.type = 'lowpass';
      lp.frequency.value = 420;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.18, t + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.17);
      osc.connect(lp);
      lp.connect(g);
      g.connect(masterGain);
      osc.onended = () => {
        osc.disconnect();
        lp.disconnect();
        g.disconnect();
      };
      osc.start(t);
      osc.stop(t + 0.19);
    });
  }

  function playCeramicCupDrop(pos = null, strength = 1, broken = true) {
    ensureStarted();
    if (!ctx || !masterGain || isMuted) return;
    const now = ctx.currentTime;
    const dest = pos ? acquireHrtfPanner(pos.x, pos.y, pos.z, 1.5, 14.0, 1.8, .55) : masterGain;
    if (!dest) return;
    // Glazed earthenware cup hitting brick floor & bouncing twice ("choang... cạch-cạch")
    [
      [0.0, 1460, 2190, 0.19, 0.18],
      [0.17, 1540, 2310, 0.11, 0.13],
      [0.30, 1610, 2420, 0.06, 0.10],
    ].forEach(([off, f1, f2, peak, dur]) => {
      if (!broken && off > 0) return;
      const t = now + off;
      const o1 = ctx.createOscillator();
      const o2 = ctx.createOscillator();
      const bp = ctx.createBiquadFilter();
      const g = ctx.createGain();
      o1.type = 'triangle';
      o2.type = 'sine';
      o1.frequency.setValueAtTime(f1, t);
      o1.frequency.exponentialRampToValueAtTime(f1 * 0.92, t + dur);
      o2.frequency.setValueAtTime(f2, t);
      bp.type = 'bandpass';
      bp.frequency.value = f1 * 1.2;
      bp.Q.value = 5.5;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(peak * Math.max(.08, strength), t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o1.connect(bp);
      o2.connect(bp);
      bp.connect(g);
      g.connect(dest);
      o1.onended = () => {
        o1.disconnect();
        o2.disconnect();
        bp.disconnect();
        g.disconnect();
      };
      o1.start(t);
      o2.start(t);
      o1.stop(t + dur + 0.02);
      o2.stop(t + dur + 0.02);
    });
  }

  function playAwakenGasp() {
    ensureStarted();
    if (!ctx || !masterGain || isMuted) return;
    const now = ctx.currentTime;
    const sr = ctx.sampleRate;
    const len = Math.floor(sr * 0.58);
    const buf = ctx.createBuffer(1, len, sr);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const env = Math.sin(Math.min(1, i / (sr * 0.12)) * (Math.PI * 0.5)) * Math.exp(-i / (sr * 0.24));
      ch[i] = (Math.random() * 2 - 1) * env;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f1 = ctx.createBiquadFilter();
    f1.type = 'bandpass';
    f1.frequency.setValueAtTime(620, now);
    f1.frequency.exponentialRampToValueAtTime(1180, now + 0.22);
    f1.Q.value = 2.4;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.56);
    src.connect(f1);
    f1.connect(g);
    g.connect(masterGain);
    src.onended = () => {
      src.disconnect();
      f1.disconnect();
      g.disconnect();
    };
    src.start(now);
  }

  function playSlashFaceRip() {
    ensureStarted();
    if (!ctx || !masterGain || isMuted) return;
    const now = ctx.currentTime;
    const sr = ctx.sampleRate;

    // 1. Sharp glazed-ceramic edge slice + wet flesh tear ("xoẹt!")
    const len = Math.floor(sr * 0.28);
    const buf = ctx.createBuffer(1, len, sr);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const u = i / len;
      const env = Math.pow(Math.sin(Math.min(1, u * 3.2) * (Math.PI * 0.5)), 0.7) * Math.exp(-u * 4.2);
      ch[i] = (Math.random() * 2 - 1) * env;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2450, now);
    bp.frequency.exponentialRampToValueAtTime(920, now + 0.22);
    bp.Q.value = 2.8;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.32, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.27);
    src.connect(bp);
    bp.connect(g);
    g.connect(masterGain);

    // 2. Gravelly pain-fury vocal grunt ("Khự... Ối làng nước ôi!")
    const gruntOsc = ctx.createOscillator();
    const gruntLp = ctx.createBiquadFilter();
    const gruntG = ctx.createGain();
    gruntOsc.type = 'sawtooth';
    gruntOsc.frequency.setValueAtTime(148, now + 0.04);
    gruntOsc.frequency.exponentialRampToValueAtTime(96, now + 0.36);
    gruntLp.type = 'bandpass';
    gruntLp.frequency.value = 520;
    gruntLp.Q.value = 2.1;
    gruntG.gain.setValueAtTime(0.0001, now + 0.04);
    gruntG.gain.exponentialRampToValueAtTime(0.20, now + 0.09);
    gruntG.gain.exponentialRampToValueAtTime(0.0001, now + 0.38);
    gruntOsc.connect(gruntLp);
    gruntLp.connect(gruntG);
    gruntG.connect(masterGain);

    src.onended = () => {
      src.disconnect();
      bp.disconnect();
      g.disconnect();
    };
    gruntOsc.onended = () => {
      gruntOsc.disconnect();
      gruntLp.disconnect();
      gruntG.disconnect();
    };
    src.start(now);
    gruntOsc.start(now + 0.04);
    gruntOsc.stop(now + 0.40);
  }

  function playSilverCoinsToss() {
    ensureStarted();
    if (!ctx || !masterGain || isMuted) return;
    const now = ctx.currentTime;
    // Two 1938 Đông Dương silver coins clinking & ringing on brick/stone + ceramic gourd thud
    [
      [0.0, 3680, 5540, 0.16, 0.26],
      [0.14, 3920, 5880, 0.14, 0.24],
      [0.27, 3760, 5620, 0.09, 0.18],
      [0.36, 4050, 6100, 0.06, 0.14],
    ].forEach(([off, f1, f2, peak, dur]) => {
      const t = now + off;
      const o1 = ctx.createOscillator();
      const o2 = ctx.createOscillator();
      const g = ctx.createGain();
      o1.type = 'sine';
      o2.type = 'triangle';
      o1.frequency.setValueAtTime(f1, t);
      o2.frequency.setValueAtTime(f2, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(peak, t + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o1.connect(g);
      o2.connect(g);
      g.connect(masterGain);
      o1.onended = () => {
        o1.disconnect();
        o2.disconnect();
        g.disconnect();
      };
      o1.start(t);
      o2.start(t);
      o1.stop(t + dur + 0.02);
      o2.stop(t + dur + 0.02);
    });

    // Heavy earthenware wine gourd thud at +0.18s
    const thudT = now + 0.18;
    const thudOsc = ctx.createOscillator();
    const thudG = ctx.createGain();
    thudOsc.type = 'triangle';
    thudOsc.frequency.setValueAtTime(185, thudT);
    thudOsc.frequency.exponentialRampToValueAtTime(72, thudT + 0.16);
    thudG.gain.setValueAtTime(0.0001, thudT);
    thudG.gain.exponentialRampToValueAtTime(0.22, thudT + 0.012);
    thudG.gain.exponentialRampToValueAtTime(0.0001, thudT + 0.18);
    thudOsc.connect(thudG);
    thudG.connect(masterGain);
    thudOsc.onended = () => {
      thudOsc.disconnect();
      thudG.disconnect();
    };
    thudOsc.start(thudT);
    thudOsc.stop(thudT + 0.20);
  }

  function playHeartbeat(intensity = 0.85) {
    ensureStarted();
    if (!ctx || !masterGain || isMuted) return;
    const now = ctx.currentTime;
    const amp = Math.max(0.15, Math.min(1.4, Number(intensity) || 0.85));

    // Visceral dual-thump chest pulse ("thịch... thịch!")
    [
      [0.0, 62, 33, 0.22 * amp, 0.21],
      [0.24, 70, 38, 0.16 * amp, 0.18],
    ].forEach(([off, f0, f1, peak, dur]) => {
      const t = now + off;
      const osc = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f0, t);
      osc.frequency.exponentialRampToValueAtTime(f1, t + dur);
      lp.type = 'lowpass';
      lp.frequency.value = 135;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(peak, t + 0.022);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(lp);
      lp.connect(g);
      g.connect(masterGain);
      osc.onended = () => {
        osc.disconnect();
        lp.disconnect();
        g.disconnect();
      };
      osc.start(t);
      osc.stop(t + dur + 0.03);
    });
  }

  function playDrunkenTinnitus(durationSec = 4.2) {
    ensureStarted();
    if (!ctx || !masterGain || isMuted) return;
    const now = ctx.currentTime;
    const dur = Math.max(0.8, Math.min(8.0, Number(durationSec) || 4.2));

    // Subtle beating high-ear ringing + muffled blood-rush swell as Chí jolts awake in the kiln
    const oscA = ctx.createOscillator();
    const oscB = ctx.createOscillator();
    const ringGain = ctx.createGain();
    oscA.type = 'sine';
    oscB.type = 'sine';
    oscA.frequency.setValueAtTime(3380, now);
    oscA.frequency.exponentialRampToValueAtTime(3190, now + dur);
    oscB.frequency.setValueAtTime(3404, now);
    oscB.frequency.exponentialRampToValueAtTime(3202, now + dur);

    ringGain.gain.setValueAtTime(0.0001, now);
    ringGain.gain.exponentialRampToValueAtTime(0.024, now + 0.22);
    ringGain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    oscA.connect(ringGain);
    oscB.connect(ringGain);
    ringGain.connect(masterGain);

    oscA.onended = () => {
      oscA.disconnect();
      oscB.disconnect();
      ringGain.disconnect();
    };
    oscA.start(now);
    oscB.start(now);
    oscA.stop(now + dur + 0.04);
    oscB.stop(now + dur + 0.04);

    playHeartbeat(0.95);
  }

  function playBambooMoAlarm(worldPos = null) {
    ensureStarted();
    resumeIfSuspendedOrInterrupted();
    if (!ctx || !masterGain || isMuted) return;
    const now = ctx.currentTime;
    const origin = worldPos || { x: -46.5, y: 1.65, z: -1.5 };
    const nearDest = acquireHrtfPanner(origin.x, origin.y ?? 1.65, origin.z, 4.0, 36.0, 1.55, 3.6);
    const farEchoDest = acquireHrtfPanner(-26.0, 1.8, -13.5, 5.0, 42.0, 1.5, 3.8);
    if (!nearDest && !farEchoDest) return;

    const scheduleMoStrike = (dest, t, pitchScale, gainPeak) => {
      if (!dest) return;
      const osc = ctx.createOscillator();
      const bodyBp = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(810 * pitchScale, t);
      osc.frequency.exponentialRampToValueAtTime(435 * pitchScale, t + 0.085);

      bodyBp.type = 'peaking';
      bodyBp.frequency.value = 1280 * pitchScale;
      bodyBp.Q.value = 4.2;
      bodyBp.gain.value = 7.5;

      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(gainPeak, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.145);

      osc.connect(bodyBp);
      bodyBp.connect(g);
      g.connect(dest);
      osc.onended = () => {
        osc.disconnect();
        bodyBp.disconnect();
        g.disconnect();
      };
      osc.start(t);
      osc.stop(t + 0.16);
    };

    // Urgent accelerating 1941 Bắc Bộ village night-watch mõ tre alarm: "Cốc! Cốc! Cốc-cốc-cốc-cốc!"
    if (nearDest) {
      const urgentPattern = [0.0, 0.34, 0.62, 0.83, 1.01, 1.17, 1.32, 1.46, 1.82, 1.98, 2.13, 2.27, 2.41];
      urgentPattern.forEach((off, idx) => {
        const accent = idx === 0 || idx === 1 || idx === 8 ? 1.0 : 0.84;
        const pitch = idx % 2 === 0 ? 1.03 : 0.96;
        scheduleMoStrike(nearDest, now + off, pitch, 0.19 * accent);
      });
    }

    // Answering distant watchpost mõ from Dinh Bá Kiến Tam Quan
    if (farEchoDest) {
      [0.95, 1.24, 1.44, 1.62, 1.79, 2.55, 2.72, 2.88].forEach((off, idx) => {
        scheduleMoStrike(farEchoDest, now + off, idx % 2 === 0 ? 0.89 : 0.84, 0.11);
      });
    }

    // Distant urgent bamboo-grove wind surge + watchman bamboo horn ("tù và tuần đinh")
    if (nearDest) {
      const hornT = now + 0.55;
      const hornOsc = ctx.createOscillator();
      const hornBp = ctx.createBiquadFilter();
      const hornG = ctx.createGain();
      hornOsc.type = 'sawtooth';
      hornOsc.frequency.setValueAtTime(215, hornT);
      hornOsc.frequency.exponentialRampToValueAtTime(262, hornT + 0.28);
      hornOsc.frequency.exponentialRampToValueAtTime(238, hornT + 1.25);
      hornBp.type = 'bandpass';
      hornBp.frequency.value = 540;
      hornBp.Q.value = 3.8;
      hornG.gain.setValueAtTime(0.0001, hornT);
      hornG.gain.exponentialRampToValueAtTime(0.075, hornT + 0.16);
      hornG.gain.exponentialRampToValueAtTime(0.0001, hornT + 1.35);
      hornOsc.connect(hornBp);
      hornBp.connect(hornG);
      hornG.connect(nearDest);
      hornOsc.onended = () => {
        hornOsc.disconnect();
        hornBp.disconnect();
        hornG.disconnect();
      };
      hornOsc.start(hornT);
      hornOsc.stop(hornT + 1.4);
    }
  }

  function playWatchmanAlertMo(worldPos = null, urgent = false) {
    ensureStarted();
    if (!ctx || !masterGain || isMuted) return;
    const now = ctx.currentTime;
    const p = worldPos || watchmanPos;
    const dest = acquireHrtfPanner(
      p.x,
      p.y ?? 1.5,
      p.z,
      AUDIO_RANGE_PRESETS.watchmanMo.refDistance,
      AUDIO_RANGE_PRESETS.watchmanMo.maxDistance,
      AUDIO_RANGE_PRESETS.watchmanMo.power,
      urgent ? 0.9 : 0.45
    );
    if (!dest) return;
    const hits = urgent ? [0.0, 0.16, 0.32] : [0.0];
    hits.forEach((off, idx) => {
      const t = now + off;
      const osc = ctx.createOscillator();
      const bp = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = 'triangle';
      const pitch = urgent ? (idx % 2 === 0 ? 830 : 775) : 720;
      osc.frequency.setValueAtTime(pitch, t);
      osc.frequency.exponentialRampToValueAtTime(430, t + 0.085);
      bp.type = 'peaking';
      bp.frequency.value = 1260;
      bp.Q.value = 4.0;
      bp.gain.value = 6.5;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(urgent ? 0.17 : 0.13, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
      osc.connect(bp);
      bp.connect(g);
      g.connect(dest);
      osc.onended = () => {
        osc.disconnect();
        bp.disconnect();
        g.disconnect();
      };
      osc.start(t);
      osc.stop(t + 0.155);
    });
  }

  function playDoorBash(worldPos = null) {
    ensureStarted();
    if (!ctx || !masterGain || isMuted) return;
    const now = ctx.currentTime;
    const dest = worldPos
      ? acquireHrtfPanner(worldPos.x, worldPos.y ?? 1.2, worldPos.z, 1.8, 14.0, 1.8, 0.55)
      : masterGain;
    if (!dest) return;

    // Heavy ironwood door shoulder-ram thud + wooden latch rattle
    const subOsc = ctx.createOscillator();
    const subG = ctx.createGain();
    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(118, now);
    subOsc.frequency.exponentialRampToValueAtTime(36, now + 0.19);
    subG.gain.setValueAtTime(0.0001, now);
    subG.gain.exponentialRampToValueAtTime(0.24, now + 0.008);
    subG.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
    subOsc.connect(subG);
    subG.connect(dest);

    const plankOsc = ctx.createOscillator();
    const plankBp = ctx.createBiquadFilter();
    const plankG = ctx.createGain();
    plankOsc.type = 'sawtooth';
    plankOsc.frequency.setValueAtTime(245, now);
    plankOsc.frequency.exponentialRampToValueAtTime(128, now + 0.14);
    plankBp.type = 'bandpass';
    plankBp.frequency.value = 390;
    plankBp.Q.value = 3.2;
    plankG.gain.setValueAtTime(0.0001, now);
    plankG.gain.exponentialRampToValueAtTime(0.14, now + 0.006);
    plankG.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
    plankOsc.connect(plankBp);
    plankBp.connect(plankG);
    plankG.connect(dest);

    // Secondary wood frame rattle 90ms later
    const rattleOsc = ctx.createOscillator();
    const rattleG = ctx.createGain();
    rattleOsc.type = 'triangle';
    rattleOsc.frequency.setValueAtTime(980, now + 0.085);
    rattleOsc.frequency.exponentialRampToValueAtTime(510, now + 0.165);
    rattleG.gain.setValueAtTime(0.0001, now + 0.085);
    rattleG.gain.exponentialRampToValueAtTime(0.075, now + 0.092);
    rattleG.gain.exponentialRampToValueAtTime(0.0001, now + 0.175);
    rattleOsc.connect(rattleG);
    rattleG.connect(dest);

    subOsc.onended = () => {
      subOsc.disconnect();
      subG.disconnect();
    };
    plankOsc.onended = () => {
      plankOsc.disconnect();
      plankBp.disconnect();
      plankG.disconnect();
    };
    rattleOsc.onended = () => {
      rattleOsc.disconnect();
      rattleG.disconnect();
    };

    subOsc.start(now);
    plankOsc.start(now);
    rattleOsc.start(now + 0.085);
    subOsc.stop(now + 0.24);
    plankOsc.stop(now + 0.18);
    rattleOsc.stop(now + 0.19);
  }

  function playCeramicShardThrowImpact(worldPosOrDist = 8) {
    ensureStarted();
    if (!ctx || !masterGain || isMuted) return;
    const now = ctx.currentTime;
    let dest = masterGain;
    let atten = 1.0;
    if (worldPosOrDist && typeof worldPosOrDist === 'object' && Number.isFinite(worldPosOrDist.x)) {
      dest = acquireHrtfPanner(
        worldPosOrDist.x,
        worldPosOrDist.y ?? 0.15,
        worldPosOrDist.z,
        2.0,
        16.0,
        1.75,
        0.65
      );
      if (!dest) return;
    } else {
      const dist = Math.max(1.0, Number(worldPosOrDist) || 8.0);
      atten = Math.max(0.22, Math.min(1.0, 6.5 / dist));
    }

    // Crisp shattering Bát Tràng terracotta potsherd ("Choang! Rắc!")
    const partials = [
      [0.0, 1860, 1490, 0.14, 0.16],
      [0.006, 2640, 2210, 0.12, 0.13],
      [0.014, 3480, 2890, 0.09, 0.11],
      [0.055, 2190, 1740, 0.065, 0.10],
      [0.105, 2920, 2410, 0.045, 0.09],
    ];
    partials.forEach(([off, f0, f1, peak, dur]) => {
      const t = now + off;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f0, t);
      osc.frequency.exponentialRampToValueAtTime(f1, t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(peak * atten, t + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(g);
      g.connect(dest);
      osc.onended = () => {
        osc.disconnect();
        g.disconnect();
      };
      osc.start(t);
      osc.stop(t + dur + 0.02);
    });

    if (paperRustleBuf) {
      const crunch = ctx.createBufferSource();
      crunch.buffer = paperRustleBuf;
      crunch.playbackRate.value = 1.65;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 2100;
      const cg = ctx.createGain();
      cg.gain.setValueAtTime(0.11 * atten, now);
      cg.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
      crunch.connect(hp);
      hp.connect(cg);
      cg.connect(dest);
      crunch.onended = () => {
        crunch.disconnect();
        hp.disconnect();
        cg.disconnect();
      };
      crunch.start(now);
      crunch.stop(now + 0.19);
    }
  }

  function playHeavyBreathing(intensity = 0.78) {
    ensureStarted();
    if (!ctx || !masterGain || isMuted) return;
    const now = ctx.currentTime;
    if (now < lastBreathEndTime) return;
    lastBreathEndTime = now + 0.92;

    const amp = Math.max(0.2, Math.min(1.2, Number(intensity) || 0.78));
    const breathBuf = dogBreathBufs[0] || paperRustleBuf;
    if (breathBuf) {
      [
        [0.0, 0.34, 520, 360, 0.075 * amp],
        [0.42, 0.44, 380, 230, 0.062 * amp],
      ].forEach(([off, dur, f0, f1, peak]) => {
        const t = now + off;
        const src = ctx.createBufferSource();
        src.buffer = breathBuf;
        src.loop = true;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(f0, t);
        bp.frequency.exponentialRampToValueAtTime(f1, t + dur);
        bp.Q.value = 2.4;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(peak, t + dur * 0.35);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        src.connect(bp);
        bp.connect(g);
        g.connect(masterGain);
        src.onended = () => {
          src.disconnect();
          bp.disconnect();
          g.disconnect();
        };
        src.start(t);
        src.stop(t + dur + 0.02);
      });
    }
  }

  function playCaptureClubThud() {
    ensureStarted();
    if (!ctx || !masterGain || isMuted) return;
    const now = ctx.currentTime;

    // 1. Fast bamboo-staff air whoosh slicing down right into impact
    const whooshBuf = dogBreathBufs[0] || paperRustleBuf;
    if (whooshBuf) {
      const whoosh = ctx.createBufferSource();
      whoosh.buffer = whooshBuf;
      whoosh.playbackRate.value = 1.45;
      const wBp = ctx.createBiquadFilter();
      wBp.type = 'bandpass';
      wBp.frequency.setValueAtTime(1180, now);
      wBp.frequency.exponentialRampToValueAtTime(320, now + 0.11);
      wBp.Q.value = 1.9;
      const wG = ctx.createGain();
      wG.gain.setValueAtTime(0.0001, now);
      wG.gain.exponentialRampToValueAtTime(0.16, now + 0.024);
      wG.gain.exponentialRampToValueAtTime(0.0001, now + 0.115);
      whoosh.connect(wBp);
      wBp.connect(wG);
      wG.connect(masterGain);
      whoosh.onended = () => {
        whoosh.disconnect();
        wBp.disconnect();
        wG.disconnect();
      };
      whoosh.start(now);
      whoosh.stop(now + 0.125);
    }

    // 2. Sharp seasoned bamboo/hardwood-on-skull crack
    const crack = ctx.createOscillator();
    const crackBp = ctx.createBiquadFilter();
    const crackG = ctx.createGain();
    crack.type = 'sawtooth';
    crack.frequency.setValueAtTime(760, now + 0.018);
    crack.frequency.exponentialRampToValueAtTime(185, now + 0.115);
    crackBp.type = 'bandpass';
    crackBp.frequency.value = 840;
    crackBp.Q.value = 2.8;
    crackG.gain.setValueAtTime(0.0001, now + 0.018);
    crackG.gain.exponentialRampToValueAtTime(0.28, now + 0.023);
    crackG.gain.exponentialRampToValueAtTime(0.0001, now + 0.125);
    crack.connect(crackBp);
    crackBp.connect(crackG);
    crackG.connect(masterGain);

    const snap = ctx.createOscillator();
    const snapG = ctx.createGain();
    snap.type = 'triangle';
    snap.frequency.setValueAtTime(1720, now + 0.018);
    snap.frequency.exponentialRampToValueAtTime(480, now + 0.068);
    snapG.gain.setValueAtTime(0.0001, now + 0.018);
    snapG.gain.exponentialRampToValueAtTime(0.18, now + 0.021);
    snapG.gain.exponentialRampToValueAtTime(0.0001, now + 0.072);
    snap.connect(snapG);
    snapG.connect(masterGain);

    // 3. Heavy visceral sub-bass skull/ground blackout thud
    const thud = ctx.createOscillator();
    const thudG = ctx.createGain();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(118, now + 0.022);
    thud.frequency.exponentialRampToValueAtTime(26, now + 0.46);
    thudG.gain.setValueAtTime(0.0001, now + 0.022);
    thudG.gain.exponentialRampToValueAtTime(0.36, now + 0.038);
    thudG.gain.exponentialRampToValueAtTime(0.0001, now + 0.50);
    thud.connect(thudG);
    thudG.connect(masterGain);

    crack.onended = () => {
      crack.disconnect();
      crackBp.disconnect();
      crackG.disconnect();
    };
    snap.onended = () => {
      snap.disconnect();
      snapG.disconnect();
    };
    thud.onended = () => {
      thud.disconnect();
      thudG.disconnect();
    };
    crack.start(now + 0.018);
    snap.start(now + 0.018);
    thud.start(now + 0.022);
    crack.stop(now + 0.14);
    snap.stop(now + 0.08);
    thud.stop(now + 0.52);
  }

  function playCangueNeckLock() {
    ensureStarted();
    resumeIfSuspendedOrInterrupted();
    if (!ctx || !masterGain || isMuted) return;
    const now = ctx.currentTime;

    // 1. Heavy ironwood (gỗ lim) cangue beams slamming shut around neck ("CỘP!")
    const woodA = ctx.createOscillator();
    const woodB = ctx.createOscillator();
    const woodBp = ctx.createBiquadFilter();
    const woodG = ctx.createGain();
    woodA.type = 'triangle';
    woodA.frequency.setValueAtTime(325, now);
    woodA.frequency.exponentialRampToValueAtTime(112, now + 0.14);
    woodB.type = 'sawtooth';
    woodB.frequency.setValueAtTime(540, now);
    woodB.frequency.exponentialRampToValueAtTime(195, now + 0.11);
    woodBp.type = 'bandpass';
    woodBp.frequency.value = 430;
    woodBp.Q.value = 3.1;
    woodG.gain.setValueAtTime(0.0001, now);
    woodG.gain.exponentialRampToValueAtTime(0.30, now + 0.005);
    woodG.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
    woodA.connect(woodBp);
    woodB.connect(woodBp);
    woodBp.connect(woodG);
    woodG.connect(masterGain);

    const subSlam = ctx.createOscillator();
    const subSlamG = ctx.createGain();
    subSlam.type = 'sine';
    subSlam.frequency.setValueAtTime(98, now);
    subSlam.frequency.exponentialRampToValueAtTime(32, now + 0.30);
    subSlamG.gain.setValueAtTime(0.0001, now);
    subSlamG.gain.exponentialRampToValueAtTime(0.28, now + 0.012);
    subSlamG.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);
    subSlam.connect(subSlamG);
    subSlamG.connect(masterGain);

    woodA.onended = () => {
      woodA.disconnect();
      woodB.disconnect();
      woodBp.disconnect();
      woodG.disconnect();
    };
    subSlam.onended = () => {
      subSlam.disconnect();
      subSlamG.disconnect();
    };
    woodA.start(now);
    woodB.start(now);
    subSlam.start(now);
    woodA.stop(now + 0.175);
    woodB.stop(now + 0.175);
    subSlam.stop(now + 0.36);

    // 2. Forged iron bolt pins dropping & latching ("KENG - CẠCH!")
    const metalPartials = [
      [0.075, 1960, 1710, 0.15, 0.22],
      [0.078, 2890, 2540, 0.11, 0.18],
      [0.155, 1480, 1190, 0.16, 0.16],
      [0.158, 3420, 2980, 0.09, 0.14],
    ];
    metalPartials.forEach(([off, f0, f1, peak, dur]) => {
      const t = now + off;
      const mOsc = ctx.createOscillator();
      const mHp = ctx.createBiquadFilter();
      const mG = ctx.createGain();
      mOsc.type = 'square';
      mOsc.frequency.setValueAtTime(f0, t);
      mOsc.frequency.exponentialRampToValueAtTime(f1, t + dur);
      mHp.type = 'bandpass';
      mHp.frequency.value = f0 * 0.95;
      mHp.Q.value = 5.5;
      mG.gain.setValueAtTime(0.0001, t);
      mG.gain.exponentialRampToValueAtTime(peak, t + 0.003);
      mG.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      mOsc.connect(mHp);
      mHp.connect(mG);
      mG.connect(masterGain);
      mOsc.onended = () => {
        mOsc.disconnect();
        mHp.disconnect();
        mG.disconnect();
      };
      mOsc.start(t);
      mOsc.stop(t + dur + 0.02);
    });

    if (paperRustleBuf) {
      const scrape = ctx.createBufferSource();
      scrape.buffer = paperRustleBuf;
      scrape.playbackRate.value = 1.85;
      const sHp = ctx.createBiquadFilter();
      sHp.type = 'highpass';
      sHp.frequency.value = 2400;
      const sG = ctx.createGain();
      sG.gain.setValueAtTime(0.0001, now + 0.072);
      sG.gain.exponentialRampToValueAtTime(0.11, now + 0.082);
      sG.gain.exponentialRampToValueAtTime(0.0001, now + 0.21);
      scrape.connect(sHp);
      sHp.connect(sG);
      sG.connect(masterGain);
      scrape.onended = () => {
        scrape.disconnect();
        sHp.disconnect();
        sG.disconnect();
      };
      scrape.start(now + 0.072);
      scrape.stop(now + 0.22);
    }

    // 3. Dark 1941 bowed đàn nhị D2 / Ab2 tritone doom chord
    const doomNotes = [
      [73.42, 71.8, 'sawtooth', 0.14],   // D2 bowed root
      [103.83, 101.9, 'sawtooth', 0.11], // Ab2 tritone dread interval
      [146.83, 138.59, 'triangle', 0.09] // D3 -> Db3 mournful cung Oán bend
    ];
    doomNotes.forEach(([f0, f1, type, peak]) => {
      const dt0 = now + 0.14;
      const dur = 2.35;
      const osc = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(f0, dt0);
      osc.frequency.exponentialRampToValueAtTime(f1, dt0 + dur * 0.85);
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(420, dt0);
      lp.frequency.exponentialRampToValueAtTime(165, dt0 + dur);
      lp.Q.value = 2.2;
      g.gain.setValueAtTime(0.0001, dt0);
      g.gain.exponentialRampToValueAtTime(peak, dt0 + 0.22);
      g.gain.exponentialRampToValueAtTime(0.0001, dt0 + dur);
      osc.connect(lp);
      lp.connect(g);
      g.connect(masterGain);
      osc.onended = () => {
        osc.disconnect();
        lp.disconnect();
        g.disconnect();
      };
      osc.start(dt0);
      osc.stop(dt0 + dur + 0.05);
    });
  }

  function playVictoryCommunalDrum(worldPos = null) {
    ensureStarted();
    resumeIfSuspendedOrInterrupted();
    if (!ctx || !masterGain || isMuted) return;
    const now = ctx.currentTime;
    const dest = worldPos
      ? acquireHrtfPanner(worldPos.x, worldPos.y ?? 1.8, worldPos.z, 5.0, 36.0, 1.45, 4.2)
      : masterGain;
    if (!dest) return;

    // Thunderous "Ba Hồi Trống Cái Đại Đình Vũ Đại" ("TÙNG! ... TÙNG! ... TÙNG - TÙNG - TÙNG!")
    const strikes = [
      [0.0, 1.0, 1.15],
      [0.72, 0.96, 1.1],
      [1.42, 0.92, 0.85],
      [1.82, 0.95, 0.85],
      [2.24, 1.12, 1.85],
    ];
    strikes.forEach(([off, gainScale, decaySec]) => {
      const t = now + off;
      const skin = ctx.createOscillator();
      const body = ctx.createOscillator();
      const skinG = ctx.createGain();
      const bodyG = ctx.createGain();

      skin.type = 'sine';
      skin.frequency.setValueAtTime(84, t);
      skin.frequency.exponentialRampToValueAtTime(43, t + 0.18);
      skin.frequency.exponentialRampToValueAtTime(38, t + decaySec);

      body.type = 'triangle';
      body.frequency.setValueAtTime(176, t);
      body.frequency.exponentialRampToValueAtTime(92, t + 0.24);

      skinG.gain.setValueAtTime(0.0001, t);
      skinG.gain.exponentialRampToValueAtTime(0.34 * gainScale, t + 0.012);
      skinG.gain.exponentialRampToValueAtTime(0.0001, t + decaySec);

      bodyG.gain.setValueAtTime(0.0001, t);
      bodyG.gain.exponentialRampToValueAtTime(0.15 * gainScale, t + 0.006);
      bodyG.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);

      skin.connect(skinG);
      body.connect(bodyG);
      skinG.connect(dest);
      bodyG.connect(dest);
      skin.onended = () => {
        skin.disconnect();
        skinG.disconnect();
      };
      body.onended = () => {
        body.disconnect();
        bodyG.disconnect();
      };
      skin.start(t);
      body.start(t);
      skin.stop(t + decaySec + 0.05);
      body.stop(t + 0.32);
    });

    // Solemn bronze communal-hall bell harmonic ("chuông đồng Đại Đình") on the final strike
    [528, 792].forEach((freq, idx) => {
      const bt = now + 2.24;
      const bell = ctx.createOscillator();
      const bg = ctx.createGain();
      bell.type = 'sine';
      bell.frequency.setValueAtTime(freq, bt);
      bg.gain.setValueAtTime(0.0001, bt);
      bg.gain.exponentialRampToValueAtTime(idx === 0 ? 0.085 : 0.045, bt + 0.03);
      bg.gain.exponentialRampToValueAtTime(0.0001, bt + 2.8);
      bell.connect(bg);
      bg.connect(dest);
      bell.onended = () => {
        bell.disconnect();
        bg.disconnect();
      };
      bell.start(bt);
      bell.stop(bt + 2.85);
    });
  }

  function playVillagerPanicGasp(worldPos = null, isMale = false) {
    ensureStarted();
    if (!ctx || !masterGain || isMuted) return;
    const now = ctx.currentTime;
    const dest =
      worldPos && Number.isFinite(worldPos.x)
        ? acquireHrtfPanner(
            worldPos.x,
            Number.isFinite(worldPos.y) ? worldPos.y : 1.45,
            worldPos.z,
            AUDIO_RANGE_PRESETS.npcVoice.refDistance,
            AUDIO_RANGE_PRESETS.npcVoice.maxDistance,
            AUDIO_RANGE_PRESETS.npcVoice.power,
            0.78
          )
        : masterGain;
    if (!dest) return;

    // 1. Sharp startled intake gasp
    const breathSrcBuf = dogBreathBufs[0] || paperRustleBuf;
    if (breathSrcBuf) {
      const gasp = ctx.createBufferSource();
      gasp.buffer = breathSrcBuf;
      gasp.playbackRate.value = isMale ? 1.35 : 1.68;
      const gaspBp = ctx.createBiquadFilter();
      gaspBp.type = 'bandpass';
      gaspBp.frequency.setValueAtTime(1580, now);
      gaspBp.frequency.exponentialRampToValueAtTime(2460, now + 0.11);
      gaspBp.Q.value = 2.6;
      const gaspG = ctx.createGain();
      gaspG.gain.setValueAtTime(0.0001, now);
      gaspG.gain.exponentialRampToValueAtTime(0.11, now + 0.032);
      gaspG.gain.exponentialRampToValueAtTime(0.0001, now + 0.125);
      gasp.connect(gaspBp);
      gaspBp.connect(gaspG);
      gaspG.connect(dest);
      gasp.onended = () => {
        gasp.disconnect();
        gaspBp.disconnect();
        gaspG.disconnect();
      };
      gasp.start(now);
      gasp.stop(now + 0.135);
    }

    // 2. Frightened vocal formant cry ("Ối!" / "Ối làng nước ơi!")
    const cryStart = now + 0.105;
    const cryDur = 0.34;
    const f0 = isMale ? 242 : 418;
    const fPeak = isMale ? 336 : 588;
    const fEnd = isMale ? 198 : 352;

    const vOsc = ctx.createOscillator();
    const vSub = ctx.createOscillator();
    const vib = ctx.createOscillator();
    const vibG = ctx.createGain();
    const formant = ctx.createBiquadFilter();
    const vG = ctx.createGain();

    vOsc.type = 'sawtooth';
    vOsc.frequency.setValueAtTime(f0, cryStart);
    vOsc.frequency.exponentialRampToValueAtTime(fPeak, cryStart + 0.065);
    vOsc.frequency.exponentialRampToValueAtTime(fEnd, cryStart + cryDur);

    vSub.type = 'triangle';
    vSub.frequency.setValueAtTime(f0 * 1.5, cryStart);
    vSub.frequency.exponentialRampToValueAtTime(fPeak * 1.48, cryStart + 0.065);
    vSub.frequency.exponentialRampToValueAtTime(fEnd * 1.45, cryStart + cryDur);

    vib.type = 'sine';
    vib.frequency.value = 8.4;
    vibG.gain.value = isMale ? 7.5 : 13.0;
    vib.connect(vibG);
    vibG.connect(vOsc.frequency);

    formant.type = 'bandpass';
    formant.frequency.setValueAtTime(isMale ? 780 : 1140, cryStart);
    formant.frequency.exponentialRampToValueAtTime(isMale ? 620 : 910, cryStart + cryDur);
    formant.Q.value = 3.4;

    vG.gain.setValueAtTime(0.0001, cryStart);
    vG.gain.exponentialRampToValueAtTime(0.155, cryStart + 0.038);
    vG.gain.exponentialRampToValueAtTime(0.0001, cryStart + cryDur);

    vOsc.connect(formant);
    vSub.connect(formant);
    formant.connect(vG);
    vG.connect(dest);

    vOsc.onended = () => {
      vOsc.disconnect();
      vSub.disconnect();
      vib.disconnect();
      vibG.disconnect();
      formant.disconnect();
      vG.disconnect();
    };
    vib.start(cryStart);
    vOsc.start(cryStart);
    vSub.start(cryStart);
    vib.stop(cryStart + cryDur + 0.03);
    vOsc.stop(cryStart + cryDur + 0.03);
    vSub.stop(cryStart + cryDur + 0.03);
  }

  function playBaKienAuthorityShout(worldPos = null) {
    ensureStarted();
    if (!ctx || !masterGain || isMuted) return;
    const now = ctx.currentTime;
    const dest =
      worldPos && Number.isFinite(worldPos.x)
        ? acquireHrtfPanner(
            worldPos.x,
            Number.isFinite(worldPos.y) ? worldPos.y : 1.55,
            worldPos.z,
            AUDIO_RANGE_PRESETS.npcVoiceAlert.refDistance,
            AUDIO_RANGE_PRESETS.npcVoiceAlert.maxDistance,
            AUDIO_RANGE_PRESETS.npcVoiceAlert.power,
            0.85
          )
        : masterGain;
    if (!dest) return;

    // Stern chest cough/grunt ("Hừm!") followed by authoritative command bark ("Người đâu!")
    const syllables = [
      [0.0, 0.15, 134, 96, 450, 0.15],
      [0.19, 0.34, 158, 114, 590, 0.19],
    ];
    syllables.forEach(([off, dur, pStart, pEnd, formFreq, peak], idx) => {
      const t = now + off;
      const chestOsc = ctx.createOscillator();
      const overtone = ctx.createOscillator();
      const formant = ctx.createBiquadFilter();
      const g = ctx.createGain();

      chestOsc.type = 'sawtooth';
      chestOsc.frequency.setValueAtTime(pStart, t);
      if (idx === 1) {
        chestOsc.frequency.exponentialRampToValueAtTime(pStart * 1.16, t + 0.055);
      }
      chestOsc.frequency.exponentialRampToValueAtTime(pEnd, t + dur);

      overtone.type = 'triangle';
      overtone.frequency.setValueAtTime(pStart * 2.0, t);
      overtone.frequency.exponentialRampToValueAtTime(pEnd * 1.95, t + dur);

      formant.type = 'bandpass';
      formant.frequency.setValueAtTime(formFreq, t);
      formant.frequency.exponentialRampToValueAtTime(formFreq * 0.78, t + dur);
      formant.Q.value = 2.9;

      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(peak, t + 0.026);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      chestOsc.connect(formant);
      overtone.connect(formant);
      formant.connect(g);
      g.connect(dest);

      chestOsc.onended = () => {
        chestOsc.disconnect();
        overtone.disconnect();
        formant.disconnect();
        g.disconnect();
      };
      chestOsc.start(t);
      overtone.start(t);
      chestOsc.stop(t + dur + 0.03);
      overtone.stop(t + dur + 0.03);
    });
  }

  function playAllyShushWhisper(worldPos = null) {
    ensureStarted();
    if (!ctx || !masterGain || isMuted) return;
    const sibilantBuf = paperRustleBuf || dogBreathBufs[0];
    if (!sibilantBuf) return;
    const now = ctx.currentTime;
    const dest =
      worldPos && Number.isFinite(worldPos.x)
        ? acquireHrtfPanner(
            worldPos.x,
            Number.isFinite(worldPos.y) ? worldPos.y : 1.42,
            worldPos.z,
            1.2,
            8.0,
            1.9,
            0.52
          )
        : masterGain;
    if (!dest) return;

    // Intimate close-range "Suỵt..." sibilant whisper (8m max range)
    const src = ctx.createBufferSource();
    src.buffer = sibilantBuf;
    src.loop = true;
    src.playbackRate.value = 1.25;

    const sibBp = ctx.createBiquadFilter();
    sibBp.type = 'bandpass';
    sibBp.frequency.setValueAtTime(4350, now);
    sibBp.frequency.exponentialRampToValueAtTime(3250, now + 0.34);
    sibBp.Q.value = 2.9;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.088, now + 0.038);
    g.gain.exponentialRampToValueAtTime(0.052, now + 0.16);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.36);

    src.connect(sibBp);
    sibBp.connect(g);
    g.connect(dest);
    src.onended = () => {
      src.disconnect();
      sibBp.disconnect();
      g.disconnect();
    };
    src.start(now);
    src.stop(now + 0.38);
  }

  function playLockpickClick(worldPos = null) {
    ensureStarted();
    if (!ctx || !masterGain || isMuted) return;
    const now = ctx.currentTime;
    const dest =
      worldPos && Number.isFinite(worldPos.x)
        ? acquireHrtfPanner(
            worldPos.x,
            worldPos.y ?? 1.0,
            worldPos.z,
            AUDIO_RANGE_PRESETS.doorInteract.refDistance,
            AUDIO_RANGE_PRESETS.doorInteract.maxDistance,
            AUDIO_RANGE_PRESETS.doorInteract.power,
            0.25
          )
        : masterGain;
    if (!dest) return;

    // Two-stage metallic latch/pin click (tumbler catch + spring tick)
    [0, 0.068].forEach((offset, idx) => {
      const t = now + offset;
      const osc = ctx.createOscillator();
      const bp = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(idx === 0 ? 2950 : 3780, t);
      osc.frequency.exponentialRampToValueAtTime(idx === 0 ? 1120 : 1680, t + 0.028);

      bp.type = 'bandpass';
      bp.frequency.value = idx === 0 ? 2400 : 3200;
      bp.Q.value = 4.2;

      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(idx === 0 ? 0.14 : 0.11, t + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.036);

      osc.connect(bp);
      bp.connect(g);
      g.connect(dest);
      osc.onended = () => {
        osc.disconnect();
        bp.disconnect();
        g.disconnect();
      };
      osc.start(t);
      osc.stop(t + 0.04);
    });

    if (paperRustleBuf) {
      const src = ctx.createBufferSource();
      src.buffer = paperRustleBuf;
      src.playbackRate.value = 2.4;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 2800;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.0001, now);
      ng.gain.exponentialRampToValueAtTime(0.075, now + 0.004);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.032);
      src.connect(hp);
      hp.connect(ng);
      ng.connect(dest);
      src.onended = () => {
        src.disconnect();
        hp.disconnect();
        ng.disconnect();
      };
      src.start(now);
      src.stop(now + 0.036);
    }
  }

  function playWinePour(worldPos = null) {
    ensureStarted();
    if (!ctx || !masterGain || isMuted) return;
    const now = ctx.currentTime;
    const dest =
      worldPos && Number.isFinite(worldPos.x)
        ? acquireHrtfPanner(
            worldPos.x,
            worldPos.y ?? 1.1,
            worldPos.z,
            AUDIO_RANGE_PRESETS.doorInteract.refDistance,
            AUDIO_RANGE_PRESETS.doorInteract.maxDistance,
            AUDIO_RANGE_PRESETS.doorInteract.power,
            0.72
          )
        : masterGain;
    if (!dest) return;

    // 5 rising ceramic-gourd glug/bubble chirps as the cup fills
    const glugOffsets = [0, 0.11, 0.21, 0.32, 0.43];
    glugOffsets.forEach((off, idx) => {
      const t = now + off;
      const osc = ctx.createOscillator();
      const bp = ctx.createBiquadFilter();
      const g = ctx.createGain();
      const baseF = 330 + idx * 78;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseF, t);
      osc.frequency.exponentialRampToValueAtTime(baseF * 1.48, t + 0.072);

      bp.type = 'bandpass';
      bp.frequency.value = baseF * 1.25;
      bp.Q.value = 3.6;

      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.068, t + 0.016);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);

      osc.connect(bp);
      bp.connect(g);
      g.connect(dest);
      osc.onended = () => {
        osc.disconnect();
        bp.disconnect();
        g.disconnect();
      };
      osc.start(t);
      osc.stop(t + 0.096);
    });

    // Soft liquid stream hiss bed
    const streamBuf = waterSplashBufs[0] || paperRustleBuf;
    if (streamBuf) {
      const src = ctx.createBufferSource();
      src.buffer = streamBuf;
      src.loop = true;
      src.playbackRate.value = 1.15;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(720, now);
      bp.frequency.exponentialRampToValueAtTime(1450, now + 0.54);
      bp.Q.value = 2.0;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(0.042, now + 0.07);
      g.gain.setValueAtTime(0.036, now + 0.42);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.56);
      src.connect(bp);
      bp.connect(g);
      g.connect(dest);
      src.onended = () => {
        src.disconnect();
        bp.disconnect();
        g.disconnect();
      };
      src.start(now);
      src.stop(now + 0.58);
    }
  }

  function playBananaLeafRustle(worldPos = null) {
    ensureStarted();
    if (!ctx || !masterGain || isMuted) return;
    const leafBuf = waterSplashBufs[1] || paperRustleBuf || dogBreathBufs[0];
    if (!leafBuf) return;
    const now = ctx.currentTime;
    const dest =
      worldPos && Number.isFinite(worldPos.x)
        ? acquireHrtfPanner(
            worldPos.x,
            worldPos.y ?? 1.2,
            worldPos.z,
            AUDIO_RANGE_PRESETS.doorInteract.refDistance,
            AUDIO_RANGE_PRESETS.doorInteract.maxDistance,
            AUDIO_RANGE_PRESETS.doorInteract.power,
            0.55
          )
        : masterGain;
    if (!dest) return;

    // Two overlapping broad-leaf swishes (wet night banana frond)
    [0, 0.14].forEach((off, idx) => {
      const t = now + off;
      const src = ctx.createBufferSource();
      src.buffer = leafBuf;
      src.loop = true;
      src.playbackRate.value = idx === 0 ? 0.88 : 1.04;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(idx === 0 ? 640 : 880, t);
      bp.frequency.exponentialRampToValueAtTime(idx === 0 ? 1280 : 520, t + 0.24);
      bp.Q.value = 1.45;

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(idx === 0 ? 0.072 : 0.052, t + 0.065);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);

      src.connect(bp);
      bp.connect(g);
      g.connect(dest);
      src.onended = () => {
        src.disconnect();
        bp.disconnect();
        g.disconnect();
      };
      src.start(t);
      src.stop(t + 0.30);
    });
  }

  function setVoiceDucking(isSpeaking) {
    isVoiceDucked = Boolean(isSpeaking);
    if (!ctx || !worldDuckGain) return;
    const now = ctx.currentTime;
    const target = isVoiceDucked ? 0.196 : 0.44;
    const tau = isVoiceDucked ? 0.06 : 0.18;
    worldDuckGain.gain.setTargetAtTime(target, now, tau);
  }

  function setBusVolume(busName, value) {
    const clamped = Math.max(0, Math.min(1, Number(value)));
    if (!Number.isFinite(clamped)) return busVolumes[busName] ?? 1;
    if (busName !== 'music' && busName !== 'ambience' && busName !== 'sfx') return clamped;
    busVolumes[busName] = clamped;
    saveStoredMixerVolumes(busVolumes);
    if (ctx) {
      const now = ctx.currentTime;
      const targetNode =
        busName === 'music' ? musicBusGain : busName === 'ambience' ? ambienceBusGain : sfxBusGain;
      if (targetNode) {
        targetNode.gain.setTargetAtTime(mixedVolume(busName), now, 0.04);
      }
    }
    return clamped;
  }

  function getBusVolumes() {
    return { ...busVolumes };
  }

  function setLineOfSightChecker(fn) {
    director.setLineOfSightChecker(fn);
  }

  function setZoneContext(zoneId, isDaytime = false) {
    director.setZone(zoneId, isDaytime);
  }

  function setMusicState(stateOrCtx, suspicion = 0) {
    if (pauseMenuOpen && typeof stateOrCtx === 'object') return director.getState().musicState;
    if (stateOrCtx && typeof stateOrCtx === 'object') {
      const resolved = resolveMusicStateFromContext(stateOrCtx);
      director.setMusicState(resolved, stateOrCtx.suspicion ?? suspicion);
      return resolved;
    }
    director.setMusicState(stateOrCtx, suspicion);
    return stateOrCtx;
  }

  function getAudioContext() {
    return ctx;
  }

  function getMasterGain() {
    return outputGain;
  }

  function unlockFromGesture() {
    ensureStarted();
    if (!ctx) return false;
    playSilentUnlockPulse();
    resumeIfSuspendedOrInterrupted();
    return ctx.state === 'running';
  }

  return {
    ensureStarted,
    unlockFromGesture,
    getAudioContext,
    getMasterGain,
    setVoiceDucking,
    setBusVolume,
    getBusVolumes,
    setPauseMenuOpen,
    setLineOfSightChecker,
    evaluateOcclusion: (x, y, z, out = null) => director.evaluateOcclusion(x, y, z, out),
    setZoneContext,
    setMusicState,
    getDirectorState: () => director.getState(),
    syncListener,
    setWatchmanPos(x, y, z) {
      watchmanPos.x = x;
      watchmanPos.y = y;
      watchmanPos.z = z;
    },
    getListenerPos: () => listenerPos,
    isMuted: () => isMuted,
    toggleMute() {
      ensureStarted();
      isMuted = !isMuted;
      if (outputGain && ctx) {
        outputGain.gain.setTargetAtTime(isMuted ? 0.0 : 1.0, ctx.currentTime, 0.05);
      }
      return isMuted;
    },
    playDoorCreak,
    playPaperRustle,
    playWallSound,
    playWaterSplash,
    triggerWaterPlunge,
    playSurfaceGasp,
    playLanternDouseSizzle,
    notifyExitedWater,
    playSwimStroke,
    playOarStroke,
    playLanternLight,
    playBottleSlosh,
    playChestOpen,
    playMetalPickup,
    playClothRustle,
    playEvidenceInspect,
    playWatchmanFootstep,
    playJumpSound,
    playLandThud,
    playDogBark,
    playPigOink,
    playBuffaloMoo,
    playStingSlurp,
    playLockpickClick,
    playWinePour,
    playBananaLeafRustle,
    playThunderRumble,
    startPrologueMusic,
    stopPrologueMusic,
    playPrologueStep,
    playPoisonWineGulp,
    playCeramicCupDrop,
    playAwakenGasp,
    playSlashFaceRip,
    playSilverCoinsToss,
    playHeartbeat,
    playDrunkenTinnitus,
    playBambooMoAlarm,
    playWatchmanAlertMo,
    playDoorBash,
    playCeramicShardThrowImpact,
    playHeavyBreathing,
    playCaptureClubThud,
    playCangueNeckLock,
    playVictoryCommunalDrum,
    playVillagerPanicGasp,
    playBaKienAuthorityShout,
    playAllyShushWhisper,
    update(elapsed, dt, speedMetersPerSec, onHardSurface, isWading = false, crouched = false, exhausted = false) {
      if (!isStarted || isMuted) return;

      if (wetClothesRemainSec > 0) {
        wetClothesRemainSec = Math.max(0, wetClothesRemainSec - dt);
        if (elapsed >= nextWetDripAt) {
          nextWetDripAt = elapsed + 1.9 + Math.random() * 1.4;
          director.playZoneDrip({ x: listenerPos.x, y: listenerPos.y - 0.65, z: listenerPos.z });
        }
      }

      if (speedMetersPerSec > 0.35) {
        stepAccumulator += dt * speedMetersPerSec;
        const strideLen = speedMetersPerSec > 5.5 ? 2.15 : crouched ? 1.38 : 1.65;
        if (stepAccumulator >= strideLen) {
          stepAccumulator %= strideLen;
          const intensity = crouched ? 0.52 : speedMetersPerSec > 5.5 ? 1.16 : 1;
          if (isWading) {
            if (!playClip(wetStep++ % 2 ? 'wadeB' : 'wadeA', 0.32 * intensity, masterGain, 0, 0.94 + Math.random() * 0.12, 0)) {
              playWaterSplash(0.38);
            }
          } else {
            playFootstep(onHardSurface, intensity, exhausted);
          }
        }
      } else {
        stepAccumulator = 0.8;
      }

      if (elapsed >= nextCricketAt) {
        nextCricketAt = elapsed + 0.75 + Math.random() * 1.45;
        playCricketChirp();
      }
      if (elapsed >= nextFrogAt) {
        nextFrogAt = elapsed + 1.8 + Math.random() * 3.0;
        playPaddyFrog();
      }
      if (elapsed >= nextBambooClapAt) {
        nextBambooClapAt = elapsed + 12.5 + Math.random() * 10.0;
        playBambooClapper();
      }
      if (elapsed >= nextOwlHootAt) {
        nextOwlHootAt = elapsed + 16.0 + Math.random() * 15.0;
        playDistantNightOwl();
      }

      director.update(elapsed);
    },
    dispose() {
      stopPrologueMusic(0.05);
      director.dispose();
      isStarted = false;
      isMuted = true;
      isVoiceDucked = false;
      wetClothesRemainSec = 0;
      if (surfaceGaspTimer) {
        clearTimeout(surfaceGaspTimer);
        surfaceGaspTimer = 0;
      }
      if (lifecycleAbort) {
        lifecycleAbort.abort();
        lifecycleAbort = null;
      }
      if (thunderBakeTimer) {
        clearTimeout(thunderBakeTimer);
        thunderBakeTimer = 0;
      }
      for (let i = 0; i < hrtfPool.length; i++) {
        hrtfPool[i].panner.disconnect();
        hrtfPool[i].filter.disconnect();
        hrtfPool[i].gain.disconnect();
      }
      hrtfPool.length = 0;
      recordingRequest?.abort();
      recordingRequest = null;
      recordings = null;
      for (const source of activeClips) source.stop();
      activeClips.clear();
      footstepBrickBufs = [];
      footstepWoodBufs = [];
      footstepDirtBufs = [];
      footstepLeavesBufs = [];
      footstepGravelBufs = [];
      waterSplashBufs = [];
      dogBreathBufs = [];
      thunderBufs = [];
      paperRustleBuf = null;
      thunderShortFallbackBuf = null;
      silentUnlockBuf = null;
      if (ctx) {
        ctx.close?.().catch(() => {});
        ctx = null;
      }
      outputGain = null;
      worldDuckGain = null;
      underwaterFilter = null;
      musicBusGain = null;
      ambienceBusGain = null;
      sfxBusGain = null;
      windFilterNode = null;
      windGainNode = null;
      masterGain = null;
    },
  };
}
