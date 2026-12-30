import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const three = new URL('../wwwroot/lib/three/', import.meta.url);
const hooks = registerHooks({
  resolve(id, context, next) {
    if (id === 'three') id = new URL('three.module.min.js', three).href;
    else if (id.startsWith('three/addons/')) id = new URL(id.slice(6), three).href;
    return next(id, context);
  },
});
const { VillageAssetManager } = await import('../wwwroot/js/infrastructure/assetLoader.js');
const { createVisualStreamScheduler } = await import('../wwwroot/js/world/ecosystemBuilder.js');
hooks.deregister();

function installMockRaf(t) {
  let nextId = 1;
  let nowMs = 16;
  const callbacks = new Map();
  const prevRaf = globalThis.requestAnimationFrame;
  const prevCancel = globalThis.cancelAnimationFrame;

  globalThis.requestAnimationFrame = (cb) => {
    const id = nextId++;
    callbacks.set(id, cb);
    return id;
  };
  globalThis.cancelAnimationFrame = (id) => {
    callbacks.delete(id);
  };
  t.after(() => {
    globalThis.requestAnimationFrame = prevRaf;
    globalThis.cancelAnimationFrame = prevCancel;
  });

  return {
    pendingCount: () => callbacks.size,
    stepFrame(dtMs = 16) {
      nowMs += dtMs;
      const batch = Array.from(callbacks.entries());
      callbacks.clear();
      for (const [, cb] of batch) {
        cb(nowMs);
      }
      return batch.length;
    },
    async flushMicrotasks(rounds = 6) {
      for (let i = 0; i < rounds; i++) {
        await Promise.resolve();
      }
    },
  };
}

test('assetLoader enforces 1 GPU texture/frame during mobile live pacing even at 0ms JS cost, splits Arrays, and keeps Desktop unchanged', async (t) => {
  const raf = installMockRaf(t);
  const timeoutDelays = [];
  t.mock.method(globalThis, 'setTimeout', (_fn, ms) => {
    timeoutDelays.push(ms);
    return timeoutDelays.length;
  });
  t.mock.method(globalThis, 'clearTimeout', () => {});
  t.mock.method(performance, 'now', () => 100);

  // Coarse mobile live pacing
  const uploadedMobile = [];
  const mobileLoader = Object.create(VillageAssetManager.prototype);
  Object.assign(mobileLoader, {
    isCoarseMobile: true,
    _mobileLivePacing: true,
    _isTimeSlicedUploadEnabled: () => true,
    _texUploadQueue: [],
    _texUploadIdleWaiters: [],
    _uploadedTextures: new WeakSet(),
    _texUploadBudgetMs: 1.2,
    renderer: { initTexture: (tex) => uploadedMobile.push(tex.id) },
  });

  const t1 = { id: 't1' };
  const t2 = { id: 't2' };
  const t3 = { id: 't3' };
  const t4 = { id: 't4' };
  const t5 = { id: 't5' };
  let released = false;

  // Pass an Array (not Set) to verify Array splitting on mobile
  mobileLoader._enqueueTextureUpload([t1, t2, t3, t4], () => {
    released = true;
    uploadedMobile.push('released');
  });
  // Verify mobile watchdog fallback is 180ms (not 28ms)
  assert.equal(timeoutDelays[0], 180);

  const idlePromise = mobileLoader.waitForTextureUploads(0);
  let idleResolved = false;
  idlePromise.then(() => {
    idleResolved = true;
  });

  raf.stepFrame();
  assert.deepEqual(uploadedMobile, ['t1']);
  assert.equal(released, false);

  raf.stepFrame();
  assert.deepEqual(uploadedMobile, ['t1', 't2']);

  // Enqueue an already-uploaded duplicate t1 followed by new texture t5:
  // t1 must NOT burn an extra frame slot — t1's callback and t5 upload in the same tick!
  mobileLoader._enqueueTextureUpload([t1], () => uploadedMobile.push('dup-done'));
  mobileLoader._enqueueTextureUpload([t5], () => uploadedMobile.push('t5-done'));
  raf.stepFrame();
  assert.deepEqual(uploadedMobile, ['t1', 't2', 't3']);

  raf.stepFrame();
  assert.deepEqual(uploadedMobile, ['t1', 't2', 't3', 't4', 'released']);
  assert.equal(idleResolved, false);

  raf.stepFrame();
  assert.deepEqual(uploadedMobile, ['t1', 't2', 't3', 't4', 'released', 'dup-done', 't5', 't5-done']);
  await raf.flushMicrotasks();
  assert.equal(idleResolved, true);

  // Coarse mobile boot (non-live pacing) caps at 2 real uploads per frame
  const uploadedBoot = [];
  const bootLoader = Object.create(VillageAssetManager.prototype);
  Object.assign(bootLoader, {
    isCoarseMobile: true,
    _mobileLivePacing: false,
    _isTimeSlicedUploadEnabled: () => true,
    _texUploadQueue: [],
    _texUploadIdleWaiters: [],
    _uploadedTextures: new WeakSet(),
    _texUploadBudgetMs: 1.2,
    renderer: { initTexture: (tex) => uploadedBoot.push(tex.id) },
  });
  bootLoader._enqueueTextureUpload([{ id: 'b1' }, { id: 'b2' }, { id: 'b3' }]);
  raf.stepFrame();
  assert.deepEqual(uploadedBoot, ['b1', 'b2']);
  raf.stepFrame();
  assert.deepEqual(uploadedBoot, ['b1', 'b2', 'b3']);

  // Desktop PC: completely unchanged (uploads full batch within 2.0ms budget + 28ms watchdog)
  const uploadedDesktop = [];
  timeoutDelays.length = 0;
  const desktopLoader = Object.create(VillageAssetManager.prototype);
  Object.assign(desktopLoader, {
    isCoarseMobile: false,
    _mobileLivePacing: true, // must be ignored on desktop
    _isTimeSlicedUploadEnabled: () => true,
    _texUploadQueue: [],
    _texUploadIdleWaiters: [],
    _uploadedTextures: new WeakSet(),
    _texUploadBudgetMs: 2.0,
    renderer: { initTexture: (tex) => uploadedDesktop.push(tex.id) },
  });
  desktopLoader._enqueueTextureUpload([
    { id: 'd1' },
    { id: 'd2' },
    { id: 'd3' },
    { id: 'd4' },
  ]);
  assert.equal(timeoutDelays[0], 28);
  raf.stepFrame();
  assert.deepEqual(uploadedDesktop, ['d1', 'd2', 'd3', 'd4']);
});

