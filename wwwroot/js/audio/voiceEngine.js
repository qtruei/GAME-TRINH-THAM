/**
 * Vietnamese Voice & Dialogue Audio Engine for Làng Vũ Đại 3D.
 * File-first Web Audio playback with LRU AudioBuffer cache (mobile RAM safe),
 * warm/de-sibilated 5-stage BiquadFilter EQ + cinema roll-off, optional 3D HRTF spatialization,
 * automatic ambience/SFX ducking callbacks, exact line timing & beat-synchronized playback,
 * and graceful SpeechSynthesis fallback.
 */

import { VOICE_PROFILES, SPEAKER_IDS, resolveSpeakerId, getVoiceProfile } from './voiceProfiles.js';
import { AUDIO_RANGE_PRESETS, computeWorldDistanceAttenuation } from './spatialAttenuation.js';

export { VOICE_PROFILES, SPEAKER_IDS, resolveSpeakerId, getVoiceProfile };

const PRIORITY_LEVELS = Object.freeze({
  low: 0,
  normal: 1,
  high: 2,
  interrupt: 3,
});

function normalizePriority(priority) {
  if (typeof priority === 'number' && Number.isFinite(priority)) return priority;
  if (typeof priority === 'string') {
    const key = priority.trim().toLowerCase();
    if (key in PRIORITY_LEVELS) return PRIORITY_LEVELS[key];
  }
  return PRIORITY_LEVELS.normal;
}

function normalizeText(text) {
  if (typeof text !== 'string') return '';
  return text.trim().replace(/\s+/g, ' ').toLowerCase();
}

function isValidWorldPos(pos) {
  return Boolean(
    pos &&
      typeof pos === 'object' &&
      Number.isFinite(pos.x) &&
      Number.isFinite(pos.y) &&
      Number.isFinite(pos.z)
  );
}

function clamp01(value) {
  if (!Number.isFinite(value)) return 1;
  return Math.max(0, Math.min(1, value));
}

function parsePositiveNumber(value) {
  const num = Number(value);
  return Number.isFinite(num) && num > 0 ? num : null;
}

function parseNonNegativeNumber(value) {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(value);
  return Number.isFinite(num) && num >= 0 ? num : null;
}

function estimateVietnameseDurationSec(text) {
  const clean = typeof text === 'string' ? text.trim() : '';
  if (!clean) return 1.5;
  const words = clean.split(/\s+/).filter(Boolean).length;
  if (words === 0) return 1.5;
  return Math.round(Math.max(0.6, words / 2.8) * 100) / 100;
}

function normalizeManifestEntry(lineId, raw) {
  return {
    lineId,
    speakerId: resolveSpeakerId(raw.speakerId),
    category: typeof raw.category === 'string' ? raw.category : '',
    text: typeof raw.text === 'string' ? raw.text : '',
    url: raw.url.trim(),
    tone: typeof raw.tone === 'string' ? raw.tone : '',
    provider: typeof raw.provider === 'string' ? raw.provider.trim().toLowerCase() : '',
    durationSec: parsePositiveNumber(raw.durationSec),
    pauseAfterMs: parseNonNegativeNumber(raw.pauseAfterMs),
  };
}

function normalizeManifestPayload(payload) {
  /** @type {Record<string, { lineId: string, speakerId: string, category: string, text: string, url: string, tone: string, durationSec: number | null, pauseAfterMs: number | null }>} */
  const entries = Object.create(null);
  if (!payload || typeof payload !== 'object') return entries;

  const source =
    payload.lines && typeof payload.lines === 'object'
      ? payload.lines
      : payload.entries && typeof payload.entries === 'object'
        ? payload.entries
        : payload;

  if (Array.isArray(source)) {
    for (const item of source) {
      if (!item || typeof item !== 'object') continue;
      const lineId = typeof item.lineId === 'string' ? item.lineId : typeof item.id === 'string' ? item.id : '';
      if (!lineId || typeof item.url !== 'string' || !item.url.trim()) continue;
      entries[lineId] = normalizeManifestEntry(lineId, item);
    }
    return entries;
  }

  for (const [key, value] of Object.entries(source)) {
    if (!value || typeof value !== 'object' || typeof value.url !== 'string' || !value.url.trim()) {
      continue;
    }
    const lineId = typeof value.lineId === 'string' && value.lineId.trim() ? value.lineId.trim() : key;
    entries[lineId] = normalizeManifestEntry(lineId, value);
  }
  return entries;
}

function pickVietnameseSpeechVoice(synth, profile) {
  if (!synth || typeof synth.getVoices !== 'function') return null;
  let voices = [];
  try {
    voices = synth.getVoices() || [];
  } catch {
    return null;
  }
  const viVoices = voices.filter((v) => v && typeof v.lang === 'string' && v.lang.toLowerCase().startsWith('vi'));
  if (viVoices.length === 0) return null;

  const wantFemale = profile.gender === 'female';
  const femaleHints = ['hoaimy', 'hoài my', 'linh', 'my', 'an', 'female', 'nu', 'nữ'];
  const maleHints = ['namminh', 'nam minh', 'nam', 'minh', 'male'];
  const hints = wantFemale ? femaleHints : maleHints;

  const matched = viVoices.find((v) => {
    const name = `${v.name || ''} ${v.voiceURI || ''}`.toLowerCase();
    return hints.some((h) => name.includes(h));
  });
  return matched || viVoices[0];
}

/**
 * Create the Vietnamese Voice & Dialogue Audio Engine.
 * @param {Object} [options]
 * @param {() => AudioContext | null} [options.getAudioContext]
 * @param {() => AudioNode | null} [options.getMasterGain]
 * @param {(isSpeaking: boolean) => void} [options.onDuckingChange]
 * @param {string} [options.manifestUrl='/data/voice-manifest.json']
 * @param {typeof fetch} [options.fetchImpl]
 * @param {SpeechSynthesis | null} [options.speechSynthesisImpl]
 * @param {typeof SpeechSynthesisUtterance} [options.SpeechSynthesisUtteranceImpl]
 * @param {number} [options.maxCacheEntries=24]
 */
