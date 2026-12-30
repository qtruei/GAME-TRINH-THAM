import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const threeUrl = new URL('../wwwroot/lib/three/three.module.min.js', import.meta.url).href;
const hooks = registerHooks({
  resolve(id, context, next) {
    return next(id === 'three' ? threeUrl : id, context);
  },
});
const THREE = await import(threeUrl);
const { createVillageNpcSystem, MOBILE_NPC_PERF_CONFIG } = await import(
  '../wwwroot/js/world/systems/npcCharacterSystem.js'
);
const { createFootIK } = await import('../wwwroot/js/world/systems/footIK.js');
const {
  ensureNpcBrainAndGestureState,
  restoreNpcGestureBaseQuats,
  snapshotNpcGestureBaseQuats,
  updateNpcBrainAndGestures,
  resolveDynamicNpcDialogue,
} = await import('../wwwroot/js/gameplay/npcBrainAndGestures.js');
const { getTerrainElevation } = await import('../wwwroot/js/config/villageConfig.js');
hooks.deregister();

function makeMockRegistry(overrides = {}) {
  const npcs = [];
  const entities = [];
  return {
    _spatialDirty: false,
    _colliderCells: new Map(),
    npcs,
    entities,
    addFlickerLight() {},
    withOwner(_ownerId, fn) {
      return fn();
    },
    addSoftActorCollider(x, z, radius, owner) {
      return { cx: x, cz: z, radius, minX: x - radius, maxX: x + radius, minZ: z - radius, maxZ: z + radius, owner };
    },
    addCircleCollider(x, z, radius, owner) {
      return { cx: x, cz: z, radius, minX: x - radius, maxX: x + radius, minZ: z - radius, maxZ: z + radius, owner };
    },
    addNpc(npc) {
      npcs.push(npc);
    },
    registerEditableEntity(entry) {
      const rec = { ...entry, x: entry.worldX, y: entry.worldY, z: entry.worldZ, deleted: false };
      entities.push(rec);
      return rec;
    },
    getSurfaceElevation(_x, _z, terrainY) {
      return terrainY;
    },
    resolveCapsuleHorizontal(x, z) {
      return { x, z };
    },
    findBlockingClosedDoor() {
      return null;
    },
    hasLineOfSight() {
      return true;
    },
    _updateItemInGridCells() {},
    ...overrides,
  };
}

function makeRigBones() {
  const rigWrapper = new THREE.Group();
  const hips = new THREE.Bone();
  const spine = new THREE.Bone();
  const chest = new THREE.Bone();
  const neck = new THREE.Bone();
  const head = new THREE.Bone();
  const shoulderL = new THREE.Bone();
  const upperArmL = new THREE.Bone();
  const foreArmL = new THREE.Bone();
  const handL = new THREE.Bone();
  const shoulderR = new THREE.Bone();
  const upperArmR = new THREE.Bone();
  const foreArmR = new THREE.Bone();
  const handR = new THREE.Bone();
  const thighL = new THREE.Bone();
  const shinL = new THREE.Bone();
  const footL = new THREE.Bone();
  const thighR = new THREE.Bone();
  const shinR = new THREE.Bone();
  const footR = new THREE.Bone();

  rigWrapper.add(hips);
  hips.position.y = 0.92;
  hips.add(spine);
  spine.add(chest);
  chest.add(neck);
  neck.add(head);
  chest.add(shoulderL);
  shoulderL.add(upperArmL);
  upperArmL.add(foreArmL);
  foreArmL.add(handL);
  chest.add(shoulderR);
  shoulderR.add(upperArmR);
  upperArmR.add(foreArmR);
  foreArmR.add(handR);
  hips.add(thighL);
  thighL.position.set(-0.14, 0, 0);
  thighL.add(shinL);
  shinL.position.set(0, -0.42, 0.04);
  shinL.add(footL);
  footL.position.set(0, -0.42, -0.04);
  hips.add(thighR);
  thighR.position.set(0.14, 0, 0);
  thighR.add(shinR);
  shinR.position.set(0, -0.42, 0.04);
  shinR.add(footR);
  footR.position.set(0, -0.42, -0.04);

  const bones = {
    hips,
    spine,
    chest,
    neck,
    head,
    shoulderL,
    upperArmL,
    foreArmL,
    handL,
    shoulderR,
    upperArmR,
    foreArmR,
    handR,
    thighL,
    shinL,
    footL,
    thighR,
    shinR,
    footR,
  };
  rigWrapper.userData.rigBones = bones;
  return { rigWrapper, bones };
}