test('assetLoader serializes runThrottledLoad to 1 concurrent fetch during mobile live pacing while Desktop keeps full concurrency', async () => {
  const makeLoader = (isCoarseMobile, maxConcurrentFetches) => {
    const loader = Object.create(VillageAssetManager.prototype);
    Object.assign(loader, {
      isCoarseMobile,
      _mobileLivePacing: false,
      activeFetches: 0,
      maxConcurrentFetches,
      fetchQueue: [],
    });
    return loader;
  };

  // Mobile live pacing: strictly 1 concurrent fetch
  const mobile = makeLoader(true, 4);
  mobile.setMobileLivePacing(true);
  let active = 0;
  let maxActive = 0;
  const resolvers = [];
  const jobs = [0, 1, 2, 3].map((idx) =>
    mobile.runThrottledLoad(
      () =>
        new Promise((resolve) => {
          active++;
          maxActive = Math.max(maxActive, active);
          resolvers.push(() => {
            active--;
            resolve(idx);
          });
        }),
      `job-${idx}`,
      5000
    )
  );

  await Promise.resolve();
  assert.equal(maxActive, 1);
  assert.equal(resolvers.length, 1);

  // Turning off live pacing immediately pumps up to boot limit (4)
  mobile.setMobileLivePacing(false);
  await Promise.resolve();
  assert.equal(resolvers.length, 4);
  while (resolvers.length) resolvers.shift()();
  await Promise.all(jobs);

  // Desktop: unaffected by setMobileLivePacing(true)
  const desktop = makeLoader(false, 8);
  desktop.setMobileLivePacing(true);
  let dActive = 0;
  const dResolvers = [];
  const dJobs = [0, 1, 2, 3].map((idx) =>
    desktop.runThrottledLoad(
      () =>
        new Promise((resolve) => {
          dActive++;
          dResolvers.push(() => {
            dActive--;
            resolve(idx);
          });
        }),
      `d-${idx}`,
      5000
    )
  );
  await Promise.resolve();
  assert.equal(dActive, 4);
  while (dResolvers.length) dResolvers.shift()();
  await Promise.all(dJobs);
});

