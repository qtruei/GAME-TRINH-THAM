import test from 'node:test';
import assert from 'node:assert/strict';

import {
  VOICE_PROFILES,
  SPEAKER_IDS,
  resolveSpeakerId,
  getVoiceProfile,
} from '../wwwroot/js/audio/voiceProfiles.js';
import { createVoiceEngine } from '../wwwroot/js/audio/voiceEngine.js';

function createMockAudioContext() {
  const created = {
    gains: [],
    filters: [],
    panners: [],
    sources: [],
    decodedCount: 0,
  };

  function makeParam(initial = 0) {
    return {
      value: initial,
      setValueAtTime(v) {
        this.value = v;
      },
      setTargetAtTime(v) {
        this.value = v;
      },
    };
  }

  const ctx = {
    state: 'running',
    currentTime: 1.0,
    destination: { kind: 'destination' },
    resume: async () => {
      ctx.state = 'running';
    },
    createGain() {
      const node = {
        kind: 'gain',
        gain: makeParam(1),
        connectedTo: [],
        disconnected: false,
        connect(dest) {
          this.connectedTo.push(dest);
          return dest;
        },
        disconnect() {
          this.disconnected = true;
        },
      };
      created.gains.push(node);
      return node;
    },
    createBiquadFilter() {
      const node = {
        kind: 'biquad',
        type: 'peaking',
        frequency: makeParam(1000),
        Q: makeParam(1),
        gain: makeParam(0),
        connectedTo: [],
        disconnected: false,
        connect(dest) {
          this.connectedTo.push(dest);
          return dest;
        },
        disconnect() {
          this.disconnected = true;
        },
      };
      created.filters.push(node);
      return node;
    },
    createPanner() {
      const node = {
        kind: 'panner',
        panningModel: 'equalpower',
        distanceModel: 'inverse',
        refDistance: 1,
        maxDistance: 10000,
        rolloffFactor: 1,
        positionX: makeParam(0),
        positionY: makeParam(0),
        positionZ: makeParam(0),
        connectedTo: [],
        disconnected: false,
        connect(dest) {
          this.connectedTo.push(dest);
          return dest;
        },
        disconnect() {
          this.disconnected = true;
        },
      };
      created.panners.push(node);
      return node;
    },
    createBufferSource() {
      const node = {
        kind: 'bufferSource',
        buffer: null,
        started: false,
        stopped: false,
        disconnected: false,
        connectedTo: [],
        onended: null,
        connect(dest) {
          this.connectedTo.push(dest);
          return dest;
        },
        disconnect() {
          this.disconnected = true;
        },
        start() {
          this.started = true;
        },
        stop() {
          this.stopped = true;
        },
        triggerEnded() {
          if (typeof this.onended === 'function') this.onended();
        },
      };
      created.sources.push(node);
      return node;
    },
    async decodeAudioData(arrayBuf) {
      created.decodedCount += 1;
      return { byteLength: arrayBuf.byteLength, duration: 1.5 };
    },
  };

  return { ctx, created };
}

function createMockFetch(routes) {
  const calls = [];
  const fetchImpl = async (url) => {
    calls.push(url);
    const handler = routes[url];
    if (!handler) {
      return { ok: false, status: 404, json: async () => ({}), arrayBuffer: async () => new ArrayBuffer(0) };
    }
    if (handler instanceof Error) {
      throw handler;
    }
    if (typeof handler === 'function') {
      return handler(url);
    }
    if (handler.json !== undefined) {
      return {
        ok: true,
        status: 200,
        json: async () => handler.json,
        arrayBuffer: async () => new ArrayBuffer(0),
      };
    }
    if (handler.bytes !== undefined) {
      const bytes = new Uint8Array(handler.bytes);
      return {
        ok: true,
        status: 200,
        json: async () => ({}),
        arrayBuffer: async () => bytes.buffer,
      };
    }
    return { ok: false, status: 500, json: async () => ({}), arrayBuffer: async () => new ArrayBuffer(0) };
  };
  return { fetchImpl, calls };
}

test('voiceProfiles: contains all 17 required speakers with distinct tones and valid schema', () => {
  const requiredIds = [
    'narrator',
    'chi-pheo',
    'npc-thi-no',
    'npc-ba-kien',
    'npc-tu-lang',
    'npc-lao-hac',
    'npc-ong-giao',
    'npc-doi-tao',
    'npc-truong-tuan',
    'npc-ba-ba',
    'npc-lao-lai-do',
    'npc-ba-hang-nuoc',
    'npc-ba-ban-rong',
    'npc-ong-tu-dinh',
    'npc-lang-ky',
    'npc-ong-an-xin',
    'npc-thang-co',
  ];

  for (const id of requiredIds) {
    assert.ok(SPEAKER_IDS.includes(id), `Missing speakerId: ${id}`);
    const p = VOICE_PROFILES[id];
    assert.equal(p.id, id);
    assert.ok(typeof p.name === 'string' && p.name.length > 0);
    assert.ok(typeof p.role === 'string' && p.role.length > 0);
    assert.ok(typeof p.toneDesc === 'string' && p.toneDesc.length > 0);
    assert.ok(p.gender === 'male' || p.gender === 'female');
    assert.ok(p.edgeVoice === 'vi-VN-NamMinhNeural' || p.edgeVoice === 'vi-VN-HoaiMyNeural');
    assert.ok(Number.isFinite(p.pitch) && p.pitch > 0.5 && p.pitch < 1.6);
    assert.ok(Number.isFinite(p.rate) && p.rate > 0.5 && p.rate < 1.6);
    assert.ok(Number.isFinite(p.pauseAfterMs) && p.pauseAfterMs >= 200 && p.pauseAfterMs <= 1000, `${id} should have valid pauseAfterMs`);
    assert.ok(p.eq && Number.isFinite(p.eq.lowGainDb) && Number.isFinite(p.eq.midFreq) && Number.isFinite(p.eq.midGainDb) && Number.isFinite(p.eq.highGainDb));
    assert.ok(p.eq.highGainDb <= 0, `${id} should have warm non-harsh highGainDb (<= 0 dB)`);
    assert.equal(typeof p.spatial, 'boolean');
  }

  assert.equal(VOICE_PROFILES.narrator.pauseAfterMs, 650);

  // Narrator and Chí Phèo inner monologue are 2D; in-world NPCs are 3D spatial
  assert.equal(VOICE_PROFILES.narrator.spatial, false);
  assert.equal(VOICE_PROFILES['chi-pheo'].spatial, false);
  for (const id of requiredIds.filter((x) => x.startsWith('npc-'))) {
    assert.equal(VOICE_PROFILES[id].spatial, true, `${id} should be spatial`);
  }

  // Distinct tone descriptions and acoustic signatures
  const toneDescs = new Set(SPEAKER_IDS.map((id) => VOICE_PROFILES[id].toneDesc));
  assert.equal(toneDescs.size, SPEAKER_IDS.length, 'Every profile must have a distinct toneDesc');

  const acousticSignatures = new Set(
    SPEAKER_IDS.map((id) => {
      const p = VOICE_PROFILES[id];
      return `${p.edgeVoice}|${p.pitch}|${p.rate}|${p.eq.lowGainDb}|${p.eq.midFreq}|${p.eq.midGainDb}|${p.eq.highGainDb}`;
    })
  );
  assert.equal(acousticSignatures.size, SPEAKER_IDS.length, 'Every profile must have a distinct vocal/EQ signature');
});