function attachSpyRig(rn) {
  const { rigWrapper, bones } = makeRigBones();
  rn.holder.add(rigWrapper);
  rn.rigWrapper = rigWrapper;
  rn.bones = bones;
  rn.neckBone = bones.neck;
  rn.headBone = bones.head;
  ensureNpcBrainAndGestureState(rn);
  snapshotNpcGestureBaseQuats(rn);
  const mixerCalls = [];
  rn.mixer = {
    update(dt) {
      mixerCalls.push(dt);
    },
    stopAllAction() {},
  };
  return mixerCalls;
}

function makeSystem({ mobile, registry = makeMockRegistry() }) {
  const root = new THREE.Group();
  const assetManager = {
    createAnimatedClone() {
      return new Promise(() => {});
    },
  };
  const noopTrack = () => {};
  const sys = createVillageNpcSystem({
    root,
    assetManager,
    registry,
    track: noopTrack,
    trackActor: noopTrack,
    mobile,
  });
  return { sys, root, registry };
}

test('Mobile distance-tiered, phase-staggered cadence throttles mid-distance market NPCs while Desktop remains 60Hz', () => {
  for (const mobile of [false, true]) {
    const { sys } = makeSystem({ mobile });

    // Place 8 visible market-like rigged NPCs at mid-distance (14m..18m in front of camera at (0, 0) looking +Z)
    // plus 1 nearby NPC (6m), 1 talking mid-distance NPC (15m), and 1 chasing watchman (17m).
    const candidates = sys.riggedStoryNpcs.filter((rn) => !rn.isStaticCorpse && !rn.isWatchman);
    const watchmen = sys.riggedStoryNpcs.filter((rn) => rn.isWatchman);

    // Park all other NPCs far away so only our controlled crowd is active.
    for (const rn of sys.riggedStoryNpcs) {
      rn.holder.position.set(200, 0, 200);
      rn.holder.visible = false;
    }

    const nearNpc = candidates[0];
    nearNpc.holder.position.set(0, 0, 6);
    nearNpc.holder.visible = true;
    const nearCalls = attachSpyRig(nearNpc);

    const talkingNpc = candidates[1];
    talkingNpc.holder.position.set(1, 0, 15);
    talkingNpc.holder.visible = true;
    talkingNpc.talkTimer = 10.0;
    const talkingCalls = attachSpyRig(talkingNpc);

    const chasingWatchmanAgent = sys.getWatchmenAgents()[0];
    const chasingWatchman = chasingWatchmanAgent.state;
    chasingWatchmanAgent.setWorldPose(-1, 0, 17, 0, 3.2, 'chase');
    chasingWatchman.holder.visible = true;
    const chasingCalls = attachSpyRig(chasingWatchman);

    // Freeze waypoint movement for the 8 mid-distance market NPCs so they stay strictly in the 11m..22m tier
    const midNpcs = candidates.slice(2, 10);
    const midCallLogs = [];
    midNpcs.forEach((rn, i) => {
      rn.holder.position.set(-3.5 + i, 0, 15.5);
      rn.holder.visible = true;
      const calls = attachSpyRig(rn);
      rn.brain.waypoints = [[rn.holder.position.x, rn.holder.position.z, 99, 'NONE']];
      rn.brain.dwellTimer = 99;
      midCallLogs.push({ idx: sys.riggedStoryNpcs.indexOf(rn), calls });
    });

    const dt = 1 / 60;
    const perFrameMidSteps = [];
    for (let f = 0; f < 60; f++) {
      const before = midCallLogs.map((m) => m.calls.length);
      sys.update((f + 1) * dt, dt, 0, 1.65, 0, 0, 1, null);
      let steppedThisFrame = 0;
      for (let m = 0; m < midCallLogs.length; m++) {
        if (midCallLogs[m].calls.length > before[m]) steppedThisFrame++;
      }
      perFrameMidSteps.push(steppedThisFrame);
    }

    // Nearby, talking, and chasing watchman ALWAYS run full 60Hz on both desktop and mobile
    assert.equal(nearCalls.length, 60);
    assert.equal(talkingCalls.length, 60);
    assert.equal(chasingCalls.length, 60);

    if (!mobile) {
      // Desktop PC: 100% full 60Hz on all 8 mid-distance NPCs, every frame
      for (const m of midCallLogs) assert.equal(m.calls.length, 60);
      assert.ok(perFrameMidSteps.every((n) => n === 8));
    } else {
      // Mobile: mid-distance NPCs throttled to ~30Hz (28..33 calls in 60 frames)
      for (const m of midCallLogs) {
        assert.ok(
          m.calls.length >= 28 && m.calls.length <= 33,
          `expected ~30Hz mid-tier calls, got ${m.calls.length}`
        );
        // Accumulated step dt keeps real animation time intact (~1.0s over 60 frames)
        const totalAnimTime = m.calls.reduce((a, b) => a + b, 0);
        assert.ok(
          Math.abs(totalAnimTime - 1.0) < 0.06,
          `expected ~1.0s total mixer time, got ${totalAnimTime}`
        );
      }
      // After frame 0 bootstrap, ALL 8 mid-distance NPCs must NEVER compute on the same frame!
      const steadyMaxPerFrame = Math.max(...perFrameMidSteps.slice(2));
      assert.ok(
        steadyMaxPerFrame <= 4,
        `expected phase-staggered peak <= 4/frame (half of 8), got ${steadyMaxPerFrame}`
      );
      // Verify bone quaternions remain normalized with zero drift after staggered updates
      for (const rn of midNpcs) {
        restoreNpcGestureBaseQuats(rn);
        for (const bone of Object.values(rn.bones)) {
          assert.ok(Math.abs(bone.quaternion.length() - 1) < 1e-5);
        }
      }
    }
  }
});