test('assetLoader waitForTextureUploads resolves cleanly on dispose and _onContextRestored respects this.retainTextureSources on coarse mobile', async (t) => {
  const prevWindow = globalThis.window;
  const listeners = new Map();
  globalThis.window = {
    matchMedia: () => ({ matches: true }),
  };
  t.after(() => {
    globalThis.window = prevWindow;
  });

  const fakeRenderer = {
    capabilities: { getMaxAnisotropy: () => 16 },
    domElement: {
      addEventListener: (ev, fn) => listeners.set(ev, fn),
      removeEventListener: (ev) => listeners.delete(ev),
    },
    extensions: { has: () => false },
    initTexture() {},
  };

  // Omit retainTextureSources option -> isCoarseMobile should still enable it and guard restore
  const mobileMgr = new VillageAssetManager(fakeRenderer);
  assert.equal(mobileMgr.isCoarseMobile, true);
  assert.equal(mobileMgr.maxAnisotropy, 4);
  assert.equal(mobileMgr.retainTextureSources, true);

  listeners.get('webglcontextlost')();
  listeners.get('webglcontextrestored')();
  assert.equal(mobileMgr._restoringTextures, true);

  // waitForTextureUploads must resolve on dispose() without hanging
  mobileMgr._texUploadQueue.push({ textures: [{ id: 'pending' }], onUploaded: null });
  const waitP = mobileMgr.waitForTextureUploads(0);
  mobileMgr.dispose();
  await waitP;
  assert.equal(mobileMgr.getUploadQueueStats().queuedUploads, 0);

  // Desktop constructor keeps maxAnisotropy = 8 and retainTextureSources = false
  globalThis.window = {
    matchMedia: () => ({ matches: false }),
  };
  const desktopMgr = new VillageAssetManager(fakeRenderer);
  assert.equal(desktopMgr.isCoarseMobile, false);
  assert.equal(desktopMgr.maxAnisotropy, 8);
  assert.equal(desktopMgr.retainTextureSources, false);
  desktopMgr.dispose();
});