export function createVoiceEngine({
  getAudioContext = () => null,
  getMasterGain = () => null,
  getListenerPos = () => null,
  evaluateOcclusion = null,
  onDuckingChange = () => {},
  manifestUrl = '/data/voice-manifest.json',
  fetchImpl = typeof globalThis !== 'undefined' && typeof globalThis.fetch === 'function'
    ? globalThis.fetch.bind(globalThis)
    : null,
  speechSynthesisImpl = typeof globalThis !== 'undefined' && globalThis.speechSynthesis
    ? globalThis.speechSynthesis
    : null,
  SpeechSynthesisUtteranceImpl = typeof globalThis !== 'undefined' &&
  typeof globalThis.SpeechSynthesisUtterance === 'function'
    ? globalThis.SpeechSynthesisUtterance
    : null,
  maxCacheEntries = 24,
} = {}) {
  const cacheLimit = Math.max(1, Math.floor(maxCacheEntries) || 24);
  /** @type {Map<string, AudioBuffer>} */
  const bufferCache = new Map();
  /** @type {Map<string, Promise<AudioBuffer | null>>} */
  const inFlightDecodes = new Map();

  /** @type {Record<string, { lineId: string, speakerId: string, category: string, text: string, url: string, tone: string, durationSec: number | null, pauseAfterMs: number | null }> | null} */
  let manifest = null;
  /** @type {Promise<Record<string, any>> | null} */
  let manifestPromise = null;
  /** @type {Map<string, number>} */
  const categoryCursor = new Map();

  let volume = 0.92;
  let muted = false;
  let speaking = false;
  let duckingActive = false;
  let activePriority = -Infinity;
  let activeSpatialGain = 0;
  let playbackToken = 0;
  let sequenceToken = 0;

  // Reusable zero-GC scratch objects for 60Hz spatial voice updates
  const _attenScratch = { dist: 0, inRange: true, gain: 1.0, airLowpassHz: 20000, normDist: 0 };
  const _occScratch = { occluded: false, lowpassHz: 20000, gainScale: 1.0 };
  const _srcPosScratch = { x: 0, y: 0, z: 0 };

  /** @type {AudioContext | null} */
  let cachedCtx = null;
  /** @type {GainNode | null} */
  let voiceBusGain = null;

  /** @type {{ stop: () => void, finish: () => void } | null} */
  let activePlayback = null;
  /** @type {(() => void) | null} */
  let activePauseCancel = null;
  /** @type {(() => void) | null} */
  let activeSequenceAbort = null;

  function setDucking(next) {
    const flag = Boolean(next);
    if (flag === duckingActive) return;
    duckingActive = flag;
    try {
      onDuckingChange(flag);
    } catch {
      // Never let callback errors break voice playback
    }
  }

  function resolveAudioContext() {
    try {
      const ctx = typeof getAudioContext === 'function' ? getAudioContext() : null;
      return ctx || null;
    } catch {
      return null;
    }
  }

  function resolveMasterDestination(ctx) {
    try {
      const master = typeof getMasterGain === 'function' ? getMasterGain() : null;
      if (master) return master;
    } catch {
      // Fall back to ctx.destination
    }
    return ctx ? ctx.destination : null;
  }

  function ensureVoiceBus(ctx) {
    if (!ctx) return null;
    if (voiceBusGain && cachedCtx === ctx) {
      return voiceBusGain;
    }
    if (voiceBusGain) {
      try {
        voiceBusGain.disconnect();
      } catch {
        // Ignore disconnect errors on stale context
      }
      voiceBusGain = null;
    }
    cachedCtx = ctx;
    const gain = ctx.createGain();
    const targetGain = muted ? 0 : volume;
    if (gain.gain && typeof gain.gain.setValueAtTime === 'function') {
      gain.gain.setValueAtTime(targetGain, ctx.currentTime || 0);
    } else if (gain.gain) {
      gain.gain.value = targetGain;
    }
    const dest = resolveMasterDestination(ctx);
    if (dest) {
      gain.connect(dest);
    }
    voiceBusGain = gain;
    return voiceBusGain;
  }

  function applyBusGain() {
    if (!voiceBusGain || !cachedCtx) return;
    const target = muted ? 0 : volume;
    const now = Number.isFinite(cachedCtx.currentTime) ? cachedCtx.currentTime : 0;
    if (voiceBusGain.gain && typeof voiceBusGain.gain.setTargetAtTime === 'function') {
      voiceBusGain.gain.setTargetAtTime(target, now, 0.02);
    } else if (voiceBusGain.gain) {
      voiceBusGain.gain.value = target;
    }
  }

  async function loadManifest() {
    if (manifest) return manifest;
    if (manifestPromise) return manifestPromise;

    manifestPromise = (async () => {
      if (!fetchImpl || !manifestUrl) {
        manifest = Object.create(null);
        return manifest;
      }
      try {
        const res = await fetchImpl(manifestUrl);
        if (!res || !res.ok) {
          manifest = Object.create(null);
          return manifest;
        }
        const json = await res.json();
        manifest = normalizeManifestPayload(json);
      } catch {
        manifest = Object.create(null);
      }
      return manifest;
    })();

    return manifestPromise;
  }

  function getCachedBuffer(url) {
    if (!bufferCache.has(url)) return null;
    const buf = bufferCache.get(url);
    bufferCache.delete(url);
    bufferCache.set(url, buf);
    return buf;
  }

  function putCachedBuffer(url, buf) {
    if (bufferCache.has(url)) {
      bufferCache.delete(url);
    } else if (bufferCache.size >= cacheLimit) {
      const oldestKey = bufferCache.keys().next().value;
      if (oldestKey !== undefined) {
        bufferCache.delete(oldestKey);
      }
    }
    bufferCache.set(url, buf);
  }

  async function fetchAndDecodeBuffer(ctx, url) {
    const cached = getCachedBuffer(url);
    if (cached) return cached;

    if (inFlightDecodes.has(url)) {
      return inFlightDecodes.get(url);
    }

    const decodePromise = (async () => {
      if (!fetchImpl || !ctx || typeof ctx.decodeAudioData !== 'function') return null;
      try {
        const res = await fetchImpl(url);
        if (!res || !res.ok) return null;
        const arrayBuf = await res.arrayBuffer();
        if (!arrayBuf || arrayBuf.byteLength === 0) return null;
        const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
        if (!decoded) return null;
        putCachedBuffer(url, decoded);
        return decoded;
      } catch {
        return null;
      } finally {
        inFlightDecodes.delete(url);
      }
    })();

    inFlightDecodes.set(url, decodePromise);
    return decodePromise;
  }

const CATEGORY_FALLBACK_GROUPS = Object.freeze({
  ambient: ['greeting', 'reaction', 'greet'],
  dialogue: ['greeting', 'reaction', 'greet'],
  greet: ['greeting', 'greet', 'reaction'],
  greeting: ['greeting', 'greet', 'reaction'],
  reaction: ['reaction', 'greeting', 'greet'],
  warning: ['warning', 'alert', 'pursuit', 'challenge', 'greeting'],
  alert: ['alert', 'warning', 'pursuit', 'challenge', 'greeting'],
  danger: ['alert', 'warning', 'pursuit', 'challenge', 'greeting'],
  pursuit: ['pursuit', 'alert', 'warning'],
});

function resolveManifestEntry(entries, { lineId, speakerId, text, category }) {
    if (!entries) return null;
    if (typeof lineId === 'string' && lineId.trim() && entries[lineId.trim()]) {
      return entries[lineId.trim()];
    }

    const canonicalSpeaker = speakerId ? resolveSpeakerId(speakerId) : null;
    const normText = normalizeText(text);
    const normCategory = typeof category === 'string' ? category.trim().toLowerCase() : '';
    const allEntries = Object.values(entries);

    if (normText) {
      const exactMatch = allEntries.find(
        (e) =>
          (!canonicalSpeaker || e.speakerId === canonicalSpeaker) &&
          normalizeText(e.text) === normText
      );
      if (exactMatch) return exactMatch;
    }

    if (canonicalSpeaker && normCategory) {
      const catMatches = allEntries.filter(
        (e) => e.speakerId === canonicalSpeaker && e.category.toLowerCase() === normCategory
      );
      if (catMatches.length > 0) {
        const cursorKey = `${canonicalSpeaker}:${normCategory}`;
        const idx = categoryCursor.get(cursorKey) || 0;
        categoryCursor.set(cursorKey, (idx + 1) % catMatches.length);
        return catMatches[idx];
      }

      const fallbackCats = CATEGORY_FALLBACK_GROUPS[normCategory];
      if (fallbackCats) {
        const allowed = new Set(fallbackCats);
        const aliasMatches = allEntries.filter(
          (e) => e.speakerId === canonicalSpeaker && allowed.has(e.category.toLowerCase())
        );
        if (aliasMatches.length > 0) {
          const cursorKey = `${canonicalSpeaker}:alias:${normCategory}`;
          const idx = categoryCursor.get(cursorKey) || 0;
          categoryCursor.set(cursorKey, (idx + 1) % aliasMatches.length);
          return aliasMatches[idx];
        }
      }
    }

    if (canonicalSpeaker && !normText && !lineId) {
      const speakerMatches = allEntries.filter((e) => e.speakerId === canonicalSpeaker);
      if (speakerMatches.length > 0) {
        const idx = categoryCursor.get(canonicalSpeaker) || 0;
        categoryCursor.set(canonicalSpeaker, (idx + 1) % speakerMatches.length);
        return speakerMatches[idx];
      }
    }

    return null;
  }

  function clearActivePause() {
    const cancel = activePauseCancel;
    activePauseCancel = null;
    if (cancel) {
      try {
        cancel();
      } catch {
        // Ignore cancel errors
      }
    }
  }

  function stopActivePlayback({ clearDucking = true, abortSequence = false } = {}) {
    playbackToken += 1;
    clearActivePause();
    const prev = activePlayback;
    activePlayback = null;
    speaking = false;
    activePriority = -Infinity;
    activeSpatialGain = 0;
    if (prev) {
      try {
        prev.stop();
      } catch {
        // Ignore stop errors
      }
    }
    if (abortSequence) {
      sequenceToken += 1;
      const abortSeq = activeSequenceAbort;
      activeSequenceAbort = null;
      if (abortSeq) {
        try {
          abortSeq();
        } catch {
          // Ignore sequence abort errors
        }
      }
    }
    if (clearDucking) {
      setDucking(false);
    }
  }

  /**
   * Compute timing info for a lineId (or fallback text/speakerId).
   * Priority for durationSec: decoded cached AudioBuffer.duration -> manifest durationSec -> Vietnamese word count (~2.8 words/sec).
   * Priority for pauseAfterMs: explicit opts.pauseAfterMs -> manifest pauseAfterMs -> speaker profile pauseAfterMs (default 400ms).
   * @param {string | null | undefined} lineId
   * @param {{ speakerId?: string, text?: string, pauseAfterMs?: number }} [opts]
   * @returns {{ durationSec: number, pauseAfterMs: number, totalSec: number }}
   */
  function getLineTiming(lineId, opts = {}) {
    const trimmedId = typeof lineId === 'string' ? lineId.trim() : '';
    const entry = manifest && trimmedId ? manifest[trimmedId] || null : null;
    const resolvedSpeakerId = resolveSpeakerId(opts.speakerId || (entry ? entry.speakerId : 'narrator'));
    const profile = getVoiceProfile(resolvedSpeakerId);

    let durationSec = null;
    if (entry && entry.url && bufferCache.has(entry.url)) {
      const cachedBuf = bufferCache.get(entry.url);
      if (cachedBuf && Number.isFinite(cachedBuf.duration) && cachedBuf.duration > 0) {
        durationSec = Math.round(cachedBuf.duration * 1000) / 1000;
      }
    }
    if (durationSec === null && entry && Number.isFinite(entry.durationSec) && entry.durationSec > 0) {
      durationSec = entry.durationSec;
    }
    if (durationSec === null) {
      const textForEstimate = (typeof opts.text === 'string' && opts.text.trim()) || (entry ? entry.text : '');
      durationSec = estimateVietnameseDurationSec(textForEstimate);
    }

    const explicitPause = parseNonNegativeNumber(opts.pauseAfterMs);
    const manifestPause = entry ? parseNonNegativeNumber(entry.pauseAfterMs) : null;
    const profilePause = parseNonNegativeNumber(profile.pauseAfterMs);
    const pauseAfterMs = explicitPause ?? manifestPause ?? profilePause ?? 400;
    const totalSec = Math.round((durationSec + pauseAfterMs / 1000) * 1000) / 1000;

    return { durationSec, pauseAfterMs, totalSec };
  }

  function createProfileEqChain(ctx, profile, destination, provider = '') {
    if (typeof ctx.createBiquadFilter !== 'function') {
      return { input: destination, nodes: [] };
    }
    const isStudioVoice = provider === 'gemini';
    const eqScale = isStudioVoice ? 0.25 : 1.0;
    const eq = profile.eq || { lowGainDb: 0, midFreq: 1400, midGainDb: 0, highGainDb: 0 };
    const low = ctx.createBiquadFilter();
    low.type = 'lowshelf';
    low.frequency.value = 190;
    low.gain.value = (Number.isFinite(eq.lowGainDb) ? eq.lowGainDb : 0) * eqScale;

    const mid = ctx.createBiquadFilter();
    mid.type = 'peaking';
    mid.frequency.value = Number.isFinite(eq.midFreq) ? eq.midFreq : 1400;
    mid.Q.value = 1.0;
    mid.gain.value = (Number.isFinite(eq.midGainDb) ? eq.midGainDb : 0) * eqScale;

    // Gentle de-esser cut around 6.2 kHz (lighter for studio Gemini voices)
    const deEss = ctx.createBiquadFilter();
    deEss.type = 'peaking';
    deEss.frequency.value = 6200;
    deEss.Q.value = 2.2;
    deEss.gain.value = isStudioVoice ? -1.2 : -3.2;

    const high = ctx.createBiquadFilter();
    high.type = 'highshelf';
    high.frequency.value = 3200;
    high.gain.value = (Number.isFinite(eq.highGainDb) ? eq.highGainDb : 0) * eqScale;

    // Gentle cinema warmth lowpass (wider air band for studio Gemini voices)
    const warmthLowpass = ctx.createBiquadFilter();
    warmthLowpass.type = 'lowpass';
    warmthLowpass.frequency.value = isStudioVoice ? 13500 : 9800;
    warmthLowpass.Q.value = 0.707;

    low.connect(mid);
    mid.connect(deEss);
    deEss.connect(high);
    high.connect(warmthLowpass);
    warmthLowpass.connect(destination);

    return { input: low, nodes: [low, mid, deEss, high, warmthLowpass] };
  }

  function resolveVoiceRangeOptions(category, refDistance, maxDistance, power) {
    const catLow = typeof category === 'string' ? category.trim().toLowerCase() : '';
    const isAlert =
      catLow === 'alert' || catLow === 'warning' || catLow === 'pursuit' || catLow === 'danger';
    const base = isAlert ? AUDIO_RANGE_PRESETS.npcVoiceAlert : AUDIO_RANGE_PRESETS.npcVoice;
    return {
      refDistance: Number.isFinite(refDistance) ? refDistance : base.refDistance,
      maxDistance: Number.isFinite(maxDistance) ? maxDistance : base.maxDistance,
      power: Number.isFinite(power) ? power : base.power,
      minLowpassHz: base.minLowpassHz,
    };
  }

  function resolveCurrentListenerPos() {
    try {
      const lp = typeof getListenerPos === 'function' ? getListenerPos() : null;
      return isValidWorldPos(lp) ? lp : null;
    } catch {
      return null;
    }
  }

  function resolveLiveWorldPos(worldPosRef, yOffset, out) {
    if (!worldPosRef) return null;
    let pos = worldPosRef;
    if (typeof worldPosRef === 'function') {
      try {
        pos = worldPosRef();
      } catch {
        return null;
      }
    }
    if (!isValidWorldPos(pos)) return null;
    const dy = Number.isFinite(yOffset) ? yOffset : 0;
    out.x = pos.x;
    out.y = pos.y + dy;
    out.z = pos.z;
    return out;
  }

  function resolveOcclusionAt(x, y, z, out) {
    out.occluded = false;
    out.lowpassHz = 20000;
    out.gainScale = 1.0;
    if (typeof evaluateOcclusion !== 'function') return out;
    try {
      const res = evaluateOcclusion(x, y, z, out);
      if (res && res !== out) {
        out.occluded = Boolean(res.occluded);
        out.lowpassHz = Number.isFinite(res.lowpassHz) ? res.lowpassHz : 20000;
        out.gainScale = Number.isFinite(res.gainScale) ? clamp01(res.gainScale) : 1.0;
      } else if (res === out) {
        out.lowpassHz = Number.isFinite(out.lowpassHz) ? out.lowpassHz : 20000;
        out.gainScale = Number.isFinite(out.gainScale) ? clamp01(out.gainScale) : 1.0;
      }
    } catch {
      out.occluded = false;
      out.lowpassHz = 20000;
      out.gainScale = 1.0;
    }
    return out;
  }

  function createSpatialPannerIfNeeded(ctx, profile, srcPos, destination, rangeOpts, listenerPos) {
    if (!profile.spatial || !isValidWorldPos(srcPos) || typeof ctx.createPanner !== 'function') {
      return { input: destination, panner: null, distanceGain: null, airFilter: null, initialGain: 1.0 };
    }
    const panner = ctx.createPanner();
    panner.panningModel = 'HRTF';
    panner.distanceModel = 'linear';
    panner.refDistance = rangeOpts.refDistance;
    panner.maxDistance = rangeOpts.maxDistance;
    panner.rolloffFactor = 0.0;

    const now = Number.isFinite(ctx.currentTime) ? ctx.currentTime : 0;
    if (panner.positionX && typeof panner.positionX.setValueAtTime === 'function') {
      panner.positionX.setValueAtTime(srcPos.x, now);
      panner.positionY.setValueAtTime(srcPos.y, now);
      panner.positionZ.setValueAtTime(srcPos.z, now);
    } else if (typeof panner.setPosition === 'function') {
      panner.setPosition(srcPos.x, srcPos.y, srcPos.z);
    }

    let inRange = true;
    let baseGain = 1.0;
    let airLowpassHz = 20000;
    if (listenerPos) {
      const atten = computeWorldDistanceAttenuation(listenerPos, srcPos, rangeOpts, _attenScratch);
      inRange = atten.inRange;
      baseGain = atten.gain;
      airLowpassHz = atten.airLowpassHz;
    }
    const occ = resolveOcclusionAt(srcPos.x, srcPos.y, srcPos.z, _occScratch);
    const gVal = inRange ? baseGain * occ.gainScale : 0.0;
    const freqVal = Math.min(airLowpassHz, occ.lowpassHz);

    const distanceGain = typeof ctx.createGain === 'function' ? ctx.createGain() : null;
    const airFilter = typeof ctx.createBiquadFilter === 'function' ? ctx.createBiquadFilter() : null;
    if (airFilter) {
      airFilter.type = 'lowpass';
      if (airFilter.frequency && typeof airFilter.frequency.setValueAtTime === 'function') {
        airFilter.frequency.setValueAtTime(freqVal, now);
      } else if (airFilter.frequency) {
        airFilter.frequency.value = freqVal;
      }
      airFilter.Q.value = 0.707;
    }
    if (distanceGain) {
      if (distanceGain.gain && typeof distanceGain.gain.setValueAtTime === 'function') {
        distanceGain.gain.setValueAtTime(gVal, now);
      } else if (distanceGain.gain) {
        distanceGain.gain.value = gVal;
      }
    }

    if (airFilter && distanceGain) {
      panner.connect(airFilter);
      airFilter.connect(distanceGain);
      distanceGain.connect(destination);
    } else if (distanceGain) {
      panner.connect(distanceGain);
      distanceGain.connect(destination);
    } else {
      panner.connect(destination);
    }
    return { input: panner, panner, distanceGain, airFilter, initialGain: gVal };
  }

  function createDeferred() {
    let settled = false;
    /** @type {() => void} */
    let resolveFn = () => {};
    const promise = new Promise((resolve) => {
      resolveFn = resolve;
    });
    const resolveOnce = () => {
      if (settled) return;
      settled = true;
      resolveFn();
    };
    return { promise, resolveOnce };
  }

  function scheduleTrailingPause(pauseMs, resolveFinished, token) {
    if (!Number.isFinite(pauseMs) || pauseMs <= 0 || muted || token !== playbackToken) {
      resolveFinished();
      return;
    }
    let timerId = null;
    const cancel = () => {
      if (timerId !== null) {
        clearTimeout(timerId);
        timerId = null;
      }
      if (activePauseCancel === cancel) {
        activePauseCancel = null;
      }
      resolveFinished();
    };
    activePauseCancel = cancel;
    timerId = setTimeout(() => {
      timerId = null;
      if (activePauseCancel === cancel) {
        activePauseCancel = null;
      }
      resolveFinished();
    }, pauseMs);
  }

  function playDecodedBuffer(
    ctx,
    buffer,
    profile,
    { worldPos, worldPosYOffset = 0, rangeOpts, priority, provider = '', onEnd, onNaturalEnd, onStopped, token }
  ) {
    if (token !== playbackToken || muted) {
      return false;
    }

    const listenerPos = resolveCurrentListenerPos();
    const resolvedSrcPos = profile.spatial ? resolveLiveWorldPos(worldPos, worldPosYOffset, _srcPosScratch) : null;
    if (profile.spatial && resolvedSrcPos && listenerPos) {
      const preCheck = computeWorldDistanceAttenuation(listenerPos, resolvedSrcPos, rangeOpts, _attenScratch);
      if (!preCheck.inRange) {
        return false;
      }
    }

    if (ctx.state === 'suspended' || ctx.state === 'interrupted') {
      try {
        ctx.resume?.()?.catch?.(() => {});
      } catch {
        // Ignore resume errors
      }
    }

    const bus = ensureVoiceBus(ctx);
    if (!bus) return false;

    const spatial = createSpatialPannerIfNeeded(ctx, profile, resolvedSrcPos, bus, rangeOpts, listenerPos);
    const eqChain = createProfileEqChain(ctx, profile, spatial.input, provider);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(eqChain.input);

    let finished = false;
    const cleanup = () => {
      try {
        source.disconnect();
      } catch {
        // Ignore
      }
      for (const node of eqChain.nodes) {
        try {
          node.disconnect();
        } catch {
          // Ignore
        }
      }
      if (spatial.panner) {
        try {
          spatial.panner.disconnect();
        } catch {
          // Ignore
        }
      }
      if (spatial.airFilter) {
        try {
          spatial.airFilter.disconnect();
        } catch {
          // Ignore
        }
      }
      if (spatial.distanceGain) {
        try {
          spatial.distanceGain.disconnect();
        } catch {
          // Ignore
        }
      }
    };

    const finish = () => {
      if (finished) return;
      finished = true;
      cleanup();
      if (activePlayback && activePlayback.finish === finish) {
        activePlayback = null;
        speaking = false;
        activePriority = -Infinity;
        activeSpatialGain = 0;
        setDucking(false);
      }
      if (typeof onEnd === 'function') {
        try {
          onEnd();
        } catch {
          // Ignore caller errors
        }
      }
      if (typeof onNaturalEnd === 'function') {
        onNaturalEnd();
      }
    };

    const stop = () => {
      if (finished) return;
      finished = true;
      source.onended = null;
      try {
        source.stop(0);
      } catch {
        // Already stopped
      }
      cleanup();
      if (typeof onEnd === 'function') {
        try {
          onEnd();
        } catch {
          // Ignore caller errors
        }
      }
      if (typeof onStopped === 'function') {
        onStopped();
      }
    };

    source.onended = finish;
    activePlayback = {
      kind: 'buffer',
      stop,
      finish,
      spatialCtx: ctx,
      worldPosRef: profile.spatial && resolvedSrcPos ? worldPos : null,
      worldPosYOffset: Number.isFinite(worldPosYOffset) ? worldPosYOffset : 0,
      rangeOpts: rangeOpts || null,
      panner: spatial.panner,
      distanceGain: spatial.distanceGain,
      airFilter: spatial.airFilter,
    };
    speaking = true;
    activePriority = priority;
    activeSpatialGain = spatial.initialGain;
    setDucking(true);

    try {
      source.start(0);
      return true;
    } catch {
      source.onended = null;
      activePlayback = null;
      speaking = false;
      activePriority = -Infinity;
      activeSpatialGain = 0;
      cleanup();
      setDucking(false);
      return false;
    }
  }

  function playSpeechSynthesisFallback(
    text,
    profile,
    { worldPos = null, worldPosYOffset = 0, rangeOpts = null, priority, onEnd, onNaturalEnd, onStopped, token }
  ) {
    if (token !== playbackToken || muted) return false;
    const cleanText = typeof text === 'string' ? text.trim() : '';
    if (!cleanText || !speechSynthesisImpl || !SpeechSynthesisUtteranceImpl) {
      return false;
    }

    const listenerPos = resolveCurrentListenerPos();
    const resolvedSrcPos = profile.spatial ? resolveLiveWorldPos(worldPos, worldPosYOffset, _srcPosScratch) : null;
    let spatialScale = 1.0;
    if (profile.spatial && resolvedSrcPos && listenerPos && rangeOpts) {
      const atten = computeWorldDistanceAttenuation(listenerPos, resolvedSrcPos, rangeOpts, _attenScratch);
      if (!atten.inRange) {
        return false;
      }
      const occ = resolveOcclusionAt(resolvedSrcPos.x, resolvedSrcPos.y, resolvedSrcPos.z, _occScratch);
      spatialScale = atten.gain * occ.gainScale;
    }

    try {
      const viVoice = pickVietnameseSpeechVoice(speechSynthesisImpl, profile);
      // Never fall back to an English / non-Vietnamese OS voice to read Vietnamese dialogue!
      if (!viVoice) {
        return false;
      }

      if (typeof speechSynthesisImpl.cancel === 'function') {
        speechSynthesisImpl.cancel();
      }
      const utterance = new SpeechSynthesisUtteranceImpl(cleanText);
      utterance.lang = 'vi-VN';
      utterance.rate = profile.rate;
      utterance.pitch = profile.pitch;
      utterance.volume = muted ? 0 : clamp01(volume * spatialScale);
      utterance.voice = viVoice;

      let finished = false;
      let watchdogId = 0;
      const clearWatchdog = () => {
        if (watchdogId) {
          clearTimeout(watchdogId);
          watchdogId = 0;
        }
      };
      const finish = () => {
        if (finished) return;
        finished = true;
        clearWatchdog();
        utterance.onend = null;
        utterance.onerror = null;
        if (activePlayback && activePlayback.finish === finish) {
          activePlayback = null;
          speaking = false;
          activePriority = -Infinity;
          activeSpatialGain = 0;
          setDucking(false);
        }
        if (typeof onEnd === 'function') {
          try {
            onEnd();
          } catch {
            // Ignore
          }
        }
        if (typeof onNaturalEnd === 'function') {
          onNaturalEnd();
        }
      };

      const stop = () => {
        if (finished) return;
        finished = true;
        clearWatchdog();
        utterance.onend = null;
        utterance.onerror = null;
        try {
          speechSynthesisImpl.cancel?.();
        } catch {
          // Ignore
        }
        if (typeof onEnd === 'function') {
          try {
            onEnd();
          } catch {
            // Ignore
          }
        }
        if (typeof onStopped === 'function') {
          onStopped();
        }
      };

      utterance.onend = finish;
      utterance.onerror = finish;

      // Safety watchdog: Chromium/Windows SpeechSynthesis can occasionally fail to fire `onend`.
      // Auto-complete after estimated reading time + 2.2s so cutscenes & ducking never stall!
      const estWords = cleanText.split(/\s+/).filter(Boolean).length;
      const watchdogMs = Math.max(2400, Math.min(12000, Math.round((estWords / Math.max(2.0, 2.8 * (profile.rate || 1))) * 1000) + 2200));
      watchdogId = setTimeout(finish, watchdogMs);

      activePlayback = {
        kind: 'tts',
        stop,
        finish,
        spatialCtx: null,
        worldPosRef: profile.spatial && resolvedSrcPos ? worldPos : null,
        worldPosYOffset: Number.isFinite(worldPosYOffset) ? worldPosYOffset : 0,
        rangeOpts: rangeOpts || null,
        panner: null,
        distanceGain: null,
        airFilter: null,
      };
      speaking = true;
      activePriority = priority;
      activeSpatialGain = spatialScale;
      setDucking(true);

      speechSynthesisImpl.speak(utterance);
      return true;
    } catch {
      activePlayback = null;
      speaking = false;
      activePriority = -Infinity;
      activeSpatialGain = 0;
      setDucking(false);
      return false;
    }
  }

  function makeOutOfRangeHandle(resolvedLineId, resolvedSpeakerId, resolvedText, pauseAfterMs, includePause, onEnd, noopStop) {
    const timing = getLineTiming(resolvedLineId, {
      speakerId: resolvedSpeakerId,
      text: resolvedText,
      pauseAfterMs,
    });
    if (typeof onEnd === 'function') {
      try {
        onEnd();
      } catch {
        // Ignore
      }
    }
    return {
      played: false,
      mode: 'out-of-range',
      lineId: resolvedLineId,
      speakerId: resolvedSpeakerId,
      durationSec: timing.durationSec,
      pauseAfterMs: includePause === false ? 0 : timing.pauseAfterMs,
      totalSec: includePause === false ? timing.durationSec : timing.totalSec,
      finished: Promise.resolve(),
      stop: noopStop,
    };
  }

  function isSpatialSourceOutOfRange(profile, worldPos, worldPosYOffset, rangeOpts) {
    if (!profile || !profile.spatial || !worldPos) return false;
    const lp = resolveCurrentListenerPos();
    if (!lp) return false;
    const srcPos = resolveLiveWorldPos(worldPos, worldPosYOffset, _srcPosScratch);
    if (!srcPos) return false;
    const atten = computeWorldDistanceAttenuation(lp, srcPos, rangeOpts, _attenScratch);
    return !atten.inRange;
  }

  async function speakInternal({
    lineId = null,
    speakerId = null,
    text = '',
    category = '',
    worldPos = null,
    worldPosYOffset = 0,
    refDistance = undefined,
    maxDistance = undefined,
    power = undefined,
    priority = 'normal',
    pauseAfterMs = undefined,
    includePause = true,
    onEnd = null,
    _keepSequence = false,
  } = {}) {
    const reqPriority = normalizePriority(priority);
    const noopStop = () => {};

    // Pre-cull spatial NPC speech outside fixed hearing radius BEFORE interrupting/loading (0 decode, 0 ducking!)
    if (worldPos) {
      const prelimEntry =
        manifest && typeof lineId === 'string' && lineId.trim() ? manifest[lineId.trim()] || null : null;
      const prelimSpeakerRaw = speakerId || (prelimEntry ? prelimEntry.speakerId : null);
      if (prelimSpeakerRaw) {
        const prelimProfile = getVoiceProfile(resolveSpeakerId(prelimSpeakerRaw));
        const prelimRangeOpts = resolveVoiceRangeOptions(
          category || (prelimEntry ? prelimEntry.category : ''),
          refDistance,
          maxDistance,
          power
        );
        if (isSpatialSourceOutOfRange(prelimProfile, worldPos, worldPosYOffset, prelimRangeOpts)) {
          return makeOutOfRangeHandle(
            prelimEntry ? prelimEntry.lineId : lineId,
            prelimProfile.id,
            text || (prelimEntry ? prelimEntry.text : ''),
            pauseAfterMs,
            includePause,
            onEnd,
            noopStop
          );
        }
      }
    }

    if (muted) {
      const timing = getLineTiming(lineId, { speakerId, text, pauseAfterMs });
      if (typeof onEnd === 'function') {
        try {
          onEnd();
        } catch {
          // Ignore
        }
      }
      return {
        played: false,
        mode: 'none',
        lineId,
        speakerId: speakerId ? resolveSpeakerId(speakerId) : undefined,
        durationSec: timing.durationSec,
        pauseAfterMs: includePause === false ? 0 : timing.pauseAfterMs,
        totalSec: includePause === false ? timing.durationSec : timing.totalSec,
        finished: Promise.resolve(),
        stop: noopStop,
      };
    }

    if (speaking && reqPriority < activePriority) {
      const timing = getLineTiming(lineId, { speakerId, text, pauseAfterMs });
      if (typeof onEnd === 'function') {
        try {
          onEnd();
        } catch {
          // Ignore
        }
      }
      return {
        played: false,
        mode: 'skipped',
        lineId,
        speakerId: speakerId ? resolveSpeakerId(speakerId) : undefined,
        durationSec: timing.durationSec,
        pauseAfterMs: includePause === false ? 0 : timing.pauseAfterMs,
        totalSec: includePause === false ? timing.durationSec : timing.totalSec,
        finished: Promise.resolve(),
        stop: noopStop,
      };
    }

    stopActivePlayback({ clearDucking: true, abortSequence: !_keepSequence });
    const myToken = playbackToken;

    const entries = await loadManifest();
    if (myToken !== playbackToken || muted) {
      const timing = getLineTiming(lineId, { speakerId, text, pauseAfterMs });
      return {
        played: false,
        mode: 'cancelled',
        lineId,
        speakerId: speakerId ? resolveSpeakerId(speakerId) : undefined,
        durationSec: timing.durationSec,
        pauseAfterMs: includePause === false ? 0 : timing.pauseAfterMs,
        totalSec: includePause === false ? timing.durationSec : timing.totalSec,
        finished: Promise.resolve(),
        stop: noopStop,
      };
    }

    const entry = resolveManifestEntry(entries, { lineId, speakerId, text, category });
    const resolvedSpeakerId = resolveSpeakerId(speakerId || (entry ? entry.speakerId : 'narrator'));
    const profile = getVoiceProfile(resolvedSpeakerId);
    const resolvedText = (typeof text === 'string' && text.trim()) || (entry ? entry.text : '');
    const resolvedLineId = entry ? entry.lineId : lineId;
    const rangeOpts = resolveVoiceRangeOptions(
      category || (entry ? entry.category : ''),
      refDistance,
      maxDistance,
      power
    );

    // Post-manifest distance check (catches speakLine(id, { worldPos }) without speakerId BEFORE audio fetch!)
    if (isSpatialSourceOutOfRange(profile, worldPos, worldPosYOffset, rangeOpts)) {
      return makeOutOfRangeHandle(
        resolvedLineId,
        profile.id,
        resolvedText,
        pauseAfterMs,
        includePause,
        onEnd,
        noopStop
      );
    }

    const makeHandleStop = (resolveFinished) => () => {
      if (myToken === playbackToken) {
        stopActivePlayback({ clearDucking: true, abortSequence: !_keepSequence });
      }
      resolveFinished();
    };

    if (entry && entry.url) {
      const ctx = resolveAudioContext();
      if (ctx) {
        const buffer = await fetchAndDecodeBuffer(ctx, entry.url);
        if (myToken !== playbackToken || muted) {
          const timing = getLineTiming(resolvedLineId, {
            speakerId: profile.id,
            text: resolvedText,
            pauseAfterMs,
          });
          return {
            played: false,
            mode: 'cancelled',
            lineId: resolvedLineId,
            speakerId: profile.id,
            durationSec: timing.durationSec,
            pauseAfterMs: includePause === false ? 0 : timing.pauseAfterMs,
            totalSec: includePause === false ? timing.durationSec : timing.totalSec,
            finished: Promise.resolve(),
            stop: noopStop,
          };
        }
        // Post-decode distance re-check (player or NPC may have moved out of range during async fetch/decode!)
        if (isSpatialSourceOutOfRange(profile, worldPos, worldPosYOffset, rangeOpts)) {
          setDucking(false);
          return makeOutOfRangeHandle(
            resolvedLineId,
            profile.id,
            resolvedText,
            pauseAfterMs,
            includePause,
            onEnd,
            noopStop
          );
        }
        if (buffer) {
          const timing = getLineTiming(resolvedLineId, {
            speakerId: profile.id,
            text: resolvedText,
            pauseAfterMs,
          });
          const effectivePauseMs = includePause === false ? 0 : timing.pauseAfterMs;
          const durationSec =
            Number.isFinite(buffer.duration) && buffer.duration > 0
              ? Math.round(buffer.duration * 1000) / 1000
              : timing.durationSec;
          const totalSec = Math.round((durationSec + effectivePauseMs / 1000) * 1000) / 1000;
          const deferred = createDeferred();

          const started = playDecodedBuffer(ctx, buffer, profile, {
            worldPos,
            worldPosYOffset,
            rangeOpts,
            priority: reqPriority,
            provider: entry.provider || '',
            onEnd,
            onNaturalEnd: () => scheduleTrailingPause(effectivePauseMs, deferred.resolveOnce, myToken),
            onStopped: () => deferred.resolveOnce(),
            token: myToken,
          });
          if (started) {
            return {
              played: true,
              mode: 'file',
              lineId: resolvedLineId,
              speakerId: profile.id,
              durationSec,
              pauseAfterMs: effectivePauseMs,
              totalSec,
              finished: deferred.promise,
              stop: makeHandleStop(deferred.resolveOnce),
            };
          }
          deferred.resolveOnce();
        }
      }
    }

    // Re-check distance right before TTS fallback
    if (isSpatialSourceOutOfRange(profile, worldPos, worldPosYOffset, rangeOpts)) {
      setDucking(false);
      return makeOutOfRangeHandle(
        resolvedLineId,
        profile.id,
        resolvedText,
        pauseAfterMs,
        includePause,
        onEnd,
        noopStop
      );
    }

    const timing = getLineTiming(resolvedLineId, {
      speakerId: profile.id,
      text: resolvedText,
      pauseAfterMs,
    });
    const effectivePauseMs = includePause === false ? 0 : timing.pauseAfterMs;
    const totalSec = Math.round((timing.durationSec + effectivePauseMs / 1000) * 1000) / 1000;
    const ttsDeferred = createDeferred();

    const ttsStarted = playSpeechSynthesisFallback(resolvedText, profile, {
      worldPos,
      worldPosYOffset,
      rangeOpts,
      priority: reqPriority,
      onEnd,
      onNaturalEnd: () => scheduleTrailingPause(effectivePauseMs, ttsDeferred.resolveOnce, myToken),
      onStopped: () => ttsDeferred.resolveOnce(),
      token: myToken,
    });
    if (ttsStarted) {
      return {
        played: true,
        mode: 'tts',
        lineId: resolvedLineId,
        speakerId: profile.id,
        durationSec: timing.durationSec,
        pauseAfterMs: effectivePauseMs,
        totalSec,
        finished: ttsDeferred.promise,
        stop: makeHandleStop(ttsDeferred.resolveOnce),
      };
    }

    ttsDeferred.resolveOnce();
    setDucking(false);
    if (typeof onEnd === 'function') {
      try {
        onEnd();
      } catch {
        // Ignore
      }
    }
    return {
      played: false,
      mode: 'none',
      lineId: resolvedLineId,
      speakerId: profile.id,
      durationSec: timing.durationSec,
      pauseAfterMs: effectivePauseMs,
      totalSec,
      finished: Promise.resolve(),
      stop: noopStop,
    };
  }

  /**
   * Speak a manifest line by ID (with optional text/speakerId fallback and 3D world position).
   * Returns a Promise resolving to a playback handle `{ played, mode, lineId, speakerId, durationSec, pauseAfterMs, totalSec, finished, stop }`.
   * @param {string} lineId
   * @param {Object} [options]
   * @param {string} [options.speakerId]
   * @param {string} [options.text]
   * @param {string} [options.category]
   * @param {{ x: number, y: number, z: number } | null} [options.worldPos]
   * @param {number | 'low' | 'normal' | 'high' | 'interrupt'} [options.priority]
   * @param {number} [options.pauseAfterMs]
   * @param {boolean} [options.includePause=true]
   * @param {() => void} [options.onEnd]
   */
  function speakLine(lineId, options = {}) {
    return speakInternal({ ...options, lineId });
  }

  /**
   * Speak arbitrary Vietnamese text for a speaker (checks manifest for exact text/category match first, then falls back to SpeechSynthesis).
   * Returns a Promise resolving to a playback handle `{ played, mode, lineId, speakerId, durationSec, pauseAfterMs, totalSec, finished, stop }`.
   * @param {string} speakerId
   * @param {string} text
   * @param {Object} [options]
   * @param {string} [options.lineId]
   * @param {string} [options.category]
   * @param {{ x: number, y: number, z: number } | null} [options.worldPos]
   * @param {number | 'low' | 'normal' | 'high' | 'interrupt'} [options.priority]
   * @param {number} [options.pauseAfterMs]
   * @param {boolean} [options.includePause=true]
   * @param {() => void} [options.onEnd]
   */
  function speakText(speakerId, text, options = {}) {
    return speakInternal({ ...options, speakerId, text });
  }

  /**
   * Play a sequence of beats in order with exact natural pauses between beats.
   * Aborts cleanly via `signal` or `engine.stop()` / `engine.setMuted(true)` — never hangs.
   * @param {Array<{ lineId?: string, speakerId?: string, text?: string, category?: string, pauseAfterMs?: number, worldPos?: { x: number, y: number, z: number } | null, priority?: number | string }>} items
   * @param {Object} [options]
   * @param {(item: any, index: number, timing: { durationSec: number, pauseAfterMs: number, totalSec: number }) => void} [options.onBeatStart]
   * @param {(item: any, index: number, handle: any) => void} [options.onBeatEnd]
   * @param {AbortSignal | null} [options.signal]
   * @returns {Promise<{ completed: boolean, aborted: boolean, playedCount: number }>}
   */
  async function speakSequence(items, { onBeatStart = null, onBeatEnd = null, signal = null } = {}) {
    if (!Array.isArray(items) || items.length === 0) {
      return { completed: true, aborted: false, playedCount: 0 };
    }
    if (signal?.aborted) {
      return { completed: false, aborted: true, playedCount: 0 };
    }

    stopActivePlayback({ clearDucking: true, abortSequence: true });
    const mySeqToken = sequenceToken;
    let aborted = false;
    let playedCount = 0;

    const triggerAbort = () => {
      if (aborted) return;
      aborted = true;
      if (activeSequenceAbort === triggerAbort) {
        activeSequenceAbort = null;
      }
      stopActivePlayback({ clearDucking: true, abortSequence: false });
    };

    activeSequenceAbort = triggerAbort;
    const onSignalAbort = () => triggerAbort();
    if (signal && typeof signal.addEventListener === 'function') {
      signal.addEventListener('abort', onSignalAbort, { once: true });
    }

    try {
      await loadManifest();
      if (aborted || signal?.aborted || mySeqToken !== sequenceToken) {
        return { completed: false, aborted: true, playedCount };
      }

      for (let i = 0; i < items.length; i += 1) {
        if (aborted || signal?.aborted || mySeqToken !== sequenceToken) {
          aborted = true;
          break;
        }
        const item = items[i];
        if (!item || typeof item !== 'object') continue;

        const timing = getLineTiming(item.lineId, {
          speakerId: item.speakerId,
          text: item.text,
          pauseAfterMs: item.pauseAfterMs,
        });

        if (typeof onBeatStart === 'function') {
          try {
            onBeatStart(item, i, timing);
          } catch {
            // Never let caller callback break sequence
          }
        }

        if (aborted || signal?.aborted || mySeqToken !== sequenceToken) {
          aborted = true;
          break;
        }

        const handle = await speakInternal({
          lineId: item.lineId ?? null,
          speakerId: item.speakerId ?? null,
          text: item.text ?? '',
          category: item.category ?? '',
          worldPos: item.worldPos ?? null,
          worldPosYOffset: item.worldPosYOffset ?? 0,
          refDistance: item.refDistance,
          maxDistance: item.maxDistance,
          power: item.power,
          priority: item.priority ?? 'high',
          pauseAfterMs: item.pauseAfterMs,
          includePause: item.includePause !== false,
          _keepSequence: true,
        });

        if (aborted || signal?.aborted || mySeqToken !== sequenceToken) {
          aborted = true;
          handle.stop?.();
          break;
        }

        await handle.finished;

        if (aborted || signal?.aborted || mySeqToken !== sequenceToken) {
          aborted = true;
          break;
        }

        playedCount += 1;
        if (typeof onBeatEnd === 'function') {
          try {
            onBeatEnd(item, i, handle);
          } catch {
            // Never let caller callback break sequence
          }
        }
      }

      return { completed: !aborted, aborted, playedCount };
    } finally {
      if (activeSequenceAbort === triggerAbort) {
        activeSequenceAbort = null;
      }
      if (signal && typeof signal.removeEventListener === 'function') {
        signal.removeEventListener('abort', onSignalAbort);
      }
    }
  }

  function updateSpatialListener(listenerPos) {
    if (!activePlayback || !activePlayback.worldPosRef || !activePlayback.rangeOpts) return;
    const lp = isValidWorldPos(listenerPos) ? listenerPos : resolveCurrentListenerPos();
    if (!lp) return;
    const srcPos = resolveLiveWorldPos(
      activePlayback.worldPosRef,
      activePlayback.worldPosYOffset,
      _srcPosScratch
    );
    if (!srcPos) return;

    const atten = computeWorldDistanceAttenuation(
      lp,
      srcPos,
      activePlayback.rangeOpts,
      _attenScratch
    );
    const ctx = activePlayback.spatialCtx;
    const now = ctx && Number.isFinite(ctx.currentTime) ? ctx.currentTime : 0;
    const panner = activePlayback.panner;
    const gNode = activePlayback.distanceGain;
    const fNode = activePlayback.airFilter;

    // Continuously track moving/patrolling NPCs in 3D HRTF panner
    if (panner) {
      if (panner.positionX && typeof panner.positionX.setTargetAtTime === 'function') {
        panner.positionX.setTargetAtTime(srcPos.x, now, 0.035);
        panner.positionY.setTargetAtTime(srcPos.y, now, 0.035);
        panner.positionZ.setTargetAtTime(srcPos.z, now, 0.035);
      } else if (panner.positionX && typeof panner.positionX.setValueAtTime === 'function') {
        panner.positionX.setValueAtTime(srcPos.x, now);
        panner.positionY.setValueAtTime(srcPos.y, now);
        panner.positionZ.setValueAtTime(srcPos.z, now);
      } else if (typeof panner.setPosition === 'function') {
        panner.setPosition(srcPos.x, srcPos.y, srcPos.z);
      }
    }

    // Hard-cutoff at maxDistance: drive gain to EXACT 0.0 and immediately stop playback + clear ducking
    if (!atten.inRange) {
      activeSpatialGain = 0.0;
      if (gNode && gNode.gain) {
        if (typeof gNode.gain.cancelScheduledValues === 'function') {
          gNode.gain.cancelScheduledValues(now);
        }
        if (typeof gNode.gain.setValueAtTime === 'function') {
          gNode.gain.setValueAtTime(0.0, now);
        } else {
          gNode.gain.value = 0.0;
        }
      }
      stopActivePlayback({ clearDucking: true, abortSequence: false });
      return;
    }

    const occ = resolveOcclusionAt(srcPos.x, srcPos.y, srcPos.z, _occScratch);
    const targetGain = atten.gain * occ.gainScale;
    const targetFreq = Math.min(atten.airLowpassHz, occ.lowpassHz);
    activeSpatialGain = targetGain;

    if (gNode && gNode.gain) {
      if (typeof gNode.gain.setTargetAtTime === 'function') {
        gNode.gain.setTargetAtTime(targetGain, now, 0.04);
      } else {
        gNode.gain.value = targetGain;
      }
    }
    if (fNode && fNode.frequency) {
      if (typeof fNode.frequency.setTargetAtTime === 'function') {
        fNode.frequency.setTargetAtTime(targetFreq, now, 0.04);
      } else {
        fNode.frequency.value = targetFreq;
      }
    }
  }

  function stop() {
    stopActivePlayback({ clearDucking: true, abortSequence: true });
  }

  function setVolume(nextVolume) {
    volume = clamp01(nextVolume);
    applyBusGain();
  }

  function getVolume() {
    return volume;
  }

  function setMuted(nextMuted) {
    muted = Boolean(nextMuted);
    applyBusGain();
    if (muted) {
      stopActivePlayback({ clearDucking: true, abortSequence: true });
    }
  }

  function isMuted() {
    return muted;
  }

  function isSpeaking() {
    return speaking;
  }

  function getActiveSpatialGain() {
    return speaking && !muted ? activeSpatialGain : 0;
  }

  function dispose() {
    stopActivePlayback({ clearDucking: true, abortSequence: true });
    bufferCache.clear();
    inFlightDecodes.clear();
    if (voiceBusGain) {
      try {
        voiceBusGain.disconnect();
      } catch {
        // Ignore
      }
      voiceBusGain = null;
    }
    cachedCtx = null;
  }

  return {
    loadManifest,
    getLineTiming,
    speakLine,
    speakText,
    speakSequence,
    updateSpatialListener,
    stop,
    setVolume,
    getVolume,
    setMuted,
    isMuted,
    isSpeaking,
    getActiveSpatialGain,
    getProfile: getVoiceProfile,
    resolveSpeakerId,
    dispose,
  };
}
