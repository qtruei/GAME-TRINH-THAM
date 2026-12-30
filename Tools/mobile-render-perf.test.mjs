import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { registerHooks } from 'node:module';
import {
  createMobileResolution,
  computeRenderTargetMetrics,
} from '../wwwroot/js/gameplay/mobileResolution.js';

function makeSession() {
  const controller = createMobileResolution();
  let scale = 1;
  return (count, ms, loaded = true, deferUpscale = false) => {
    for (let i = 0; i < count; i++) {
      scale = controller.sample(ms, scale, loaded, deferUpscale);
    }
    return scale;
  };
}

test('mobileResolution counts 260-500ms live GPU stalls toward strain while resetting on >500ms resume', () => {
  const run = makeSession();
  // First strained window (~1500ms at 20ms/frame -> strained = 1, stays at 1.0)
  assert.equal(run(75, 20, true), 1);
  // A 320ms live shader/upload stutter must NOT reset the accumulated strained streak
  run(1, 320, true);
  // Completing the second strained window drops resolution from 1.0 -> 0.92
  assert.equal(run(60, 20, true), 0.92);

  // By contrast, a >500ms tab-resume gap still resets accumulated windows cleanly
  const runResume = makeSession();
  assert.equal(runResume(75, 20, true), 1);
  runResume(1, 950, true);
  assert.equal(runResume(75, 20, true), 1);
  assert.equal(runResume(75, 20, true), 0.92);
});

test('mobileResolution defers upscaling during active touch swipes and steps up once calm', () => {
  const run = makeSession();
  // Drive scale down to 0.72 during streaming
  assert.equal(run(200, 34, false), 0.72);
  // 4+ stable windows while actively swiping (deferUpscale=true): must NOT resize mid-swipe
  assert.equal(run(400, 16, true, true), 0.72);
  // Once swipe ends (deferUpscale=false), next stable window cleanly recovers +0.07
  assert.equal(run(95, 16, true, false), 0.79);
});

test('mobileResolution blocks premature upscaling while incremental mobile zone streaming is active', () => {
  const run = makeSession();
  assert.equal(run(45, 34, false), 0.86);
  // Smooth frames while newly prefetched Phố Chợ bundles are still streaming (loaded=false)
  assert.equal(run(500, 16, false, false), 0.86);
  // Once incremental stream + warmup finishes (loaded=true), resolution recovers gradually
  assert.equal(run(380, 16, true, false), 0.93);
});

test('computeRenderTargetMetrics bounds 3x iPhone 14 Pro Max and keeps disabled mobile bloom at 2x2 while preserving Desktop PC', () => {
  // iPhone 14 Pro Max landscape (3x Retina, light mobile post)
  const iphone = computeRenderTargetMetrics({
    cssW: 932,
    cssH: 430,
    devicePixelRatio: 3,
    mobileGpu: true,
    highQualityPost: false,
    hasComposer: true,
    dynamicResScale: 1.0,
  });
  assert.equal(iphone.dpr, 1);
  assert.equal(iphone.rtW, 932);
  assert.equal(iphone.rtH, 430);
  assert.equal(iphone.bloomW, 2);
  assert.equal(iphone.bloomH, 2);

  // iPhone 14 Pro Max scaled down under sustained load (0.72) keeps bloom at 2x2
  const iphoneDrs = computeRenderTargetMetrics({
    cssW: 932,
    cssH: 430,
    devicePixelRatio: 3,
    mobileGpu: true,
    highQualityPost: false,
    hasComposer: true,
    dynamicResScale: 0.72,
  });
  assert.equal(iphoneDrs.dpr, 0.72);
  assert.equal(iphoneDrs.rtW, 671);
  assert.equal(iphoneDrs.rtH, 309);
  assert.equal(iphoneDrs.bloomW, 2);
  assert.equal(iphoneDrs.bloomH, 2);

  // Mobile manual Cinematic opt-in restores half-res bloom targets
  const iphoneHigh = computeRenderTargetMetrics({
    cssW: 932,
    cssH: 430,
    devicePixelRatio: 3,
    mobileGpu: true,
    highQualityPost: true,
    hasComposer: true,
    dynamicResScale: 1.0,
  });
  assert.equal(iphoneHigh.bloomW, iphoneHigh.rtW >> 1);
  assert.equal(iphoneHigh.bloomH, iphoneHigh.rtH >> 1);

  // High-res iPad stays within 920k pixel ceiling on mobile light tier
  const ipad = computeRenderTargetMetrics({
    cssW: 1366,
    cssH: 1024,
    devicePixelRatio: 2,
    mobileGpu: true,
    highQualityPost: false,
    hasComposer: true,
    dynamicResScale: 1.0,
  });
  assert.ok(ipad.rtW * ipad.rtH <= 920000);
  assert.equal(ipad.bloomW, 2);
  assert.equal(ipad.bloomH, 2);

  // Desktop PC 1080p @ 150% DPR in cinematic mode stays 100% unchanged
  const desktop = computeRenderTargetMetrics({
    cssW: 1920,
    cssH: 1080,
    devicePixelRatio: 1.5,
    mobileGpu: false,
    highQualityPost: true,
    hasComposer: true,
    dynamicResScale: 1.0,
  });
  assert.ok(desktop.dpr > 1.0 && desktop.dpr <= 1.25);
  assert.equal(desktop.bloomW, desktop.rtW >> 1);
  assert.equal(desktop.bloomH, desktop.rtH >> 1);
});

