/**
 * Adaptive Music, 7-Zone Ambient Soundscape & 3D Wall Occlusion Director
 * for Làng Vũ Đại 3D — Vũ Đại Kỳ Án: Đêm Canh Tư (1941).
 *
 * Hybrid architecture:
 * - Streams `/audio/music/menu-open-theme.mp3` via HTMLAudioElement (zero PCM RAM spike on mobile)
 * - Uses sparse 70% life / 30% music Northern Vietnamese folk-horror cues (đàn bầu, đàn nhị, sáo trúc, trống đình)
 * - Crossfades 7 distinct zone ambient signatures across all 11 village zones with day/night awareness
 * - Evaluates zero-allocation 3D wall occlusion via WorldRegistry.hasLineOfSight
 */

import { AUDIO_RANGE_PRESETS } from './spatialAttenuation.js';

export const AUDIO_MUSIC_STATES = Object.freeze([
  'menu',
  'prologue',
  'explore',
  'investigate',
  'infiltrate',
  'chase',
  'hide_freeze',
  'trial',
  'ending_good',
  'ending_tragic',
]);

export const ZONE_AMBIENT_MAP = Object.freeze({
  'lo-gach': 'lo-gach',
  'lo-gach-dong-lua': 'lo-gach',
  'ba-kien': 'ba-kien',
  wake: 'ba-kien',
  'xom-ngheo': 'vuon-chuoi',
  'ben-song': 'bo-song',
  'ao-lang': 'bo-song',
  'trung-tam': 'san-dinh',
  'xom-bac': 'nghia-dia',
  'cho-que': 'cho-lang',
  'xom-giua': 'cho-lang',
  'dan-thuong': 'cho-lang',
});

export const ZONE_WIND_PROFILES = Object.freeze({
  'lo-gach': { freq: 210, q: 2.1, gain: 0.24 },
  'ba-kien': { freq: 175, q: 1.4, gain: 0.14 },
  'vuon-chuoi': { freq: 345, q: 1.15, gain: 0.27 },
  'bo-song': { freq: 320, q: 1.0, gain: 0.25 },
  'san-dinh': { freq: 265, q: 1.5, gain: 0.20 },
  'nghia-dia': { freq: 440, q: 2.3, gain: 0.28 },
  'cho-lang': { freq: 295, q: 1.3, gain: 0.21 },
});

// Vietnamese pentatonic D minor / Bắc Bộ folk scale (D3, F3, G3, A3, C4, D4, F4, G4, A4)
const FOLK_SCALE_HZ = [146.83, 174.61, 196.0, 220.0, 261.63, 293.66, 349.23, 392.0, 440.0];
const BA_KIEN_CLOCK_POS = { x: -37.2, y: 2.2, z: -24.5 };

export function resolveAmbientProfile(zoneId) {
  if (typeof zoneId === 'string' && zoneId in ZONE_AMBIENT_MAP) {
    return ZONE_AMBIENT_MAP[zoneId];
  }
  return 'cho-lang';
}

export function resolveMusicStateFromContext({
  isMenuOpen = false,
  isPrologue = false,
  isTrial = false,
  endingId = null,
  alertLevel = 'calm',
  isHiddenOrCrouched = false,
  nearestWatchmanDist = 999,
  isInsideBaKien = false,
  isInspectingEvidence = false,
  clueProximity = 0,
} = {}) {
  if (endingId) {
    const tragic =
      endingId.includes('ending-3') ||
      endingId.includes('ending-4') ||
      endingId.includes('ending-6') ||
      endingId.includes('bad') ||
      endingId.includes('the-mang');
    return tragic ? 'ending_tragic' : 'ending_good';
  }
  if (isPrologue) return 'prologue';
  if (isTrial) return 'trial';
  if (isMenuOpen) return 'menu';
  if (alertLevel === 'chase') return 'chase';
  if (isHiddenOrCrouched && nearestWatchmanDist < 11.5) return 'hide_freeze';
  if (isInsideBaKien || alertLevel === 'suspicious') return 'infiltrate';
  if (isInspectingEvidence || clueProximity > 0.45) return 'investigate';
  return 'explore';
}