test('voiceProfiles: resolves aliases and unknown speakers safely', () => {
  assert.equal(resolveSpeakerId('npc-lai-do'), 'npc-lao-lai-do');
  assert.equal(resolveSpeakerId('npc-ong-tu'), 'npc-ong-tu-dinh');
  assert.equal(resolveSpeakerId('npc-ba-chu-quan'), 'npc-ba-hang-nuoc');
  assert.equal(resolveSpeakerId('watchman'), 'npc-truong-tuan');
  assert.equal(resolveSpeakerId('unknown-npc-xyz'), 'narrator');
  assert.equal(getVoiceProfile('npc-lai-do').id, 'npc-lao-lai-do');
});

test('voiceEngine: lazy manifest load, file-first playback, EQ, 3D HRTF panner, and ducking lifecycle', async () => {
  const manifest = {
    'narrator-intro-1': {
      speakerId: 'narrator',
      category: 'intro',
      text: 'Đêm Canh Tư tháng Mười năm 1941...',
      url: '/audio/voices/narrator/narrator-intro-1.mp3',
      tone: 'cold-slow',
    },
    'npc-ba-kien-greet': {
      speakerId: 'npc-ba-kien',
      category: 'greet',
      text: 'Hừ... Thằng Chí Phèo đấy ư?',
      url: '/audio/voices/npc-ba-kien/npc-ba-kien-greet.mp3',
      tone: 'authoritative',
    },
  };

  const { fetchImpl, calls } = createMockFetch({
    '/data/voice-manifest.json': { json: manifest },
    '/audio/voices/narrator/narrator-intro-1.mp3': { bytes: [1, 2, 3, 4] },
    '/audio/voices/npc-ba-kien/npc-ba-kien-greet.mp3': { bytes: [5, 6, 7, 8] },
  });
  const { ctx, created } = createMockAudioContext();
  const masterGain = ctx.createGain();
  const duckEvents = [];

  const engine = createVoiceEngine({
    getAudioContext: () => ctx,
    getMasterGain: () => masterGain,
    onDuckingChange: (active) => duckEvents.push(active),
    fetchImpl,
    speechSynthesisImpl: null,
    SpeechSynthesisUtteranceImpl: null,
  });

  // Lazy load: no fetch before first speak call
  assert.equal(calls.length, 0);
  assert.equal(engine.isSpeaking(), false);

  // 1. Play narrator line (2D even if worldPos is supplied)
  let narratorEnded = 0;
  const res1 = await engine.speakLine('narrator-intro-1', {
    worldPos: { x: 10, y: 2, z: -5 },
    onEnd: () => {
      narratorEnded += 1;
    },
  });
  assert.equal(res1.played, true);
  assert.equal(res1.mode, 'file');
  assert.equal(engine.isSpeaking(), true);
  assert.deepEqual(duckEvents, [true]);
  assert.equal(created.panners.length, 0, 'Narrator must remain 2D non-spatial');
  assert.equal(created.filters.length, 5, '5-stage warm/de-ess EQ chain should be wired');
  assert.deepEqual(
    created.filters.map((f) => f.type),
    ['lowshelf', 'peaking', 'peaking', 'highshelf', 'lowpass'],
    'Voice chain must include lowshelf, mid peaking, de-ess peaking, highshelf, and warmth lowpass'
  );
  assert.ok(created.filters[2].gain.value < 0, 'De-esser stage must attenuate harsh sibilance');
  assert.ok(created.filters[4].frequency.value <= 10500, 'Warmth lowpass must roll off synthetic highs');

  // Trigger end of narrator line
  created.sources[0].triggerEnded();
  assert.equal(engine.isSpeaking(), false);
  assert.equal(narratorEnded, 1);
  assert.deepEqual(duckEvents, [true, false]);

  // 2. Play spatial NPC line via speakText exact manifest text match
  const res2 = await engine.speakText('npc-ba-kien', 'Hừ... Thằng Chí Phèo đấy ư?', {
    worldPos: { x: -37.6, y: 1.85, z: -23.9 },
  });
  assert.equal(res2.played, true);
  assert.equal(res2.mode, 'file');
  assert.equal(res2.lineId, 'npc-ba-kien-greet');
  assert.equal(created.panners.length, 1, 'Spatial NPC with worldPos should create HRTF PannerNode');
  assert.equal(created.panners[0].panningModel, 'HRTF');
  assert.equal(created.panners[0].positionX.value, -37.6);
  assert.equal(created.panners[0].positionY.value, 1.85);
  assert.equal(created.panners[0].positionZ.value, -23.9);
  assert.deepEqual(duckEvents, [true, false, true]);

  // Stop interrupts cleanly and clears ducking
  engine.stop();
  assert.equal(engine.isSpeaking(), false);
  assert.equal(created.sources[1].stopped, true);
  assert.deepEqual(duckEvents, [true, false, true, false]);
});