test('Mobile 120Hz ProMotion still holds mid-distance NPCs at ~30Hz and skips matrixWorld on idle frames', () => {
  const { sys } = makeSystem({ mobile: true });
  for (const rn of sys.riggedStoryNpcs) {
    rn.holder.position.set(200, 0, 200);
    rn.holder.visible = false;
  }

  const midNpc = sys.riggedStoryNpcs.find((rn) => !rn.isStaticCorpse && !rn.isWatchman);
  midNpc.holder.position.set(0, 0, 16);
  midNpc.holder.visible = true;
  const calls = attachSpyRig(midNpc);
  midNpc.brain.waypoints = [[0, 16, 99, 'NONE']];
  midNpc.brain.dwellTimer = 99;

  // Count how many times child bone updateMatrixWorld runs during 120 frames (1 second at 120Hz)
  let childMatrixUpdates = 0;
  const origChildUpdate = midNpc.rigWrapper.updateMatrixWorld;
  midNpc.rigWrapper.updateMatrixWorld = function (force) {
    childMatrixUpdates++;
    return origChildUpdate.call(this, force);
  };

  const dt = 1 / 120;
  for (let f = 0; f < 120; f++) {
    sys.update((f + 1) * dt, dt, 0, 1.65, 0, 0, 1, null);
    midNpc.holder.updateMatrixWorld(false);
  }

  // At 120Hz, time-gated mid-distance cadence stays ~24..32Hz (not 60Hz!)
  assert.ok(calls.length >= 24 && calls.length <= 34, `expected ~30Hz at 120fps, got ${calls.length}`);
  // And skipped frames bypass the 20-joint subtree matrixWorld traversal!
  assert.ok(
    childMatrixUpdates <= calls.length + 2,
    `expected matrixWorld traversal to match active steps (${calls.length}), got ${childMatrixUpdates}`
  );

  // External position move must immediately invalidate the matrix skip guard
  const beforeMove = childMatrixUpdates;
  midNpc.holder.position.x += 0.25;
  midNpc.holder.updateMatrixWorld(false);
  assert.equal(childMatrixUpdates, beforeMove + 1);
});