export function createAudioDirector({
  getContext,
  getMusicBus,
  getAmbienceBus,
  acquireHrtfPanner,
  getListenerPos,
  getWindNodes,
  isMuted,
  checkLineOfSight = null,
  menuThemeUrl = '/audio/music/menu-open-theme.mp3',
} = {}) {
  let currentMusicState = 'explore';
  let currentZoneProfile = 'cho-lang';
  let currentSuspicion = 0;
  let isDaytime = false;
  let losChecker = typeof checkLineOfSight === 'function' ? checkLineOfSight : null;

  // Streaming HTMLAudioElement for the 55.5s menu/opening theme (zero PCM decode spike)
  /** @type {HTMLAudioElement | null} */
  let menuAudioEl = null;
  /** @type {MediaElementAudioSourceNode | null} */
  let menuMediaSource = null;
  /** @type {GainNode | null} */
  let menuStreamGain = null;
  let menuStreamFailed = false;
  let menuStreamPlaying = false;

  // Timers for sparse procedural folk cues & zone ambience details
  let nextMusicCueAt = 4.0;
  let musicStepIdx = 0;
  let nextZoneCueAt = 3.2;
  let clockTickToggle = false;
  let nextClockTickAt = 0.8;
  let lastWindProfile = '';

  function evaluateOcclusion(wx, wy, wz, out = null) {
    const res = out || { occluded: false, lowpassHz: 20000, gainScale: 1.0 };
    res.occluded = false;
    res.lowpassHz = 20000;
    res.gainScale = 1.0;
    if (!losChecker || !Number.isFinite(wx) || !Number.isFinite(wz)) {
      return res;
    }
    const lp = getListenerPos?.();
    if (!lp || !Number.isFinite(lp.x) || !Number.isFinite(lp.z)) {
      return res;
    }
    try {
      const clear = losChecker(lp.x, lp.y, lp.z, wx, Number.isFinite(wy) ? wy : 1.35, wz);
      if (!clear) {
        res.occluded = true;
        res.lowpassHz = 760;
        res.gainScale = 0.52;
      }
    } catch {
      // Ignore transient spatial grid errors
    }
    return res;
  }

  function ensureMenuStream() {
    if (menuStreamFailed || typeof Audio === 'undefined') return false;
    const ctx = getContext?.();
    const musicBus = getMusicBus?.();
    if (!ctx || !musicBus || typeof ctx.createMediaElementSource !== 'function') return false;

    if (!menuAudioEl) {
      try {
        const el = new Audio();
        el.src = menuThemeUrl;
        el.loop = true;
        el.preload = 'none';
        el.crossOrigin = 'anonymous';
        el.addEventListener('error', () => {
          menuStreamFailed = true;
          menuStreamPlaying = false;
        });
        const src = ctx.createMediaElementSource(el);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, ctx.currentTime || 0);
        src.connect(g);
        g.connect(musicBus);
        menuAudioEl = el;
        menuMediaSource = src;
        menuStreamGain = g;
      } catch {
        menuStreamFailed = true;
        return false;
      }
    }
    return true;
  }

  function syncMenuStreamPlayback(shouldPlay) {
    const ctx = getContext?.();
    if (!ctx) return;
    if (shouldPlay && !isMuted?.() && ensureMenuStream() && menuAudioEl && menuStreamGain) {
      const now = ctx.currentTime || 0;
      if (!menuStreamPlaying) {
        menuStreamPlaying = true;
        const playPromise = menuAudioEl.play?.();
        if (playPromise && typeof playPromise.catch === 'function') {
          playPromise.catch(() => {
            menuStreamPlaying = false;
          });
        }
      }
      menuStreamGain.gain.setTargetAtTime(0.58, now, 0.45);
    } else if (menuAudioEl && menuStreamGain) {
      const now = ctx.currentTime || 0;
      menuStreamGain.gain.setTargetAtTime(0.0001, now, 0.25);
      if (menuStreamPlaying && !shouldPlay) {
        menuStreamPlaying = false;
        setTimeout(() => {
          if (!menuStreamPlaying && menuAudioEl && !menuAudioEl.paused) {
            try {
              menuAudioEl.pause();
            } catch {
              // Ignore pause errors
            }
          }
        }, 900);
      }
    }
  }

  // --- Sparse Northern Vietnamese Folk-Horror Music Cues ---

  function playDanBauNote(freq, durSec = 3.2, peakGain = 0.085, bendRatio = 0.92) {
    const ctx = getContext?.();
    const musicBus = getMusicBus?.();
    if (!ctx || !musicBus || isMuted?.()) return;
    const now = ctx.currentTime || 0;

    const osc = ctx.createOscillator();
    const harmonic = ctx.createOscillator();
    const lp = ctx.createBiquadFilter();
    const g = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * bendRatio, now + durSec * 0.42);
    osc.frequency.exponentialRampToValueAtTime(freq * (bendRatio + 0.05), now + durSec * 0.85);

    harmonic.type = 'triangle';
    harmonic.frequency.setValueAtTime(freq * 2.0, now);
    harmonic.frequency.exponentialRampToValueAtTime(freq * 2.0 * bendRatio, now + durSec * 0.42);

    const hGain = ctx.createGain();
    hGain.gain.value = 0.16;

    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1400, now);
    lp.frequency.exponentialRampToValueAtTime(520, now + durSec);

    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(peakGain, now + 0.18);
    g.gain.exponentialRampToValueAtTime(0.0001, now + durSec);

    osc.connect(lp);
    harmonic.connect(hGain);
    hGain.connect(lp);
    lp.connect(g);
    g.connect(musicBus);

    osc.onended = () => {
      osc.disconnect();
      harmonic.disconnect();
      hGain.disconnect();
      lp.disconnect();
      g.disconnect();
    };
    osc.start(now);
    harmonic.start(now);
    osc.stop(now + durSec + 0.05);
    harmonic.stop(now + durSec + 0.05);
  }

  function playBambooFlutePhrase(baseFreq, durSec = 2.4, peakGain = 0.07) {
    const ctx = getContext?.();
    const musicBus = getMusicBus?.();
    if (!ctx || !musicBus || isMuted?.()) return;
    const now = ctx.currentTime || 0;

    const osc = ctx.createOscillator();
    const vib = ctx.createOscillator();
    const vibGain = ctx.createGain();
    const bp = ctx.createBiquadFilter();
    const g = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.122, now + durSec * 0.55);

    vib.type = 'sine';
    vib.frequency.value = 5.2;
    vibGain.gain.value = 4.5;
    vib.connect(vibGain);
    vibGain.connect(osc.frequency);

    bp.type = 'bandpass';
    bp.frequency.value = baseFreq * 1.4;
    bp.Q.value = 1.6;

    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(peakGain, now + 0.35);
    g.gain.exponentialRampToValueAtTime(0.0001, now + durSec);

    osc.connect(bp);
    bp.connect(g);
    g.connect(musicBus);

    osc.onended = () => {
      osc.disconnect();
      vib.disconnect();
      vibGain.disconnect();
      bp.disconnect();
      g.disconnect();
    };
    osc.start(now);
    vib.start(now);
    osc.stop(now + durSec + 0.05);
    vib.stop(now + durSec + 0.05);
  }

  function playFolkDrumHit(pitchHz = 96, gainVal = 0.14, decaySec = 0.32) {
    const ctx = getContext?.();
    const musicBus = getMusicBus?.();
    if (!ctx || !musicBus || isMuted?.()) return;
    const now = ctx.currentTime || 0;

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(pitchHz * 1.45, now);
    osc.frequency.exponentialRampToValueAtTime(pitchHz * 0.62, now + decaySec);

    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(gainVal, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, now + decaySec);

    osc.connect(g);
    g.connect(musicBus);
    osc.onended = () => {
      osc.disconnect();
      g.disconnect();
    };
    osc.start(now);
    osc.stop(now + decaySec + 0.04);
  }

  function playDanTranhPluck(freq, peakGain = 0.075) {
    const ctx = getContext?.();
    const musicBus = getMusicBus?.();
    if (!ctx || !musicBus || isMuted?.()) return;
    const now = ctx.currentTime || 0;

    const osc = ctx.createOscillator();
    const lp = ctx.createBiquadFilter();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, now);

    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(2400, now);
    lp.frequency.exponentialRampToValueAtTime(480, now + 1.15);

    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(peakGain, now + 0.014);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 1.25);

    osc.connect(lp);
    lp.connect(g);
    g.connect(musicBus);
    osc.onended = () => {
      osc.disconnect();
      lp.disconnect();
      g.disconnect();
    };
    osc.start(now);
    osc.stop(now + 1.3);
  }

  // --- 7-Zone Ambient Procedural Detail Cues ---

  function playZoneDrip(originPos = null) {
    const ctx = getContext?.();
    const ambBus = getAmbienceBus?.();
    if (!ctx || !ambBus || isMuted?.()) return;
    const now = ctx.currentTime || 0;
    const lp = getListenerPos?.() || { x: 0, y: 1.6, z: 0 };
    const ang = Math.random() * Math.PI * 2;
    const dist = 2.5 + Math.random() * 6.5;
    const px = originPos ? originPos.x : lp.x + Math.cos(ang) * dist;
    const py = originPos ? originPos.y : 0.4;
    const pz = originPos ? originPos.z : lp.z + Math.sin(ang) * dist;
    const dest = acquireHrtfPanner
      ? acquireHrtfPanner(
          px,
          py,
          pz,
          AUDIO_RANGE_PRESETS.zoneDrip.refDistance,
          AUDIO_RANGE_PRESETS.zoneDrip.maxDistance,
          AUDIO_RANGE_PRESETS.zoneDrip.power,
          0.25,
          ambBus
        )
      : ambBus;
    if (!dest) return;

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    const f0 = 980 + Math.random() * 520;
    osc.type = 'sine';
    osc.frequency.setValueAtTime(f0, now);
    osc.frequency.exponentialRampToValueAtTime(f0 * 1.65, now + 0.065);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.055, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);
    osc.connect(g);
    g.connect(dest);
    osc.onended = () => {
      osc.disconnect();
      g.disconnect();
    };
    osc.start(now);
    osc.stop(now + 0.095);
  }

  function playClockTick() {
    const ctx = getContext?.();
    const ambBus = getAmbienceBus?.();
    if (!ctx || !ambBus || isMuted?.()) return;
    const now = ctx.currentTime || 0;
    const occ = evaluateOcclusion(BA_KIEN_CLOCK_POS.x, BA_KIEN_CLOCK_POS.y, BA_KIEN_CLOCK_POS.z);
    const dest = acquireHrtfPanner
      ? acquireHrtfPanner(
          BA_KIEN_CLOCK_POS.x,
          BA_KIEN_CLOCK_POS.y,
          BA_KIEN_CLOCK_POS.z,
          AUDIO_RANGE_PRESETS.zoneClock.refDistance,
          AUDIO_RANGE_PRESETS.zoneClock.maxDistance,
          AUDIO_RANGE_PRESETS.zoneClock.power,
          0.15,
          ambBus
        )
      : ambBus;
    if (!dest) return;

    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const g = ctx.createGain();
    clockTickToggle = !clockTickToggle;
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(clockTickToggle ? 1820 : 1480, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.025);

    filter.type = 'lowpass';
    filter.frequency.value = Math.min(2600, occ.lowpassHz);

    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.045 * occ.gainScale, now + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.032);

    osc.connect(filter);
    filter.connect(g);
    g.connect(dest);
    osc.onended = () => {
      osc.disconnect();
      filter.disconnect();
      g.disconnect();
    };
    osc.start(now);
    osc.stop(now + 0.04);
  }

  function playDistantTempleBell() {
    const ctx = getContext?.();
    const ambBus = getAmbienceBus?.();
    if (!ctx || !ambBus || isMuted?.()) return;
    const now = ctx.currentTime || 0;
    const dest = acquireHrtfPanner
      ? acquireHrtfPanner(
          22.0,
          7.5,
          -12.0,
          AUDIO_RANGE_PRESETS.distantLandmark.refDistance,
          AUDIO_RANGE_PRESETS.distantLandmark.maxDistance,
          AUDIO_RANGE_PRESETS.distantLandmark.power,
          3.6,
          ambBus,
          false
        )
      : ambBus;
    if (!dest) return;

    [196.0, 294.8, 523.4].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      const peak = idx === 0 ? 0.055 : idx === 1 ? 0.028 : 0.012;
      const tail = idx === 0 ? 3.2 : idx === 1 ? 2.1 : 1.2;
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(peak, now + 0.025);
      g.gain.exponentialRampToValueAtTime(0.0001, now + tail);
      osc.connect(g);
      g.connect(dest);
      osc.onended = () => {
        osc.disconnect();
        g.disconnect();
      };
      osc.start(now);
      osc.stop(now + tail + 0.05);
    });
  }

  function playWoodenHullCreak() {
    const ctx = getContext?.();
    const ambBus = getAmbienceBus?.();
    if (!ctx || !ambBus || isMuted?.()) return;
    const now = ctx.currentTime || 0;
    const lp = getListenerPos?.() || { x: 0, y: 1.6, z: 0 };
    const ang = Math.random() * Math.PI * 2;
    const dest = acquireHrtfPanner
      ? acquireHrtfPanner(
          lp.x + Math.cos(ang) * 7,
          0.4,
          lp.z + Math.sin(ang) * 7,
          AUDIO_RANGE_PRESETS.natureLocal.refDistance,
          AUDIO_RANGE_PRESETS.natureLocal.maxDistance,
          AUDIO_RANGE_PRESETS.natureLocal.power,
          0.7,
          ambBus,
          false
        )
      : ambBus;
    if (!dest) return;

    const osc = ctx.createOscillator();
    const bp = ctx.createBiquadFilter();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(118 + Math.random() * 28, now);
    osc.frequency.linearRampToValueAtTime(84, now + 0.45);
    bp.type = 'bandpass';
    bp.frequency.value = 340;
    bp.Q.value = 4.2;
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.036, now + 0.14);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.52);
    osc.connect(bp);
    bp.connect(g);
    g.connect(dest);
    osc.onended = () => {
      osc.disconnect();
      bp.disconnect();
      g.disconnect();
    };
    osc.start(now);
    osc.stop(now + 0.56);
  }

  function playTwigSnap() {
    const ctx = getContext?.();
    const ambBus = getAmbienceBus?.();
    if (!ctx || !ambBus || isMuted?.()) return;
    const now = ctx.currentTime || 0;
    const lp = getListenerPos?.() || { x: 0, y: 1.6, z: 0 };
    const ang = Math.random() * Math.PI * 2;
    const dist = 5.0 + Math.random() * 9.0;
    const dest = acquireHrtfPanner
      ? acquireHrtfPanner(
          lp.x + Math.cos(ang) * dist,
          0.3,
          lp.z + Math.sin(ang) * dist,
          AUDIO_RANGE_PRESETS.zoneMarket.refDistance,
          AUDIO_RANGE_PRESETS.zoneMarket.maxDistance,
          AUDIO_RANGE_PRESETS.zoneMarket.power,
          0.18,
          ambBus
        )
      : ambBus;
    if (!dest) return;

    const len = Math.max(64, Math.floor(ctx.sampleRate * 0.045));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.24));
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1750 + Math.random() * 650;
    bp.Q.value = 1.8;
    const g = ctx.createGain();
    g.gain.value = 0.08;
    src.connect(bp);
    bp.connect(g);
    g.connect(dest);
    src.onended = () => {
      src.disconnect();
      bp.disconnect();
      g.disconnect();
    };
    src.start(now);
  }

  function playDaytimeVillageRooster() {
    const ctx = getContext?.();
    const ambBus = getAmbienceBus?.();
    if (!ctx || !ambBus || isMuted?.()) return;
    const now = ctx.currentTime || 0;
    const lp = getListenerPos?.() || { x: 0, y: 1.6, z: 0 };
    const ang = Math.random() * Math.PI * 2;
    const dest = acquireHrtfPanner
      ? acquireHrtfPanner(
          lp.x + Math.cos(ang) * 12,
          1.5,
          lp.z + Math.sin(ang) * 12,
          AUDIO_RANGE_PRESETS.zoneMarket.refDistance,
          AUDIO_RANGE_PRESETS.zoneMarket.maxDistance,
          AUDIO_RANGE_PRESETS.zoneMarket.power,
          1.4,
          ambBus,
          false
        )
      : ambBus;
    if (!dest) return;

    const osc = ctx.createOscillator();
    const bp = ctx.createBiquadFilter();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(620, now);
    osc.frequency.exponentialRampToValueAtTime(980, now + 0.18);
    osc.frequency.exponentialRampToValueAtTime(790, now + 0.55);
    osc.frequency.exponentialRampToValueAtTime(1120, now + 0.85);
    osc.frequency.exponentialRampToValueAtTime(680, now + 1.2);
    bp.type = 'bandpass';
    bp.frequency.value = 1350;
    bp.Q.value = 2.4;
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.032, now + 0.08);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 1.22);
    osc.connect(bp);
    bp.connect(g);
    g.connect(dest);
    osc.onended = () => {
      osc.disconnect();
      bp.disconnect();
      g.disconnect();
    };
    osc.start(now);
    osc.stop(now + 1.25);
  }

  function syncZoneWind(elapsed) {
    if (lastWindProfile === currentZoneProfile) return;
    const wind = getWindNodes?.();
    const ctx = getContext?.();
    if (!wind?.windFilter || !wind?.windGain || !ctx) return;
    const profile = ZONE_WIND_PROFILES[currentZoneProfile] || ZONE_WIND_PROFILES['cho-lang'];
    const now = ctx.currentTime || 0;
    wind.windFilter.frequency.setTargetAtTime(profile.freq, now, 0.85);
    wind.windFilter.Q.setTargetAtTime(profile.q, now, 0.85);
    wind.windGain.gain.setTargetAtTime(profile.gain, now, 0.85);
    lastWindProfile = currentZoneProfile;
    if (nextZoneCueAt < elapsed + 1.0) nextZoneCueAt = elapsed + 2.2;
  }

  function setMusicState(nextState, suspicion = 0) {
    const valid = AUDIO_MUSIC_STATES.includes(nextState) ? nextState : 'explore';
    currentSuspicion = Math.max(0, Math.min(1, Number(suspicion) || 0));
    if (valid === currentMusicState) return;
    currentMusicState = valid;
    musicStepIdx = 0;
    syncMenuStreamPlayback(valid === 'menu');
    // Immediately schedule next cue appropriately when switching into intense states
    if (valid === 'chase' || valid === 'trial' || valid === 'ending_good' || valid === 'ending_tragic') {
      nextMusicCueAt = 0;
    }
  }

  function setZone(zoneId, daytimeFlag = false) {
    currentZoneProfile = resolveAmbientProfile(zoneId);
    isDaytime = Boolean(daytimeFlag);
  }

  function setLineOfSightChecker(fn) {
    losChecker = typeof fn === 'function' ? fn : null;
  }

  function update(elapsed) {
    const ctx = getContext?.();
    if (!ctx || isMuted?.()) return;

    syncZoneWind(elapsed);

    // 1. Zone-specific 3D ambience cues
    if (currentZoneProfile === 'ba-kien' && elapsed >= nextClockTickAt) {
      nextClockTickAt = elapsed + 1.0;
      playClockTick();
    }

    if (elapsed >= nextZoneCueAt) {
      if (currentZoneProfile === 'lo-gach') {
        playZoneDrip();
        nextZoneCueAt = elapsed + 3.2 + Math.random() * 4.5;
      } else if (currentZoneProfile === 'bo-song') {
        playWoodenHullCreak();
        nextZoneCueAt = elapsed + 6.5 + Math.random() * 7.0;
      } else if (currentZoneProfile === 'san-dinh') {
        playDistantTempleBell();
        nextZoneCueAt = elapsed + 18.0 + Math.random() * 14.0;
      } else if (currentZoneProfile === 'nghia-dia') {
        playTwigSnap();
        nextZoneCueAt = elapsed + 7.5 + Math.random() * 9.0;
      } else if (currentZoneProfile === 'cho-lang' && isDaytime) {
        playDaytimeVillageRooster();
        nextZoneCueAt = elapsed + 14.0 + Math.random() * 12.0;
      } else {
        nextZoneCueAt = elapsed + 6.0 + Math.random() * 6.0;
      }
    }

    // 2. Adaptive 10-state music director (respects 70% silence / 30% cinema ratio)
    if (currentMusicState === 'prologue' || currentMusicState === 'hide_freeze') {
      return;
    }
    if (currentMusicState === 'menu') {
      syncMenuStreamPlayback(true);
      if (!menuStreamFailed) return;
    }

    if (elapsed < nextMusicCueAt) return;

    if (currentMusicState === 'explore' || (currentMusicState === 'menu' && menuStreamFailed)) {
      // Very sparse distant đàn bầu note surrounded by silence
      const note = FOLK_SCALE_HZ[musicStepIdx % 5];
      playDanBauNote(note, 3.8, 0.055, 0.90);
      musicStepIdx++;
      nextMusicCueAt = elapsed + 18.0 + Math.random() * 14.0;
    } else if (currentMusicState === 'investigate') {
      const note = musicStepIdx % 2 === 0 ? 146.83 : 155.56; // D3 / Eb3 minor-second tension
      playDanBauNote(note, 3.2, 0.072, 0.97);
      musicStepIdx++;
      nextMusicCueAt = elapsed + 7.5 + Math.random() * 4.5;
    } else if (currentMusicState === 'infiltrate') {
      const tempoSec = Math.max(0.55, 1.55 - currentSuspicion * 0.85);
      playFolkDrumHit(78 + currentSuspicion * 28, 0.065 + currentSuspicion * 0.055, 0.22);
      if (musicStepIdx % 6 === 0) {
        playDanBauNote(146.83, 2.2, 0.05, 0.94);
      }
      musicStepIdx++;
      nextMusicCueAt = elapsed + tempoSec;
    } else if (currentMusicState === 'chase') {
      const accent = musicStepIdx % 4 === 0;
      playFolkDrumHit(accent ? 118 : 88, accent ? 0.17 : 0.11, 0.24);
      if (musicStepIdx % 4 === 2) {
        playDanBauNote(293.66, 0.9, 0.085, 0.88);
      }
      musicStepIdx++;
      nextMusicCueAt = elapsed + 0.34;
    } else if (currentMusicState === 'trial') {
      if (musicStepIdx % 3 === 0) playFolkDrumHit(74, 0.14, 0.45);
      const chordNote = FOLK_SCALE_HZ[2 + (musicStepIdx % 4)];
      playDanTranhPluck(chordNote, 0.075);
      musicStepIdx++;
      nextMusicCueAt = elapsed + 2.1;
    } else if (currentMusicState === 'ending_good') {
      const idx = musicStepIdx % FOLK_SCALE_HZ.length;
      if (musicStepIdx % 2 === 0) {
        playBambooFlutePhrase(FOLK_SCALE_HZ[Math.min(FOLK_SCALE_HZ.length - 1, idx + 2)], 2.6, 0.075);
      } else {
        playDanTranhPluck(FOLK_SCALE_HZ[idx], 0.068);
      }
      musicStepIdx++;
      nextMusicCueAt = elapsed + 2.4;
    } else if (currentMusicState === 'ending_tragic') {
      const mournful = [220.0, 196.0, 174.61, 146.83][musicStepIdx % 4];
      playDanBauNote(mournful, 4.4, 0.09, 0.87);
      musicStepIdx++;
      nextMusicCueAt = elapsed + (musicStepIdx >= 4 ? 12.0 : 4.8);
    }
  }

  function dispose() {
    syncMenuStreamPlayback(false);
    if (menuAudioEl) {
      try {
        menuAudioEl.pause();
        menuAudioEl.src = '';
      } catch {
        // Ignore teardown errors
      }
      menuAudioEl = null;
    }
    if (menuMediaSource) {
      try {
        menuMediaSource.disconnect();
      } catch {
        // Ignore
      }
      menuMediaSource = null;
    }
    if (menuStreamGain) {
      try {
        menuStreamGain.disconnect();
      } catch {
        // Ignore
      }
      menuStreamGain = null;
    }
    menuStreamPlaying = false;
    lastWindProfile = '';
  }

  return {
    setMusicState,
    setZone,
    setLineOfSightChecker,
    evaluateOcclusion,
    playZoneDrip,
    update,
    dispose,
    getState: () => ({
      musicState: currentMusicState,
      zoneProfile: currentZoneProfile,
      isDaytime,
      suspicion: currentSuspicion,
    }),
  };
}