test('voiceEngine: LRU cache respects maxCacheEntries and avoids redundant fetches', async () => {
  const manifest = {
    l1: { speakerId: 'narrator', category: 'a', text: '1', url: '/v/1.mp3', tone: '' },
    l2: { speakerId: 'narrator', category: 'a', text: '2', url: '/v/2.mp3', tone: '' },
    l3: { speakerId: 'narrator', category: 'a', text: '3', url: '/v/3.mp3', tone: '' },
  };
  const { fetchImpl, calls } = createMockFetch({
    '/data/voice-manifest.json': { json: manifest },
    '/v/1.mp3': { bytes: [1, 2] },
    '/v/2.mp3': { bytes: [3, 4] },
    '/v/3.mp3': { bytes: [5, 6] },
  });
  const { ctx } = createMockAudioContext();

  const engine = createVoiceEngine({
    getAudioContext: () => ctx,
    fetchImpl,
    maxCacheEntries: 2,
  });

  await engine.speakLine('l1');
  await engine.speakLine('l2');
  // Re-playing l1 hits cache (and refreshes l1 as most-recently-used)
  await engine.speakLine('l1');
  assert.equal(calls.filter((u) => u === '/v/1.mp3').length, 1);

  // Playing l3 evicts l2 (least-recently-used), keeping l1 and l3
  await engine.speakLine('l3');
  await engine.speakLine('l1');
  assert.equal(calls.filter((u) => u === '/v/1.mp3').length, 1, 'l1 should still be cached');

  await engine.speakLine('l2');
  assert.equal(calls.filter((u) => u === '/v/2.mp3').length, 2, 'l2 should have been evicted and re-fetched');
});

test('voiceEngine: volume clamping, mute behavior, and priority gating', async () => {
  const manifest = {
    highLine: { speakerId: 'narrator', category: 'intro', text: 'Cao', url: '/v/high.mp3', tone: '' },
    lowLine: { speakerId: 'npc-thi-no', category: 'greet', text: 'Thấp', url: '/v/low.mp3', tone: '' },
  };
  const { fetchImpl } = createMockFetch({
    '/data/voice-manifest.json': { json: manifest },
    '/v/high.mp3': { bytes: [1, 2] },
    '/v/low.mp3': { bytes: [3, 4] },
  });
  const { ctx, created } = createMockAudioContext();
  const duckEvents = [];

  const engine = createVoiceEngine({
    getAudioContext: () => ctx,
    onDuckingChange: (d) => duckEvents.push(d),
    fetchImpl,
  });

  engine.setVolume(1.5);
  assert.equal(engine.getVolume(), 1);
  engine.setVolume(-0.4);
  assert.equal(engine.getVolume(), 0);
  engine.setVolume(0.75);
  assert.equal(engine.getVolume(), 0.75);

  await engine.speakLine('highLine', { priority: 'high' });
  assert.equal(created.gains[0].gain.value, 0.75);

  // Lower priority line is skipped while high-priority line is speaking
  let skippedEnded = false;
  const skipped = await engine.speakLine('lowLine', {
    priority: 'low',
    onEnd: () => {
      skippedEnded = true;
    },
  });
  assert.equal(skipped.played, false);
  assert.equal(skipped.mode, 'skipped');
  assert.equal(skippedEnded, true);
  assert.equal(engine.isSpeaking(), true);

  // Muting stops active speech and clears ducking
  engine.setMuted(true);
  assert.equal(engine.isMuted(), true);
  assert.equal(engine.isSpeaking(), false);
  assert.equal(created.gains[0].gain.value, 0);
  assert.deepEqual(duckEvents, [true, false]);

  // Speaking while muted is a clean no-op
  const mutedRes = await engine.speakLine('highLine');
  assert.equal(mutedRes.played, false);
  assert.equal(mutedRes.mode, 'none');

  // Unmuting restores bus volume
  engine.setMuted(false);
  assert.equal(created.gains[0].gain.value, 0.75);
});