test('Mobile tightens ambient villager cull range while preserving full story witness and stealth watchman visibility', () => {
  const { sys: desktopSys } = makeSystem({ mobile: false });
  const { sys: mobileSys } = makeSystem({ mobile: true });

  for (const sys of [desktopSys, mobileSys]) {
    sys.spawnAmbientRiggedVillager({
      id: 'eco:test-ambient-market',
      label: 'Ambient Market Test',
      x: 0,
      z: 22.0,
      prefab: 'ba-ban-rong-rigged',
      modelUrl: '/models/custom/npc_ba_ban_rong_rigged.glb',
    });
  }

  const setup = (sys) => {
    const watchman = sys.riggedStoryNpcs.find((rn) => rn.isWatchman);
    const story = sys.riggedStoryNpcs.find((rn) => !rn.isWatchman && !rn.isAmbient && !rn.isStaticCorpse);
    const ambient = sys.riggedStoryNpcs.find((rn) => rn.entityId === 'eco:test-ambient-market');
    watchman.holder.position.set(0, 0, 38.0); // 38m (inside 42m stealth watchman range)
    story.holder.position.set(0, 0, 23.5); // 23.5m (inside 25.85m story range)
    ambient.holder.position.set(0, 0, 22.0); // 22m (outside 20.5m mobile ambient cull, inside 25.85m desktop)
    sys.updateDistanceLOD(0, 0, false, 1.65, 0, 1);
    return { watchman, story, ambient };
  };

  const d = setup(desktopSys);
  const m = setup(mobileSys);

  // Desktop sees all 3
  assert.equal(d.watchman.holder.visible, true);
  assert.equal(d.story.holder.visible, true);
  assert.equal(d.ambient.holder.visible, true);

  // Mobile preserves watchman (38m) & story witness (23.5m), smoothly culls distant ambient villager (22m > 20.5m)
  assert.equal(m.watchman.holder.visible, true);
  assert.equal(m.story.holder.visible, true);
  assert.equal(m.ambient.holder.visible, false);

  // Ambient villager becomes visible once within mobile ambient range (18m <= 20.5m)
  m.ambient.holder.position.set(0, 0, 18.0);
  mobileSys.updateDistanceLOD(0, 0, false, 1.65, 0, 1);
  assert.equal(m.ambient.holder.visible, true);
  assert.ok(MOBILE_NPC_PERF_CONFIG.ambientGroundCullDist < 25.85);
});

test('FootIK on mobile skips stationary market NPCs >= 3m, prioritizes moving NPCs, and caches flat-ground idle', () => {
  const base = 10;
  function makeFootActor(gaitBlend, isWatchman = false, wantsMoving = undefined) {
    const holder = new THREE.Group();
    holder.position.set(0, base, 0);
    const { rigWrapper, bones } = makeRigBones();
    holder.add(rigWrapper);
    return {
      holder,
      rigWrapper,
      bones,
      isWatchman,
      wantsMoving,
      gestureQuatsCaptured: true,
      hasGestureOffset: false,
      brain: { gaitBlend, stridePhase: 0, baseWrapperYCaptured: true },
    };
  }

  let mobileProbes = 0;
  const mobileIK = createFootIK(
    { getSurfaceElevation: () => { mobileProbes++; return base + 0.12; } },
    true
  );

  // Two stationary market NPCs at 4m and 5m + two moving NPCs at 6m and 7m
  const stat4m = makeFootActor(0);
  const stat5m = makeFootActor(0);
  const statWatchman4m = makeFootActor(0, true, false);
  const mov6m = makeFootActor(1);
  const mov7m = makeFootActor(1);
  const mov7_5m = makeFootActor(1);

  mobileIK.consider(stat4m, 16);
  mobileIK.consider(stat5m, 25);
  mobileIK.consider(statWatchman4m, 16);
  mobileIK.consider(mov6m, 36);
  mobileIK.consider(mov7m, 49);
  mobileIK.consider(mov7_5m, 56.25);
  mobileIK.apply(1.0, 1 / 60);

  // Stationary market NPCs >= 3m are skipped; closest 2 moving NPCs get the 2 mobile slots!
  assert.equal(stat4m.hasGestureOffset, false);
  assert.equal(stat5m.hasGestureOffset, false);
  assert.equal(statWatchman4m.hasGestureOffset, false);
  assert.equal(mov6m.hasGestureOffset, true);
  assert.equal(mov7m.hasGestureOffset, true);
  assert.equal(mov7_5m.hasGestureOffset, false);
  assert.equal(mobileProbes, 4); // 2 moving NPCs * 2 feet

  // Desktop still solves stationary NPCs at 4m (unchanged!)
  const desktopIK = createFootIK({ getSurfaceElevation: () => base + 0.12 }, false);
  const deskStat4m = makeFootActor(0);
  desktopIK.consider(deskStat4m, 16);
  desktopIK.apply(1.0, 1 / 60);
  assert.equal(deskStat4m.hasGestureOffset, true);

  // Flat-ground stationary NPC < 3m on mobile probes ONCE, then 0 probes until it moves!
  let flatProbes = 0;
  const flatMobileIK = createFootIK(
    { getSurfaceElevation: () => { flatProbes++; return base; } },
    true
  );
  const closeIdle = makeFootActor(0);
  for (let i = 0; i < 60; i++) {
    flatMobileIK.consider(closeIdle, 4); // 2m (< 3m)
    flatMobileIK.apply(i / 60, 1 / 60);
  }
  assert.equal(flatProbes, 2, 'stationary flat-ground NPC should only probe once on mobile');
  // Once it starts walking, flatIdle cache invalidates and probes resume
  closeIdle.brain.gaitBlend = 0.8;
  flatMobileIK.consider(closeIdle, 4);
  flatMobileIK.apply(2.0, 1 / 60);
  assert.equal(flatProbes, 4);
});

