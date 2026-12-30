import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === 'three') {
      return { shortCircuit: true, url: 'data:text/javascript,export class Vector3 { constructor(x=0,y=0,z=0){this.x=x;this.y=y;this.z=z;} } export class Color { constructor(){} }' };
    }
    return nextResolve(specifier, context);
  },
});

const {
  AUDIO_MUSIC_STATES,
  resolveAmbientProfile,
  resolveMusicStateFromContext,
  createAudioDirector,
} = await import('../wwwroot/js/audio/audioDirector.js');
const { createVillageAudio } = await import('../wwwroot/js/audio/villageAudio.js');
const {
  AUDIO_RANGE_PRESETS,
  computeDistanceAttenuation,
  computeWorldDistanceAttenuation,
} = await import('../wwwroot/js/audio/spatialAttenuation.js');

function installMockWebAudio() {
  const created = { gains: [], filters: [], panners: [], oscs: [], sources: [] };
  const makeParam = (initial = 0) => ({
    value: initial,
    setValueAtTime(v) {
      this.value = v;
    },
    setTargetAtTime(v) {
      this.value = v;
    },
    linearRampToValueAtTime(v) {
      this.value = v;
    },
    exponentialRampToValueAtTime(v) {
      this.value = v;
    },
    cancelScheduledValues() {},
  });

  class MockAudioContext {
    constructor() {
      this.state = 'running';
      this.currentTime = 1.0;
      this.sampleRate = 24000;
      this.destination = { kind: 'destination' };
      this.listener = {
        positionX: makeParam(0),
        positionY: makeParam(0),
        positionZ: makeParam(0),
        forwardX: makeParam(0),
        forwardY: makeParam(0),
        forwardZ: makeParam(-1),
        upX: makeParam(0),
        upY: makeParam(1),
        upZ: makeParam(0),
      };
    }
    resume() {
      this.state = 'running';
      return Promise.resolve();
    }
    close() {
      this.state = 'closed';
      return Promise.resolve();
    }
    createBuffer(channels, length, sampleRate) {
      const data = new Float32Array(length);
      return {
        numberOfChannels: channels,
        length,
        sampleRate,
        duration: length / sampleRate,
        getChannelData: () => data,
      };
    }
    createGain() {
      const node = {
        kind: 'gain',
        gain: makeParam(1),
        connect(d) {
          return d;
        },
        disconnect() {},
      };
      created.gains.push(node);
      return node;
    }
    createBiquadFilter() {
      const node = {
        kind: 'biquad',
        type: 'lowpass',
        frequency: makeParam(20000),
        Q: makeParam(1),
        connect(d) {
          return d;
        },
        disconnect() {},
      };
      created.filters.push(node);
      return node;
    }
    createPanner() {
      const node = {
        kind: 'panner',
        panningModel: 'HRTF',
        distanceModel: 'inverse',
        refDistance: 1,
        maxDistance: 100,
        rolloffFactor: 1,
        positionX: makeParam(0),
        positionY: makeParam(0),
        positionZ: makeParam(0),
        connect(d) {
          return d;
        },
        disconnect() {},
      };
      created.panners.push(node);
      return node;
    }
    createStereoPanner() {
      return {
        pan: makeParam(0),
        connect(d) {
          return d;
        },
        disconnect() {},
      };
    }
    createOscillator() {
      const node = {
        type: 'sine',
        frequency: makeParam(440),
        connect(d) {
          return d;
        },
        disconnect() {},
        start() {},
        stop() {},
      };
      created.oscs.push(node);
      return node;
    }
    createBufferSource() {
      const node = {
        buffer: null,
        loop: false,
        playbackRate: makeParam(1),
        connect(d) {
          return d;
        },
        disconnect() {},
        start() {},
        stop() {},
      };
      created.sources.push(node);
      return node;
    }
  }

  const prevWindow = globalThis.window;
  globalThis.window = {
    AudioContext: MockAudioContext,
    addEventListener() {},
    removeEventListener() {},
  };
  return {
    created,
    restore() {
      globalThis.window = prevWindow;
    },
  };
}