test('voiceEngine: falls back to SpeechSynthesis with vi-VN voice when audio file is missing', async () => {
  const { fetchImpl } = createMockFetch({
    '/data/voice-manifest.json': new Error('manifest unavailable'),
  });

  const spokenUtterances = [];
  let cancelCount = 0;
  const mockSynth = {
    getVoices() {
      return [
        { name: 'English US', lang: 'en-US', voiceURI: 'en-US' },
        { name: 'Microsoft HoaiMy Online (Natural)', lang: 'vi-VN', voiceURI: 'vi-VN-HoaiMyNeural' },
        { name: 'Microsoft NamMinh Online (Natural)', lang: 'vi-VN', voiceURI: 'vi-VN-NamMinhNeural' },
      ];
    },
    speak(utt) {
      spokenUtterances.push(utt);
    },
    cancel() {
      cancelCount += 1;
    },
  };

  class MockUtterance {
    constructor(text) {
      this.text = text;
      this.lang = '';
      this.rate = 1;
      this.pitch = 1;
      this.volume = 1;
      this.voice = null;
      this.onend = null;
      this.onerror = null;
    }
  }

  const duckEvents = [];
  const engine = createVoiceEngine({
    getAudioContext: () => null,
    onDuckingChange: (d) => duckEvents.push(d),
    fetchImpl,
    speechSynthesisImpl: mockSynth,
    SpeechSynthesisUtteranceImpl: MockUtterance,
  });

  const res = await engine.speakText('npc-ba-ba', 'Biến ngay ra khỏi sân trong!');
  assert.equal(res.played, true);
  assert.equal(res.mode, 'tts');
  assert.equal(engine.isSpeaking(), true);
  assert.deepEqual(duckEvents, [true]);
  assert.equal(spokenUtterances.length, 1);

  const utt = spokenUtterances[0];
  const baBa = VOICE_PROFILES['npc-ba-ba'];
  assert.equal(utt.lang, 'vi-VN');
  assert.equal(utt.voice.voiceURI, 'vi-VN-HoaiMyNeural');
  assert.equal(utt.rate, baBa.rate);
  assert.equal(utt.pitch, baBa.pitch);

  // Complete TTS utterance
  utt.onend();
  assert.equal(engine.isSpeaking(), false);
  assert.deepEqual(duckEvents, [true, false]);
  assert.ok(cancelCount >= 1);
});

test('voiceEngine: never speaks Vietnamese text with an English OS voice and resolves ambient/warning aliases to studio mp3', async () => {
  const manifest = {
    'npc-ba-ban-rong-greet': {
      speakerId: 'npc-ba-ban-rong',
      category: 'greeting',
      text: 'Này anh Chí, mua chén trà nóng...',
      url: '/audio/voices/npc-ba-ban-rong/npc-ba-ban-rong-greet.mp3',
      durationSec: 4.5,
    },
    'npc-ba-ban-rong-warn': {
      speakerId: 'npc-ba-ban-rong',
      category: 'warning',
      text: 'Hễ nhặt được tang vật gì...',
      url: '/audio/voices/npc-ba-ban-rong/npc-ba-ban-rong-warn.mp3',
      durationSec: 4.1,
    },
  };
  const { fetchImpl } = createMockFetch({
    '/data/voice-manifest.json': { json: manifest },
    '/audio/voices/npc-ba-ban-rong/npc-ba-ban-rong-greet.mp3': { bytes: [1, 2, 3, 4] },
    '/audio/voices/npc-ba-ban-rong/npc-ba-ban-rong-warn.mp3': { bytes: [5, 6, 7, 8] },
  });
  const { ctx } = createMockAudioContext();

  const spokenUtterances = [];
  const englishOnlySynth = {
    getVoices() {
      return [
        { name: 'Microsoft David Desktop - English (United States)', lang: 'en-US', voiceURI: 'en-US-David' },
        { name: 'Microsoft Zira Desktop - English (United States)', lang: 'en-US', voiceURI: 'en-US-Zira' },
      ];
    },
    speak(utt) {
      spokenUtterances.push(utt);
    },
    cancel() {},
  };
  class MockUtterance {
    constructor(text) {
      this.text = text;
      this.lang = '';
      this.voice = null;
    }
  }

  const engine = createVoiceEngine({
    getAudioContext: () => ctx,
    fetchImpl,
    speechSynthesisImpl: englishOnlySynth,
    SpeechSynthesisUtteranceImpl: MockUtterance,
  });

  // Dynamic ambient line for Bà Bán Rong resolves to her studio Vietnamese greeting .mp3
  const ambientRes = await engine.speakText('npc-ba-ban-rong', 'Bánh đa kê đây, ai mua chè xanh không?', {
    category: 'ambient',
  });
  assert.equal(ambientRes.played, true);
  assert.equal(ambientRes.mode, 'file');
  assert.equal(ambientRes.lineId, 'npc-ba-ban-rong-greet');
  assert.equal(spokenUtterances.length, 0);

  // Speaker with NO matching studio file must NEVER speak through English-only SpeechSynthesis
  const fallbackRes = await engine.speakText('npc-lang-ky', 'Câu thoại động chưa thu âm');
  assert.equal(fallbackRes.played, false);
  assert.equal(fallbackRes.mode, 'none');
  assert.equal(spokenUtterances.length, 0);
});

test('voiceEngine: hard-culls spatial NPC voices outside maxDistance (no ducking) and fades to zero as listener walks away', async () => {
  const manifest = {
    'npc-ba-hang-nuoc-greet': {
      speakerId: 'npc-ba-hang-nuoc',
      category: 'greeting',
      text: 'Ối giời ơi, bác Chí đấy ư?!',
      url: '/audio/voices/npc-ba-hang-nuoc/npc-ba-hang-nuoc-greet.mp3',
      durationSec: 4.5,
    },
  };
  const { fetchImpl } = createMockFetch({
    '/data/voice-manifest.json': { json: manifest },
    '/audio/voices/npc-ba-hang-nuoc/npc-ba-hang-nuoc-greet.mp3': { bytes: [1, 2, 3, 4] },
  });
  const { ctx } = createMockAudioContext();

  const listener = { x: 0, y: 1.6, z: 0 };
  const duckEvents = [];
  const engine = createVoiceEngine({
    getAudioContext: () => ctx,
    getListenerPos: () => listener,
    onDuckingChange: (d) => duckEvents.push(d),
    fetchImpl,
  });

  // 20m away (> 11m default npcVoice maxDistance) -> culled immediately, zero ducking!
  const farRes = await engine.speakText('npc-ba-hang-nuoc', 'Chè tươi đây!', {
    category: 'ambient',
    worldPos: { x: 20, y: 1.5, z: 0 },
  });
  assert.equal(farRes.played, false);
  assert.equal(farRes.mode, 'out-of-range');
  assert.deepEqual(duckEvents, []);
  assert.equal(engine.isSpeaking(), false);

  // 3m away (< 11m) -> plays normally
  const nearRes = await engine.speakText('npc-ba-hang-nuoc', 'Chè tươi đây!', {
    category: 'ambient',
    worldPos: { x: 3, y: 1.5, z: 0 },
  });
  assert.equal(nearRes.played, true);
  assert.equal(nearRes.mode, 'file');
  assert.equal(engine.isSpeaking(), true);

  // Player walks to exact maxDistance (11m from x=3 -> x=14) mid-sentence -> hard cutoff to exact 0.0 & clears ducking!
  listener.x = 14;
  engine.updateSpatialListener(listener);
  assert.equal(engine.isSpeaking(), false);
  assert.equal(engine.getActiveSpatialGain(), 0);
  assert.equal(duckEvents[duckEvents.length - 1], false);
});