test('npcBrainAndGestures preserves waypoint movement, stealth alarms, dialogue & look-at under mobile staggered cadence', () => {
  // 1. Compare waypoint locomotion at 60Hz desktop vs 30Hz staggered mobile over 3 seconds
  function runWalkSim(hz, mobileMode) {
    const holder = new THREE.Group();
    holder.position.set(14.5, 0, 6.5);
    const { rigWrapper, bones } = makeRigBones();
    holder.add(rigWrapper);
    const rn = {
      entityId: 'eco:npc-ba-hang-nuoc',
      prefabType: 'ba-ban-rong-rigged',
      holder,
      rigWrapper,
      bones,
      neckBone: bones.neck,
      headBone: bones.head,
      targetHeight: 1.72,
      talkTimer: 0,
      curYaw: 0,
      curPitch: 0,
    };
    ensureNpcBrainAndGestureState(rn);
    rn.brain.dwellTimer = 0;
    snapshotNpcGestureBaseQuats(rn);
    const reg = makeMockRegistry();
    const dt = 1 / hz;
    for (let i = 0; i < hz * 3; i++) {
      restoreNpcGestureBaseQuats(rn);
      snapshotNpcGestureBaseQuats(rn);
      updateNpcBrainAndGestures(rn, 0, (i + 1) * dt, dt, 0, 1.65, 50, 2000, { registry: reg }, true, mobileMode);
    }
    return {
      distFromStart: Math.hypot(holder.position.x - 14.5, holder.position.z - 6.5),
      gaitBlend: rn.brain.gaitBlend,
      stridePhase: rn.brain.stridePhase,
    };
  }

  const walk60 = runWalkSim(60, false);
  const walk30 = runWalkSim(30, true);
  assert.ok(walk60.distFromStart > 1.5, 'desktop NPC should walk along waypoints');
  assert.ok(
    Math.abs(walk30.distFromStart - walk60.distFromStart) < 0.25,
    `30Hz staggered mobile walk (${walk30.distFromStart.toFixed(3)}m) should closely match 60Hz (${walk60.distFromStart.toFixed(3)}m)`
  );
  assert.ok(walk30.gaitBlend > 0.3 && Number.isFinite(walk30.stridePhase));

  // 2. Stationary mobile grounding fast-path & LoS deduplication/cache
  let surfCalls = 0;
  let losCalls = 0;
  const spyReg = makeMockRegistry({
    getSurfaceElevation(_x, _z, terrainY) {
      surfCalls++;
      return terrainY;
    },
    hasLineOfSight() {
      losCalls++;
      return true;
    },
  });
  const holder = new THREE.Group();
  const spawnY = getTerrainElevation(14.5, 6.5);
  holder.position.set(14.5, spawnY, 6.5);
  const { rigWrapper, bones } = makeRigBones();
  holder.add(rigWrapper);
  const rn = {
    entityId: 'eco:npc-ong-giao',
    prefabType: 'ong-giao-rigged',
    holder,
    rigWrapper,
    bones,
    neckBone: bones.neck,
    headBone: bones.head,
    targetHeight: 1.84,
    talkTimer: 0,
    curYaw: 0,
    curPitch: 0,
  };
  ensureNpcBrainAndGestureState(rn);
  rn.brain.waypoints = [[14.5, 6.5, 99, 'SCHOLAR_THINK']];
  rn.brain.dwellTimer = 99;
  snapshotNpcGestureBaseQuats(rn);

  const ctx = { registry: spyReg, lanternOn: false, playerSpeed: 0, isCrouched: false, isSprinting: false };
  // Run 30 frames (0.5s) while player stands 3m away in front of Ông Giáo
  for (let i = 0; i < 30; i++) {
    restoreNpcGestureBaseQuats(rn);
    snapshotNpcGestureBaseQuats(rn);
    updateNpcBrainAndGestures(rn, 1, i / 60, 1 / 60, 14.5, 1.65, 9.5, 9.0, ctx, true, true);
  }
  // Surface elevation settles quickly and stops repeating on mobile stationary frames
  assert.ok(surfCalls < 12, `expected stationary mobile grounding fast-path (<12 calls), got ${surfCalls}`);
  // LoS cache avoids running 60 raycasts over 30 frames (was 2/frame = 60!)
  assert.ok(losCalls <= 8, `expected mobile LoS dedup+cache (<=8 calls), got ${losCalls}`);
  // Look-at still rotates toward player
  assert.ok(Math.abs(rn.holder.rotation.y) < 0.25);

  // 3. Stealth alarm (HOSTILE_MASTER: Bá Kiến) fires reliably on mobile
  const bkHolder = new THREE.Group();
  bkHolder.position.set(-37.6, 0, -23.9);
  const bkRig = makeRigBones();
  bkHolder.add(bkRig.rigWrapper);
  const bk = {
    entityId: 'eco:npc-ba-kien',
    prefabType: 'ba-kien-rigged',
    holder: bkHolder,
    rigWrapper: bkRig.rigWrapper,
    bones: bkRig.bones,
    neckBone: bkRig.bones.neck,
    headBone: bkRig.bones.head,
    targetHeight: 1.78,
    talkTimer: 0,
    curYaw: 0,
    curPitch: 0,
  };
  ensureNpcBrainAndGestureState(bk);
  snapshotNpcGestureBaseQuats(bk);
  let alarmTriggered = false;
  const alarmCtx = {
    registry: makeMockRegistry(),
    lanternOn: true,
    isCrouched: false,
    isSprinting: true,
    playerSpeed: 4.5,
    onSoundAlarm() {
      alarmTriggered = true;
    },
  };
  updateNpcBrainAndGestures(bk, 2, 1.0, 1 / 30, -37.6, 1.65, -20.9, 9.0, alarmCtx, true, true);
  assert.equal(alarmTriggered, true);
  assert.equal(bk.brain.state, 'COMPOUND_ALARM');

  // 4. Dialogue resolver remains intact
  const normalLine = resolveDynamicNpcDialogue('eco:npc-ba-kien', null, new Set(), null, { talkTurn: 0 });
  assert.ok(typeof normalLine === 'string' && normalLine.length > 0);
  const chaseLine = resolveDynamicNpcDialogue('eco:npc-ba-kien', null, new Set(), { alertLevel: 'chase' }, null);
  assert.match(chaseLine, /Tuần đinh/);
});