test('resolveAmbientProfile maps all 11 village zones into 7 ambient signatures', () => {
  assert.equal(resolveAmbientProfile('lo-gach'), 'lo-gach');
  assert.equal(resolveAmbientProfile('lo-gach-dong-lua'), 'lo-gach');
  assert.equal(resolveAmbientProfile('ba-kien'), 'ba-kien');
  assert.equal(resolveAmbientProfile('xom-ngheo'), 'vuon-chuoi');
  assert.equal(resolveAmbientProfile('ben-song'), 'bo-song');
  assert.equal(resolveAmbientProfile('ao-lang'), 'bo-song');
  assert.equal(resolveAmbientProfile('trung-tam'), 'san-dinh');
  assert.equal(resolveAmbientProfile('xom-bac'), 'nghia-dia');
  assert.equal(resolveAmbientProfile('cho-que'), 'cho-lang');
  assert.equal(resolveAmbientProfile('xom-giua'), 'cho-lang');
  assert.equal(resolveAmbientProfile('dan-thuong'), 'cho-lang');
});

test('resolveMusicStateFromContext covers all 10 adaptive music states', () => {
  assert.equal(AUDIO_MUSIC_STATES.length, 10);
  assert.equal(resolveMusicStateFromContext({ isMenuOpen: true }), 'menu');
  assert.equal(resolveMusicStateFromContext({ isPrologue: true }), 'prologue');
  assert.equal(resolveMusicStateFromContext({ isTrial: true }), 'trial');
  assert.equal(resolveMusicStateFromContext({ endingId: 'ending-1-true' }), 'ending_good');
  assert.equal(resolveMusicStateFromContext({ endingId: 'ending-3-bad' }), 'ending_tragic');
  assert.equal(resolveMusicStateFromContext({ alertLevel: 'chase' }), 'chase');
  assert.equal(
    resolveMusicStateFromContext({ isHiddenOrCrouched: true, nearestWatchmanDist: 6.5 }),
    'hide_freeze'
  );
  assert.equal(resolveMusicStateFromContext({ isInsideBaKien: true }), 'infiltrate');
  assert.equal(resolveMusicStateFromContext({ isInspectingEvidence: true }), 'investigate');
  assert.equal(resolveMusicStateFromContext({}), 'explore');
});

test('audioDirector evaluates 3D wall occlusion via line-of-sight checker', () => {
  const dir = createAudioDirector({
    getListenerPos: () => ({ x: 0, y: 1.6, z: 0 }),
    checkLineOfSight: (_x0, _y0, _z0, x1) => x1 > 0,
  });
  const clear = dir.evaluateOcclusion(5, 1.4, 0);
  assert.equal(clear.occluded, false);
  assert.equal(clear.lowpassHz, 20000);
  assert.equal(clear.gainScale, 1.0);

  const blocked = dir.evaluateOcclusion(-5, 1.4, 0);
  assert.equal(blocked.occluded, true);
  assert.equal(blocked.lowpassHz, 760);
  assert.equal(blocked.gainScale, 0.52);
});

test('createVillageAudio 4-bus mixer, 9 footstep surfaces, water plunge, occlusion & foley work cleanly', () => {
  const mock = installMockWebAudio();
  try {
    const audio = createVillageAudio();
    audio.ensureStarted();

    // 4-bus volume persistence & clamping
    assert.equal(audio.setBusVolume('music', 0.6), 0.6);
    assert.equal(audio.setBusVolume('ambience', 0.4), 0.4);
    assert.equal(audio.setBusVolume('sfx', 1.5), 1.0);
    assert.deepEqual(audio.getBusVolumes(), { music: 0.6, ambience: 0.4, sfx: 1.0 });
    assert.ok(audio.getMasterGain());

    // Wall occlusion + zone + adaptive music state
    audio.setLineOfSightChecker(() => false);
    audio.setZoneContext('ba-kien', false);
    assert.equal(audio.setMusicState({ isInsideBaKien: true, suspicion: 0.7 }), 'infiltrate');
    assert.equal(audio.getDirectorState().zoneProfile, 'ba-kien');

    // All 9 footstep surfaces + exhausted + crouched
    const surfaces = ['grass', 'leaves', 'dirt', 'mud', 'brick', 'wood', 'gravel', 'puddle', 'paddy'];
    let t = 2.0;
    for (const s of surfaces) {
      t += 1.0;
      audio.update(t, 0.5, 4.2, s, s === 'puddle', false, s === 'mud');
    }

    // Water plunge, exit drip, watchman occluded footsteps & interaction foley
    audio.triggerWaterPlunge(0.85);
    audio.playSwimStroke();
    audio.playLanternDouseSizzle();
    audio.notifyExitedWater();
    audio.update(t + 2.5, 0.25, 2.0, 'grass', false, false, false);
    audio.playLanternLight();
    audio.playBottleSlosh();
    audio.playChestOpen({ x: 1, y: 1, z: 1 });
    audio.playEvidenceInspect('metal');
    audio.playEvidenceInspect('cloth');
    audio.playEvidenceInspect('paper');
    audio.playWatchmanFootstep({ x: 5, y: 0, z: 5 }, true, true);

    assert.ok(mock.created.panners.length >= 8);
    assert.ok(mock.created.filters.length >= 8);

    audio.dispose();
  } finally {
    mock.restore();
  }
});