test('voiceEngine: tracks live moving NPC worldPos + worldPosYOffset, updates panner, applies wall occlusion, and cuts to exact 0 at maxDistance', async () => {
  const manifest = {
    'npc-truong-tuan-warn': {
      speakerId: 'npc-truong-tuan',
      category: 'greeting',
      text: 'Đứng lại! Ai lảng vảng ngoài ngõ?',
      url: '/audio/voices/npc-truong-tuan/warn.mp3',
      durationSec: 4.0,
    },
  };
  const { fetchImpl } = createMockFetch({
    '/data/voice-manifest.json': { json: manifest },
    '/audio/voices/npc-truong-tuan/warn.mp3': { bytes: [1, 2, 3, 4] },
  });
  const { ctx, created } = createMockAudioContext();

  const listener = { x: 0, y: 1.5, z: 0 };
  const liveNpcPos = { x: 2, y: 0, z: 0 };
  let wallBlocked = false;
  const duckEvents = [];

  const engine = createVoiceEngine({
    getAudioContext: () => ctx,
    getListenerPos: () => listener,
    evaluateOcclusion: (_x, _y, _z, out) => {
      const res = out || { occluded: false, lowpassHz: 20000, gainScale: 1.0 };
      res.occluded = wallBlocked;
      res.lowpassHz = wallBlocked ? 760 : 20000;
      res.gainScale = wallBlocked ? 0.52 : 1.0;
      return res;
    },
    onDuckingChange: (d) => duckEvents.push(d),
    fetchImpl,
  });

  const handle = await engine.speakLine('npc-truong-tuan-warn', {
    worldPos: liveNpcPos,
    worldPosYOffset: 1.5,
  });
  assert.equal(handle.played, true);
  assert.equal(created.panners.length, 1);
  const panner = created.panners[0];
  // Last created gain is distanceGain (created[0] is voiceBusGain, created[1] is distanceGain)
  const distGain = created.gains[created.gains.length - 1];
  // airFilter is created inside createSpatialPannerIfNeeded BEFORE the 5 EQ filters
  const airFilter = created.filters[0];

  assert.equal(panner.positionX.value, 2);
  assert.equal(panner.positionY.value, 1.5);
  assert.equal(panner.positionZ.value, 0);
  const initialGain = distGain.gain.value;
  assert.ok(initialGain > 0.9 && initialGain <= 1.0);

  // NPC patrols away to x=6 mid-sentence (same listener position) -> panner tracks & gain attenuates
  liveNpcPos.x = 6;
  engine.updateSpatialListener(listener);
  assert.equal(panner.positionX.value, 6);
  assert.equal(panner.positionY.value, 1.5);
  const midGain = distGain.gain.value;
  assert.ok(midGain > 0 && midGain < initialGain, `Expected attenuated gain, got ${midGain}`);
  assert.ok(airFilter.frequency.value < 20000, 'Air absorption lowpass should roll off with distance');

  // Wall blocks line of sight -> gain scaled by 0.52 and lowpass capped to 760 Hz
  wallBlocked = true;
  engine.updateSpatialListener(listener);
  assert.ok(Math.abs(distGain.gain.value - midGain * 0.52) < 1e-6);
  assert.equal(airFilter.frequency.value, 760);

  // NPC reaches exact maxDistance (11.0m) -> exact 0.0 cutoff, source stopped, ducking cleared (no +1.0m linger!)
  liveNpcPos.x = 11.0;
  engine.updateSpatialListener(listener);
  assert.equal(distGain.gain.value, 0);
  assert.equal(created.sources[0].stopped, true);
  assert.equal(engine.isSpeaking(), false);
  assert.equal(engine.getActiveSpatialGain(), 0);
  assert.deepEqual(duckEvents, [true, false]);
  engine.dispose();
});