test('ecosystemBuilder createVisualStreamScheduler paces mobile Phố Chợ streaming to 1 GLB, awaits texture uploads before attach, and prioritizes nearest jobs', async (t) => {
  const raf = installMockRaf(t);
  t.mock.method(globalThis, 'setTimeout', (fn) => {
    fn();
    return 1;
  });
  t.mock.method(globalThis, 'clearTimeout', () => {});

  const timeline = [];
  let livePacingEnabled = false;
  let pendingTexUploads = 0;
  let releaseTexUpload = null;

  const mockAssetManager = {
    setMobileLivePacing(enabled) {
      livePacingEnabled = enabled;
      timeline.push(`pacing:${enabled}`);
    },
    waitForTextureUploads() {
      if (pendingTexUploads <= 0) return Promise.resolve();
      return new Promise((resolve) => {
        releaseTexUpload = () => {
          pendingTexUploads = 0;
          timeline.push('tex-ready');
          resolve();
        };
      });
    },
  };

  let activeJobs = 0;
  let maxActiveJobs = 0;
  const attachedOrder = [];

  const scheduler = createVisualStreamScheduler({
    touchStream: true,
    opening: { x: -52.6, z: -13.8, overrides: {} },
    nearX: -52.6,
    nearZ: -13.8,
    assetManager: mockAssetManager,
    mobileInterJobFrames: 2,
    mobilePrefetchHysteresisM: 3.0,
    onAttachResult(res) {
      if (res?.name) {
        timeline.push(`attach:${res.name}`);
        attachedOrder.push(res.name);
      }
    },
  });

  const attachEvents = [];
  const unsub = scheduler.onStreamAttach((ev) => attachEvents.push(ev));

  const makeDeferredJob = (name, needsTexWait = false) => () => {
    activeJobs++;
    maxActiveJobs = Math.max(maxActiveJobs, activeJobs);
    timeline.push(`start:${name}`);
    if (needsTexWait) pendingTexUploads = 2;
    return Promise.resolve({
      isObject3D: true,
      name,
      userData: { instancedBundle: { bundleKey: name } },
    }).finally(() => {
      activeJobs--;
    });
  };

  // Register distant actors & Phố Chợ deferred zone bundles (>48m from Nhà Ngang -52.6, -13.8)
  scheduler.trackActor(
    makeDeferredJob('far-east-npc'),
    false,
    { position: { x: 78.0, z: -20.0 } },
    'npc:far-east'
  );
  scheduler.trackActor(
    makeDeferredJob('market-npc', true),
    false,
    { position: { x: 9.6, z: 2.6 } },
    'npc:market'
  );
  scheduler.trackVisual(
    makeDeferredJob('far-market-bench'),
    false,
    90 ** 2,
    true,
    { key: 'far-market-bench', pts: new Float32Array([44.0, 17.0]) }
  );
  scheduler.trackVisual(
    makeDeferredJob('near-market-stall', true),
    false,
    65 ** 2,
    true,
    { key: 'near-market-stall', pts: new Float32Array([8.2, 5.6]) }
  );

  // Stage-1 tasks should be 0 because all 4 are >48m deferred
  assert.equal(scheduler.tasks.length, 0);
  assert.equal(scheduler.getStreamStats().pendingDeferredBundles, 2);

  // Start background streaming as player begins walking toward Phố Chợ
  const bgPromise = scheduler.streamDistantVisuals(false);
  assert.equal(livePacingEnabled, true);

  // Simulate player walking to Phố Chợ entrance (8, 5) right before first rAF finishes
  scheduler.prefetchNearPosition(8.0, 5.0, 56.0);
  assert.equal(scheduler.getStreamStats().startedDeferredBundles, 2);

  // Small 1.5m step should be skipped by mobile 3m hysteresis
  const skipped = scheduler.prefetchNearPosition(9.0, 5.5, 56.0);
  assert.deepEqual(skipped, []);

  // Frame 1: releases the first job start (`market-npc`, queued nearest during streamDistantVisuals)
  raf.stepFrame(16);
  await raf.flushMicrotasks();
  assert.equal(maxActiveJobs, 1);
  assert.equal(attachedOrder.length, 0, 'Must NOT attach while textures are still uploading');

  // Even after another rAF tick, attach MUST wait for mockAssetManager.waitForTextureUploads()
  raf.stepFrame(16);
  await raf.flushMicrotasks();
  assert.equal(attachedOrder.length, 0);

  // Textures finish uploading -> next rAF attaches cleanly
  releaseTexUpload();
  await raf.flushMicrotasks();
  raf.stepFrame(16);
  await raf.flushMicrotasks();
  assert.equal(attachedOrder.length, 1);
  assert.ok(timeline.indexOf('tex-ready') < timeline.indexOf(`attach:${attachedOrder[0]}`));

  // Multi-frame cooldown (2 frames): after 1 frame, next job has NOT started yet
  const startsBeforeCooldown = timeline.filter((e) => e.startsWith('start:')).length;
  raf.stepFrame(16);
  await raf.flushMicrotasks();
  assert.equal(timeline.filter((e) => e.startsWith('start:')).length, startsBeforeCooldown);

  // Drain remaining frames until all 4 jobs complete
  for (let i = 0; i < 40; i++) {
    if (releaseTexUpload && pendingTexUploads > 0) {
      releaseTexUpload();
      await raf.flushMicrotasks();
    }
    raf.stepFrame(16);
    await raf.flushMicrotasks();
  }
  await bgPromise;

  assert.equal(maxActiveJobs, 1, 'Mobile live play must never exceed 1 concurrent deferred GLB');
  // After first job, player focus at (8, 5) must prioritize `near-market-stall` (8.2, 5.6) BEFORE `far-market-bench` (44, 17) and `far-east-npc` (78, -20)
  const nearStallIdx = attachedOrder.indexOf('near-market-stall');
  const farBenchIdx = attachedOrder.indexOf('far-market-bench');
  const farNpcIdx = attachedOrder.indexOf('far-east-npc');
  assert.ok(nearStallIdx >= 0 && farBenchIdx >= 0 && farNpcIdx >= 0);
  assert.ok(nearStallIdx < farBenchIdx, `Expected near-market-stall before far-market-bench, got ${attachedOrder}`);
  assert.ok(nearStallIdx < farNpcIdx, `Expected near-market-stall before far-east-npc, got ${attachedOrder}`);

  // Verify onStreamAttach hook & getStreamStats
  assert.equal(attachEvents.length, 4);
  const stats = scheduler.getStreamStats();
  assert.equal(stats.streamAttachVersion, 4);
  assert.equal(stats.isStreaming, false);
  assert.equal(stats.activeLoads, 0);
  assert.equal(stats.queuedLoads, 0);

  unsub();
  scheduler.dispose();
});