test('createVillageNpcSystem auto-detects coarse-pointer mobile via globalThis.matchMedia', () => {
  const prevMatchMedia = globalThis.matchMedia;
  try {
    globalThis.matchMedia = (q) => ({ matches: q.includes('pointer: coarse') });
    const root = new THREE.Group();
    const sys = createVillageNpcSystem({
      root,
      assetManager: { createAnimatedClone: () => new Promise(() => {}) },
      registry: makeMockRegistry(),
      track: () => {},
      trackActor: () => {},
    });
    sys.spawnAmbientRiggedVillager({
      id: 'eco:test-auto-mobile-ambient',
      label: 'Auto Mobile Ambient',
      x: 0,
      z: 22.0,
      prefab: 'ba-ban-rong-rigged',
      modelUrl: '/models/custom/npc_ba_ban_rong_rigged.glb',
    });
    const amb = sys.riggedStoryNpcs.find((rn) => rn.entityId === 'eco:test-auto-mobile-ambient');
    sys.updateDistanceLOD(0, 0, false, 1.65, 0, 1);
    assert.equal(amb.holder.visible, false, 'auto-detected mobile should apply 20.5m ambient cull');
  } finally {
    if (prevMatchMedia === undefined) {
      delete globalThis.matchMedia;
    } else {
      globalThis.matchMedia = prevMatchMedia;
    }
  }
});