test('voiceEngine: culls speakLine without speakerId post-manifest (0 audio fetch) and culls post-decode walk-away (0 ducking)', async () => {
  const manifest = {
    'npc-ba-kien-greet': {
      speakerId: 'npc-ba-kien',
      category: 'greeting',
      text: 'Hừ... Thằng Chí Phèo đấy ư?',
      url: '/audio/voices/npc-ba-kien/greet.mp3',
      durationSec: 3.5,
    },
  };
  const { fetchImpl, calls } = createMockFetch({
    '/data/voice-manifest.json': { json: manifest },
    '/audio/voices/npc-ba-kien/greet.mp3': { bytes: [1, 2, 3, 4] },
  });
  const { ctx, created } = createMockAudioContext();

  const listener = { x: 0, y: 1.6, z: 0 };
  const duckEvents = [];
  const engine = createVoiceEngine({
    getAudioContext: () => ctx,
    getListenerPos: () => listener,
    onDuckingChange: (d) => duckEvents.push(d),
    fetchImpl,
  });

  // 1. speakLine WITHOUT speakerId at 25m -> manifest loads, then culled BEFORE fetching mp3!
  const farRes = await engine.speakLine('npc-ba-kien-greet', {
    worldPos: { x: 25, y: 1.6, z: 0 },
  });
  assert.equal(farRes.played, false);
  assert.equal(farRes.mode, 'out-of-range');
  assert.equal(calls.filter((u) => u.endsWith('.mp3')).length, 0, 'Must not fetch MP3 when out of range');
  assert.equal(created.sources.length, 0);
  assert.deepEqual(duckEvents, []);

  // 2. Post-decode walk-away: starts at 3m, listener teleports to 20m while decodeAudioData is awaiting
  ctx.decodeAudioData = async () => {
    listener.x = 20;
    return { byteLength: 4, duration: 2.0 };
  };
  const walkAwayRes = await engine.speakLine('npc-ba-kien-greet', {
    worldPos: { x: 3, y: 1.6, z: 0 },
  });
  assert.equal(walkAwayRes.played, false);
  assert.equal(walkAwayRes.mode, 'out-of-range');
  assert.equal(created.sources.length, 0, 'Must not start BufferSource after walking out of range during decode');
  assert.equal(engine.isSpeaking(), false);
  assert.deepEqual(duckEvents, []);
  engine.dispose();
});

test('voiceEngine: SpeechSynthesis fallback scales volume with distance, culls out-of-range, and cancels on walk-away', async () => {
  const { fetchImpl } = createMockFetch({
    '/data/voice-manifest.json': new Error('offline'),
  });
  const spokenUtterances = [];
  let cancelCount = 0;
  const mockSynth = {
    getVoices() {
      return [{ name: 'Microsoft HoaiMy Online (Natural)', lang: 'vi-VN', voiceURI: 'vi-VN-HoaiMyNeural' }];
    },
    speak(utt) {
      spokenUtterances.push(utt);
    },
    cancel() {
      cancelCount += 1;
    },
  };
  class MockUtterance {
    constructor(text) {
      this.text = text;
      this.lang = '';
      this.rate = 1;
      this.pitch = 1;
      this.volume = 1;
      this.voice = null;
      this.onend = null;
      this.onerror = null;
    }
  }

  const listener = { x: 0, y: 1.5, z: 0 };
  const duckEvents = [];
  const engine = createVoiceEngine({
    getAudioContext: () => null,
    getListenerPos: () => listener,
    onDuckingChange: (d) => duckEvents.push(d),
    fetchImpl,
    speechSynthesisImpl: mockSynth,
    SpeechSynthesisUtteranceImpl: MockUtterance,
  });

  // Out-of-range TTS is culled (0 utterances, 0 ducking)
  const farTts = await engine.speakText('npc-ba-ba', 'Biến ngay!', {
    worldPos: { x: 18, y: 1.5, z: 0 },
  });
  assert.equal(farTts.played, false);
  assert.equal(farTts.mode, 'out-of-range');
  assert.equal(spokenUtterances.length, 0);
  assert.deepEqual(duckEvents, []);

  // Mid-range TTS plays with distance-attenuated volume
  const npcPos = { x: 6, y: 1.5, z: 0 };
  const nearTts = await engine.speakText('npc-ba-ba', 'Biến ngay ra khỏi sân trong!', {
    worldPos: npcPos,
  });
  assert.equal(nearTts.played, true);
  assert.equal(nearTts.mode, 'tts');
  assert.equal(spokenUtterances.length, 1);
  assert.ok(
    spokenUtterances[0].volume > 0 && spokenUtterances[0].volume < engine.getVolume(),
    `Expected attenuated TTS volume, got ${spokenUtterances[0].volume}`
  );
  assert.equal(engine.isSpeaking(), true);

  // Player walks past maxDistance (11m) -> TTS cancelled immediately & ducking cleared
  const cancelsBefore = cancelCount;
  listener.x = -6; // dist = 12m > 11m
  engine.updateSpatialListener(listener);
  assert.ok(cancelCount > cancelsBefore, 'Must cancel SpeechSynthesis when walking out of range');
  assert.equal(engine.isSpeaking(), false);
  assert.deepEqual(duckEvents, [true, false]);
  engine.dispose();
});

test('voiceEngine: non-spatial narrator and 2D face-to-face dialogue (worldPos: null) stay unaffected by listener movement', async () => {
  const manifest = {
    'narrator-line': {
      speakerId: 'narrator',
      category: 'intro',
      text: 'Đêm canh tư tĩnh lặng.',
      url: '/v/narrator.mp3',
      durationSec: 2.0,
    },
    'npc-thi-no-dlg': {
      speakerId: 'npc-thi-no',
      category: 'dialogue',
      text: 'Chí ơi ăn bát cháo hành đi.',
      url: '/v/thino.mp3',
      durationSec: 2.0,
    },
  };
  const { fetchImpl } = createMockFetch({
    '/data/voice-manifest.json': { json: manifest },
    '/v/narrator.mp3': { bytes: [1, 2] },
    '/v/thino.mp3': { bytes: [3, 4] },
  });
  const { ctx, created } = createMockAudioContext();
  const listener = { x: 0, y: 1.6, z: 0 };
  const engine = createVoiceEngine({
    getAudioContext: () => ctx,
    getListenerPos: () => listener,
    fetchImpl,
  });

  // 1. Narrator even with far worldPos remains 2D and uninterrupted
  const nRes = await engine.speakLine('narrator-line', { worldPos: { x: 100, y: 1.6, z: 0 } });
  assert.equal(nRes.played, true);
  assert.equal(created.panners.length, 0);
  listener.x = -50;
  engine.updateSpatialListener(listener);
  assert.equal(engine.isSpeaking(), true);
  assert.equal(engine.getActiveSpatialGain(), 1);

  // 2. Direct [E] face-to-face NPC dialogue passes worldPos: null -> crisp 2D, unaffected by distance
  const dRes = await engine.speakLine('npc-thi-no-dlg', { worldPos: null });
  assert.equal(dRes.played, true);
  assert.equal(created.panners.length, 0);
  listener.x = 120;
  engine.updateSpatialListener(listener);
  assert.equal(engine.isSpeaking(), true);
  assert.equal(engine.getActiveSpatialGain(), 1);
  engine.dispose();
});