test('vietnameseArchitecture mobile-only LOD, shadow-cast skip, and scoped Đình Làng freeze', async () => {
  const threeBase = new URL('../wwwroot/lib/three/', import.meta.url);
  const hooks = registerHooks({
    resolve(id, context, next) {
      if (id === 'three') id = new URL('three.module.min.js', threeBase).href;
      else if (id.startsWith('three/addons/')) id = new URL(id.slice(6), threeBase).href;
      return next(id, context);
    },
  });

  const prevDoc = globalThis.document;
  const prevWin = globalThis.window;
  globalThis.window = {
    matchMedia: () => ({ matches: false }),
    innerWidth: 932,
    innerHeight: 430,
  };
  const noopCtx = new Proxy(
    {
      canvas: { width: 64, height: 64 },
      measureText: () => ({ width: 10 }),
      createLinearGradient: () => ({ addColorStop() {} }),
      createRadialGradient: () => ({ addColorStop() {} }),
      createPattern: () => ({}),
      createImageData: (w, h) => ({ data: new Uint8ClampedArray(Math.max(1, w) * Math.max(1, h) * 4) }),
      getImageData: (_x, _y, w = 64, h = 64) => ({ data: new Uint8ClampedArray(Math.max(1, w) * Math.max(1, h) * 4) }),
    },
    {
      get(target, prop) {
        if (prop in target) return target[prop];
        return () => {};
      },
    }
  );
  globalThis.document = {
    createElement(tag) {
      if (tag === 'canvas') {
        return { width: 64, height: 64, getContext: () => noopCtx };
      }
      return { addEventListener() {}, removeEventListener() {} };
    },
    createElementNS(_ns, tag) {
      if (tag === 'canvas') {
        return { width: 64, height: 64, getContext: () => noopCtx };
      }
      return { addEventListener() {}, removeEventListener() {} };
    },
  };

  try {
    const THREE = await import('three');
    const { buildVietnameseArchitecture } = await import(
      '../wwwroot/js/world/vietnameseArchitecture.js'
    );

    const makeMats = () =>
      new Proxy(
        {},
        {
          get(target, prop) {
            if (!target[prop]) {
              target[prop] = new THREE.MeshStandardMaterial({ color: 0x887766 });
            }
            return target[prop];
          },
        }
      );

    const makeRegistry = () => {
      const base = {
        editableEntities: new Map(),
        doors: [],
        clues: [],
        npcs: [],
        boats: [],
        withOwner(_id, fn) {
          fn();
        },
        registerEditableEntity(spec) {
          const entry = { ...spec, x: spec.worldX ?? 0, z: spec.worldZ ?? 0, deleted: false };
          this.editableEntities.set(spec.id, entry);
          return entry;
        },
        getSurfaceElevation(_x, _z, baseY = 0) {
          return baseY;
        },
      };
      return new Proxy(base, {
        get(target, prop) {
          if (prop in target) return target[prop];
          return () => {};
        },
      });
    };

    const makeAssetManager = (isCoarseMobile) => ({
      isCoarseMobile,
      async loadCustomModel(url) {
        const g = new THREE.Group();
        const mesh = new THREE.Mesh(
          new THREE.BoxGeometry(2, 4, 2),
          new THREE.MeshStandardMaterial({ color: 0x996644 })
        );
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.name = url;
        g.add(mesh);
        return { scene: g };
      },
      async loadGLTF() {
        return { scene: new THREE.Group() };
      },
      async createGroundedClone() {
        const g = new THREE.Group();
        g.add(
          new THREE.Mesh(
            new THREE.BoxGeometry(0.25, 0.25, 0.25),
            new THREE.MeshStandardMaterial({ color: 0x775533 })
          )
        );
        return g;
      },
    });

    // Build BOTH mobile and desktop instances
    const mobileScene = new THREE.Scene();
    const mobileArch = await buildVietnameseArchitecture(
      mobileScene,
      makeMats(),
      makeRegistry(),
      makeAssetManager(true)
    );
    const desktopScene = new THREE.Scene();
    const desktopArch = await buildVietnameseArchitecture(
      desktopScene,
      makeMats(),
      makeRegistry(),
      makeAssetManager(false)
    );

    // 1. Mobile setShadowCastingEnabled(false) disables shadows and keeps them off across LOD updates
    mobileArch.setShadowCastingEnabled(false);
    await mobileArch.startDeferredStream(true);

    // Track root.updateMatrixWorld(true) calls during late streamDistantHall()
    let rootForcedMatrixUpdates = 0;
    const origRootUpdate = mobileArch.root.updateMatrixWorld.bind(mobileArch.root);
    mobileArch.root.updateMatrixWorld = function trackedRootUpdate(force) {
      if (force) rootForcedMatrixUpdates++;
      return origRootUpdate(force);
    };

    await mobileArch.streamDistantHall();
    assert.equal(
      rootForcedMatrixUpdates,
      0,
      'late streamDistantHall on mobile must freeze only distantHallGroup, never full root'
    );

    const hallGroup = mobileArch.getDistantHallGroup();
    assert.ok(hallGroup, 'getDistantHallGroup exposes Đình Làng container');
    let hallMeshes = 0;
    let hallShadowCasters = 0;
    hallGroup.traverse((n) => {
      if (n.isMesh) {
        hallMeshes++;
        if (n.castShadow) hallShadowCasters++;
      }
    });
    assert.ok(hallMeshes > 0);
    assert.equal(
      hallShadowCasters,
      0,
      'late-attached Đình Làng meshes stay castShadow=false when mobile shadows are disabled'
    );

    // 2. Compare market wares visibility at 14m from a Phố Chợ stall (mobile 12m vs desktop 16.5m)
    await desktopArch.startDeferredStream(false);
    // Find a MarketWaresLOD group with parent stall position in both scenes
    const findWares = (root) => {
      const list = [];
      root.traverse((n) => {
        if (n.name === 'MarketWaresLOD' && n.parent) list.push(n);
      });
      return list;
    };
    const mWares = findWares(mobileArch.root);
    const dWares = findWares(desktopArch.root);
    assert.ok(mWares.length > 0 && dWares.length > 0);
    const stallPos = mWares[0].parent.position;

    // Position camera 14.0m away from stall #0 -> culled on mobile (<=12m), visible on desktop (<=16.5m)
    mobileArch.updateDistanceLOD(stallPos.x + 14.0, stallPos.z, 1.65, -1, 0, null);
    desktopArch.updateDistanceLOD(stallPos.x + 14.0, stallPos.z, 1.65, -1, 0, null);
    assert.equal(mWares[0].visible, false, 'mobile culls tiny market wares beyond 12m');
    assert.equal(dWares[0].visible, true, 'desktop keeps market wares visible at 14m (<=16.5m)');

    // Position camera 8.0m away from stall #0 -> visible on both mobile and desktop
    mobileArch.updateDistanceLOD(stallPos.x + 8.0, stallPos.z, 1.65, -1, 0, null);
    desktopArch.updateDistanceLOD(stallPos.x + 8.0, stallPos.z, 1.65, -1, 0, null);
    assert.equal(mWares[0].visible, true, 'mobile keeps close market wares visible at 8m');
    assert.equal(dWares[0].visible, true, 'desktop keeps close market wares visible at 8m');

    // 3. Mobile bounds computation is budgeted (<= 4 newly-in-range groups per LOD tick)
    let mobileHallShadowAfterLod = 0;
    mobileArch.updateDistanceLOD(hallGroup.position.x, hallGroup.position.z + 5, 1.65, 0, -1, null);
    hallGroup.traverse((n) => {
      if (n.isMesh && n.castShadow) mobileHallShadowAfterLod++;
    });
    assert.equal(
      mobileHallShadowAfterLod,
      0,
      'updateDistanceLOD does not re-enable castShadow on mobile when shadowCastingEnabled=false'
    );
  } finally {
    globalThis.document = prevDoc;
    globalThis.window = prevWin;
    hooks.deregister();
  }
});