test('ecosystemBuilder createVisualStreamScheduler keeps Desktop PC 100% unchanged (concurrency 6, no mobile pacing)', async (t) => {
  let pacingCalled = false;
  let waitTexCalled = false;
  const mockAssetManager = {
    setMobileLivePacing() {
      pacingCalled = true;
    },
    waitForTextureUploads() {
      waitTexCalled = true;
      return Promise.resolve();
    },
  };

  const scheduler = createVisualStreamScheduler({
    touchStream: false,
    opening: { x: -52.6, z: -13.8, overrides: {} },
    nearX: -52.6,
    nearZ: -13.8,
    assetManager: mockAssetManager,
  });

  let active = 0;
  let maxActive = 0;
  const resolvers = [];
  for (let i = 0; i < 6; i++) {
    scheduler.trackActor(
      () =>
        new Promise((resolve) => {
          active++;
          maxActive = Math.max(maxActive, active);
          resolvers.push(() => {
            active--;
            resolve({ isObject3D: true, name: `d-${i}` });
          });
        }),
      false,
      { position: { x: 20 + i, z: 5 } },
      `npc:d-${i}`
    );
  }

  const streamP = scheduler.streamDistantVisuals(false);
  await new Promise((r) => setTimeout(r, 25));

  assert.equal(pacingCalled, false);
  assert.equal(waitTexCalled, false);
  assert.equal(maxActive, 6);

  while (resolvers.length) resolvers.shift()();
  await streamP;
  scheduler.dispose();
});

test('ecosystemBuilder ensureZoneLoaded bypasses mobile hysteresis and resolves matched bundles cleanly', async (t) => {
  const raf = installMockRaf(t);
  t.mock.method(globalThis, 'setTimeout', (fn) => {
    fn();
    return 1;
  });
  t.mock.method(globalThis, 'clearTimeout', () => {});

  const attached = [];
  const scheduler = createVisualStreamScheduler({
    touchStream: true,
    opening: { x: -52.6, z: -13.8, overrides: {} },
    nearX: -52.6,
    nearZ: -13.8,
    mobilePrefetchHysteresisM: 3.0,
    onAttachResult(res) {
      if (res?.name) attached.push(res.name);
    },
  });

  scheduler.trackVisual(
    () => Promise.resolve({ isObject3D: true, name: 'cho-bundle-a' }),
    false,
    60 ** 2,
    true,
    { key: 'cho-bundle-a', pts: new Float32Array([12.0, 4.0]) }
  );

  // First prefetch far away sets lastPrefetchX/Z at (-50, -10)
  assert.deepEqual(scheduler.prefetchNearPosition(-50.0, -10.0, 10.0), []);
  // Tiny move < 3m with same radius is skipped by hysteresis
  assert.deepEqual(scheduler.prefetchNearPosition(-49.0, -10.0, 10.0), []);

  // ensureZoneLoaded at (12, 4) bypasses hysteresis and resolves cho-bundle-a
  const loadedP = scheduler.ensureZoneLoaded(12.0, 4.0, 20.0);
  for (let i = 0; i < 12; i++) {
    raf.stepFrame(16);
    await raf.flushMicrotasks();
  }
  await loadedP;
  assert.deepEqual(attached, ['cho-bundle-a']);
  scheduler.dispose();
});