test('voiceEngine: degrades gracefully with zero errors when both AudioContext and SpeechSynthesis are absent', async () => {
  const duckEvents = [];
  const engine = createVoiceEngine({
    getAudioContext: () => null,
    getMasterGain: () => null,
    onDuckingChange: (d) => duckEvents.push(d),
    fetchImpl: null,
    speechSynthesisImpl: null,
    SpeechSynthesisUtteranceImpl: null,
  });

  let endCalled = 0;
  const res = await engine.speakLine('missing-line', {
    speakerId: 'narrator',
    text: 'Không có trình phát âm thanh.',
    onEnd: () => {
      endCalled += 1;
    },
  });

  assert.equal(res.played, false);
  assert.equal(res.mode, 'none');
  assert.equal(endCalled, 1);
  assert.equal(engine.isSpeaking(), false);
  assert.deepEqual(duckEvents, []);

  // stop() and dispose() should also never throw
  assert.doesNotThrow(() => engine.stop());
  assert.doesNotThrow(() => engine.dispose());
});

test('voiceEngine: getLineTiming prefers decoded AudioBuffer, then manifest durationSec, then Vietnamese word estimate', async () => {
  const manifest = {
    'narrator-intro-1': {
      speakerId: 'narrator',
      category: 'intro',
      text: 'Đêm Canh Tư tháng Mười năm một chín bốn mốt trên làng Vũ Đại.',
      url: '/audio/voices/narrator/narrator-intro-1.mp3',
      tone: 'cold',
      durationSec: 4.25,
      pauseAfterMs: 700,
    },
    'npc-thi-no-greet': {
      speakerId: 'npc-thi-no',
      category: 'greet',
      text: 'Chí ơi ăn bát cháo hành cho giải cảm kẻo ốm nặng.',
      url: '/audio/voices/npc-thi-no/greet.mp3',
      tone: 'warm',
    },
  };

  const { fetchImpl } = createMockFetch({
    '/data/voice-manifest.json': { json: manifest },
    '/audio/voices/narrator/narrator-intro-1.mp3': { bytes: [1, 2, 3, 4] },
  });
  const { ctx } = createMockAudioContext();
  ctx.decodeAudioData = async () => ({ byteLength: 4, duration: 3.85 });

  const engine = createVoiceEngine({
    getAudioContext: () => ctx,
    fetchImpl,
  });

  // Before manifest loads: estimates from fallback text (~2.8 words/sec) + profile pauseAfterMs
  const est = engine.getLineTiming('unknown-line', {
    speakerId: 'npc-ba-kien',
    text: 'Một hai ba bốn năm sáu bảy tám chín mười bốn', // 11 words -> 11 / 2.8 = 3.93s
  });
  assert.equal(est.durationSec, 3.93);
  assert.equal(est.pauseAfterMs, VOICE_PROFILES['npc-ba-kien'].pauseAfterMs);
  assert.equal(est.totalSec, Math.round((est.durationSec + est.pauseAfterMs / 1000) * 1000) / 1000);

  await engine.loadManifest();

  // Manifest durationSec & pauseAfterMs used before audio is decoded
  const fromManifest = engine.getLineTiming('narrator-intro-1');
  assert.equal(fromManifest.durationSec, 4.25);
  assert.equal(fromManifest.pauseAfterMs, 700);
  assert.equal(fromManifest.totalSec, 4.95);

  // Entry without durationSec falls back to Vietnamese word count estimate + speaker profile pause
  const fromWords = engine.getLineTiming('npc-thi-no-greet');
  assert.equal(fromWords.durationSec, Math.round((12 / 2.8) * 100) / 100);
  assert.equal(fromWords.pauseAfterMs, VOICE_PROFILES['npc-thi-no'].pauseAfterMs);

  // After decoding/playing, cached AudioBuffer.duration overrides manifest durationSec
  const handle = await engine.speakLine('narrator-intro-1', { pauseAfterMs: 0 });
  const fromBuffer = engine.getLineTiming('narrator-intro-1');
  assert.equal(fromBuffer.durationSec, 3.85);
  assert.equal(fromBuffer.pauseAfterMs, 700);
  assert.equal(fromBuffer.totalSec, 4.55);
  assert.equal(handle.durationSec, 3.85);
  assert.equal(handle.pauseAfterMs, 0);

  handle.stop();
  await handle.finished;
  engine.dispose();
});