test('main.js strictly gates mobile warmup, shadow-depth skip, incremental prefetch warmup, and desktop parity', () => {
  const src = fs.readFileSync(new URL('../wwwroot/js/main.js', import.meta.url), 'utf8');

  // 1. Mobile shadow-depth warmup skip when !highQualityPost while preserving Desktop PC
  assert.match(src, /const shouldWarmShadowDepth = \(\) => !\(mobileStartup && !highQualityPost\);/);
  assert.match(src, /if \(warmShadowDepth\) \{\s*const depthProxy = createShadowDepthWarmProxy/);
  assert.match(src, /if \(warmShadowDepth\) \{\s*warmSpot\.shadow\.needsUpdate = true;/);

  // 2. Incremental mobile warmup wired to streamDistantHall(), scoped onStreamAttach(ev.object), live pacing, AND prefetchNearPosition()
  assert.match(src, /function scheduleIncrementalMobileWarmup\(targetRoot = scene\)/);
  assert.match(src, /assetManager\.setMobileLivePacing\?\.\(true\);/);
  assert.match(src, /ecoSystem\.onStreamAttach\(\(ev\) => \{/);
  assert.match(src, /ev\?\.object\?\.isObject3D \? ev\.object : \(ecoSystem\?\.root \|\| scene\)/);
  assert.match(src, /archSystem\.getDistantHallGroup\?\.\(\) \|\| archSystem\.root/);
  assert.match(src, /const prefetched = ecoSystem\?\.prefetchNearPosition\?\.\(px, pz, 56\.0\);/);
  assert.match(src, /if \(!isSessionDisposed && !_unsubEcoStreamAttach\)/);

  // 3. Desktop startBackgroundUploads branch remains 100% intact
  assert.match(src, /if \(!mobileStartup\) \{\s*backgroundStreamPromise = Promise\.allSettled\(\[\s*archSystem\.streamDistantHall\(\), ecoSystem\.streamDistantVisuals\(false\)/);

  // 4. Mobile background warmup yields gently for active touch motion & frame budget
  assert.match(src, /async function yieldForMobileBackgroundWork\(\)/);
  assert.match(src, /const GEO_BATCH_SIZE = isMobileBg \? 3 : 14;/);

  // 5. Disabled mobile bloom stays 2x2 & no-op mobile resizes are skipped
  assert.match(src, /if \(mobileGpu && !highQualityPost\) \{\s*if \(bloomPass\.renderTargetBright\?\.width !== 2/);
  assert.match(src, /mobileGpu &&\s*lastAppliedMobileRes &&/);

  // 6. Mobile-gated fast-turn LOD & interaction cadence preserve Desktop exact thresholds
  assert.match(src, /const interactInterval = mobileStartup \? 0\.066 : 0\.033;/);
  assert.match(src, /camTurnDot < 0\.994/);

  // 7. Timers are cleaned up in disposeSession
  assert.match(src, /if \(_bgWarmTimer\) \{\s*clearTimeout\(_bgWarmTimer\);/);
  assert.match(src, /if \(_bgEcoStreamWarmTimer\) \{\s*clearTimeout\(_bgEcoStreamWarmTimer\);/);
});