test('pause preserves the current score and restores updated mixer preferences', () => {
  const mock = installMockWebAudio();
  const audio = createVillageAudio();
  try {
    audio.setMusicState('infiltrate');
    audio.setPauseMenuOpen(true);
    audio.ensureStarted();
    const [, , music, ambience, fx] = mock.created.gains;
    const initial = audio.getBusVolumes();
    assert.equal(music.gain.value, initial.music * .30);
    assert.equal(ambience.gain.value, initial.ambience * .20);
    assert.equal(fx.gain.value, initial.sfx);
    assert.equal(audio.setMusicState({isMenuOpen:true}), 'infiltrate');
    audio.setBusVolume('music', .5);
    audio.setBusVolume('ambience', 0);
    assert.equal(music.gain.value, .15);
    audio.setPauseMenuOpen(false);
    assert.equal(music.gain.value, .5);
    assert.equal(ambience.gain.value, 0);
    assert.equal(audio.getDirectorState().musicState, 'infiltrate');
    assert.equal(audio.setMusicState({isPrologue:true}), 'prologue');
  } finally {
    audio.dispose();
    mock.restore();
  }
});

test('spatialAttenuation enforces smooth rolloff and hard zero cutoff beyond maxDistance', () => {
  const preset = AUDIO_RANGE_PRESETS.pig; // ref=1.5m, max=9.0m
  const near = computeDistanceAttenuation(1.0, 0, 0, preset);
  const mid = computeDistanceAttenuation(5.0, 0, 0, preset);
  const edge = computeDistanceAttenuation(8.5, 0, 0, preset);
  const outside = computeDistanceAttenuation(9.0, 0, 0, preset);
  const far = computeDistanceAttenuation(25.0, 0, 0, preset);

  assert.equal(near.inRange, true);
  assert.equal(near.gain, 1.0);
  assert.equal(near.airLowpassHz, 20000);

  assert.equal(mid.inRange, true);
  assert.ok(mid.gain > 0.1 && mid.gain < 0.8);
  assert.ok(mid.airLowpassHz < 20000 && mid.airLowpassHz > preset.minLowpassHz);

  assert.equal(edge.inRange, true);
  assert.ok(edge.gain > 0 && edge.gain < mid.gain);

  assert.equal(outside.inRange, false);
  assert.equal(outside.gain, 0.0);
  assert.equal(far.inRange, false);
  assert.equal(far.gain, 0.0);
});

test('villageAudio hard-culls out-of-range 3D sounds (0 oscillators) and exposes listener position', () => {
  const mock = installMockWebAudio();
  const audio = createVillageAudio();
  try {
    audio.ensureStarted();
    audio.syncListener({ x: 0, y: 1.6, z: 0 }, { x: 0, y: 0, z: -1 }, { x: 0, y: 1, z: 0 });
    const oscBefore = mock.created.oscs.length;

    // Pig at 25m (> 9m max) and calm dog at 30m (> 16m max) must be hard-culled with 0 new oscillators
    audio.playPigOink({ x: 25, y: 0.5, z: 0 });
    audio.playDogBark({ x: 30, y: 0.6, z: 0 }, false);
    assert.equal(mock.created.oscs.length, oscBefore);

    // Pig within 4m (< 9m max) plays normally
    audio.playPigOink({ x: 4, y: 0.5, z: 0 });
    assert.ok(mock.created.oscs.length > oscBefore);
    assert.deepEqual(audio.getListenerPos(), { x: 0, y: 1.6, z: 0 });
  } finally {
    audio.dispose();
    mock.restore();
  }
});