test('voiceEngine: playback handle finished Promise resolves after trailing pause and resolves immediately on stop/mute', async () => {
  const manifest = {
    b1: {
      speakerId: 'narrator',
      category: 'intro',
      text: 'Beat một',
      url: '/v/b1.mp3',
      durationSec: 1.5,
      pauseAfterMs: 35,
    },
    b2: {
      speakerId: 'chi-pheo',
      category: 'intro',
      text: 'Beat hai',
      url: '/v/b2.mp3',
      durationSec: 1.5,
      pauseAfterMs: 5000,
    },
  };
  const { fetchImpl } = createMockFetch({
    '/data/voice-manifest.json': { json: manifest },
    '/v/b1.mp3': { bytes: [1, 2] },
    '/v/b2.mp3': { bytes: [3, 4] },
  });
  const { ctx, created } = createMockAudioContext();
  const engine = createVoiceEngine({ getAudioContext: () => ctx, fetchImpl });

  // 1. Natural end waits for trailing pauseAfterMs then resolves
  const h1 = await engine.speakLine('b1');
  assert.equal(h1.lineId, 'b1');
  assert.equal(h1.pauseAfterMs, 35);
  let h1Done = false;
  h1.finished.then(() => {
    h1Done = true;
  });

  const t0 = Date.now();
  created.sources[0].triggerEnded();
  // Immediately after audio ends, pause is still running
  await Promise.resolve();
  assert.equal(h1Done, false);

  await h1.finished;
  const elapsed = Date.now() - t0;
  assert.equal(h1Done, true);
  assert.ok(elapsed >= 20, `Expected trailing pause >= 20ms, got ${elapsed}ms`);

  // 2. Stopping during a long trailing pause resolves finished immediately
  const h2 = await engine.speakLine('b2');
  created.sources[1].triggerEnded();
  const tStop = Date.now();
  h2.stop();
  await h2.finished;
  assert.ok(Date.now() - tStop < 200, 'handle.stop() must resolve finished immediately during pause');

  // 3. Muting during active audio resolves finished immediately
  const h3 = await engine.speakLine('b2');
  const tMute = Date.now();
  engine.setMuted(true);
  await h3.finished;
  assert.ok(Date.now() - tMute < 200, 'setMuted(true) must resolve finished immediately');

  // 4. Muted speakLine returns already-resolved finished Promise
  const h4 = await engine.speakLine('b1');
  assert.equal(h4.played, false);
  await h4.finished;

  engine.dispose();
});

test('voiceEngine: speakSequence plays beats in order with natural pauses and aborts cleanly via signal or stop()', async () => {
  const manifest = {
    s1: { speakerId: 'narrator', category: 'intro', text: 'Câu một', url: '/v/s1.mp3', durationSec: 1.5, pauseAfterMs: 15 },
    s2: { speakerId: 'chi-pheo', category: 'intro', text: 'Câu hai', url: '/v/s2.mp3', durationSec: 1.5, pauseAfterMs: 15 },
    s3: { speakerId: 'npc-ba-kien', category: 'intro', text: 'Câu ba', url: '/v/s3.mp3', durationSec: 1.5, pauseAfterMs: 15 },
  };
  const { fetchImpl } = createMockFetch({
    '/data/voice-manifest.json': { json: manifest },
    '/v/s1.mp3': { bytes: [1] },
    '/v/s2.mp3': { bytes: [2] },
    '/v/s3.mp3': { bytes: [3] },
  });
  const { ctx, created } = createMockAudioContext();

  // Auto-end each BufferSource shortly after start to simulate real playback
  const origCreateBufferSource = ctx.createBufferSource.bind(ctx);
  ctx.createBufferSource = () => {
    const src = origCreateBufferSource();
    const origStart = src.start.bind(src);
    src.start = () => {
      origStart();
      setTimeout(() => {
        if (!src.stopped) src.triggerEnded();
      }, 10);
    };
    return src;
  };

  const engine = createVoiceEngine({ getAudioContext: () => ctx, fetchImpl });

  // 1. Full sequence completion in exact order
  const events = [];
  const result = await engine.speakSequence(
    [
      { lineId: 's1' },
      { lineId: 's2', pauseAfterMs: 20 },
      { lineId: 's3', worldPos: { x: 1, y: 2, z: 3 } },
    ],
    {
      onBeatStart: (item, idx, timing) => events.push(`start:${idx}:${item.lineId}:${timing.pauseAfterMs}`),
      onBeatEnd: (item, idx) => events.push(`end:${idx}:${item.lineId}`),
    }
  );

  assert.deepEqual(result, { completed: true, aborted: false, playedCount: 3 });
  assert.deepEqual(events, [
    'start:0:s1:15',
    'end:0:s1',
    'start:1:s2:20',
    'end:1:s2',
    'start:2:s3:15',
    'end:2:s3',
  ]);
  assert.equal(created.panners.length, 1, 'Spatial beat in sequence should create HRTF panner');

  // 2. AbortController signal aborts sequence cleanly mid-flight
  const ac = new AbortController();
  const abortedEvents = [];
  const abortRes = await engine.speakSequence(
    [
      { lineId: 's1', pauseAfterMs: 5000 },
      { lineId: 's2', pauseAfterMs: 5000 },
    ],
    {
      signal: ac.signal,
      onBeatStart: (item, idx) => {
        abortedEvents.push(`start:${idx}:${item.lineId}`);
        if (idx === 0) {
          setTimeout(() => ac.abort(), 5);
        }
      },
      onBeatEnd: (item, idx) => abortedEvents.push(`end:${idx}:${item.lineId}`),
    }
  );

  assert.equal(abortRes.completed, false);
  assert.equal(abortRes.aborted, true);
  assert.equal(abortRes.playedCount, 0);
  assert.deepEqual(abortedEvents, ['start:0:s1']);
  assert.equal(engine.isSpeaking(), false);

  // 3. engine.stop() also aborts an active sequence cleanly
  const stopEvents = [];
  const stopRes = await engine.speakSequence(
    [
      { lineId: 's1', pauseAfterMs: 5000 },
      { lineId: 's2', pauseAfterMs: 5000 },
    ],
    {
      onBeatStart: (item, idx) => {
        stopEvents.push(`start:${idx}:${item.lineId}`);
        setTimeout(() => engine.stop(), 5);
      },
      onBeatEnd: (item, idx) => stopEvents.push(`end:${idx}:${item.lineId}`),
    }
  );

  assert.equal(stopRes.completed, false);
  assert.equal(stopRes.aborted, true);
  assert.equal(stopRes.playedCount, 0);
  assert.deepEqual(stopEvents, ['start:0:s1']);
  assert.equal(engine.isSpeaking(), false);

  engine.dispose();
});