test('Mobile keeps suspicious watchmen at 60Hz, throttles far calm watchmen to ~20Hz without skipping matrixWorld, and throttles far behind-camera brains', () => {
  let farBehindCapsules = 0;
  let nearBehindCapsules = 0;
  const reg = makeMockRegistry({
    resolveCapsuleHorizontal(x, z) {
      if (x < -5) farBehindCapsules++;
      else if (x > 0 && x < 10) nearBehindCapsules++;
      return { x, z };
    },
  });
  const { sys } = makeSystem({ mobile: true, registry: reg });
  for (const rn of sys.riggedStoryNpcs) {
    rn.holder.position.set(200, 0, 200);
    rn.holder.visible = false;
  }

  const agents = sys.getWatchmenAgents();
  const suspiciousAgent = agents[0];
  suspiciousAgent.setWorldPose(0, 0, 16, 0, 1.2, 'suspicious');
  suspiciousAgent.holder.visible = true;
  const suspiciousCalls = attachSpyRig(suspiciousAgent.state);

  const farCalmAgent = agents[1];
  farCalmAgent.setWorldPose(0, 0, 30, 0, 1.2, 'calm');
  farCalmAgent.holder.visible = true;
  const farCalmCalls = attachSpyRig(farCalmAgent.state);

  // Two behind-camera story NPCs (camera at (0,0) looking +Z, so negative Z is behind camera)
  const storyNpcs = sys.riggedStoryNpcs.filter((rn) => !rn.isWatchman && !rn.isStaticCorpse);
  const farBehindNpc = storyNpcs[0];
  farBehindNpc.holder.position.set(-12, 0, -15); // ~19.2m behind camera
  farBehindNpc.holder.visible = false;
  ensureNpcBrainAndGestureState(farBehindNpc);
  farBehindNpc.brain.dwellTimer = 0;

  const nearBehindNpc = storyNpcs[1];
  nearBehindNpc.holder.position.set(3, 0, -4); // 5m behind camera (<= 7m full responsiveness)
  nearBehindNpc.holder.visible = false;
  ensureNpcBrainAndGestureState(nearBehindNpc);
  nearBehindNpc.brain.dwellTimer = 0;

  const dt = 1 / 60;
  for (let f = 0; f < 60; f++) {
    sys.update((f + 1) * dt, dt, 0, 1.65, 0, 0, 1, { registry: reg });
    assert.equal(
      farCalmAgent.holder.userData._mobileSkipMatrixWorld,
      false,
      'watchman must never skip matrixWorld so lantern light stays smooth'
    );
  }

  assert.equal(suspiciousCalls.length, 60, 'suspicious watchman must stay at full 60Hz');
  assert.ok(
    farCalmCalls.length >= 16 && farCalmCalls.length <= 24,
    `far calm watchman (30m) should run ~20Hz on mobile, got ${farCalmCalls.length}`
  );
  assert.ok(
    farBehindCapsules > 0 && farBehindCapsules <= 20,
    `far behind-camera NPC should throttle brain updates (~15Hz), got ${farBehindCapsules}`
  );
  assert.ok(
    nearBehindCapsules >= 45,
    `near behind-camera NPC (<=7m) should keep 60Hz brain responsiveness, got ${nearBehindCapsules}`
  );
});