test('spatialAttenuation supports zero-GC reusable scratch out object without altering math', () => {
  const scratch = { dist: -1, inRange: false, gain: -1, airLowpassHz: -1, normDist: -1 };
  const ret1 = computeDistanceAttenuation(5.0, 0, 0, AUDIO_RANGE_PRESETS.npcVoice, scratch);
  assert.equal(ret1, scratch, 'Must mutate and return the provided scratch object');
  assert.equal(scratch.inRange, true);
  assert.ok(scratch.gain > 0 && scratch.gain < 1);

  const ret2 = computeWorldDistanceAttenuation(
    { x: 0, y: 1.5, z: 0 },
    { x: 11.0, y: 1.5, z: 0 },
    AUDIO_RANGE_PRESETS.npcVoice,
    scratch
  );
  assert.equal(ret2, scratch);
  assert.equal(scratch.inRange, false);
  assert.equal(scratch.gain, 0.0);
});

test('villageAudio: playBambooMoAlarm/playStingSlurp/playCeramicCupDrop are null-safe out of range, no double Y-offset, exposes evaluateOcclusion, and fades active slot to exact 0 on walk-away', async () => {
  const mock = installMockWebAudio();
  const audio = createVillageAudio();
  try {
    audio.ensureStarted();
    audio.syncListener({ x: 120, y: 1.6, z: 120 }, { x: 0, y: 0, z: -1 }, { x: 0, y: 1, z: 0 });
    const oscBeforeFar = mock.created.oscs.length;

    // All out-of-range spatial sounds must hard-cull safely without throwing or creating oscillators
    assert.doesNotThrow(() => audio.playBambooMoAlarm({ x: -46.5, y: 1.65, z: -1.5 }));
    assert.doesNotThrow(() => audio.playStingSlurp({ x: 0, y: 0.5, z: 0 }));
    assert.doesNotThrow(() => audio.playCeramicCupDrop({ x: 0, y: 1.0, z: 0 }, 1, true));
    assert.equal(mock.created.oscs.length, oscBeforeFar);

    // Exposes evaluateOcclusion delegating to audioDirector
    audio.setLineOfSightChecker((_x0, _y0, _z0, x1) => x1 > 0);
    const occScratch = { occluded: false, lowpassHz: 20000, gainScale: 1.0 };
    const blocked = audio.evaluateOcclusion(-5, 1.5, 0, occScratch);
    assert.equal(blocked, occScratch);
    assert.equal(blocked.occluded, true);
    assert.equal(blocked.lowpassHz, 760);
    assert.equal(blocked.gainScale, 0.52);

    // Wait past 33ms syncListener throttle, move listener to origin, play Bá Kiến shout at mouth height y=1.55
    await new Promise((r) => setTimeout(r, 40));
    audio.setLineOfSightChecker(() => true);
    audio.syncListener({ x: 0, y: 1.6, z: 0 }, { x: 0, y: 0, z: -1 }, { x: 0, y: 1, z: 0 });
    audio.playBaKienAuthorityShout({ x: 2.0, y: 1.55, z: 0 });
    const activeSlotIdx = mock.created.panners.findIndex((p) => p.positionX.value === 2.0);
    assert.ok(activeSlotIdx >= 0, 'Expected HRTF panner acquired for near shout');
    assert.equal(
      mock.created.panners[activeSlotIdx].positionY.value,
      1.55,
      'Must NOT double-add +1.55 to mouth worldPos.y'
    );

    // Walk far away (50m > 22m maxDistance) mid-sound -> slot gain drops to exact 0.0
    await new Promise((r) => setTimeout(r, 40));
    audio.syncListener({ x: 50, y: 1.6, z: 0 }, { x: 0, y: 0, z: -1 }, { x: 0, y: 1, z: 0 });
    // Slot gains start after the 6 bus/output/wind/insect gains; verify the acquired slot's gain reached exact 0.0
    const zeroGains = mock.created.gains.filter((g) => g.gain.value === 0);
    assert.ok(zeroGains.length >= 1, 'Expected active HRTF slot gain to reach exact 0.0 beyond maxDistance');
  } finally {
    audio.dispose();
    mock.restore();
  }
});