test('assetLoader createAnimatedClone patches Photoreal_Eyes and ChaiStingDauDo idempotently across repeated clones', async () => {
  const THREE = await import('../wwwroot/lib/three/three.module.min.js');
  const loader = Object.create(VillageAssetManager.prototype);

  const eyeMat = new THREE.MeshStandardMaterial({ name: 'Photoreal_Eyes' });
  const bottleMat = new THREE.MeshStandardMaterial({ name: 'ChaiStingDauDo' });
  let eyeNeedsUpdateSets = 0;
  let bottleNeedsUpdateSets = 0;
  const origDesc = Object.getOwnPropertyDescriptor(THREE.Material.prototype, 'needsUpdate');
  Object.defineProperty(eyeMat, 'needsUpdate', {
    configurable: true,
    set(v) {
      if (v) eyeNeedsUpdateSets++;
      origDesc.set.call(this, v);
    },
  });
  Object.defineProperty(bottleMat, 'needsUpdate', {
    configurable: true,
    set(v) {
      if (v) bottleNeedsUpdateSets++;
      origDesc.set.call(this, v);
    },
  });

  const makeSkinned = (mat) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 1, 0, 1, 0, 0], 3));
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], 4));
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], 4));
    const bone = new THREE.Bone();
    bone.name = 'Hips';
    const mesh = new THREE.SkinnedMesh(geo, mat);
    mesh.add(bone);
    mesh.bind(new THREE.Skeleton([bone]));
    return mesh;
  };

  const scene = new THREE.Group();
  scene.add(makeSkinned(eyeMat));
  scene.add(makeSkinned(bottleMat));
  const gltf = { scene, animations: [], userData: {} };
  loader.loadGLTF = async () => gltf;

  await loader.createAnimatedClone('test_dog.glb', { targetHeight: 0.64 });
  await loader.createAnimatedClone('test_dog.glb', { targetHeight: 0.64 });

  assert.equal(eyeNeedsUpdateSets, 1, 'Photoreal_Eyes should only set needsUpdate once');
  assert.equal(bottleNeedsUpdateSets, 1, 'ChaiStingDauDo should only set needsUpdate once');
});

test('ecosystemBuilder onStreamAttach fires with holder and entityId for null-returning trackActor jobs and skips failed loads', async (t) => {
  const raf = installMockRaf(t);
  t.mock.method(globalThis, 'setTimeout', (fn) => {
    fn();
    return 1;
  });
  t.mock.method(globalThis, 'clearTimeout', () => {});
  t.mock.method(console, 'warn', () => {});

  const scheduler = createVisualStreamScheduler({
    touchStream: true,
    opening: { x: -52.6, z: -13.8, overrides: {} },
    nearX: -52.6,
    nearZ: -13.8,
    mobileInterJobFrames: 1,
  });

  const events = [];
  scheduler.onStreamAttach((ev) => events.push(ev));

  const marketHolder = { isObject3D: true, name: 'BaHangCho1', position: { x: 9.6, z: 2.6 } };
  const brokenHolder = { isObject3D: true, name: 'BrokenNpc', position: { x: 25.4, z: 10.6 } };

  // Mimics npcCharacterSystem.js: attaches wrapper onto holder internally and returns null
  scheduler.trackActor(() => Promise.resolve(null), false, marketHolder, 'eco:ba-hang-cho-1');
  // Failed actor load must NOT fire onStreamAttach
  scheduler.trackActor(() => Promise.reject(new Error('network fail')), false, brokenHolder, 'eco:broken-npc');

  const streamP = scheduler.streamDistantVisuals(false);
  for (let i = 0; i < 20; i++) {
    raf.stepFrame(16);
    await raf.flushMicrotasks();
  }
  await streamP;

  assert.equal(events.length, 1);
  assert.equal(events[0].object, marketHolder);
  assert.equal(events[0].bundleKey, null);
  assert.equal(events[0].entityId, 'eco:ba-hang-cho-1');
  assert.equal(events[0].version, 1);
  assert.equal(scheduler.getStreamStats().streamAttachVersion, 1);
  scheduler.dispose();
});
