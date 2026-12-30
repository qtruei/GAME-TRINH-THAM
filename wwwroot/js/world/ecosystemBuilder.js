import * as THREE from 'three';
import { lureDogs, advanceBait } from '../gameplay/dogBait.js';
import {
  RIVER_SAMPLES,
  VILLAGE_PONDS,
  WATER_LEVEL_RIVER,
  WATER_LEVEL_POND,
  isInsideVillagePeninsula,
  isInsideCompactBasin,
  getRiverDistanceInfo,
  getTerrainElevation,
} from '../config/villageConfig.js';
import { KHUNG_MAP_SKELETON } from '../config/khungMapSkeletonData.js';
import {
  PERF_LOD_CONFIG,
  COMPACT_VALLEY_CONFIG,
  VILLAGE_ENTRANCE_CONFIG,
  ROADSIDE_GRASS_CLUSTERS,
} from '../config/villageArtConfig.js';
import { enableWindSway } from './proceduralMaterials.js';

const DEG2RAD = Math.PI / 180;

import { getVietnameseCanvasRiceAssets } from './systems/riceFieldCanvas.js';
import { createVillageNpcSystem } from './systems/npcCharacterSystem.js';
import { createEcosystemPrefabSpawner } from './systems/ecoPrefabSpawner.js';

function clampToPlayableValley(x, z, margin = 2.4) {
  const pb = COMPACT_VALLEY_CONFIG.playableBounds;
  return {
    x: Math.max(pb.minX + margin, Math.min(pb.maxX - margin, x)),
    z: Math.max(pb.minZ + margin, Math.min(pb.maxZ - margin, z)),
  };
}

function ensureDryCoordinates(rawX, rawZ, minBankMargin = 3.2, minPondNorm = 1.15) {
  const cl = clampToPlayableValley(rawX, rawZ, 2.4);
  let x = cl.x;
  let z = cl.z;

  const rInfo = getRiverDistanceInfo(x, z);
  const reqRiverDist = rInfo.halfWidth + minBankMargin;
  if (rInfo.dist < reqRiverDist) {
    let dx = x - rInfo.sample.x;
    let dz = z - rInfo.sample.z;
    const len = Math.hypot(dx, dz);
    if (len < 0.01) {
      dx = -rInfo.sample.x;
      dz = -rInfo.sample.z;
    }
    const nLen = Math.hypot(dx, dz) || 1;
    x = rInfo.sample.x + (dx / nLen) * reqRiverDist;
    z = rInfo.sample.z + (dz / nLen) * reqRiverDist;
  }

  for (const p of VILLAGE_PONDS) {
    if (p.cx < -500) continue;
    const nx = (x - p.cx) / p.rx;
    const nz = (z - p.cz) / p.rz;
    const norm = Math.hypot(nx, nz);
    if (norm < minPondNorm) {
      const ang = Math.atan2(nz, nx);
      x = p.cx + Math.cos(ang) * p.rx * minPondNorm;
      z = p.cz + Math.sin(ang) * p.rz * minPondNorm;
    }
  }

  const cl2 = clampToPlayableValley(x, z, 2.4);
  x = cl2.x;
  z = cl2.z;

  // March gently toward dry peninsula center (-5, 5) if still on a low wet riverbank
  if (getTerrainElevation(x, z) < WATER_LEVEL_RIVER + 0.24) {
    const ux = -5.0 - x;
    const uz = 5.0 - z;
    const uLen = Math.hypot(ux, uz) || 1;
    for (let d = 1.0; d <= 24.0; d += 1.0) {
      const tx = x + (ux / uLen) * d;
      const tz = z + (uz / uLen) * d;
      if (getTerrainElevation(tx, tz) >= WATER_LEVEL_RIVER + 0.28) {
        x = tx;
        z = tz;
        break;
      }
    }
  }

  return { x, z };
}

function isStrictDrySpot(x, z, minBankMargin = 3.0, minPondNorm = 1.14) {
  const pb = COMPACT_VALLEY_CONFIG.playableBounds;
  if (x < pb.minX + 2.2 || x > pb.maxX - 2.2 || z < pb.minZ + 2.2 || z > pb.maxZ - 2.2) return false;
  const rInfo = getRiverDistanceInfo(x, z);
  if (rInfo.dist < rInfo.halfWidth + minBankMargin) return false;
  for (const p of VILLAGE_PONDS) {
    if (p.cx < -500) continue;
    if (Math.hypot((x - p.cx) / p.rx, (z - p.cz) / p.rz) < minPondNorm) return false;
  }
  return getTerrainElevation(x, z) >= WATER_LEVEL_POND + 0.06;
}

function makeDryPlacement(rawX, rawZ, scale = 1.0, ry = 0, yOffset = -0.02, minBank = 3.0) {
  const { x, z } = ensureDryCoordinates(rawX, rawZ, minBank);
  return { x, y: getTerrainElevation(x, z) + yOffset, z, scale, ry };
}

function makeBankEdgePlacement(rawX, rawZ, scale = 1.0, ry = 0, yOffset = -0.03) {
  const cl = clampToPlayableValley(rawX, rawZ, 2.2);
  let x = cl.x;
  let z = cl.z;
  if (getTerrainElevation(x, z) < WATER_LEVEL_RIVER - 0.08) {
    const ux = -5.0 - x;
    const uz = 5.0 - z;
    const uLen = Math.hypot(ux, uz) || 1;
    for (let d = 1.0; d <= 20.0; d += 1.0) {
      const tx = x + (ux / uLen) * d;
      const tz = z + (uz / uLen) * d;
      if (getTerrainElevation(tx, tz) >= WATER_LEVEL_RIVER + 0.04) {
        x = tx;
        z = tz;
        break;
      }
    }
  }
  return { x, y: getTerrainElevation(x, z) + yOffset, z, scale, ry };
}

function getShorePoint(sampleIdx, sideSign, bankMargin = 3.8) {
  const idx = Math.max(1, Math.min(RIVER_SAMPLES.length - 2, sampleIdx));
  const cur = RIVER_SAMPLES[idx];
  const prev = RIVER_SAMPLES[idx - 1];
  const next = RIVER_SAMPLES[idx + 1];
  const tx = next.x - prev.x;
  const tz = next.z - prev.z;
  const tLen = Math.hypot(tx, tz) || 1;
  let nx = -tz / tLen;
  let nz = tx / tLen;
  if (nx * (0 - cur.x) + nz * (0 - cur.z) < 0) {
    nx = -nx;
    nz = -nz;
  }
  const dist = cur.halfWidth + bankMargin;
  return {
    x: cur.x + nx * sideSign * dist,
    z: cur.z + nz * sideSign * dist,
  };
}

export function createVisualStreamScheduler({
  touchStream = false,
  opening = null,
  nearX = 15,
  nearZ = 58,
  assetManager = null,
  onProgress = null,
  onAttachResult = null,
  maxConcurrentDesktop = 6,
  streamFrameBudgetMs = 6.0,
  mobileInterJobFrames = 2,
  mobilePrefetchHysteresisM = 3.0,
  mobileFrameDropThresholdMs = 28.0,
} = {}) {
  const tasks = [];
  let paceVisuals = false;
  const distantActors = [];
  const zoneDeferredVisuals = [];
  const loadQueue = [];
  const streamAttachListeners = new Set();

  let initialVisualStream = null;
  let allVisualStream = null;
  let completed = 0;
  let activeLoads = 0;
  let disposed = false;
  let sliceWindowStart = 0;
  let streamFocusX = nearX;
  let streamFocusZ = nearZ;
  let ensureZoneLoadedInFlight = 0;
  let streamAttachVersion = 0;

  let lastPrefetchX;
  let lastPrefetchZ;
  let lastPrefetchRadius;

  // Separate deferred factory starts and scene attachments across frames. Independent
  // timers can resume several cached GLBs together and stall a touch camera turn.
  const visualSteps = [];
  let visualStepRafId = 0;
  let lastVisualRafTime = 0;
  let visualStepSkipCount = 0;
  let pumpCooldownRafId = 0;
  let pumpTimerId = 0;

  function setFocusPosition(px, pz) {
    if (Number.isFinite(px) && Number.isFinite(pz)) {
      streamFocusX = px;
      streamFocusZ = pz;
    }
  }

  function enableMobilePacing() {
    if (!touchStream) return;
    if (!paceVisuals) {
      paceVisuals = true;
    }
    assetManager?.setMobileLivePacing?.(true);
  }

  function computeEntryFocusDistSq(entry, fx, fz) {
    const pts = entry.pts;
    if (pts && pts.length >= 2) {
      let minDSq = Infinity;
      for (let p = 0; p < pts.length; p += 2) {
        const dx = pts[p] - fx;
        const dz = pts[p + 1] - fz;
        const dSq = dx * dx + dz * dz;
        if (dSq < minDSq) minDSq = dSq;
      }
      return minDSq;
    }
    if (Number.isFinite(entry.x) && Number.isFinite(entry.z)) {
      const dx = entry.x - fx;
      const dz = entry.z - fz;
      return dx * dx + dz * dz;
    }
    return entry.sortDistSq;
  }

  function dequeueNextJob() {
    if (!paceVisuals || loadQueue.length <= 1) {
      return loadQueue.shift();
    }
    let bestIdx = 0;
    let bestPriority = loadQueue[0].priority;
    let bestDistSq = computeEntryFocusDistSq(loadQueue[0], streamFocusX, streamFocusZ);
    for (let i = 1; i < loadQueue.length; i++) {
      const cand = loadQueue[i];
      if (cand.priority && !bestPriority) {
        bestIdx = i;
        bestPriority = true;
        bestDistSq = computeEntryFocusDistSq(cand, streamFocusX, streamFocusZ);
      } else if (cand.priority === bestPriority) {
        const dSq = computeEntryFocusDistSq(cand, streamFocusX, streamFocusZ);
        if (dSq < bestDistSq) {
          bestIdx = i;
          bestDistSq = dSq;
        }
      }
    }
    return loadQueue.splice(bestIdx, 1)[0];
  }

  function releaseVisualStep(now) {
    visualStepRafId = 0;
    if (disposed) return;
    const ts = typeof now === 'number' ? now : typeof performance !== 'undefined' ? performance.now() : 0;
    if (
      paceVisuals &&
      ensureZoneLoadedInFlight === 0 &&
      lastVisualRafTime > 0 &&
      ts - lastVisualRafTime > mobileFrameDropThresholdMs &&
      ts - lastVisualRafTime < 250 &&
      visualStepSkipCount < 2
    ) {
      visualStepSkipCount++;
      lastVisualRafTime = ts;
      visualStepRafId = requestAnimationFrame(releaseVisualStep);
      return;
    }
    visualStepSkipCount = 0;
    const resume = visualSteps.shift();
    if (visualSteps.length > 0 && !disposed) {
      lastVisualRafTime = ts;
      visualStepRafId = requestAnimationFrame(releaseVisualStep);
    } else {
      lastVisualRafTime = 0;
    }
    if (resume) resume();
  }

  function yieldToFrameBudget() {
    if (disposed) return Promise.resolve();
    if (paceVisuals && typeof requestAnimationFrame === 'function') {
      return new Promise((resolve) => {
        if (visualSteps.push(resolve) === 1 && !visualStepRafId) {
          visualStepRafId = requestAnimationFrame(releaseVisualStep);
        }
      });
    }
    const now = typeof performance !== 'undefined' ? performance.now() : 0;
    if (now - sliceWindowStart <= streamFrameBudgetMs) {
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      setTimeout(() => {
        sliceWindowStart = typeof performance !== 'undefined' ? performance.now() : 0;
        resolve();
      }, 8);
    });
  }

  function scheduleNextPump() {
    if (disposed || loadQueue.length === 0) return;
    if (paceVisuals && typeof requestAnimationFrame === 'function') {
      if (pumpCooldownRafId) return;
      let remainingFrames = ensureZoneLoadedInFlight > 0 ? 1 : Math.max(1, mobileInterJobFrames);
      const tick = (now) => {
        pumpCooldownRafId = 0;
        if (disposed) return;
        if (typeof now === 'number') lastVisualRafTime = now;
        remainingFrames--;
        if (remainingFrames > 0) {
          pumpCooldownRafId = requestAnimationFrame(tick);
        } else {
          pumpStreamQueue();
        }
      };
      pumpCooldownRafId = requestAnimationFrame(tick);
      return;
    }
    if (pumpTimerId) return;
    pumpTimerId = setTimeout(() => {
      pumpTimerId = 0;
      pumpStreamQueue();
    }, 4);
  }

  function pumpStreamQueue() {
    if (disposed) return;
    // Strictly 1 active deferred GLB at a time during live mobile gameplay to prevent
    // concurrent decode/attach bursts & peak RAM spikes while Desktop PC keeps 6.
    const limit = paceVisuals ? 1 : maxConcurrentDesktop;
    while (activeLoads < limit && loadQueue.length > 0) {
      const job = dequeueNextJob();
      if (!job) break;
      activeLoads++;
      yieldToFrameBudget()
        .then(() => (disposed ? null : job.factory()))
        .then(async (res) => {
          if (disposed) {
            job.resolve(null);
            return;
          }
          // Wait for mobile time-sliced texture uploads (1/frame) before attaching so
          // newly visible Phố Chợ meshes never trigger synchronous multi-texture stalls in render().
          if (paceVisuals && assetManager && typeof assetManager.waitForTextureUploads === 'function') {
            await assetManager.waitForTextureUploads();
          }
          await yieldToFrameBudget();
          if (disposed) {
            job.resolve(null);
            return;
          }
          if (onAttachResult) {
            onAttachResult(res, { paceVisuals, job });
          }
          const attachedObj = res?.isObject3D
            ? res
            : job.holder?.isObject3D
              ? job.holder
              : job.holder || null;
          if (paceVisuals && attachedObj && res !== undefined) {
            streamAttachVersion++;
            if (streamAttachListeners.size > 0) {
              const payload = {
                object: attachedObj,
                bundleKey: res?.userData?.instancedBundle?.bundleKey || null,
                entityId: job.entityId || null,
                version: streamAttachVersion,
              };
              for (const fn of streamAttachListeners) {
                try {
                  fn(payload);
                } catch (err) {
                  console.warn('[EcosystemBuilder] onStreamAttach listener error:', err);
                }
              }
            }
          }
          job.resolve(res);
        })
        .catch((err) => {
          console.warn('[EcosystemBuilder] Non-fatal asset load warning:', err);
          job.resolve(null);
        })
        .finally(() => {
          completed++;
          activeLoads--;
          if (onProgress && !initialVisualStream) onProgress(completed, tasks.length);
          scheduleNextPump();
        });
    }
  }

  const track = (promiseOrFactory, priority = false, sortDistSq = 1e9, spatialMeta = null, deferPump = false) => {
    const factory = typeof promiseOrFactory === 'function' ? promiseOrFactory : () => promiseOrFactory;
    const wrapped = new Promise((resolve) => {
      const entry = {
        factory,
        resolve,
        priority: Boolean(priority),
        sortDistSq,
        x: spatialMeta?.x,
        z: spatialMeta?.z,
        pts: spatialMeta?.pts || null,
        holder: spatialMeta?.holder || null,
        entityId: spatialMeta?.entityId || null,
      };
      if (priority) loadQueue.unshift(entry);
      else loadQueue.push(entry);
    });
    tasks.push(wrapped);
    if (!deferPump) pumpStreamQueue();
    return wrapped;
  };

  // Only postpone visual factories. Physics, interactive props, overrides,
  // cutscene actors and the complete opening neighbourhood stay on the critical path.
  function trackVisual(factory, priority, distanceSq, optional = false, zoneMeta = null, worldPos = null) {
    if (opening && optional && (zoneMeta?.aerialOnly || distanceSq > 48 ** 2)) {
      if (zoneMeta) {
        zoneDeferredVisuals.push({
          key: zoneMeta.key || '',
          factory,
          distanceSq,
          pts: zoneMeta.pts || null,
          aerialOnly: Boolean(zoneMeta.aerialOnly),
          started: false,
          promise: null,
        });
      } else {
        distantActors.push({
          factory,
          priority,
          distanceSq,
          x: worldPos?.x,
          z: worldPos?.z,
          holder: worldPos?.holder || null,
          entityId: worldPos?.entityId || null,
        });
      }
    } else {
      track(factory, priority, distanceSq, worldPos);
    }
  }

  function trackActor(factory, priority, holder, entityId) {
    const dist = (holder.position.x - nearX) ** 2 + (holder.position.z - nearZ) ** 2;
    trackVisual(factory, priority, dist, !opening?.overrides?.[entityId], null, {
      x: holder.position.x,
      z: holder.position.z,
      holder,
      entityId,
    });
  }

  function startDeferredZoneJob(job, sortDistSq = 0, deferPump = false) {
    if (job.started) return job.promise;
    enableMobilePacing();
    job.started = true;
    job.promise = track(job.factory, false, sortDistSq, { pts: job.pts }, deferPump);
    return job.promise;
  }

  function prefetchNearPosition(px, pz, radius = 56.0, pendingOnly = false) {
    setFocusPosition(px, pz);
    if (zoneDeferredVisuals.length === 0) return [];
    const rSq = radius * radius;
    const candidates = [];
    for (let i = 0; i < zoneDeferredVisuals.length; i++) {
      const job = zoneDeferredVisuals[i];
      if (job.aerialOnly || (pendingOnly && job.started)) continue;
      const pts = job.pts;
      if (!pts || pts.length < 2) continue;
      let minDSq = Infinity;
      for (let p = 0; p < pts.length; p += 2) {
        const dx = pts[p] - px;
        const dz = pts[p + 1] - pz;
        const dSq = dx * dx + dz * dz;
        if (dSq < minDSq) {
          minDSq = dSq;
        }
      }
      if (minDSq <= rSq) {
        candidates.push({ job, minDSq });
      }
    }
    if (candidates.length > 1) {
      candidates.sort((a, b) => a.minDSq - b.minDSq);
    }
    const matched = [];
    for (let i = 0; i < candidates.length; i++) {
      matched.push(startDeferredZoneJob(candidates[i].job, candidates[i].minDSq, true));
    }
    if (matched.length > 0) pumpStreamQueue();
    return matched;
  }

  // All zones are registered before gameplay and started jobs never reset.
  // Explicit ensureZoneLoaded calls still need the promises of in-flight jobs.
  const hysteresisSq = mobilePrefetchHysteresisM * mobilePrefetchHysteresisM;
  function prefetchMobilePosition(px, pz, radius = 56.0) {
    setFocusPosition(px, pz);
    if (lastPrefetchX !== undefined && radius === lastPrefetchRadius) {
      const dx = px - lastPrefetchX;
      const dz = pz - lastPrefetchZ;
      if (dx * dx + dz * dz < hysteresisSq) return [];
    }
    lastPrefetchX = px;
    lastPrefetchZ = pz;
    lastPrefetchRadius = radius;
    return prefetchNearPosition(px, pz, radius, true);
  }

  function ensureZoneLoaded(px, pz, radius = 58.0) {
    const matched = prefetchNearPosition(px, pz, radius, false);
    if (matched.length === 0) return Promise.resolve();
    ensureZoneLoadedInFlight++;
    return Promise.allSettled(matched).finally(() => {
      ensureZoneLoadedInFlight = Math.max(0, ensureZoneLoadedInFlight - 1);
    });
  }

  function streamDistantVisuals(includeAllZones = false) {
    if (!initialVisualStream) {
      enableMobilePacing();
      const offset = tasks.length;
      distantActors.sort((a, b) => a.distanceSq - b.distanceSq);
      for (const job of distantActors) {
        track(
          job.factory,
          false,
          job.distanceSq,
          { x: job.x, z: job.z, holder: job.holder, entityId: job.entityId },
          true
        );
      }
      distantActors.length = 0;
      const initialZonePromises = prefetchNearPosition(nearX, nearZ, 58.0);
      pumpStreamQueue();
      initialVisualStream = Promise.allSettled([
        ...tasks.slice(offset),
        ...initialZonePromises,
      ]);
    }
    if (!includeAllZones) return initialVisualStream;
    if (allVisualStream) return allVisualStream;
    const pending = [initialVisualStream];
    for (let i = 0; i < zoneDeferredVisuals.length; i++) {
      const job = zoneDeferredVisuals[i];
      pending.push(startDeferredZoneJob(job, job.distanceSq));
    }
    return (allVisualStream = Promise.allSettled(pending));
  }

  function getStreamStats() {
    let loadedDeferred = 0;
    for (let i = 0; i < zoneDeferredVisuals.length; i++) {
      if (zoneDeferredVisuals[i].started) loadedDeferred++;
    }
    return {
      totalDeferredBundles: zoneDeferredVisuals.length,
      startedDeferredBundles: loadedDeferred,
      pendingDeferredBundles: zoneDeferredVisuals.length - loadedDeferred,
      activeLoads,
      queuedLoads: loadQueue.length,
      completedLoads: completed,
      totalTasks: tasks.length,
      isStreaming: activeLoads > 0 || loadQueue.length > 0,
      streamAttachVersion,
    };
  }

  function onStreamAttach(listener) {
    if (typeof listener !== 'function') return () => {};
    streamAttachListeners.add(listener);
    return () => {
      streamAttachListeners.delete(listener);
    };
  }

  function sortInitialQueue() {
    loadQueue.sort((a, b) => {
      if (a.priority !== b.priority) return a.priority ? -1 : 1;
      return a.sortDistSq - b.sortDistSq;
    });
  }

  function dispose() {
    disposed = true;
    if (visualStepRafId && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(visualStepRafId);
      visualStepRafId = 0;
    }
    if (pumpCooldownRafId && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(pumpCooldownRafId);
      pumpCooldownRafId = 0;
    }
    if (pumpTimerId) {
      clearTimeout(pumpTimerId);
      pumpTimerId = 0;
    }
    while (visualSteps.length > 0) {
      const fn = visualSteps.shift();
      fn();
    }
    while (loadQueue.length > 0) {
      const entry = loadQueue.shift();
      entry.resolve(null);
    }
    streamAttachListeners.clear();
  }

  return {
    tasks,
    track,
    trackVisual,
    trackActor,
    streamDistantVisuals,
    prefetchNearPosition: touchStream ? prefetchMobilePosition : prefetchNearPosition,
    prefetchMobilePosition,
    ensureZoneLoaded,
    getStreamStats,
    onStreamAttach,
    setFocusPosition,
    sortInitialQueue,
    dispose,
  };
}

/**
 * Applies all 52 `.glb` landscape & ecological assets from `/asset/` onto the exact 1:1
 * `Lang_Vu_Dai_Reality` structural skeleton (`khung map/Lang_Vu_Dai_Reality.blend1` & `khung map/image.png`).
 */
export function buildVillageEcosystem(scene, assetManager, registry, onProgress = null, audio = null, opening = null) {
  const root = new THREE.Group();
  root.name = 'He_Sinh_Thai_GLB_Khung_Moi_Reality';
  root.matrixAutoUpdate = false;
  root.updateMatrix();
  scene.add(root);

  const _protoUpdateMatrixWorld = THREE.Object3D.prototype.updateMatrixWorld;
  function installVisibilityGatedMatrixWorld(obj) {
    if (!obj || obj.userData?._visMatrixGated) return;
    obj.userData._visMatrixGated = true;
    obj.updateMatrixWorld = function updateMatrixWorldVisGated(force) {
      if (!this.visible && !force) return;
      _protoUpdateMatrixWorld.call(this, force);
    };
  }

  let instancedStaticDirty = false;
  const instancedStaticRoot = new THREE.Group();
  instancedStaticRoot.name = 'Instanced_Static_Sectors';
  instancedStaticRoot.matrixAutoUpdate = false;
  instancedStaticRoot.updateMatrix();
  instancedStaticRoot.updateMatrixWorld = function updateMatrixWorldInstancedStatic(force) {
    if (!force && !instancedStaticDirty) return;
    instancedStaticDirty = false;
    _protoUpdateMatrixWorld.call(this, true);
  };
  root.add(instancedStaticRoot);

  /** @type {Array<any>} */
  const mixers = [];
  let cachedSceneCamera = null;
  let latestElapsed = 0;
  const _dogBarkPos = { x: 0, y: 0, z: 0 };

  function registerEcoMixer(mixer, holder, maxDist = 42.0, midDist = 16.0) {
    if (holder) {
      holder.userData.isDynamicEco = true;
      installVisibilityGatedMatrixWorld(holder);
    }
    mixers.push({
      isEcoMixerRec: true,
      mixer,
      holder,
      maxDistSq: maxDist * maxDist,
      midDistSq: midDist * midDist,
      accumDt: 0,
    });
  }

  // Gentle natural breeze sway (prevents distracting foliage edge shimmer when walking or panning camera)
  const windHook = (mat) => enableWindSway(mat, 0.028, 0.20);
  const groundcoverWindHook = (mat, geometry) => enableWindSway(mat, 0.028, 0.20, geometry);
  const shrubWindHook = (mat, geometry) => enableWindSway(mat, 0.028, 0.20, geometry, .48);

  const touchStream = Boolean(globalThis.matchMedia?.('(hover: none) and (pointer: coarse)')?.matches);
  const nearX = opening?.x ?? 15;
  const nearZ = opening?.z ?? 58;

  const soloEcoLodList = [];
  const _lodBox = new THREE.Box3();
  const _lodSize = new THREE.Vector3();
  const _lodCenter = new THREE.Vector3();
  let lastCamX = 20.6;
  let lastCamY = 1.65;
  let lastCamZ = 65.0;
  const _ecoCullSphere = new THREE.Sphere();

  function applyBundleDistanceLod(
    meta,
    camX,
    camZ,
    camY,
    camDirX,
    camDirZ,
    frustum,
    forceRevealAll,
    isElevated,
    useHorizon25m,
    hasFrustumDir
  ) {
    const b = meta.bundle;
    if (!b) return;

    if (forceRevealAll) {
      if (b.root) b.root.visible = true;
      for (let i = 0; i < b.instancedParts.length; i++) {
        b.instancedParts[i].instMesh.visible = true;
      }
      return;
    }

    // Hide 100m perimeter karst mountains during dense near-only ground fog (`!isElevated`), keep visible in Aerial [V] / Sa Bàn [B]!
    if (meta.isMountainRidge) {
      if (b.root) b.root.visible = isElevated;
      for (let i = 0; i < b.instancedParts.length; i++) {
        b.instancedParts[i].instMesh.visible = isElevated;
      }
      return;
    }

    if (isElevated) {
      // Aerial [V] / Sa Bàn [B] (`14 < camY <= 500`): tiered 3D Euclidean sector culling (50m / 90m / 130m / Infinity)!
      const aMax = meta.aerialMaxDist ?? (meta.isMicroLod ? 50.0 : Infinity);
      for (let s = 0; s < b.sectors.length; s++) {
        const sec = b.sectors[s];
        let vis = true;
        if (aMax < Infinity) {
          const dx = camX - sec.cx;
          const dy = camY - (sec.cy ?? 0.5);
          const dz = camZ - sec.cz;
          const lim = aMax + sec.radius;
          vis = dx * dx + dy * dy + dz * dz <= lim * lim;
        }
        for (let m = 0; m < sec.meshes.length; m++) {
          const im = sec.meshes[m].instMesh;
          if (im.visible !== vis) im.visible = vis;
          if (im.castShadow) im.castShadow = false;
        }
      }
    } else {
      // Ground 1:1 mode (`camY <= 14`): fast squared-distance sector culling + horizon-safe 25m sub-horizon cap + 2D behind-camera frustum cull
      const effMaxVis =
        useHorizon25m && meta.isSubHorizonBundle ? Math.min(b.maxVisibleDist, 25.0) : b.maxVisibleDist;
      const effShdDist = b.shadowMaxDist;
      const halfH = meta.halfH;
      for (let s = 0; s < b.sectors.length; s++) {
        const sec = b.sectors[s];
        const dx = camX - sec.cx;
        const dz = camZ - sec.cz;
        const dSq = dx * dx + dz * dz;
        const visLim = effMaxVis + sec.radius;
        let vis = effMaxVis === Infinity || dSq <= visLim * visLim;
        if (vis && frustum) {
          const nearSafe = 3.0 + sec.radius;
          if (dSq > nearSafe * nearSafe) {
            _ecoCullSphere.center.set(sec.cx, (sec.cy ?? 0.5) + halfH, sec.cz);
            // Camera turns do not change sector dimensions. Recompute only on resize.
            if (sec.cullHalfH !== halfH || sec.cullBaseRadius !== sec.radius) {
              sec.cullHalfH = halfH;
              sec.cullBaseRadius = sec.radius;
              sec.cullSphereRadius = Math.hypot(sec.radius, halfH) + 2.6;
            }
            _ecoCullSphere.radius = sec.cullSphereRadius;
            if (!frustum.intersectsSphere(_ecoCullSphere)) {
              vis = false;
            }
          }
        } else if (vis && hasFrustumDir) {
          const nearSafe = 15.5 + sec.radius;
          if (dSq > nearSafe * nearSafe && -(dx * camDirX + dz * camDirZ) < -(sec.radius + 3.5)) {
            vis = false;
          }
        }
        const shdLim = effShdDist + sec.radius;
        const shd = vis && sec.baseCastShadow && dSq <= shdLim * shdLim;
        for (let m = 0; m < sec.meshes.length; m++) {
          const im = sec.meshes[m].instMesh;
          if (im.visible !== vis) im.visible = vis;
          if (im.castShadow !== shd) im.castShadow = shd;
        }
      }
    }
  }

  function applySoloItemDistanceLod(
    item,
    camX,
    camZ,
    camY,
    camDirX,
    camDirZ,
    frustum,
    forceRevealAll,
    isElevated,
    useHorizon25m,
    hasFrustumDir
  ) {
    if (!item.obj || item.obj.userData?.editorDeleted || item.entry?.deleted) {
      if (item.obj && item.obj.visible) item.obj.visible = false;
      return;
    }
    const isDyn = item.isDynamicEco !== undefined ? item.isDynamicEco : Boolean(item.obj.userData?.isDynamicEco);
    const cx = isDyn ? item.obj.position.x : item.entry ? item.entry.x : item.cx;
    const cz = isDyn ? item.obj.position.z : item.entry ? item.entry.z : item.cz;
    if (forceRevealAll) {
      if (!item.obj.visible) item.obj.visible = true;
    } else if (isElevated) {
      const aSq = item.aerialMaxDistSq ?? (item.isMicroLod ? 2500.0 : 8100.0);
      if (aSq < Infinity) {
        const dx = camX - cx;
        const dy = camY - (item.cy || 0.5);
        const dz = camZ - cz;
        const vis = dx * dx + dy * dy + dz * dz <= aSq;
        if (item.obj.visible !== vis) item.obj.visible = vis;
      } else if (!item.obj.visible) {
        item.obj.visible = true;
      }
    } else {
      const dx = camX - cx;
      const dz = camZ - cz;
      const dSq = dx * dx + dz * dz;
      const rad = item.horizRadius || 1.0;
      let limSq = item.maxDistSq;
      if (useHorizon25m && item.isSubHorizon !== false) {
        const h25 = 25.0 + rad;
        const h25Sq = h25 * h25;
        if (h25Sq < limSq) limSq = h25Sq;
      }
      let vis = dSq <= limSq;
      if (vis && frustum) {
        const nearSafe = 3.0 + rad;
        if (dSq > nearSafe * nearSafe) {
          _ecoCullSphere.center.set(cx, item.cy ?? 1.5, cz);
          _ecoCullSphere.radius = rad + 2.4;
          if (!frustum.intersectsSphere(_ecoCullSphere)) {
            vis = false;
          }
        }
      } else if (vis && hasFrustumDir) {
        const nearSafe = 15.5 + rad;
        if (dSq > nearSafe * nearSafe && -(dx * camDirX + dz * camDirZ) < -(rad + 3.5)) {
          vis = false;
        }
      }
      if (item.obj.visible !== vis) item.obj.visible = vis;
    }
  }

  function handleStreamedVisualAttach(res, { paceVisuals: isMobileLive } = {}) {
    if (!res || !res.isObject3D) return;
    if (res.userData?.instancedBundle) {
      instancedStaticRoot.add(res);
      res.traverse((n) => {
        n.updateMatrix();
        n.matrixAutoUpdate = false;
      });
      instancedStaticDirty = true;
      if (isMobileLive && lastCamY <= 500.0) {
        const bKey = res.userData.instancedBundle.bundleKey;
        const meta = bKey ? instancedBundles.get(bKey) : null;
        if (meta) {
          const isElevated = lastCamY > 14.0;
          const useHorizon25m = !isElevated && lastCamY <= 9.5 && PERF_LOD_CONFIG.horizonSafe25mCull !== false;
          applyBundleDistanceLod(meta, lastCamX, lastCamZ, lastCamY, 0, 0, null, false, isElevated, useHorizon25m, false);
        }
      }
      return;
    }

    if (res.parent !== root) {
      root.add(res);
    }
    installVisibilityGatedMatrixWorld(res);
    const isDynamic = Boolean(res.userData?.isDynamicEco);
    if (!isDynamic) {
      res.traverse((n) => {
        n.updateMatrix();
        n.matrixAutoUpdate = false;
      });
      res.updateMatrixWorld(true);
    } else if (!res.userData?.hasExplicitLod) {
      res.updateMatrixWorld(true);
    }
    if (!res.userData?.hasExplicitLod) {
      _lodBox.setFromObject(res);
      if (!_lodBox.isEmpty()) {
        _lodBox.getSize(_lodSize);
        _lodBox.getCenter(_lodCenter);
        const maxDim = Math.max(_lodSize.x, _lodSize.y, _lodSize.z);
        if (maxDim < 18.0) {
          const maxD =
            _lodSize.y < 1.55
              ? PERF_LOD_CONFIG.smallPropMaxDist || 23.0
              : _lodSize.y < 3.5
                ? PERF_LOD_CONFIG.mediumArchMaxDist || 30.0
                : 44.0;
          const aerialMaxDistSq =
            maxDim < 1.6
              ? 2500.0
              : maxDim < 3.4
                ? 8100.0
                : maxDim < 4.2
                  ? 16900.0
                  : Infinity;
          const horizRadius = Math.min(
            9.0,
            Math.max(0.5, 0.5 * Math.hypot(_lodSize.x, _lodSize.z))
          );
          const item = {
            obj: res,
            cx: _lodCenter.x,
            cy: _lodCenter.y,
            cz: _lodCenter.z,
            maxDistSq: maxD * maxD,
            aerialMaxDistSq,
            isMicroLod: maxDim < 1.6,
            isSubHorizon: _lodSize.y <= 3.6,
            isDynamicEco: isDynamic,
            horizRadius,
          };
          soloEcoLodList.push(item);
          if (isMobileLive && lastCamY <= 500.0) {
            const isElevated = lastCamY > 14.0;
            const useHorizon25m = !isElevated && lastCamY <= 9.5 && PERF_LOD_CONFIG.horizonSafe25mCull !== false;
            applySoloItemDistanceLod(item, lastCamX, lastCamZ, lastCamY, 0, 0, null, false, isElevated, useHorizon25m, false);
          }
        }
      }
    }
  }

  const streamScheduler = createVisualStreamScheduler({
    touchStream,
    opening,
    nearX,
    nearZ,
    assetManager,
    onProgress,
    onAttachResult: handleStreamedVisualAttach,
  });
  const {
    tasks,
    track,
    trackVisual,
    trackActor,
    streamDistantVisuals,
    prefetchNearPosition: activePrefetchNearPosition,
    ensureZoneLoaded,
    getStreamStats,
    onStreamAttach,
  } = streamScheduler;

  const GROUNDCOVER_BUNDLE_SET = new Set([
    'meadow-grass',
    'clover',
    'fern',
    'wildflower',
    'field-nettle-clumps',
    'lush-meadow-grass',
    'lush-wildflower',
    'wall-tongue-ferns',
    'ancient-moss-tufts',
    'duckweed',
    'water-lily',
  ]);
  const AERIAL_ALWAYS_VISIBLE_BUNDLES = new Set([
    'banyan',
    'broadleaf',
    'cay-da-anh-don',
    'cay-mit-don',
    'cay-buoi-don',
    'cay-nhan-don',
    'cay-xoan-don',
    'cay-bang-don',
    'cypress',
    'fruit-tree',
    'bamboo-mature',
    'bamboo-single-tall',
    'bamboo-single-slim',
    'paddy-rice',
    'mountain-ridge',
  ]);
  const AERIAL_130M_BUNDLES = new Set([
    'bamboo-young',
    'banana',
    'banana-single',
    'cay-san-vuon-don',
    'village-hedgerows',
    'courtyard-heliconia',
    'fence',
    'river-erratic-boulders',
    'river-rock-outcrops',
    'bank-earth-cuttings',
    'bank-scree-slopes',
    'river-swamp-roots',
  ]);
  const AERIAL_90M_WEB_BUNDLES = new Set([
    'web-da-tang-reu',
    'web-goc-da-co',
    'web-bui-ram-scan',
    'web-khom-mon',
    'web-bui-la-dong',
    'web-ghe-dai-cho',
    'web-ban-quan-cho',
    'web-thang-go',
    'web-thung-u-mam',
    'web-kien-go-ben',
  ]);
  const PRIORITY_BUNDLE_SET = new Set([
    'banyan',
    'paddy-rice',
    'bamboo-mature',
    'bamboo-single-slim',
    'bamboo-single-tall',
    'bamboo-young',
    'banana-single',
    'banana',
    'broadleaf',
    'cay-da-anh-don',
    'cay-mit-don',
    'cay-buoi-don',
    'cay-nhan-don',
    'cay-xoan-don',
    'cay-bang-don',
    'cay-san-vuon-don',
    'cypress',
    'fruit-tree',
    'meadow-grass',
    'clover',
    'fern',
    'wildflower',
    'lush-meadow-grass',
    'lush-wildflower',
    'village-hedgerows',
    'courtyard-heliconia',
  ]);
  const DECONFLICT_BUNDLE_SET = new Set([
    ...PRIORITY_BUNDLE_SET,
    'reeds',
    'field-nettle-clumps',
    'wall-tongue-ferns',
    'ancient-moss-tufts',
    'web-duong-xi-scan',
    'web-bui-ram-scan',
    'web-canh-cui-scan',
  ]);

  /** @type {Map<string, any>} */
  const instancedBundles = new Map();
  /** @type {Array<any>} */
  const instancedBundleEntries = [];

  function ensureInstancedProxy(bundleKey, index) {
    const entityId = `inst:${bundleKey}:${index}`;
    if (registry.editableEntities.has(entityId)) {
      return registry.editableEntities.get(entityId);
    }
    const meta = instancedBundles.get(bundleKey);
    if (!meta || !meta.bundle || !meta.bundle.transforms[index]) return null;
    const t = meta.bundle.transforms[index];

    const proxy = new THREE.Object3D();
    proxy.name = `Proxy_${entityId}`;
    proxy.position.set(t.x, t.y, t.z);
    proxy.rotation.y = t.ry || 0;
    proxy.scale.setScalar(t.scale ?? 1.0);
    proxy.matrixAutoUpdate = false;
    proxy.updateMatrix();
    if (meta.bundle.unitSize) {
      proxy.userData.proxyBoxSize = meta.bundle.unitSize.clone();
    }
    root.add(proxy);

    return registry.registerEditableEntity({
      id: entityId,
      label: `${meta.label} #${index + 1}`,
      category: meta.category || 'CayCoi',
      object3D: proxy,
      worldX: t.x,
      worldY: t.y,
      worldZ: t.z,
      rotY: t.ry || 0,
      scale: t.scale ?? 1.0,
      autoGround: meta.autoGround,
      yOffset: meta.yOffset,
      prefabType: meta.prefabType || null,
      onTransform(entry) {
        meta.bundle.updateInstance(
          index,
          entry.x,
          entry.y,
          entry.z,
          entry.rotY,
          entry.scale,
          entry.deleted
        );
      },
    });
  }

  const BUNDLE_COLLIDER_SPECS = {
    banyan: { circle: 0.78 },
    'bamboo-mature': { circle: 0.56 },
    'bamboo-single-tall': { circle: 0.18 },
    'bamboo-single-slim': { circle: 0.16 },
    'bamboo-young': { circle: 0.32 },
    'banana-single': { circle: 0.20 },
    banana: { circle: 0.45 },
    'cay-mit-don': { circle: 0.34 },
    'cay-bang-don': { circle: 0.34 },
    'cay-nhan-don': { circle: 0.30 },
    'cay-xoan-don': { circle: 0.28 },
    broadleaf: { circle: 0.30 },
    'cay-da-anh-don': { circle: 0.30 },
    cypress: { circle: 0.34 },
    'cay-buoi-don': { circle: 0.24 },
    'fruit-tree': { circle: 0.24 },
    'cay-san-vuon-don': { circle: 0.18 },
    'log-pile': { box: [1.75, 0.95] },
    fence: { box: [2.35, 0.32] },
    'produce-display': { box: [2.0, 1.1] },
    'market-produce-extra': { box: [1.9, 1.05] },
    'web-ban-quan-cho': { box: [1.35, 0.75] },
    'web-ghe-dai-cho': { box: [1.45, 0.48] },
    'web-thung-u-mam': { circle: 0.38 },
    'web-kien-go-ben': { box: [0.72, 0.52] },
    'web-ang-sanh': { circle: 0.32 },
    'river-erratic-boulders': { circle: 0.65 },
    'river-rock-outcrops': { circle: 0.58 },
    'river-mooring-stumps': { circle: 0.34 },
  };

  function trackInstanced(
    bundleKey,
    label,
    fileName,
    transforms,
    opts = {},
    {
      category = 'CayCoi',
      autoGround = true,
      yOffset = -0.02,
      eagerRegister = false,
      prefabType = null,
      afterLoad = null,
    } = {}
  ) {
    const colSpec = BUNDLE_COLLIDER_SPECS[bundleKey];
    if (colSpec && Array.isArray(transforms)) {
      for (let i = 0; i < transforms.length; i++) {
        const t = transforms[i];
        if (!t || !Number.isFinite(t.x) || !Number.isFinite(t.z)) continue;
        const sc = t.scale ?? 1.0;
        registry.withOwner(`inst:${bundleKey}:${i}`, () => {
          if (colSpec.circle) {
            registry.addCircleCollider(t.x, t.z, colSpec.circle * sc);
          } else if (colSpec.box) {
            registry.addOrientedBoxCollider(
              t.x,
              t.z,
              colSpec.box[0] * sc,
              colSpec.box[1] * sc,
              t.ry || 0
            );
          }
        });
      }
    }
    const isGroundcover =
      GROUNDCOVER_BUNDLE_SET.has(bundleKey) ||
      bundleKey === 'veg-bed' ||
      bundleKey === 'corn-row' ||
      bundleKey === 'shrine-stepping-stones' ||
      bundleKey.startsWith('subpond-');
    const th = opts?.targetHeight || 0;
    const isSmallProp =
      bundleKey.startsWith('web-') ||
      bundleKey === 'reeds' ||
      bundleKey.includes('pond-stone') ||
      bundleKey.includes('taro') ||
      bundleKey === 'village-hedgerows' ||
      bundleKey === 'courtyard-heliconia' ||
      bundleKey === 'shrine-moss-rocks' ||
      bundleKey === 'river-mooring-stumps' ||
      category === 'DaoCu' ||
      category === 'SinhVat' ||
      (th > 0 && th <= 2.25);
    const isMediumFoliage =
      !isGroundcover &&
      !isSmallProp &&
      ((th > 2.25 && th <= 5.5) ||
        bundleKey === 'banana' ||
        bundleKey === 'banana-single' ||
        bundleKey === 'cay-san-vuon-don');
    const mergedOpts = {
      chunkSize: PERF_LOD_CONFIG.sectorChunkSize,
      shadowMaxDist: PERF_LOD_CONFIG.shadowCastMaxDist,
      maxVisibleDist:
        bundleKey === 'mountain-ridge'
          ? Infinity
          : bundleKey === 'paddy-rice'
            ? 44.0
            : isGroundcover
              ? PERF_LOD_CONFIG.groundcoverMaxDist
              : isSmallProp
                ? PERF_LOD_CONFIG.smallPropMaxDist || 23.0
                : isMediumFoliage
                  ? PERF_LOD_CONFIG.mediumArchMaxDist || 30.0
                  : 46.0,
      ...opts,
    };
    if (bundleKey === 'web-bui-ram-scan' || bundleKey === 'taro' || bundleKey === 'subpond-taro') {
      mergedOpts.windHook = shrubWindHook;
    } else if (bundleKey === 'paddy-rice' || (GROUNDCOVER_BUNDLE_SET.has(bundleKey) &&
        (opts.windHook || bundleKey === 'clover'))) {
      mergedOpts.windHook = groundcoverWindHook;
    }
    const isMicroLod = Boolean(isGroundcover || isSmallProp);
    let aerialMaxDist = 90.0;
    if (AERIAL_ALWAYS_VISIBLE_BUNDLES.has(bundleKey) || th >= 4.4) {
      aerialMaxDist = Infinity;
    } else if (AERIAL_130M_BUNDLES.has(bundleKey) || (th >= 2.6 && th < 4.4)) {
      aerialMaxDist = 130.0;
    } else if (
      GROUNDCOVER_BUNDLE_SET.has(bundleKey) ||
      bundleKey === 'shrine-stepping-stones' ||
      bundleKey.includes('pond-stone') ||
      bundleKey === 'web-duong-xi-scan' ||
      bundleKey === 'web-canh-cui-scan' ||
      (bundleKey.startsWith('web-') && !AERIAL_90M_WEB_BUNDLES.has(bundleKey) && th < 1.15)
    ) {
      aerialMaxDist = 50.0;
    }
    const isPriority = PRIORITY_BUNDLE_SET.has(bundleKey);
    const isDeconflictBundle = DECONFLICT_BUNDLE_SET.has(bundleKey);
    const isAerialOnly = bundleKey === 'mountain-ridge';
    let minSpawnDistSq = 1e9;
    let validPtCount = 0;
    if (Array.isArray(transforms)) {
      for (let i = 0; i < transforms.length; i++) {
        const t = transforms[i];
        if (!t || !Number.isFinite(t.x) || !Number.isFinite(t.z)) continue;
        validPtCount++;
        const dx = t.x - nearX;
        const dz = t.z - nearZ;
        const dSq = dx * dx + dz * dz;
        if (dSq < minSpawnDistSq) minSpawnDistSq = dSq;
      }
    }
    const canZoneDefer =
      !isPriority &&
      !isDeconflictBundle &&
      !afterLoad &&
      !opening?.editedBundles.has(bundleKey);
    let zoneMeta = null;
    if (opening && canZoneDefer && (isAerialOnly || minSpawnDistSq > 48 ** 2)) {
      const pts = new Float32Array(validPtCount * 2);
      let pi = 0;
      if (Array.isArray(transforms)) {
        for (let i = 0; i < transforms.length; i++) {
          const t = transforms[i];
          if (!t || !Number.isFinite(t.x) || !Number.isFinite(t.z)) continue;
          pts[pi++] = t.x;
          pts[pi++] = t.z;
        }
      }
      zoneMeta = { key: bundleKey, pts, aerialOnly: isAerialOnly };
    }
    const buildGroupPromise = () => {
      if (fileName === 'canvas:paddy-rice-25d') {
        const riceAssets = getVietnameseCanvasRiceAssets(mergedOpts.windHook || windHook);
        return Promise.resolve(
          assetManager.buildInstancedSectorBundle(
            fileName,
            riceAssets.subParts,
            riceAssets.boundingBox,
            transforms,
            mergedOpts
          )
        );
      }
      return assetManager.createInstancedGroup(fileName, transforms, mergedOpts);
    };
    trackVisual(
      () =>
        buildGroupPromise().then((grp) => {
          const bundle = grp.userData.instancedBundle;
          if (bundle) {
            bundle.bundleKey = bundleKey;
            bundle.label = label;
            for (const { instMesh } of bundle.instancedParts) {
              instMesh.userData.bundleKey = bundleKey;
            }
            const unitH = bundle.unitSize ? bundle.unitSize.y : mergedOpts?.targetHeight || 0;
            const isSubHorizonBundle =
              bundleKey !== 'paddy-rice' &&
              !AERIAL_ALWAYS_VISIBLE_BUNDLES.has(bundleKey) &&
              unitH > 0 &&
              unitH <= 3.6;
            const halfH = Math.max(0.6, (unitH || 2.0) * 0.5);
            const meta = {
              bundleKey,
              bundle,
              fileName,
              opts: mergedOpts,
              label,
              category,
              autoGround,
              yOffset,
              prefabType,
              isMicroLod,
              aerialMaxDist,
              eagerRegister,
              isMountainRidge: bundleKey === 'mountain-ridge',
              isSubHorizonBundle,
              halfH,
            };
            const hadPrev = instancedBundles.has(bundleKey);
            instancedBundles.set(bundleKey, meta);
            if (hadPrev) {
              const prevIdx = instancedBundleEntries.findIndex((m) => m.bundleKey === bundleKey);
              if (prevIdx >= 0) instancedBundleEntries[prevIdx] = meta;
              else instancedBundleEntries.push(meta);
            } else {
              instancedBundleEntries.push(meta);
            }
          }
          if (afterLoad) afterLoad(grp, bundle);
          return grp;
        }),
      isPriority,
      minSpawnDistSq,
      canZoneDefer,
      zoneMeta
    );
  }

  // =========================================================================
  // BỘ LỌC QUY HOẠCH CÂY ĐƠN (`tryClaimSingleTreeSpot`):
  // - 100% cây đơn (KHÔNG BAO GIỜ dùng kit dãy 4 cây `77.5m` hay rặng tre `18.2m`)
  // - Kiểm tra bán kính tán (`canopyRadius`) né hoàn toàn nhà cửa, sân gạch kín & tường bao
  // - Kiểm tra biên đường (`roadMargin`) để không một gốc hay tán cây nào đè lên đường đi!
  // =========================================================================
  const claimedSingleTrees = [];

  function isInsideWalledCompound(px, pz, pad = 0.0) {
    // 1. Dinh Cơ Bá Kiến (`cx=-36.5, cz=-22.5, rot=65°, 31m x 29m`)
    {
      const dx = px - -36.5;
      const dz = pz - -22.5;
      const c = Math.cos(65 * DEG2RAD);
      const s = Math.sin(65 * DEG2RAD);
      const lx = Math.abs(dx * c - dz * s);
      const lz = Math.abs(dx * s + dz * c);
      if (lx < 16.5 + pad && lz < 15.5 + pad) return true;
    }
    // 2. Sân Đình Vũ Đại (`cx=21.2, cz=-10.1, rot=-26.5°, 34m x 26m`)
    {
      const dx = px - 21.2;
      const dz = pz - -10.1;
      const c = Math.cos(-26.5 * DEG2RAD);
      const s = Math.sin(-26.5 * DEG2RAD);
      const lx = Math.abs(dx * c - dz * s);
      const lz = Math.abs(dx * s + dz * c);
      if (lx < 18.0 + pad && lz < 14.0 + pad) return true;
    }
    return false;
  }

  let _floorSlabCells = null;
  let _floorSlabIndexedLen = -1;
  function queryFloorSlabsAt(px, pz) {
    const slabs = registry.floorSlabs;
    if (_floorSlabIndexedLen !== slabs.length || !_floorSlabCells) {
      _floorSlabCells = new Map();
      _floorSlabIndexedLen = slabs.length;
      const pad = 2.6;
      for (let i = 0; i < slabs.length; i++) {
        const s = slabs[i];
        if (!s) continue;
        if (s._cosR === undefined) {
          const ry = s.rotY || 0;
          s._cosR = Math.cos(ry);
          s._sinR = Math.sin(ry);
        }
        const minCX = Math.floor((s.minX - pad) * 0.1);
        const maxCX = Math.floor((s.maxX + pad) * 0.1);
        const minCZ = Math.floor((s.minZ - pad) * 0.1);
        const maxCZ = Math.floor((s.maxZ + pad) * 0.1);
        for (let cx = minCX; cx <= maxCX; cx++) {
          for (let cz = minCZ; cz <= maxCZ; cz++) {
            const key = `${cx},${cz}`;
            let cell = _floorSlabCells.get(key);
            if (!cell) {
              cell = [];
              _floorSlabCells.set(key, cell);
            }
            cell.push(s);
          }
        }
      }
    }
    const key = `${Math.floor(px * 0.1)},${Math.floor(pz * 0.1)}`;
    return _floorSlabCells.get(key) || [];
  }

  function isRoadClearAt(px, pz, roadMargin) {
    if (roadMargin <= 2.2 && typeof registry.queryRoadSegmentsAt === 'function') {
      const segs = registry.queryRoadSegmentsAt(px, pz);
      if (!segs) return true;
      for (let i = 0; i < segs.length; i++) {
        const seg = segs[i];
        const limit = Math.max(1.1, seg.halfWidth - 0.55) + roadMargin;
        const limitSq = limit * limit;
        const vx = seg.bx - seg.ax;
        const vz = seg.bz - seg.az;
        const wx = px - seg.ax;
        const wz = pz - seg.az;
        const lenSq = vx * vx + vz * vz;
        const t = lenSq > 1e-4 ? Math.max(0, Math.min(1, (wx * vx + wz * vz) / lenSq)) : 0;
        const dx = px - (seg.ax + t * vx);
        const dz = pz - (seg.az + t * vz);
        if (dx * dx + dz * dz < limitSq) return false;
      }
      return true;
    }
    for (const rc of registry.roadCorridors) {
      // rc.halfWidth already includes +0.6..0.9m shoulder pad; subtract 0.55m so roadMargin measures from true road edge!
      const limit = Math.max(1.1, rc.halfWidth - 0.55) + roadMargin;
      const limitSq = limit * limit;
      const pts = rc.points;
      for (let i = 0; i < pts.length - 1; i++) {
        const ax = pts[i][0];
        const az = pts[i][1];
        const bx = pts[i + 1][0];
        const bz = pts[i + 1][1];
        const vx = bx - ax;
        const vz = bz - az;
        const wx = px - ax;
        const wz = pz - az;
        const lenSq = vx * vx + vz * vz;
        const t = lenSq > 1e-4 ? Math.max(0, Math.min(1, (wx * vx + wz * vz) / lenSq)) : 0;
        const dx = px - (ax + t * vx);
        const dz = pz - (az + t * vz);
        if (dx * dx + dz * dz < limitSq) return false;
      }
    }
    return true;
  }

  function isBuildingAndYardClearAt(px, pz, canopyRadius) {
    const candidates =
      typeof registry.queryFootprintsAt === 'function'
        ? registry.queryFootprintsAt(px, pz)
        : registry.footprints;
    if (!candidates) return true;
    for (let i = 0; i < candidates.length; i++) {
      const f = candidates[i];
      if (f.enabled === false) continue;
      // River & pond footprints are coarse axis-aligned boxes; exact spline/ellipse dry check is handled by isStrictDrySpot!
      if (f.tag === 'river' || f.tag === 'pond') continue;
      const isFlatYardOrSmallProp =
        f.tag === 'courtyard' ||
        f.tag === 'yard' ||
        f.tag === 'cistern' ||
        f.tag === 'screen' ||
        f.tag === 'trellis' ||
        f.tag === 'haystack' ||
        f.tag === 'gate' ||
        f.tag === 'market-stall' ||
        (f.ownerId && f.ownerId.includes('san-'));
      const pad = isFlatYardOrSmallProp ? Math.min(canopyRadius * 0.35, 0.75) : Math.min(canopyRadius * 0.72, 2.05);
      if (px < f.minX - pad || px > f.maxX + pad || pz < f.minZ - pad || pz > f.maxZ + pad) continue;
      if (Math.abs(f.rotY) > 0.0005) {
        const dx = px - f.cx;
        const dz = pz - f.cz;
        const cosR = f._cosR ?? Math.cos(f.rotY);
        const sinR = f._sinR ?? Math.sin(f.rotY);
        const lx = Math.abs(dx * cosR - dz * sinR);
        const lz = Math.abs(dx * sinR + dz * cosR);
        if (lx <= f.sx * 0.5 + pad && lz <= f.sz * 0.5 + pad) return false;
      } else {
        return false;
      }
    }
    return true;
  }

  function isClearForNaturalGroundcover(px, pz, roadPad = 0.24, plantRadius = 0.50) {
    if (!isRoadClearAt(px, pz, roadPad + plantRadius * 0.35)) return false;
    const slabPad = 0.78 + plantRadius;
    // 1. Strict exclusion against ALL walkable floor slabs (courtyards, forecourts, porches, docks, shrines, bridges)
    const slabs = slabPad <= 2.6 ? queryFloorSlabsAt(px, pz) : registry.floorSlabs;
    if (slabs) {
      for (let si = 0; si < slabs.length; si++) {
        const s = slabs[si];
        if (!s || s.enabled === false) continue;
        if (px < s.minX - slabPad || px > s.maxX + slabPad || pz < s.minZ - slabPad || pz > s.maxZ + slabPad) {
          continue;
        }
        if (Math.abs(s.rotY || 0) > 0.0005) {
          const dx = px - s.cx;
          const dz = pz - s.cz;
          const cosR = s._cosR ?? Math.cos(s.rotY);
          const sinR = s._sinR ?? Math.sin(s.rotY);
          const lx = Math.abs(dx * cosR - dz * sinR);
          const lz = Math.abs(dx * sinR + dz * cosR);
          if (lx <= s.sx * 0.5 + slabPad && lz <= s.sz * 0.5 + slabPad) return false;
        } else {
          return false;
        }
      }
    }
    // 2. Positive exclusion margin around all architectural footprints (courtyards, houses, stalls, walls, kilns)
    const footprints =
      0.85 + plantRadius <= 2.6 && typeof registry.queryFootprintsAt === 'function'
        ? registry.queryFootprintsAt(px, pz)
        : registry.footprints;
    if (footprints) {
      for (let fi = 0; fi < footprints.length; fi++) {
        const f = footprints[fi];
        if (f.enabled === false || f.tag === 'river' || f.tag === 'pond') continue;
        const isYardOrHouse =
          f.tag === 'courtyard' ||
          f.tag === 'house' ||
          f.tag === 'building' ||
          (f.ownerId && f.ownerId.includes('san-'));
        const pad = (isYardOrHouse ? 0.85 : 0.42) + plantRadius;
        if (px < f.minX - pad || px > f.maxX + pad || pz < f.minZ - pad || pz > f.maxZ + pad) continue;
        if (Math.abs(f.rotY) > 0.0005) {
          const dx = px - f.cx;
          const dz = pz - f.cz;
          const cosR = f._cosR ?? Math.cos(f.rotY);
          const sinR = f._sinR ?? Math.sin(f.rotY);
          const lx = Math.abs(dx * cosR - dz * sinR);
          const lz = Math.abs(dx * sinR + dz * cosR);
          if (lx <= f.sx * 0.5 + pad && lz <= f.sz * 0.5 + pad) return false;
        } else {
          return false;
        }
      }
    }
    return true;
  }

  // O(1) Spatial Occupancy Grid (`1.0m` cells) preventing any two plants/bushes/trees from growing on top of each other!
  const FOLIAGE_CELL_SIZE = 1.0;
  const foliageOccupancyCells = new Map();
  let foliageGridSeeded = false;

  function insertFoliageOccupant(px, pz, radius) {
    const cx = Math.floor(px / FOLIAGE_CELL_SIZE);
    const cz = Math.floor(pz / FOLIAGE_CELL_SIZE);
    const key = `${cx},${cz}`;
    let bucket = foliageOccupancyCells.get(key);
    if (!bucket) {
      bucket = [];
      foliageOccupancyCells.set(key, bucket);
    }
    bucket.push({ x: px, z: pz, r: radius });
  }

  function ensureFoliageGridSeededWithTrees() {
    if (foliageGridSeeded) return;
    foliageGridSeeded = true;
    for (let i = 0; i < claimedSingleTrees.length; i++) {
      const tr = claimedSingleTrees[i];
      insertFoliageOccupant(tr.x, tr.z, Math.min(1.05, Math.max(0.68, tr.r * 0.30)));
    }
    for (const ent of registry.editableEntities.values()) {
      if (!ent || ent.deleted) continue;
      if (ent.category === 'CayCoi' || (ent.prefabType && /cau|cay|tre|bau/.test(ent.prefabType))) {
        insertFoliageOccupant(ent.x, ent.z, 0.85);
      }
    }
  }

  function hasFoliagePeerConflict(px, pz, radius) {
    ensureFoliageGridSeededWithTrees();
    const cx = Math.floor(px / FOLIAGE_CELL_SIZE);
    const cz = Math.floor(pz / FOLIAGE_CELL_SIZE);
    const searchRange = Math.max(2, Math.ceil((radius + 1.2) / FOLIAGE_CELL_SIZE));
    for (let dz = -searchRange; dz <= searchRange; dz++) {
      for (let dx = -searchRange; dx <= searchRange; dx++) {
        const bucket = foliageOccupancyCells.get(`${cx + dx},${cz + dz}`);
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          const peer = bucket[i];
          const minSep = peer.r + radius;
          const ddx = px - peer.x;
          const ddz = pz - peer.z;
          if (ddx * ddx + ddz * ddz < minSep * minSep) return true;
        }
      }
    }
    return false;
  }

  function tryClaimNaturalFoliageSpot(px, pz, plantRadius = 0.48, roadPad = 0.24) {
    if (!isClearForNaturalGroundcover(px, pz, roadPad, plantRadius)) return false;
    if (hasFoliagePeerConflict(px, pz, plantRadius)) return false;
    insertFoliageOccupant(px, pz, plantRadius);
    return true;
  }

  function claimCuratedPlantPlacements(placements, plantRadius = 0.58, roadPad = 0.35, allowPondEdge = false) {
    const accepted = [];
    for (const p of placements) {
      if (!p) continue;
      let chosenX = null;
      let chosenZ = null;
      if (
        isClearForNaturalGroundcover(p.x, p.z, roadPad, plantRadius) &&
        !hasFoliagePeerConflict(p.x, p.z, plantRadius)
      ) {
        chosenX = p.x;
        chosenZ = p.z;
      } else {
        for (const rad of [1.1, 2.0, 3.1, 4.2]) {
          for (let a = 0; a < 10; a++) {
            const ang = (a / 10) * Math.PI * 2 + (p.x + p.z) * 0.23;
            const nx = p.x + Math.cos(ang) * rad;
            const nz = p.z + Math.sin(ang) * rad;
            if (!allowPondEdge && !isStrictDrySpot(nx, nz, 2.0, 1.08)) continue;
            if (
              isClearForNaturalGroundcover(nx, nz, roadPad, plantRadius) &&
              !hasFoliagePeerConflict(nx, nz, plantRadius)
            ) {
              chosenX = nx;
              chosenZ = nz;
              break;
            }
          }
          if (chosenX !== null) break;
        }
      }
      if (chosenX !== null) {
        insertFoliageOccupant(chosenX, chosenZ, plantRadius);
        const yOff = p.y - getTerrainElevation(p.x, p.z);
        accepted.push({
          ...p,
          x: chosenX,
          z: chosenZ,
          y: getTerrainElevation(chosenX, chosenZ) + (Number.isFinite(yOff) ? yOff : -0.02),
        });
      }
    }
    return accepted;
  }

  function isClearSingleTreeSpot(px, pz, canopyRadius = 2.6, roadMargin = 1.6, minBank = 2.4) {
    if (!isInsideCompactBasin(px, pz, -2.5)) return false;
    if (!isStrictDrySpot(px, pz, minBank, 1.12)) return false;
    // Keep Cổng Làng entrance plaza sightline open
    if (Math.hypot(px - 18.2, pz - 61.5) < 5.6) return false;
    // Keep Lò Gạch Đồng Lúa & its curved wooden bridge clear
    if (Math.hypot(px - 90.0, pz + 31.0) < 7.5 || (px > 72.0 && px < 94.0 && pz > -36.0 && pz < -24.0)) return false;
    if (isInsideWalledCompound(px, pz, canopyRadius * 0.55)) return false;
    if (!isRoadClearAt(px, pz, Math.min(roadMargin, 1.55))) return false;
    if (!isBuildingAndYardClearAt(px, pz, canopyRadius)) return false;
    // Trunk clearance (`0.55m`) against solid prop/wall colliders (skip river/pond colliders already checked by isStrictDrySpot!)
    for (let ci = 0; ci < registry.colliders.length; ci++) {
      const col = registry.colliders[ci];
      if (!col.enabled) continue;
      if (col.ownerId && col.ownerId.startsWith('pond:')) continue;
      if (col.isCircle || col.type === 'circle') {
        if ((col.radius || 0) > 2.8) continue; // skip coarse river-channel circle colliders
        const dx = px - col.cx;
        const dz = pz - col.cz;
        const rr = (col.radius || 0.5) + 0.65;
        if (dx * dx + dz * dz < rr * rr) return false;
      } else if (Number.isFinite(col.cx) && Number.isFinite(col.sx)) {
        const dx = px - col.cx;
        const dz = pz - col.cz;
        const cR = Math.cos(col.rotY || 0);
        const sR = Math.sin(col.rotY || 0);
        const lx = Math.abs(dx * cR - dz * sR);
        const lz = Math.abs(dx * sR + dz * cR);
        if (lx < col.sx * 0.5 + 0.65 && lz < col.sz * 0.5 + 0.65) return false;
      } else if (px > col.minX - 0.65 && px < col.maxX + 0.65 && pz > col.minZ - 0.65 && pz < col.maxZ + 0.65) {
        return false;
      }
    }

    for (let i = 0; i < claimedSingleTrees.length; i++) {
      const peer = claimedSingleTrees[i];
      const minSep = Math.max(2.0, (peer.r + canopyRadius) * 0.62);
      const dx = px - peer.x;
      const dz = pz - peer.z;
      if (dx * dx + dz * dz < minSep * minSep) return false;
    }
    return true;
  }

  function tryClaimSingleTreeSpot(
    rawX,
    rawZ,
    {
      scale = 1.0,
      ry = 0,
      yOffset = -0.04,
      canopyRadius = 2.8,
      roadMargin = 2.2,
      minBank = 2.8,
      maxNudge = 6.2,
      extraProps = null,
    } = {}
  ) {
    const baseClean = ensureDryCoordinates(rawX, rawZ, minBank, 1.18);
    let bestX = null;
    let bestZ = null;

    if (isClearSingleTreeSpot(baseClean.x, baseClean.z, canopyRadius, roadMargin, minBank)) {
      bestX = baseClean.x;
      bestZ = baseClean.z;
    } else if (maxNudge > 0.5) {
      const radii = [1.8, 3.4, 5.0, maxNudge];
      for (let rIdx = 0; rIdx < radii.length && bestX === null; rIdx++) {
        const rad = radii[rIdx];
        if (rad > maxNudge + 0.01) break;
        for (let aIdx = 0; aIdx < 12; aIdx++) {
          const ang = (aIdx / 12) * Math.PI * 2 + (rawX + rawZ) * 0.17;
          const nx = baseClean.x + Math.cos(ang) * rad;
          const nz = baseClean.z + Math.sin(ang) * rad;
          if (isClearSingleTreeSpot(nx, nz, canopyRadius, roadMargin, minBank)) {
            bestX = nx;
            bestZ = nz;
            break;
          }
        }
      }
    }

    if (bestX === null) return null;
    claimedSingleTrees.push({ x: bestX, z: bestZ, r: canopyRadius });
    return {
      x: bestX,
      y: getTerrainElevation(bestX, bestZ) + yOffset,
      z: bestZ,
      scale,
      ry,
      ...(extraProps || {}),
    };
  }

  // =========================================================================
  // 1. CÂY ĐA CỔ THỤ SÂN ĐÌNH (`[8.6, -13.4]`) & BẾN SÔNG TÂY NAM (`strangler-fig-v1-lod0.glb`)
  // =========================================================================
  const dinhPlanterElev = Math.max(
    getTerrainElevation(21.2, -10.1),
    getTerrainElevation(8.6, -13.4)
  );
  claimedSingleTrees.push({ x: 8.6, z: -13.4, r: 5.0 });
  claimedSingleTrees.push({ x: -22.5, z: 54.5, r: 4.8 });
  // Reserve log-pile & haystack spots upfront so zero single trees ever grow through stacked logs!
  claimedSingleTrees.push({ x: -45.5, z: -3.5, r: 3.4 });
  claimedSingleTrees.push({ x: -28.5, z: 28.0, r: 3.2 });
  claimedSingleTrees.push({ x: 61.4, z: 34.8, r: 3.2 });
  const banyanPlacements = [
    {
      x: 8.6,
      y: dinhPlanterElev + 0.52,
      z: -13.4,
      scale: 0.88,
      ry: 0.4,
    },
    makeDryPlacement(-22.5, 54.5, 0.86, 1.85, -0.06, 4.4),
  ];
  trackInstanced(
    'banyan',
    'Cây Đa Cổ Thụ',
    'strangler-fig-v1-lod0.glb',
    banyanPlacements,
    { targetHeight: 11.2, windHook },
    {
      category: 'CayCoi',
      autoGround: false,
      yOffset: 0.52,
      eagerRegister: true,
      prefabType: 'cay-da',
      afterLoad(grp) {
        grp.traverse((n) => {
          if (n.isMesh && n.material) {
            const ms = Array.isArray(n.material) ? n.material : [n.material];
            ms.forEach((m) => {
              m.side = THREE.DoubleSide;
              m.needsUpdate = true;
            });
          }
        });
      },
    }
  );

  // =========================================================================
  // 2. GIẾNG LÀNG CỔ CẠNH TÂY SÂN ĐÌNH (`village-well-v1-lod0.glb`)
  // =========================================================================
  // Register static village well collider synchronously so collision works before background GLB stream completes
  registry.withOwner('eco:gieng-lang', () => {
    registry.addCircleCollider(3.2, -9.8, 1.5);
  });
  track(() =>
    assetManager
      .createGroundedClone('village-well-v1-lod0.glb', {
        targetHeight: 1.15,
        hideNodePattern: /shingle|oak/i,
      })
      .then((well) => {
        const x = 3.2;
        const z = -9.8;
        const wy = getTerrainElevation(x, z) - 0.02;
        well.position.set(x, wy, z);
        registry.registerEditableEntity({
          id: 'eco:gieng-lang',
          label: 'Giếng Làng Cổ Cạnh Sân Đình',
          category: 'CanhQuan',
          object3D: well,
          worldX: x,
          worldY: wy,
          worldZ: z,
          rotY: 0,
          scale: 1.0,
          autoGround: true,
          yOffset: -0.02,
          prefabType: 'gieng-lang',
        });
        return well;
      })
  );

  // =========================================================================
  // 3. TRE ĐƠN BỜ SÔNG CHÂU GIANG & BỜ RÀO LÀNG (100% CÂY TRE ĐƠN — KHÔNG DÙNG KIT 4 KHÓM 18.2m!)
  // =========================================================================
  const rawBambooSites = [];
  for (const bc of KHUNG_MAP_SKELETON.bambooCanopies) {
    rawBambooSites.push({ x: bc.x, z: bc.z, sc: Math.max(0.88, Math.min(1.18, bc.height / 9.8)), ry: bc.rotDeg * DEG2RAD });
  }
  for (const bcl of KHUNG_MAP_SKELETON.bambooClusters) {
    if (!rawBambooSites.some((s) => Math.hypot(s.x - bcl.x, s.z - bcl.z) < 4.2)) {
      rawBambooSites.push({ x: bcl.x, z: bcl.z, sc: 1.0, ry: bcl.x * 0.4 });
    }
  }
  for (const [sIdx, side, margin] of [
    [24, 1, 4.5],
    [30, 1, 4.5],
    [36, 1, 4.6],
    [45, 1, 4.6],
    [82, 1, 4.6],
    [96, 1, 4.6],
    [118, 1, 4.8],
    [128, 1, 4.8],
    [56, -1, 4.8],
    [66, -1, 4.8],
    [76, -1, 4.8],
  ]) {
    const sp = getShorePoint(sIdx, side, margin);
    if (isInsideCompactBasin(sp.x, sp.z, -2.0)) {
      rawBambooSites.push({ x: sp.x, z: sp.z, sc: 1.04, ry: sIdx * 0.7 });
    }
  }
  for (const [bx, bz, sc, ry] of [
    [-47.5, 19.5, 1.02, 0.4],
    [-42.5, 11.8, 0.96, 1.6],
    [-26.5, 44.5, 1.02, 2.3],
    [-20.5, -47.5, 1.04, 0.9],
    [17.5, -43.5, 0.96, 1.8],
    [77.5, -22.5, 1.0, 0.6],
    [55.5, 52.5, 1.02, 2.1],
  ]) {
    rawBambooSites.push({ x: bx, z: bz, sc, ry });
  }

  const matureBambooList = [];
  const singleTallBambooList = [];
  const singleSlimBambooList = [];
  const youngBambooList = [];

  rawBambooSites.forEach((pt, i) => {
    const rInf = getRiverDistanceInfo(pt.x, pt.z);
    const isFarShoreline = rInf.dist < rInf.halfWidth + 8.5;

    if (isFarShoreline && i % 3 === 0) {
      // Khóm tre bờ sông xa nhà và xa đường (`canopyRadius=3.4m, roadMargin=3.0m`)
      const p = tryClaimSingleTreeSpot(pt.x, pt.z, {
        scale: pt.sc * 0.94,
        ry: pt.ry,
        yOffset: -0.06,
        canopyRadius: 3.4,
        roadMargin: 3.0,
        minBank: 3.2,
        maxNudge: 5.5,
      });
      if (p) matureBambooList.push(p);
    } else if (i % 2 === 0) {
      const p = tryClaimSingleTreeSpot(pt.x, pt.z, {
        scale: pt.sc,
        ry: pt.ry,
        yOffset: -0.05,
        canopyRadius: 1.9,
        roadMargin: 2.3,
        minBank: 3.0,
        maxNudge: 5.5,
      });
      if (p) singleTallBambooList.push(p);
    } else {
      const p = tryClaimSingleTreeSpot(pt.x, pt.z, {
        scale: pt.sc,
        ry: pt.ry,
        yOffset: -0.04,
        canopyRadius: 1.7,
        roadMargin: 2.2,
        minBank: 3.0,
        maxNudge: 5.5,
      });
      if (p) singleSlimBambooList.push(p);
    }

    // Điểm thêm cây tre đơn non tách rời tự nhiên bên rìa vườn / bờ sông
    const cx = pt.x + Math.cos(i * 1.9) * 4.8;
    const cz = pt.z + Math.sin(i * 1.9) * 4.8;
    const child = tryClaimSingleTreeSpot(cx, cz, {
      scale: 0.9 + (i % 3) * 0.08,
      ry: i * 2.1,
      yOffset: -0.04,
      canopyRadius: 1.6,
      roadMargin: 2.2,
      minBank: 3.2,
      maxNudge: 3.6,
    });
    if (child) {
      if (i % 2 === 0) singleSlimBambooList.push(child);
      else youngBambooList.push(child);
    }
  });

  // Tre đơn đón khách bên ngoài Cổng Làng (lùi xa mép đường `>= 2.6m`)
  for (const ob of VILLAGE_ENTRANCE_CONFIG.outerBambooClumps) {
    const p = tryClaimSingleTreeSpot(ob.x, ob.z, {
      scale: ob.scale * 0.95,
      ry: ob.ry,
      yOffset: -0.05,
      canopyRadius: 2.1,
      roadMargin: 2.6,
      minBank: 2.8,
      maxNudge: 4.5,
    });
    if (p) {
      if (ob.type === 'mature') singleTallBambooList.push(p);
      else singleSlimBambooList.push(p);
    }
  }

  trackInstanced(
    'bamboo-mature',
    'Bụi Tre Già Ven Sông',
    'bamboo-clump-v1-lod0.glb',
    matureBambooList,
    { targetHeight: 9.6, windHook },
    { category: 'CayCoi', yOffset: -0.06, eagerRegister: true, prefabType: 'khom-tre' }
  );
  trackInstanced(
    'bamboo-single-tall',
    'Cây Tre Đơn Thân Cao',
    'nature-bamboo-kit.glb',
    singleTallBambooList,
    { targetHeight: 9.2, includeNodePattern: /^BCT_/i, windHook },
    { category: 'CayCoi', yOffset: -0.05, eagerRegister: true, prefabType: 'cay-tre-don-cao' }
  );
  trackInstanced(
    'bamboo-single-slim',
    'Cây Tre Đơn Thân Mảnh',
    'nature-bamboo-kit.glb',
    singleSlimBambooList,
    { targetHeight: 7.4, includeNodePattern: /^BCN_/i, windHook },
    { category: 'CayCoi', yOffset: -0.04, eagerRegister: true, prefabType: 'cay-tre-don-thon' }
  );
  trackInstanced(
    'bamboo-young',
    'Cây Tre Non Bờ Dậu',
    'young-bamboo-clump-v1-lod0.glb',
    youngBambooList,
    { targetHeight: 4.8, windHook },
    { category: 'CayCoi', yOffset: -0.04, eagerRegister: true, prefabType: 'bui-tre-non' }
  );

  // =========================================================================
  // 4. CÂY CHUỐI TIÊU ĐƠN CÓ BUỒNG (`cay_chuoi_don_buong.glb`) — 100% CÂY ĐƠN GỌN GÀNG!
  // =========================================================================
  const singleBananaList = [];
  const riverbankBananaClumps = [];

  KHUNG_MAP_SKELETON.bananaClusters.forEach((bc, i) => {
    const rInf = getRiverDistanceInfo(bc.x, bc.z);
    const farFromVillage = bc.x < -56.0 && rInf.dist < rInf.halfWidth + 12.0;
    if (farFromVillage && i % 3 === 0) {
      const pClump = tryClaimSingleTreeSpot(bc.x, bc.z, {
        scale: 0.92,
        ry: i * 1.35,
        yOffset: -0.04,
        canopyRadius: 2.8,
        roadMargin: 2.8,
        minBank: 2.8,
        maxNudge: 4.5,
      });
      if (pClump) riverbankBananaClumps.push(pClump);
    } else {
      const pSingle = tryClaimSingleTreeSpot(bc.x, bc.z, {
        scale: 0.96 + (i % 4) * 0.1,
        ry: i * 1.35,
        yOffset: -0.03,
        canopyRadius: 1.65,
        roadMargin: 2.1,
        minBank: 2.6,
        maxNudge: 5.0,
      });
      if (pSingle) singleBananaList.push(pSingle);
    }
  });

  // Trồng các cây chuối tiêu đơn ở góc vườn sau bếp (tách lẻ từng cây, không chạm mái hiên hay ngõ!)
  for (const [bx, bz, sc, ry] of [
    [-8.2, 26.8, 1.04, 0.8],
    [7.8, 33.4, 1.02, 1.15],
    [4.6, 34.2, 0.96, 2.35],
    [-22.5, 39.2, 1.05, 0.6],
    [-35.8, 35.6, 0.98, 1.9],
    [-42.2, 26.4, 1.02, 2.7],
    [23.2, 46.2, 1.04, 1.6],
    [63.5, 45.8, 1.0, 0.4],
    [82.8, 19.2, 1.02, 2.1],
    [57.5, -33.8, 1.0, 1.3],
    [-16.4, -48.2, 0.98, 2.4],
  ]) {
    const p = tryClaimSingleTreeSpot(bx, bz, {
      scale: sc,
      ry,
      yOffset: -0.03,
      canopyRadius: 1.65,
      roadMargin: 2.1,
      minBank: 2.8,
      maxNudge: 4.8,
    });
    if (p) singleBananaList.push(p);
  }

  trackInstanced(
    'banana-single',
    'Cây Chuối Tiêu Đơn Có Buồng',
    '/models/custom/cay_chuoi_don_buong.glb',
    singleBananaList,
    { targetHeight: 3.5, windHook },
    {
      category: 'CayCoi',
      yOffset: -0.03,
      eagerRegister: true,
      prefabType: 'cay-chuoi-don',
      afterLoad(grp) {
        grp.traverse((n) => {
          if (!n.isMesh || !n.material) return;
          const ms = Array.isArray(n.material) ? n.material : [n.material];
          for (const m of ms) {
            if (!m) continue;
            if (m.name === 'Mat_BapChuoiDoPBR' || m.name === 'Mat_ThanChuoiBePBR') {
              m.roughness = Math.max(m.roughness ?? 0.5, 0.78);
              m.metalness = 0.0;
              m.needsUpdate = true;
            }
          }
        });
      },
    }
  );
  trackInstanced(
    'banana',
    'Khóm Chuối Bãi Bồi Lò Gạch',
    'banana_clump.glb',
    riverbankBananaClumps,
    { targetHeight: 4.2, windHook },
    { category: 'CayCoi', yOffset: -0.04, eagerRegister: true, prefabType: 'khom-chuoi' }
  );

  function isPointInBananaBush(px, pz) {
    if (!Number.isFinite(px) || !Number.isFinite(pz)) return false;
    const hideZones = registry?.bananaHideZones;
    if (Array.isArray(hideZones)) {
      for (let i = 0; i < hideZones.length; i++) {
        const hz = hideZones[i];
        const dx = px - hz.x;
        const dz = pz - hz.z;
        const r = hz.r || 2.85;
        if (dx * dx + dz * dz <= r * r) return true;
      }
    }
    for (let i = 0; i < riverbankBananaClumps.length; i++) {
      const bc = riverbankBananaClumps[i];
      const dx = px - bc.x;
      const dz = pz - bc.z;
      if (dx * dx + dz * dz <= 3.45 * 3.45) return true;
    }
    for (let i = 0; i < singleBananaList.length; i++) {
      const bs = singleBananaList[i];
      const dx = px - bs.x;
      const dz = pz - bs.z;
      if (dx * dx + dz * dz <= 2.55 * 2.55) return true;
    }
    return false;
  }
  if (registry) {
    registry.isPointInBananaBush = isPointInBananaBush;
  }

  // =========================================================================
  // 5. HỆ THỐNG CÂY ĐƠN ĐA DẠNG LÀNG QUÊ BẮC BỘ (MÍT, BƯỞI, NHÃN, XOAN, BÀNG, BÓNG MÁT ĐƠN)
  //    - Tuyệt đối KHÔNG dùng kit dãy 4 cây `77.5m`!
  //    - Từng cây đứng độc lập đúng vị trí vườn/bờ ao/bãi cỏ, né hoàn toàn nhà & đường đi!
  // =========================================================================
  const mitSingleList = [];      // Cây Mít Cổ Thụ Đơn (`cay_mit_co_thu_don.glb`)
  const buoiSingleList = [];     // Cây Bưởi Vườn Quê Đơn (`cay_buoi_vuon_don.glb`)
  const nhanSingleList = [];     // Cây Nhãn Lồng Vườn Đơn (`cay_nhan_vuon_don.glb`)
  const xoanSingleList = [];     // Cây Xoan Đào Hoa Tím Đơn (`cay_xoan_hoa_tim_don.glb`)
  const bangSingleList = [];     // Cây Bàng Cổ Thụ Tán Tầng Đơn (`cay_bang_co_thu_don.glb`)
  const shadeSlimList = [];      // Cây Bóng Mát Thân Thon Đơn (`cay_bong_mat_thon_don.glb`)
  const birchSingleList = [];    // Cây Bóng Mát Lá Nhỏ Đơn (`nature-tree-broadleaf-kit.glb` `TBI_` 1 cây!)
  const gardenCompactList = [];  // Cây Xanh Sân Vườn Đơn (`cay_canh_san_vuon_don.glb`)
  const cypressList = [];        // Cây Bách Bờ Nước Đơn (`bald-cypress-v1-lod0.glb`)
  const fruitTreeList = [];      // Cây Táo Ta / Ổi Vườn Đơn (`apple-tree-v1-lod0.glb`)

  // 5A. Phân bổ lại các tọa độ `KHUNG_MAP_SKELETON.shadeTrees` qua bộ lọc cây đơn (tự động loại bỏ các điểm rơi vào tường/sân Bá Kiến & Sân Đình!)
  KHUNG_MAP_SKELETON.shadeTrees.forEach((st, idx) => {
    const ry = st.rotDeg * DEG2RAD;
    const sc = Math.max(0.86, Math.min(1.16, st.height / 9.8));
    const selector = idx % 7;

    if (selector === 0) {
      const p = tryClaimSingleTreeSpot(st.x, st.z, { scale: sc, ry, yOffset: -0.05, canopyRadius: 3.0, roadMargin: 2.5, maxNudge: 5.8 });
      if (p) mitSingleList.push(p);
    } else if (selector === 1) {
      const p = tryClaimSingleTreeSpot(st.x, st.z, { scale: sc, ry, yOffset: -0.05, canopyRadius: 3.1, roadMargin: 2.5, maxNudge: 5.8 });
      if (p) nhanSingleList.push(p);
    } else if (selector === 2) {
      const p = tryClaimSingleTreeSpot(st.x, st.z, {
        scale: 1.0,
        ry,
        yOffset: -0.05,
        canopyRadius: 3.2,
        roadMargin: 2.6,
        maxNudge: 5.8,
        extraProps: { sx: 0.78 * sc, sy: 1.0 * sc, sz: 0.78 * sc },
      });
      if (p) xoanSingleList.push(p);
    } else if (selector === 3) {
      const p = tryClaimSingleTreeSpot(st.x, st.z, {
        scale: 1.0,
        ry,
        yOffset: -0.05,
        canopyRadius: 3.15,
        roadMargin: 2.65,
        maxNudge: 6.2,
        extraProps: { sx: 0.78 * sc, sy: 1.0 * sc, sz: 0.78 * sc },
      });
      if (p) bangSingleList.push(p);
    } else if (selector === 4) {
      const p = tryClaimSingleTreeSpot(st.x, st.z, { scale: sc, ry, yOffset: -0.05, canopyRadius: 2.9, roadMargin: 2.4, maxNudge: 5.8 });
      if (p) shadeSlimList.push(p);
    } else if (selector === 5) {
      const p = tryClaimSingleTreeSpot(st.x, st.z, { scale: sc, ry, yOffset: -0.05, canopyRadius: 2.8, roadMargin: 2.4, maxNudge: 5.8 });
      if (p) birchSingleList.push(p);
    } else {
      const p = tryClaimSingleTreeSpot(st.x, st.z, { scale: sc * 0.96, ry, yOffset: -0.08, canopyRadius: 2.8, roadMargin: 2.5, maxNudge: 5.8 });
      if (p) cypressList.push(p);
    }
  });

  // 5B. Trồng Cây Ăn Quả Đơn & Cây Bóng Mát Đơn có chủ đích tại từng khu vườn quê ("nhà ngói cây mít", vườn bưởi, nhãn bờ ao, bàng quán nước, xoan đầu ngõ)
  const curatedSingleTrees = [
    // Vườn Mít Cổ Thụ ("Nhà ngói cây mít" — sau/bên hông nhà gạch, ngoài tường Dinh Bá Kiến, Xóm Bắc, Khu Dân Thường)
    { list: mitSingleList, x: -53.5, z: -26.5, sc: 1.08, ry: 0.6, r: 3.1, rm: 2.5 },
    { list: mitSingleList, x: -24.5, z: -38.5, sc: 1.04, ry: 1.9, r: 3.0, rm: 2.5 },
    { list: mitSingleList, x: -13.5, z: 24.5, sc: 1.02, ry: 1.2, r: 3.0, rm: 2.4 },
    { list: mitSingleList, x: 58.5, z: -34.5, sc: 1.06, ry: 2.4, r: 3.1, rm: 2.5 },
    { list: mitSingleList, x: 64.5, z: 42.5, sc: 1.05, ry: 0.8, r: 3.0, rm: 2.5 },
    { list: mitSingleList, x: 26.5, z: 43.5, sc: 1.0, ry: 1.5, r: 2.9, rm: 2.4 },
    { list: mitSingleList, x: 12.5, z: -48.5, sc: 1.04, ry: 2.7, r: 3.0, rm: 2.5 },

    // Vườn Bưởi Quê Sai Quả (tán vừa phải `r=2.2m`, đặt góc vườn Xóm Nghèo, Nho Học, Dân Thường, Đông Đình)
    { list: buoiSingleList, x: -7.8, z: 12.8, sc: 1.02, ry: 0.7, r: 2.2, rm: 2.2 },
    { list: buoiSingleList, x: 11.2, z: 29.8, sc: 1.0, ry: 1.8, r: 2.2, rm: 2.2 },
    { list: buoiSingleList, x: -32.5, z: 14.2, sc: 0.98, ry: 1.4, r: 2.2, rm: 2.2 },
    { list: buoiSingleList, x: -26.2, z: 19.8, sc: 0.96, ry: 2.5, r: 2.2, rm: 2.2 },
    { list: buoiSingleList, x: -41.5, z: 31.2, sc: 1.0, ry: 0.9, r: 2.2, rm: 2.2 },
    { list: buoiSingleList, x: -17.5, z: 30.5, sc: 0.98, ry: 2.1, r: 2.2, rm: 2.2 },
    { list: buoiSingleList, x: 38.5, z: 27.2, sc: 1.02, ry: 0.5, r: 2.2, rm: 2.2 },
    { list: buoiSingleList, x: 51.5, z: 48.5, sc: 1.04, ry: 1.7, r: 2.2, rm: 2.2 },
    { list: buoiSingleList, x: 74.5, z: 24.5, sc: 1.0, ry: 0.6, r: 2.2, rm: 2.2 },
    { list: buoiSingleList, x: 72.5, z: -25.5, sc: 1.02, ry: 1.2, r: 2.2, rm: 2.2 },
    { list: buoiSingleList, x: -13.5, z: -36.5, sc: 0.98, ry: 2.3, r: 2.2, rm: 2.2 },
    { list: buoiSingleList, x: 7.5, z: -37.5, sc: 1.0, ry: 0.4, r: 2.2, rm: 2.2 },

    // Cây Nhãn Lồng Bờ Ao & Vườn Quê (quanh Ao Lớn, Ao Bắc, Ao Nam & bến nước)
    { list: nhanSingleList, x: 38.2, z: -22.8, sc: 1.06, ry: 1.3, r: 3.0, rm: 2.5 },
    { list: nhanSingleList, x: 54.2, z: -16.8, sc: 1.02, ry: 2.1, r: 3.0, rm: 2.5 },
    { list: nhanSingleList, x: 33.8, z: -36.2, sc: 1.0, ry: 0.8, r: 2.9, rm: 2.4 },
    { list: nhanSingleList, x: 47.8, z: -41.5, sc: 1.04, ry: 1.9, r: 3.0, rm: 2.4 },
    { list: nhanSingleList, x: 35.8, z: 59.2, sc: 1.02, ry: 2.6, r: 3.0, rm: 2.4 },
    { list: nhanSingleList, x: 59.5, z: 21.8, sc: 1.0, ry: 0.5, r: 2.9, rm: 2.4 },
    { list: nhanSingleList, x: 84.5, z: 22.8, sc: 1.04, ry: 1.6, r: 3.0, rm: 2.4 },
    { list: nhanSingleList, x: 18.8, z: 43.8, sc: 1.02, ry: 2.8, r: 3.0, rm: 2.4 },

    // Cây Bàng Cổ Thụ Tán Tầng (Cổng Làng, rìa chợ quê, bến đò, sân miếu cổ — lùi xa đường >= 2.7m!)
    { list: bangSingleList, x: 8.6, z: 62.5, sc: 1.02, ry: 0.4, r: 3.15, rm: 2.7, bang: true },
    { list: bangSingleList, x: 29.5, z: 63.5, sc: 1.0, ry: 1.7, r: 3.15, rm: 2.7, bang: true },
    { list: bangSingleList, x: 43.5, z: 6.2, sc: 1.02, ry: 1.1, r: 3.15, rm: 2.7, bang: true },
    { list: bangSingleList, x: -16.8, z: -6.2, sc: 0.98, ry: 2.3, r: 3.1, rm: 2.65, bang: true },
    { list: bangSingleList, x: 17.5, z: -58.5, sc: 1.02, ry: 0.8, r: 3.15, rm: 2.7, bang: true },
    { list: bangSingleList, x: -34.8, z: 43.2, sc: 0.98, ry: 1.5, r: 3.1, rm: 2.65, bang: true },

    // Cây Xoan Đào Hoa Tím Đơn (bờ rào vườn quê, rìa ngõ Xóm Nghèo, Đông Đình, Xóm Bắc)
    { list: xoanSingleList, x: -23.5, z: 3.5, sc: 1.0, ry: 0.9, r: 3.2, rm: 2.6, xoan: true },
    { list: xoanSingleList, x: -46.5, z: 6.5, sc: 1.04, ry: 2.1, r: 3.2, rm: 2.6, xoan: true },
    { list: xoanSingleList, x: -19.5, z: 39.8, sc: 0.98, ry: 1.4, r: 3.1, rm: 2.6, xoan: true },
    { list: xoanSingleList, x: 78.2, z: -27.2, sc: 1.02, ry: 0.6, r: 3.2, rm: 2.6, xoan: true },
    { list: xoanSingleList, x: 32.5, z: -56.5, sc: 1.0, ry: 1.8, r: 3.2, rm: 2.6, xoan: true },
    { list: xoanSingleList, x: -26.5, z: -51.5, sc: 1.02, ry: 2.5, r: 3.2, rm: 2.6, xoan: true },

    // Cây Bóng Mát Đơn Bờ Sông Đối Diện & Rìa Thung Lũng
    { list: shadeSlimList, x: -86.0, z: 60.0, sc: 1.1, ry: 0.6, r: 3.0, rm: 2.5 },
    { list: birchSingleList, x: -36.5, z: 81.0, sc: 1.08, ry: 1.9, r: 3.0, rm: 2.5 },
    { list: shadeSlimList, x: -12.0, z: 83.5, sc: 1.08, ry: 2.5, r: 3.0, rm: 2.5 },
    { list: birchSingleList, x: 22.5, z: 84.5, sc: 1.06, ry: 0.8, r: 3.0, rm: 2.5 },
    { list: shadeSlimList, x: -70.0, z: -53.0, sc: 1.08, ry: 1.4, r: 3.0, rm: 2.5 },
    { list: birchSingleList, x: 65.5, z: -59.0, sc: 1.1, ry: 2.2, r: 3.0, rm: 2.5 },

    // Cây Vườn Nhỏ & Cây Cảnh Sân Vườn Đơn (`cay_canh_san_vuon_don.glb` & `apple-tree-v1-lod0.glb`)
    { list: gardenCompactList, x: -14.2, z: 5.4, sc: 1.05, ry: 0.5, r: 1.5, rm: 1.9 },
    { list: gardenCompactList, x: 3.8, z: -13.6, sc: 1.0, ry: 1.7, r: 1.5, rm: 1.9 },
    { list: gardenCompactList, x: 61.5, z: -13.2, sc: 1.02, ry: 2.3, r: 1.5, rm: 1.9 },
    { list: gardenCompactList, x: 41.2, z: 22.4, sc: 1.04, ry: 0.9, r: 1.5, rm: 1.9 },
    { list: gardenCompactList, x: -2.8, z: -36.8, sc: 1.0, ry: 1.4, r: 1.5, rm: 1.9 },
    { list: fruitTreeList, x: -35.2, z: 24.8, sc: 0.96, ry: 1.1, r: 2.4, rm: 2.2 },
    { list: fruitTreeList, x: 46.8, z: 45.2, sc: 0.98, ry: 2.2, r: 2.4, rm: 2.2 },
    { list: fruitTreeList, x: 68.5, z: -32.5, sc: 0.96, ry: 0.7, r: 2.4, rm: 2.2 },

    // Bổ sung cây đơn điểm xuyết khoảng xanh mở giữa các xóm, bờ ao & ven ngõ (né hoàn toàn nhà, sân & đường!)
    { list: mitSingleList, x: 24.5, z: 26.5, sc: 1.02, ry: 0.9, r: 2.8, rm: 1.8 },
    { list: buoiSingleList, x: 20.5, z: 33.5, sc: 1.0, ry: 1.6, r: 2.1, rm: 1.6 },
    { list: nhanSingleList, x: 31.5, z: 19.5, sc: 1.02, ry: 2.3, r: 2.7, rm: 1.8 },
    { list: xoanSingleList, x: 17.5, z: 38.5, sc: 0.98, ry: 0.5, r: 2.8, rm: 1.8, xoan: true },
    { list: bangSingleList, x: 52.5, z: 12.5, sc: 1.02, ry: 1.4, r: 2.9, rm: 1.9, bang: true },
    { list: mitSingleList, x: 75.5, z: 20.5, sc: 1.04, ry: 2.1, r: 2.8, rm: 1.8 },
    { list: buoiSingleList, x: 61.5, z: 35.5, sc: 1.0, ry: 0.8, r: 2.1, rm: 1.6 },
    { list: nhanSingleList, x: 44.5, z: -28.5, sc: 1.02, ry: 1.7, r: 2.7, rm: 1.8 },
    { list: mitSingleList, x: 22.5, z: -42.5, sc: 1.02, ry: 2.6, r: 2.8, rm: 1.8 },
    { list: xoanSingleList, x: -6.5, z: -56.5, sc: 1.0, ry: 1.1, r: 2.8, rm: 1.8, xoan: true },
    { list: shadeSlimList, x: -32.5, z: -42.5, sc: 1.04, ry: 1.9, r: 2.7, rm: 1.8 },
    { list: buoiSingleList, x: -48.5, z: 24.5, sc: 1.0, ry: 0.4, r: 2.1, rm: 1.6 },
    { list: nhanSingleList, x: -44.5, z: 35.5, sc: 1.02, ry: 2.2, r: 2.7, rm: 1.8 },
    { list: shadeSlimList, x: -12.5, z: 44.5, sc: 1.0, ry: 1.3, r: 2.7, rm: 1.8 },
    { list: bangSingleList, x: 3.5, z: 46.5, sc: 1.02, ry: 2.5, r: 2.9, rm: 1.9, bang: true },
    { list: gardenCompactList, x: 25.5, z: 19.5, sc: 1.05, ry: 0.7, r: 1.5, rm: 1.4 },
    { list: gardenCompactList, x: 54.5, z: -13.5, sc: 1.04, ry: 1.8, r: 1.5, rm: 1.4 },
    { list: gardenCompactList, x: -21.5, z: 16.5, sc: 1.05, ry: 2.4, r: 1.5, rm: 1.4 },
    // Extra lush village orchard, pond-bank & alley canopy fill so zero zones feel bare!
    { list: mitSingleList, x: -12.8, z: 32.5, sc: 1.04, ry: 0.7, r: 2.7, rm: 1.7 },
    { list: buoiSingleList, x: -7.5, z: 36.2, sc: 1.02, ry: 1.9, r: 2.0, rm: 1.5 },
    { list: nhanSingleList, x: -18.5, z: 46.5, sc: 1.04, ry: 2.4, r: 2.7, rm: 1.7 },
    { list: shadeSlimList, x: -29.5, z: 47.2, sc: 1.02, ry: 0.8, r: 2.6, rm: 1.7 },
    { list: xoanSingleList, x: -38.5, z: 8.5, sc: 1.0, ry: 1.5, r: 2.7, rm: 1.7, xoan: true },
    { list: buoiSingleList, x: -29.5, z: 8.2, sc: 0.98, ry: 2.2, r: 2.0, rm: 1.5 },
    { list: mitSingleList, x: -53.5, z: 14.5, sc: 1.05, ry: 1.1, r: 2.7, rm: 1.7 },
    { list: nhanSingleList, x: 36.2, z: -18.5, sc: 1.04, ry: 0.6, r: 2.7, rm: 1.7 },
    { list: cypressList, x: 64.5, z: -6.5, sc: 0.96, ry: 1.9, r: 2.6, rm: 1.7 },
    { list: cypressList, x: 58.2, z: -38.5, sc: 0.98, ry: 0.8, r: 2.6, rm: 1.7 },
    { list: cypressList, x: 37.5, z: -43.5, sc: 0.95, ry: 2.3, r: 2.6, rm: 1.7 },
    { list: nhanSingleList, x: 52.8, z: 62.5, sc: 1.04, ry: 1.2, r: 2.7, rm: 1.7 },
    { list: cypressList, x: 37.5, z: 68.5, sc: 0.96, ry: 2.5, r: 2.6, rm: 1.7 },
    { list: mitSingleList, x: 58.5, z: 48.5, sc: 1.05, ry: 0.4, r: 2.8, rm: 1.7 },
    { list: buoiSingleList, x: 46.5, z: 54.5, sc: 1.02, ry: 1.8, r: 2.1, rm: 1.5 },
    { list: xoanSingleList, x: 26.5, z: 61.5, sc: 1.0, ry: 2.7, r: 2.7, rm: 1.7, xoan: true },
    { list: birchSingleList, x: 11.5, z: 42.5, sc: 1.0, ry: 1.4, r: 2.6, rm: 1.7 },
    { list: shadeSlimList, x: 20.5, z: 21.5, sc: 0.98, ry: 2.1, r: 2.5, rm: 1.7 },
    { list: gardenCompactList, x: -3.5, z: 10.5, sc: 1.04, ry: 1.2, r: 1.4, rm: 1.3 },
    { list: gardenCompactList, x: 15.5, z: 30.5, sc: 1.06, ry: 2.6, r: 1.4, rm: 1.3 },
    { list: gardenCompactList, x: 36.5, z: 39.5, sc: 1.04, ry: 0.5, r: 1.4, rm: 1.3 },
    { list: fruitTreeList, x: 4.5, z: 35.5, sc: 0.98, ry: 1.7, r: 2.2, rm: 1.6 },
    { list: fruitTreeList, x: -16.5, z: -29.5, sc: 0.96, ry: 0.9, r: 2.2, rm: 1.6 },
    { list: bangSingleList, x: 2.5, z: -26.5, sc: 1.0, ry: 2.0, r: 2.8, rm: 1.8, bang: true },
    { list: nhanSingleList, x: 14.5, z: -31.5, sc: 1.02, ry: 0.7, r: 2.7, rm: 1.7 },
    { list: buoiSingleList, x: 76.5, z: 16.5, sc: 1.0, ry: 1.5, r: 2.0, rm: 1.5 },
    { list: cypressList, x: 84.5, z: 9.5, sc: 0.95, ry: 2.4, r: 2.5, rm: 1.6 },
  ];

  for (const ct of curatedSingleTrees) {
    const p = tryClaimSingleTreeSpot(ct.x, ct.z, {
      scale: (ct.xoan || ct.bang) ? 1.0 : ct.sc,
      ry: ct.ry,
      yOffset: -0.04,
      canopyRadius: ct.r,
      roadMargin: ct.rm,
      minBank: 2.8,
      maxNudge: 5.5,
      extraProps: (ct.xoan || ct.bang) ? { sx: 0.78 * ct.sc, sy: 1.0 * ct.sc, sz: 0.78 * ct.sc } : null,
    });
    if (p) ct.list.push(p);
  }

  trackInstanced(
    'cay-mit-don',
    'Cây Mít Cổ Thụ Đơn',
    '/models/custom/cay_mit_co_thu_don.glb',
    mitSingleList,
    { targetHeight: 6.4, windHook },
    { category: 'CayCoi', yOffset: -0.04, eagerRegister: true, prefabType: 'cay-mit-don' }
  );
  trackInstanced(
    'cay-buoi-don',
    'Cây Bưởi Vườn Quê Đơn',
    '/models/custom/cay_buoi_vuon_don.glb',
    buoiSingleList,
    { targetHeight: 4.5, windHook },
    {
      category: 'CayCoi',
      yOffset: -0.04,
      eagerRegister: true,
      prefabType: 'cay-buoi-don',
      afterLoad(grp) {
        grp.traverse((n) => {
          if (!n.isMesh || !n.material) return;
          const ms = Array.isArray(n.material) ? n.material : [n.material];
          for (const m of ms) {
            if (m && m.name === 'Mat_VoBuoiSan') {
              m.roughness = Math.max(m.roughness ?? 0.52, 0.76);
              m.metalness = 0.0;
              m.needsUpdate = true;
            }
          }
        });
      },
    }
  );
  trackInstanced(
    'cay-nhan-don',
    'Cây Nhãn Lồng Vườn Đơn',
    '/models/custom/cay_nhan_vuon_don.glb',
    nhanSingleList,
    { targetHeight: 5.2, windHook },
    { category: 'CayCoi', yOffset: -0.04, eagerRegister: true, prefabType: 'cay-nhan-don' }
  );
  trackInstanced(
    'cay-xoan-don',
    'Cây Xoan Đào Hoa Tím Đơn',
    '/models/custom/cay_xoan_hoa_tim_don.glb',
    xoanSingleList,
    { targetHeight: 6.8, windHook },
    { category: 'CayCoi', yOffset: -0.04, eagerRegister: true, prefabType: 'cay-xoan-don' }
  );
  trackInstanced(
    'cay-bang-don',
    'Cây Bàng Cổ Thụ Tán Tầng Đơn',
    '/models/custom/cay_bang_co_thu_don.glb',
    bangSingleList,
    { targetHeight: 7.8, windHook },
    { category: 'CayCoi', yOffset: -0.04, eagerRegister: true, prefabType: 'cay-bang-don' }
  );
  trackInstanced(
    'broadleaf',
    'Cây Bóng Mát Thân Thon Đơn',
    '/models/custom/cay_bong_mat_thon_don.glb',
    shadeSlimList,
    { targetHeight: 7.6, windHook },
    { category: 'CayCoi', yOffset: -0.05, eagerRegister: true, prefabType: 'cay-bong-mat-don' }
  );
  trackInstanced(
    'cay-da-anh-don',
    'Cây Bóng Mát Lá Nhỏ Đơn',
    'nature-tree-broadleaf-kit.glb',
    birchSingleList,
    { targetHeight: 8.6, includeNodePattern: /^TBI_/i, windHook },
    { category: 'CayCoi', yOffset: -0.05, eagerRegister: true, prefabType: 'cay-da-anh-don' }
  );
  trackInstanced(
    'cay-san-vuon-don',
    'Cây Xanh Sân Vườn Đơn',
    '/models/custom/cay_canh_san_vuon_don.glb',
    gardenCompactList,
    { targetHeight: 2.9, windHook },
    { category: 'CayCoi', yOffset: -0.03, eagerRegister: true, prefabType: 'cay-san-vuon-don' }
  );
  trackInstanced(
    'cypress',
    'Cây Bách Bờ Sông & Ao Đơn',
    'bald-cypress-v1-lod0.glb',
    cypressList,
    { targetHeight: 9.4, windHook },
    { category: 'CayCoi', yOffset: -0.08, eagerRegister: true, prefabType: 'cay-bach-nuoc' }
  );
  trackInstanced(
    'fruit-tree',
    'Cây Ổi / Táo Vườn Đơn',
    'apple-tree-v1-lod0.glb',
    fruitTreeList,
    { targetHeight: 5.0, hideNodePattern: /apple|fruit/i, windHook },
    { category: 'CayCoi', yOffset: -0.03, eagerRegister: true, prefabType: 'cay-an-qua' }
  );

  // =========================================================================
  // 6. THỦY SINH 4 AO SEN SÚNG, ĐÁ KÈ AO & 132 CỤM BÈO TRÊN SÔNG CHÂU GIANG!
  // =========================================================================
  const mainPond = VILLAGE_PONDS[0];
  const duckweedTransforms = [];
  const lilyTransforms = [];

  if (mainPond) {
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2 + 0.25;
      const rFrac = 0.32 + (i % 5) * 0.13;
      const wy = (mainPond.waterY ?? WATER_LEVEL_POND) + 0.014;
      duckweedTransforms.push({
        x: mainPond.cx + Math.cos(a) * (mainPond.rx * rFrac),
        y: wy,
        z: mainPond.cz + Math.sin(a) * (mainPond.rz * rFrac),
        scale: 1.05 + (i % 3) * 0.24,
        ry: i * 1.1,
      });
      if (i % 2 === 0) {
        lilyTransforms.push({
          x: mainPond.cx + Math.cos(a + 0.2) * (mainPond.rx * (rFrac - 0.06)),
          y: wy + 0.005,
          z: mainPond.cz + Math.sin(a + 0.2) * (mainPond.rz * (rFrac - 0.06)),
          scale: 1.1 + (i % 3) * 0.22,
          ry: i * 0.8,
        });
      }
    }
  }
  for (const sp of VILLAGE_PONDS.slice(1)) {
    const wy = (sp.waterY ?? WATER_LEVEL_POND) + 0.014;
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 + 0.4;
      duckweedTransforms.push({
        x: sp.cx + Math.cos(a) * sp.rx * 0.48,
        y: wy,
        z: sp.cz + Math.sin(a) * sp.rz * 0.48,
        scale: 0.95 + (k % 2) * 0.2,
        ry: k * 1.3,
      });
      if (k % 2 === 0) {
        lilyTransforms.push({
          x: sp.cx + Math.cos(a + 0.35) * sp.rx * 0.36,
          y: wy + 0.005,
          z: sp.cz + Math.sin(a + 0.35) * sp.rz * 0.36,
          scale: 1.0,
          ry: k * 0.9,
        });
      }
    }
  }

  // Cụm Bèo Tây Trôi Trên Sông Châu Giang (cắt bỏ toàn bộ phần bèo ngoài thung lũng thu gọn!)
  for (let i = 0; i < KHUNG_MAP_SKELETON.hyacinths.length; i += 2) {
    const h = KHUNG_MAP_SKELETON.hyacinths[i];
    if (!isInsideCompactBasin(h.x, h.z, 2.0)) continue;
    duckweedTransforms.push({
      x: h.x,
      y: WATER_LEVEL_RIVER + 0.018,
      z: h.z,
      scale: 1.15 + (i % 3) * 0.2,
      ry: h.ry,
    });
  }

  trackInstanced(
    'duckweed',
    'Mảng Bèo Ao & Bèo Sông',
    'duckweed-patch-v1-lod0.glb',
    duckweedTransforms,
    { castShadow: false, receiveShadow: true },
    { category: 'CayCoi', autoGround: false, yOffset: WATER_LEVEL_POND + 0.014 }
  );
  trackInstanced(
    'water-lily',
    'Khóm Hoa Súng Ao Làng',
    'water-lily-pads-v1-lod0.glb',
    lilyTransforms,
    { castShadow: false, receiveShadow: true },
    { category: 'CayCoi', autoGround: false, yOffset: WATER_LEVEL_POND + 0.019 }
  );

  const bankPlants = [];
  const pondStones3 = [];
  const pondStones4 = [];
  if (mainPond) {
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      if (Math.cos(a) < -0.82 && Math.abs(Math.sin(a)) < 0.35) continue; // Chừa lối Cầu Ao Tre!
      if (Math.cos(a) < -0.35 && Math.sin(a) < -0.15) continue; // Chừa thềm Đông Đình Làng!
      if (Math.sin(a) > 0.68 && Math.cos(a) < 0.12) continue; // Chừa dãy quán bờ ao!

      const px = mainPond.cx + Math.cos(a) * (mainPond.rx * 1.12);
      const pz = mainPond.cz + Math.sin(a) * (mainPond.rz * 1.12);
      if (registry.isClearForFoliage(px, pz, 0.25)) {
        bankPlants.push(makeBankEdgePlacement(px, pz, 0.95 + (i % 3) * 0.18, a, -0.03));
      }

      const sx = mainPond.cx + Math.cos(a) * (mainPond.rx * 1.01);
      const sz = mainPond.cz + Math.sin(a) * (mainPond.rz * 1.01);
      if (!registry.isClearForFoliage(sx, sz, 0.15)) continue;
      if (i % 2 === 0) pondStones3.push(makeBankEdgePlacement(sx, sz, 1.08, a, -0.04));
      else pondStones4.push(makeBankEdgePlacement(sx, sz, 1.08, a + 0.5, -0.04));
    }
  }
  trackInstanced(
    'taro',
    'Cây Dọc Mùng Bờ Ao',
    'elephant-ear-plant-v1-lod0.glb',
    bankPlants,
    { targetHeight: 1.12, windHook },
    { category: 'CayCoi', yOffset: -0.03 }
  );
  trackInstanced(
    'pond-stone-a',
    'Đá Kè Bờ Ao A',
    'granite-pond-edge-stone-3-v1-lod0.glb',
    pondStones3,
    { targetHeight: 0.42 },
    { category: 'CanhQuan', yOffset: -0.04 }
  );
  trackInstanced(
    'pond-stone-b',
    'Đá Kè Bờ Ao B',
    'granite-pond-edge-stone-4-v1-lod0.glb',
    pondStones4,
    { targetHeight: 0.42 },
    { category: 'CanhQuan', yOffset: -0.04 }
  );

  // Cỏ lác ven bờ Sông Châu Giang & bờ 4 Ao Làng
  const reedList = [];
  for (let sIdx = 18; sIdx < RIVER_SAMPLES.length - 18; sIdx += 5) {
    const pt = getShorePoint(sIdx, sIdx % 2 === 0 ? 1 : -1, 1.35);
    if (!isInsideCompactBasin(pt.x, pt.z, 2.0)) continue;
    reedList.push(makeBankEdgePlacement(pt.x, pt.z, 1.05 + (sIdx % 3) * 0.14, sIdx * 0.9, -0.05));
  }
  for (const pd of VILLAGE_PONDS) {
    if (!pd || pd.cx < -500) continue;
    for (let k = 0; k < 5; k++) {
      const a = k * 1.25 + 0.55;
      const px = pd.cx + Math.cos(a) * (pd.rx * 1.06);
      const pz = pd.cz + Math.sin(a) * (pd.rz * 1.06);
      if (isRoadClearAt(px, pz, 0.5)) {
        reedList.push(makeBankEdgePlacement(px, pz, 0.95 + (k % 2) * 0.15, a, -0.04));
      }
    }
  }
  trackInstanced(
    'reeds',
    'Bụi Cỏ Lác Ven Sông',
    'seagrass-patch-v1-lod0.glb',
    reedList,
    { targetHeight: 1.06, windHook },
    { category: 'CayCoi', yOffset: -0.05 }
  );

  // =========================================================================
  // 7. LUỐNG RAU KHU DÂN THƯỜNG (`ND_Courtyards_Hay_Gardens`), HÀNG RÀO & LÚA ĐỒNG!
  // =========================================================================
  const vegBedTransforms = [
    makeDryPlacement(29.8, 46.2, 0.88, -32.0 * DEG2RAD, 0.01, 2.8),
    makeDryPlacement(36.8, 50.8, 0.88, -32.0 * DEG2RAD, 0.01, 2.8),
    makeDryPlacement(43.8, 55.4, 0.88, -32.0 * DEG2RAD, 0.01, 2.8),
    makeDryPlacement(74.2, -5.8, 0.88, -28.0 * DEG2RAD, 0.01, 2.8),
    makeDryPlacement(81.6, -1.2, 0.88, -28.0 * DEG2RAD, 0.01, 2.8),
  ];
  const cornRowTransforms = [
    makeDryPlacement(35.4, 54.4, 0.96, -32.0 * DEG2RAD, 0.04, 2.8),
    makeDryPlacement(40.4, 57.6, 0.96, -32.0 * DEG2RAD, 0.04, 2.8),
    makeDryPlacement(76.8, -8.2, 0.96, -28.0 * DEG2RAD, 0.04, 2.8),
  ];

  trackInstanced(
    'veg-bed',
    'Luống Rau Vườn Làng',
    'tilled-vegetable-bed-v1-lod0.glb',
    vegBedTransforms,
    { targetHeight: 0.28 },
    { category: 'CayCoi', yOffset: 0.01, eagerRegister: true, prefabType: 'luong-rau' }
  );
  trackInstanced(
    'corn-row',
    'Hàng Ngô Xanh',
    'young-corn-row-v1-lod0.glb',
    cornRowTransforms,
    { targetHeight: 0.98, windHook },
    { category: 'CayCoi', yOffset: 0.04, eagerRegister: true }
  );
  trackInstanced(
    'corn-bundle',
    'Bó Thân Ngô Khô',
    'corn-stalk-bundle-v1-lod0.glb',
    [
      makeDryPlacement(40.2, 48.5, 1.05, 0.4, -0.02),
      makeDryPlacement(-29.5, 22.0, 1.0, 1.2, -0.02),
      makeDryPlacement(-21.8, -46.2, 1.05, 2.1, -0.02),
    ],
    { targetHeight: 1.72 },
    { category: 'CanhQuan', yOffset: -0.02, eagerRegister: true }
  );

  // Hàng rào cọc gỗ bao quanh Xóm Nghèo & bờ vườn Khu Nhà Dân Thường
  const fenceDefs = [
    [-40.5, 34.8, 0.98],
    [-38.0, 38.2, 0.98],
    [-32.5, 39.8, -0.45],
    [-27.8, 39.4, -0.45],
    [-16.5, 34.0, 1.05],
    [-14.2, 26.5, 1.15],
    [29.5, 51.5, -0.55],
    [35.2, 54.8, -0.55],
    [53.5, 55.2, -0.55],
    [58.5, 51.0, 1.02],
  ];
  trackInstanced(
    'fence',
    'Hàng Rào Cọc Gỗ',
    'roundpole-fence-v1-lod0.glb',
    fenceDefs
      .map(([fx, fz, ry]) => {
        const c = ensureDryCoordinates(fx, fz, 3.0, 1.18);
        return registry.isClearForFoliage(c.x, c.z, 0.25)
          ? makeDryPlacement(c.x, c.z, 1.08, ry, -0.02, 3.0)
          : null;
      })
      .filter(Boolean),
    { targetHeight: 1.15 },
    { category: 'CanhQuan', yOffset: -0.02, eagerRegister: true, prefabType: 'hang-rao' }
  );

  // Cánh đồng lúa nước 3D dày đặc cấy hàng theo đúng ô thửa bàn cờ Bắc Bộ (sắc lúa chín vàng rơm trầm ấm xen lúa xanh đòng tự nhiên, mặt nước ruộng xâm xấp!)
  const nearPaddyRice = [];
  const cosField = Math.cos(0.46);
  const sinField = Math.sin(0.46);
  const hashPlot2D = (ix, iz) => {
    let px = (ix * 0.12334) % 1;
    let pz = (iz * 0.45621) % 1;
    if (px < 0) px += 1;
    if (pz < 0) pz += 1;
    const d = px * (px + 45.32) + pz * (pz + 45.32);
    const v = ((px + d) * (pz + d)) % 1;
    return v < 0 ? v + 1 : v;
  };
  let paddySeed = 1;
  for (let rx = -110; rx <= 120; rx += 2.28) {
    for (let rz = -88; rz <= 88; rz += 2.28) {
      paddySeed = (paddySeed * 1664525 + 1013904223) >>> 0;
      const jx = rx + (((paddySeed & 0xff) / 255) - 0.5) * 0.48;
      const jz = rz + ((((paddySeed >> 8) & 0xff) / 255) - 0.5) * 0.48;

      if (!isInsideCompactBasin(jx, jz, 3.5)) continue;
      if (isInsideVillagePeninsula(jx, jz)) continue;
      const rInf = getRiverDistanceInfo(jx, jz);
      if (rInf.dist < rInf.halfWidth + 2.4) continue;
      let insideAnyPond = false;
      for (const p of VILLAGE_PONDS) {
        if (p.cx > -500 && Math.hypot((jx - p.cx) / p.rx, (jz - p.cz) / p.rz) < 1.14) {
          insideAnyPond = true;
          break;
        }
      }
      if (insideAnyPond) continue;
      const gy = getTerrainElevation(jx, jz);
      if (gy < 0.05 || gy > 1.25) continue;
      if (!isRoadClearAt(jx, jz, 0.75)) continue;
      if (Math.hypot(jx - 90.0, jz + 31.0) < 7.2) continue;
      if (jx > 73.0 && jx < 92.0 && jz > -33.5 && jz < -24.5) continue;

      // Match exact rotated 22m x 17m paddy bund grid from terrainAndWater.js so raised earthen bund dikes stay cleanly visible!
      let fx = cosField * jx - sinField * jz;
      let fz = sinField * jx + cosField * jz;
      fx += Math.sin(fz * 0.022) * 4.5;
      fz += Math.cos(fx * 0.019) * 3.8;
      const cxId = Math.floor(fx / 22.0);
      const czId = Math.floor(fz / 17.0);
      const uCell = fx / 22.0 - cxId;
      const vCell = fz / 17.0 - czId;
      const edgeDist = Math.min(
        Math.min(uCell, 1.0 - uCell) * 22.0,
        Math.min(vCell, 1.0 - vCell) * 17.0
      );
      if (edgeDist < 0.62) continue;

      const hPlot = hashPlot2D(cxId, czId);
      // Natural muted botanical ripening palette (eliminates flat neon yellow/lime confetti!)
      const riceTint =
        hPlot < 0.38
          ? 0xdfd098 // Lúa mùa chín vàng rơm tự nhiên
          : hPlot < 0.68
            ? 0xc6cf8e // Lúa đỏ đuôi chuyển vàng dịu
            : hPlot < 0.88
              ? 0x94ba78 // Lúa trổ đòng xanh trầm Bắc Bộ
              : 0xa6c682; // Lúa xanh mướt cuối vụ

      const wSc = 2.38 + (((paddySeed >> 16) & 0x3f) / 63) * 0.42;
      const hSc = 0.88 + (((paddySeed >> 22) & 0x1f) / 31) * 0.22;
      nearPaddyRice.push({
        x: jx,
        y: gy - 0.025,
        z: jz,
        scale: 1.0,
        sx: wSc,
        sy: hSc,
        sz: wSc,
        ry: 0.46 + (((paddySeed >> 10) & 0xff) / 255 - 0.5) * 0.35, // Aligned along hand-transplanted plot rows!
        color: riceTint,
      });
    }
  }
  trackInstanced(
    'paddy-rice',
    'Khóm Lúa Nước Bắc Bộ (Canvas 2.5D)',
    'canvas:paddy-rice-25d',
    nearPaddyRice,
    { targetHeight: 0.94, castShadow: false, windHook },
    {
      category: 'CayCoi',
      yOffset: -0.03,
      afterLoad(grp) {
        grp.traverse((obj) => {
          obj.userData.skipGTAO = true;
        });
      },
    }
  );

  const eastScarecrowPos = ensureDryCoordinates(84.5, -14.5, 4.0);
  registry.withOwner('eco:bu-nhin-rom', () => {
    registry.addCircleCollider(eastScarecrowPos.x, eastScarecrowPos.z, 0.35);
  });
  track(() =>
    assetManager.createGroundedClone('scarecrow-v1-lod0.glb', { targetHeight: 1.9 }).then((sc) => {
      const sy = getTerrainElevation(eastScarecrowPos.x, eastScarecrowPos.z);
      sc.position.set(eastScarecrowPos.x, sy, eastScarecrowPos.z);
      sc.rotation.y = -0.6;
      registry.registerEditableEntity({
        id: 'eco:bu-nhin-rom',
        label: 'Bù Nhìn Rơm Cánh Đồng Đông',
        category: 'CanhQuan',
        object3D: sc,
        worldX: eastScarecrowPos.x,
        worldY: sy,
        worldZ: eastScarecrowPos.z,
        rotY: -0.6,
        scale: 1.0,
        autoGround: true,
        yOffset: 0.0,
      });
      return sc;
    })
  );

  trackInstanced(
    'log-pile',
    'Đống Củi Khô',
    'log-pile-v1-lod0.glb',
    [
      makeDryPlacement(-45.5, -3.5, 1.05, 0.5, -0.02),
      makeDryPlacement(-26.2, 34.8, 1.0, 1.9, -0.02),
      makeDryPlacement(61.4, 34.8, 1.0, 0.2, -0.02),
    ],
    { targetHeight: 1.05 },
    { category: 'CanhQuan', yOffset: -0.02, eagerRegister: true }
  );

  // =========================================================================
  // 8. ĐẠO CỤ PHỐ CHỢ QUÊ (`Road 1`: `[6..39, 2..19]`)
  // =========================================================================
  track(
    assetManager
      .createGroundedClone('frontier-notice-board-v1-lod0.glb', { targetHeight: 2.15 })
      .then((board) => {
        const x = 6.5;
        const z = -3.8;
        const by = getTerrainElevation(x, z) - 0.02;
        board.position.set(x, by, z);
        board.rotation.y = -26.5 * DEG2RAD;
        registry.withOwner('eco:bang-tin-cho', () => {
          registry.addOrientedBoxCollider(x, z, 1.6, 0.6, -26.5 * DEG2RAD);
        });
        registry.registerEditableEntity({
          id: 'eco:bang-tin-cho',
          label: 'Bảng Tin Phố Chợ Quê',
          category: 'CanhQuan',
          object3D: board,
          worldX: x,
          worldY: by,
          worldZ: z,
          rotY: -26.5 * DEG2RAD,
          scale: 1.0,
          autoGround: true,
          yOffset: -0.02,
        });
        return board;
      })
  );

  const producePlacements = [
    makeDryPlacement(8.2, 5.6, 0.96, -26.5 * DEG2RAD + Math.PI, 0.02, 3.0),
    makeDryPlacement(20.4, 12.0, 0.96, -26.5 * DEG2RAD + Math.PI, 0.02, 3.0),
    makeDryPlacement(30.2, 17.6, 0.96, -26.5 * DEG2RAD + Math.PI, 0.02, 3.0),
  ];
  trackInstanced(
    'produce-display',
    'Sạp Nông Sản Chợ Quê',
    'produce-display-v2-lod0.glb',
    producePlacements,
    { targetHeight: 1.12 },
    {
      category: 'CanhQuan',
      yOffset: 0.02,
      eagerRegister: true,
      prefabType: 'sap-hang-cho',
    }
  );

  track(() =>
    assetManager
      .createGroundedClone('laden-wooden-handcart-v1-lod0.glb', { targetHeight: 1.08 })
      .then((cart) => {
        const x = 18.8;
        const z = 6.2;
        const cy = getTerrainElevation(x, z) + 0.02;
        cart.position.set(x, cy, z);
        cart.rotation.y = 1.12;
        registry.withOwner('eco:xe-keo-go', () => {
          registry.addOrientedBoxCollider(x, z, 1.85, 1.15, 1.12);
        });
        const cartEntry = registry.registerEditableEntity({
          id: 'eco:xe-keo-go',
          label: 'Xe Kéo Gỗ Chở Hàng Phố Chợ',
          category: 'CanhQuan',
          object3D: cart,
          worldX: x,
          worldY: cy,
          worldZ: z,
          rotY: 1.12,
          scale: 1.0,
          autoGround: true,
          yOffset: 0.02,
          prefabType: 'xe-keo',
        });
        registry.registerDynamicProp(cartEntry, 0.95);
        return cart;
      })
  );

  const troughPos = ensureDryCoordinates(58.5, 48.6, 3.5);
  registry.withOwner('eco:mang-nuoc', () => {
    registry.addOrientedBoxCollider(troughPos.x, troughPos.z, 1.55, 0.68, 0.35);
  });
  track(
    assetManager
      .createGroundedClone('frontier-water-trough-v1-lod0.glb', { targetHeight: 0.65 })
      .then((trough) => {
        const ty = getTerrainElevation(troughPos.x, troughPos.z) - 0.02;
        trough.position.set(troughPos.x, ty, troughPos.z);
        trough.rotation.y = 0.35;
        registry.registerEditableEntity({
          id: 'eco:mang-nuoc',
          label: 'Máng Nước Gỗ Vườn Đông Nam',
          category: 'CanhQuan',
          object3D: trough,
          worldX: troughPos.x,
          worldY: ty,
          worldZ: troughPos.z,
          rotY: 0.35,
          scale: 1.0,
          autoGround: true,
          yOffset: -0.02,
        });
        return trough;
      })
  );

  // =========================================================================
  // 9. VÒNG DÃY NÚI ĐÁ VÔI BẮC BỘ THU HẸP BAO SÁT QUANH THUNG LŨNG LÀNG (`~270m × 226m`)
  // =========================================================================
  const ridgeSpots = [];
  const mCfg = COMPACT_VALLEY_CONFIG.mountainRim;
  for (let i = 0; i < mCfg.count; i++) {
    const a = (i / mCfg.count) * Math.PI * 2;
    const radJitter = (i % 2 === 0 ? 1.0 : 0.965);
    const mx = mCfg.cx + Math.cos(a) * mCfg.rx * radJitter;
    const mz = mCfg.cz + Math.sin(a) * mCfg.rz * radJitter;
    // Align ridge length (local X) tangent to the perimeter ellipse
    const tanYaw = Math.atan2(-mCfg.rz * Math.cos(a), -mCfg.rx * Math.sin(a));
    ridgeSpots.push({
      x: mx,
      y: mCfg.baseY - (i % 3) * 0.35,
      z: mz,
      scale: 1.0,
      sx: 0.56 + (i % 3) * 0.04,
      sy: 1.38 + ((i * 7) % 4) * 0.14,
      sz: 0.48 + (i % 2) * 0.06,
      ry: tanYaw + ((i % 2) - 0.5) * 0.08,
    });
  }
  // Low staggered karst foothills at 6 scenic corners so valley walls feel naturally layered
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2 + 0.32;
    const mx = mCfg.cx + Math.cos(a) * (mCfg.rx - 12.5);
    const mz = mCfg.cz + Math.sin(a) * (mCfg.rz - 11.0);
    const tanYaw = Math.atan2(-mCfg.rz * Math.cos(a), -mCfg.rx * Math.sin(a));
    ridgeSpots.push({
      x: mx,
      y: mCfg.baseY - 0.6,
      z: mz,
      scale: 1.0,
      sx: 0.38 + (k % 2) * 0.05,
      sy: 0.86 + (k % 3) * 0.12,
      sz: 0.40,
      ry: tanYaw + 0.12,
    });
  }
  trackInstanced(
    'mountain-ridge',
    'Dãy Núi Đá Vôi Bao Quanh Làng',
    'mountain-ridge-v1-lod0.glb',
    ridgeSpots,
    { targetHeight: mCfg.targetHeight, castShadow: false, receiveShadow: false, chunkSize: 0 },
    { category: 'CanhQuan', autoGround: false, yOffset: mCfg.baseY, eagerRegister: true, prefabType: 'nui-da-voi-thu-hep' }
  );

  const oppBankRock1 = ensureDryCoordinates(-15.8, 53.6, 3.6);
  const oppBankRock2 = ensureDryCoordinates(-27.6, 48.8, 3.6);
  registry.withOwner('eco:da-bo-nam', () => {
    registry.addCircleCollider(oppBankRock1.x, oppBankRock1.z, 0.82);
  });
  track(() =>
    assetManager
      .createGroundedClone('limestone-boulder-large-v1-lod0.glb', { targetHeight: 1.45 })
      .then((b) => {
        const by = getTerrainElevation(oppBankRock1.x, oppBankRock1.z) - 0.06;
        b.position.set(oppBankRock1.x, by, oppBankRock1.z);
        registry.registerEditableEntity({
          id: 'eco:da-bo-nam',
          label: 'Tảng Đá Vôi Lớn Bờ Sông Nam',
          category: 'CanhQuan',
          object3D: b,
          worldX: oppBankRock1.x,
          worldY: by,
          worldZ: oppBankRock1.z,
          rotY: 0,
          scale: 1.0,
          autoGround: true,
          yOffset: -0.06,
          prefabType: 'tang-da',
        });
        registry.registerWalkableMesh('eco:da-bo-nam', b);
        return b;
      })
  );
  const smallLimestoneSpots = [
    makeDryPlacement(oppBankRock1.x + 2.8, oppBankRock1.z + 1.0, 1.15, 0.4, -0.04, 3.2),
    makeDryPlacement(oppBankRock2.x, oppBankRock2.z, 1.1, 1.3, -0.04, 3.2),
    makeDryPlacement(-67.5, -5.5, 1.05, 2.1, -0.04, 2.8),
    // Natural village limestone accents along banyan roots, pond embankments, bamboo groves, walls & road shoulders
    makeDryPlacement(10.8, 59.8, 0.95, 0.7, -0.05, 2.4),
    makeDryPlacement(20.6, 55.4, 1.05, 1.8, -0.05, 2.4),
    makeDryPlacement(6.2, 50.8, 0.88, 2.5, -0.05, 2.4),
    makeDryPlacement(-17.8, -8.4, 0.92, 0.9, -0.05, 2.4),
    makeDryPlacement(-25.4, -19.2, 0.98, 1.6, -0.05, 2.4),
    makeDryPlacement(5.4, -11.6, 0.90, 2.2, -0.05, 2.4),
    makeDryPlacement(36.2, -14.8, 1.08, 0.5, -0.05, 2.2),
    makeDryPlacement(49.5, -17.4, 1.12, 1.4, -0.05, 2.2),
    makeDryPlacement(63.8, -8.2, 1.04, 2.6, -0.05, 2.2),
    makeDryPlacement(41.5, -27.8, 0.96, 1.1, -0.05, 2.2),
    makeDryPlacement(56.2, -31.5, 1.06, 2.0, -0.05, 2.2),
    makeDryPlacement(-19.5, 14.2, 0.92, 0.8, -0.05, 2.4),
    makeDryPlacement(-29.8, 22.8, 0.95, 1.9, -0.05, 2.4),
    makeDryPlacement(-38.6, 28.4, 1.04, 2.7, -0.05, 2.4),
    makeDryPlacement(-44.8, 36.2, 1.10, 0.6, -0.05, 2.4),
    makeDryPlacement(-55.4, -2.2, 1.08, 1.5, -0.05, 2.4),
    makeDryPlacement(13.6, 17.8, 0.88, 2.1, -0.05, 2.4),
    makeDryPlacement(8.8, 30.6, 0.94, 0.4, -0.05, 2.4),
    makeDryPlacement(36.8, 38.6, 0.96, 1.7, -0.05, 2.4),
    makeDryPlacement(57.2, 23.4, 0.92, 2.3, -0.05, 2.4),
    makeDryPlacement(74.8, 16.4, 1.08, 1.2, -0.05, 2.0),
    makeDryPlacement(41.2, 58.6, 1.04, 0.9, -0.05, 2.0),
    makeDryPlacement(51.8, 63.2, 1.12, 2.4, -0.05, 2.0),
    makeDryPlacement(-15.6, -38.8, 0.96, 1.3, -0.05, 2.4),
    makeDryPlacement(6.4, -37.2, 0.94, 2.8, -0.05, 2.4),
  ].filter((p) => isRoadClearAt(p.x, p.z, 0.55));
  trackInstanced(
    'limestone-small',
    'Tảng Đá Vôi Nhỏ Ven Làng & Bờ Ao',
    'limestone-boulder-small-v1-lod0.glb',
    smallLimestoneSpots,
    { targetHeight: 0.72 },
    { category: 'CanhQuan', yOffset: -0.04 }
  );

  // Thảm cỏ dại, cỏ ba lá, dương xỉ & hoa dại dày dặn tự nhiên trên khắp bán đảo làng & bờ ruộng
  const meadowGrassList = [];
  const cloverList = [];
  const fernList = [];
  const wildflowerList = [];

  for (let s = 1; s <= 2650; s++) {
    const rx = (((s * 73856093) >>> 0) % 18200) / 100 - 86;
    const rz = (((s * 19349663) >>> 0) % 15400) / 100 - 70;
    if (!isInsideCompactBasin(rx, rz, -2.0)) continue;
    if (!isStrictDrySpot(rx, rz, 1.9, 1.07)) continue;
    const scVal = 1.02 + (s % 5) * 0.15;
    const plantRad = s % 6 === 0 ? 0.56 * scVal : 0.42 * scVal;
    if (!tryClaimNaturalFoliageSpot(rx, rz, plantRad, 0.28)) continue;

    const item = {
      x: rx,
      y: getTerrainElevation(rx, rz) - 0.02,
      z: rz,
      scale: scVal,
      ry: s * 1.7,
    };
    if (s % 6 === 0) fernList.push(item);
    else if (s % 4 === 0) cloverList.push(item);
    else if (s % 5 === 0) wildflowerList.push(item);
    else meadowGrassList.push(item);
  }

  // Patchy discontinuous grass clusters from centralized `ROADSIDE_GRASS_CLUSTERS` config (100% filtered against courtyards & peers!)
  ROADSIDE_GRASS_CLUSTERS.forEach(([gx, gz, sc], gi) => {
    if (!isStrictDrySpot(gx, gz, 2.0, 1.12)) return;
    const effScale = sc * 1.18;
    if (!tryClaimNaturalFoliageSpot(gx, gz, Math.max(0.38, 0.42 * effScale), 0.25)) return;
    meadowGrassList.push({
      x: gx,
      y: getTerrainElevation(gx, gz) - 0.02,
      z: gz,
      scale: effScale,
      ry: gi * 1.35,
    });
  });

  trackInstanced(
    'meadow-grass',
    'Bụi Cỏ Dại Ven Làng',
    'meadow-grass-patch-v1-lod0.glb',
    meadowGrassList,
    { targetHeight: 0.56, castShadow: false, windHook },
    { category: 'CayCoi', yOffset: -0.02 }
  );
  trackInstanced(
    'clover',
    'Thảm Cỏ Ba Lá',
    'clover-patch-v1-lod0.glb',
    cloverList,
    { targetHeight: 0.28, castShadow: false },
    { category: 'CayCoi', yOffset: -0.02 }
  );
  trackInstanced(
    'fern',
    'Khóm Dương Xỉ Đồng Nội',
    'bracken-fern-v1-lod0.glb',
    fernList,
    { targetHeight: 0.78, castShadow: false, windHook },
    { category: 'CayCoi', yOffset: -0.02 }
  );
  trackInstanced(
    'wildflower',
    'Khóm Hoa Dại Quê',
    'wildflower-patch-v1-lod0.glb',
    wildflowerList,
    { targetHeight: 0.52, castShadow: false, windHook },
    { category: 'CayCoi', yOffset: -0.02 }
  );

  // =========================================================================
  // 10. ĐÀN 9 TRÂU NƯỚC (`buffaloes` TỪ `Lang_Vu_Dai_Reality`) & 4 LỢN QUÊ (`pig-v1-lod0.glb`)
  // =========================================================================
  const CURATED_PASTURE_BUFFALOES = [
    [82.5, 5.5],
    [79.0, -16.5],
    [84.0, -4.5],
    [57.5, 53.5],
    [76.5, 36.5],
    [66.5, -45.5],
    [-34.5, -52.5],
    [16.5, -46.5],
    [85.5, 19.5],
  ];
  KHUNG_MAP_SKELETON.buffaloes.forEach((bf, bIdx) => {
    const spot = CURATED_PASTURE_BUFFALOES[bIdx % CURATED_PASTURE_BUFFALOES.length];
    const { x: bx, z: bz } = ensureDryCoordinates(spot[0], spot[1], 3.8);
    const ry = ((bIdx * 1.37) % (Math.PI * 2)) - Math.PI;
    const buffId = `eco:trau-nuoc-${bIdx}`;
    registry.withOwner(buffId, () => {
      registry.addCircleCollider(bx, bz, 1.08);
    });
    track(() =>
      assetManager
        .createGroundedClone('domestic-water-buffalo.glb', { targetHeight: 1.52 })
        .then((buff) => {
          const by = getTerrainElevation(bx, bz) - 0.02;
          buff.position.set(bx, by, bz);
          buff.rotation.y = ry;
          registry.registerEditableEntity({
            id: buffId,
            label: `Trâu Nước Đồng Quê #${bIdx + 1}`,
            category: 'NhanVat',
            object3D: buff,
            worldX: bx,
            worldY: by,
            worldZ: bz,
            rotY: ry,
            scale: 1.0,
            autoGround: true,
            yOffset: -0.02,
            prefabType: 'trau-nuoc',
          });
          return buff;
        })
    );
  });

  const pigConfigs = [
    { x: -29.5, z: 25.0, ry: 0.6, clipName: 'root' },
    { x: -30.6, z: 23.8, ry: -1.1, clipName: 'idle' },
    { x: 50.5, z: 42.5, ry: 1.8, clipName: 'root' },
    { x: 16.5, z: 4.5, ry: -0.5, clipName: 'walk', walkRadius: 1.4 },
  ];
  const walkingPigs = [];
  pigConfigs.forEach((pc, idx) => {
    const pigId = `eco:lon-que-${idx}`;
    if (!pc.walkRadius) {
      registry.withOwner(pigId, () => {
        registry.addCircleCollider(pc.x, pc.z, 0.38);
      });
    }
    track(() =>
      assetManager
        .createAnimatedClone('pig-v1-lod0.glb', { targetHeight: 0.72 })
        .then(({ wrapper, animations, root: skRoot }) => {
          const py = getTerrainElevation(pc.x, pc.z);
          wrapper.position.set(pc.x, py, pc.z);
          wrapper.rotation.y = pc.ry;

          if (animations.length > 0) {
            const mixer = new THREE.AnimationMixer(skRoot);
            const chosen =
              animations.find((a) => a.name.toLowerCase().includes(pc.clipName)) || animations[0];
            const action = mixer.clipAction(chosen);
            action.time = idx * 0.7;
            action.play();
            registerEcoMixer(mixer, wrapper, 40.0, 15.0);
          }

          let wpRecord = null;
          if (pc.walkRadius) {
            wpRecord = {
              mesh: wrapper,
              cx: pc.x,
              cz: pc.z,
              r: pc.walkRadius,
              angle: idx,
              deleted: false,
            };
            walkingPigs.push(wpRecord);
          }

          registry.registerEditableEntity({
            id: pigId,
            label: `Đàn Lợn Quê #${idx + 1}`,
            category: 'NhanVat',
            object3D: wrapper,
            worldX: pc.x,
            worldY: py,
            worldZ: pc.z,
            rotY: pc.ry,
            scale: 1.0,
            autoGround: true,
            yOffset: 0.0,
            onTransform(entry) {
              if (wpRecord) {
                wpRecord.cx = entry.x;
                wpRecord.cz = entry.z;
                wpRecord.deleted = entry.deleted;
              }
            },
          });
          return wrapper;
        })
    );
  });

  const npcSystem = createVillageNpcSystem({ root, assetManager, registry, track, trackActor });
  const {
    riggedStoryNpcs,
    attachNpcGroundContactShadow,
    buildHangingBambooLantern,
    spawnAmbientRiggedVillager,
  } = npcSystem;

  // =========================================================================
  // 11B. CẬU VÀNG NGỒI HÚT STING DÂU ĐỎ TẠI SÂN NHÀ LÃO HẠC (`KHU IX`)
  //      & ĐÀN 6 CHÚ CHÓ CỎ BẮC BỘ CANH CỔNG / TUẦN NGÕ KHẮP LÀNG VŨ ĐẠI!
  // =========================================================================
  const activeVillageDogs = [];
  // Pre-warmed rice-ball dog bait mesh (`visible = true` underground at boot -> `+0` runtime shader compiles!)
  const dogBaitMat = new THREE.MeshStandardMaterial({
    color: 0xefe2c0,
    roughness: 0.88,
    metalness: 0.0,
  });
  const dogBaitMesh = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), dogBaitMat);
  dogBaitMesh.name = 'Nam_Com_Ba_Cho_Bait';
  dogBaitMesh.position.set(-61.5, -12.0, -7.3);
  dogBaitMesh.visible = true;
  root.add(dogBaitMesh);
  const activeDogBait = {
    active: false,
    x: -61.5,
    y: -12.0,
    z: -7.3,
    timer: 0,
  };

  function throwDogBait(originOrBaitX, originOrBaitZ, thirdArg = 24.0, fourthArg = undefined) {
    if (!Number.isFinite(originOrBaitX) || !Number.isFinite(originOrBaitZ)) {
      return { ok: false, luredDogs: 0 };
    }
    let bx = originOrBaitX;
    let bz = originOrBaitZ;
    let durationSec = 24.0;
    if (fourthArg !== undefined && Number.isFinite(fourthArg)) {
      const len = Math.hypot(thirdArg, fourthArg);
      const nx = len > 1e-4 ? thirdArg / len : 0;
      const nz = len > 1e-4 ? fourthArg / len : -1;
      bx = originOrBaitX + nx * 3.8;
      bz = originOrBaitZ + nz * 3.8;
    } else if (Number.isFinite(thirdArg) && thirdArg > 1.5) {
      durationSec = thirdArg;
    }
    const terrY = getTerrainElevation(bx, bz);
    const by = registry ? registry.getSurfaceElevation(bx, bz, terrY) : terrY;

    activeDogBait.active = true;
    activeDogBait.x = bx;
    activeDogBait.y = by + 0.08;
    activeDogBait.z = bz;
    activeDogBait.timer = durationSec;
    dogBaitMesh.position.set(bx, by + 0.08, bz);

    const luredDogs = lureDogs(activeVillageDogs, registry, bx, by, bz, durationSec);
    return { ok: true, x: bx, y: by, z: bz, luredDogs, durationSec };
  }
  if (registry) {
    registry.throwDogBait = throwDogBait;
  }
  const cauVangBrainState = {
    holder: null,
    entry: null,
    baseX: 49.2,
    baseY: 0,
    baseZ: 31.8,
    baseRotY: -32.0 * DEG2RAD,
    voicePos: { x: 49.2, y: 0.45, z: 31.8 },
    nextRadarWarnAt: 0,
    lastState: 'ally_idle',
    radarTriggeredCount: 0,
    currentOffsetYawDeg: 0,
  };
  {
    const cvX = 49.2;
    const cvZ = 31.8;
    const cvRot = -32.0 * DEG2RAD;
    const cvBaseY = registry.getSurfaceElevation(cvX, cvZ, getTerrainElevation(cvX, cvZ));
    const cauVangHolder = new THREE.Group();
    cauVangBrainState.holder = cauVangHolder;
    cauVangBrainState.baseY = cvBaseY;
    cauVangBrainState.voicePos.y = cvBaseY + 0.45;
    cauVangHolder.name = 'Cau_Vang_Cheems_Hut_Sting_Dau_Do';
    cauVangHolder.userData.hasExplicitLod = true;
    cauVangHolder.userData.isDynamicEco = true;
    installVisibilityGatedMatrixWorld(cauVangHolder);
    cauVangHolder.position.set(cvX, cvBaseY, cvZ);
    cauVangHolder.rotation.y = cvRot;
    root.add(cauVangHolder);
    attachNpcGroundContactShadow(cauVangHolder, 0.36, 0.62);

    registry.withOwner('eco:cau-vang-sting', () => {
      registry.addCircleCollider(cvX, cvZ, 0.32);
      registry.addNpc({
        id: 'npc-cau-vang',
        localOnly: true,
        pos: new THREE.Vector3(cvX, cvBaseY + 0.52, cvZ),
        radius: 3.6,
        prompt: 'Hỏi thăm Cậu Vàng đang ngồi lim dim hút Sting dâu đỏ',
        speaker: 'Cậu Vàng (Thần Khuyển Nhà Lão Hạc)',
        role: 'Idol Cheems Sân Phơi Thóc Khu IX',
        lines: [
          'Gâu... sụp sụp! Ơ anh Chí mới mãn hạn bảy năm tù về đấy à?! Cả làng đang gõ mõ tre lùng bắt anh vụ xác Lý Cường ngoài Lò Gạch Cũ, còn tôi cứ ngồi hiên nhà làm chai Sting dâu đỏ ướp sương đêm canh vườn cho cụ Hạc đã!',
          'Sụp... khà! Muốn rửa oan trước khi trời sáng thì anh Chí nhớ bấm [E] mở cửa từng căn nhà tìm văn tự máu, cần lẩn trốn tuần đinh thì bấm [C] cúi thấp người chui qua vòm gạch nhé!',
          'Gâu gâu! Cẩn thận hai con chó săn canh trước Cổng Tam Quan nhà cụ Bá Kiến đấy — thấy anh Chí mò vào đòi nợ máu là chúng sủa vang cả xóm cho coi!',
        ],
        onTalk: () => {
          audio?.playStingSlurp?.({ x: cvX, y: cvBaseY + 0.45, z: cvZ });
        },
      });
    });

    const cvEntry = registry.registerEditableEntity({
      id: 'eco:cau-vang-sting',
      label: 'Cậu Vàng Ngồi Hút Sting Dâu Đỏ (Nhà Lão Hạc)',
      category: 'NhanVat',
      object3D: cauVangHolder,
      worldX: cvX,
      worldY: cvBaseY,
      worldZ: cvZ,
      rotY: cvRot,
      scale: 1.0,
      autoGround: true,
      yOffset: cvBaseY - getTerrainElevation(cvX, cvZ),
      prefabType: 'cau-vang-sting',
    });
    cauVangBrainState.entry = cvEntry;

    track(
      () =>
        assetManager
          .createAnimatedClone('/models/custom/cau_vang_cheems_sting.glb?v=6', { targetHeight: 0.66 })
          .then(({ wrapper, animations, root: skRoot }) => {
            cauVangHolder.add(wrapper);
            if (animations && animations.length > 0) {
              const mixer = new THREE.AnimationMixer(skRoot);
              const clip =
                animations.find((a) => /sip|sting|idle/i.test(a.name)) || animations[0];
              const act = mixer.clipAction(clip);
              act.play();
              registerEcoMixer(mixer, cauVangHolder, 40.0, 15.0);
            }
            soloEcoLodList.push({
              obj: cauVangHolder,
              cx: cvX,
              cy: cvBaseY,
              cz: cvZ,
              maxDistSq: 38 * 38,
              aerialMaxDistSq: 8100.0,
              entry: cvEntry,
              isMicroLod: false,
              isSubHorizon: true,
              horizRadius: 0.75,
            });
            return cauVangHolder;
          }),
      true
    );

    const villageDogSpecs = [
      {
        id: 'eco:cho-co-0',
        label: 'Chó Vàng Lưng Tro Canh Cổng Tam Quan Bá Kiến #1',
        x: -21.2,
        z: -13.4,
        rotY: 65.0 * DEG2RAD,
        clip: 'sit_guard',
        guardBark: true,
        scale: 1.04,
      },
      {
        id: 'eco:cho-co-1',
        label: 'Chó Cỏ Tai Vểnh Canh Cổng Tam Quan Bá Kiến #2',
        x: -24.6,
        z: -19.8,
        rotY: 54.0 * DEG2RAD,
        clip: 'sit_guard',
        guardBark: true,
        scale: 0.98,
      },
      {
        id: 'eco:cho-co-2',
        label: 'Chó Ta Nằm Canh Sân Gạch Nhà Ông Giáo',
        x: 4.8,
        z: 22.4,
        rotY: 63.5 * DEG2RAD,
        clip: 'sit_guard',
        guardBark: false,
        scale: 0.95,
      },
      {
        id: 'eco:cho-co-3',
        label: 'Chó Cỏ Đánh Hơi Quán Nước Đầu Làng',
        x: 22.6,
        z: 51.4,
        rotY: -1.78,
        clip: 'trot_patrol',
        guardBark: false,
        scale: 1.0,
        speed: 1.32,
        waypoints: [
          [22.6, 51.4],
          [27.8, 50.8],
          [21.4, 58.2],
          [15.7, 61.4],
          [12.98, 54.74],
          [17.8, 52.8],
        ],
      },
      {
        id: 'eco:cho-co-4',
        label: 'Chó Cỏ Chạy Tuần Ngõ Gạch Phố Chợ',
        x: 12.8,
        z: 7.0,
        rotY: 0.45,
        clip: 'trot_patrol',
        guardBark: false,
        scale: 0.96,
        speed: 1.42,
        waypoints: [
          [12.8, 7.0],
          [19.44, 7.8],
          [26.31, 11.26],
          [33.36, 16.13],
          [26.31, 11.26],
          [19.44, 7.8],
          [12.75, 4.5],
          [11.0, 3.6],
        ],
      },
      {
        id: 'eco:cho-co-5',
        label: 'Chó Cỏ Chạy Rông Ngõ Đất Xóm Nghèo',
        x: -21.6,
        z: 16.6,
        rotY: 2.35,
        clip: 'trot_patrol',
        guardBark: false,
        scale: 0.94,
        speed: 1.34,
        waypoints: [
          [-21.6, 16.6],
          [-28.2, 20.8],
          [-33.8, 25.4],
          [-38.6, 31.2],
          [-33.8, 25.4],
          [-28.2, 20.8],
          [-20.6, 18.2],
        ],
      },
      {
        id: 'eco:cho-co-6',
        label: 'Chó Săn Đánh Hơi Vườn Chuối Sau Nhà Ngang Bá Kiến',
        x: -42.0,
        z: -17.4,
        rotY: 2.45,
        clip: 'trot_patrol',
        guardBark: true,
        scale: 1.05,
        speed: 1.38,
        waypoints: [
          [-42.0, -17.4],
          [-38.6, -21.2],
          [-43.4, -26.2],
          [-45.2, -21.0],
        ],
      },
    ];

    villageDogSpecs.forEach((ds, dIdx) => {
      const baseTerr = getTerrainElevation(ds.x, ds.z);
      const dogY = registry.getSurfaceElevation(ds.x, ds.z, baseTerr);
      const dogHolder = new THREE.Group();
      dogHolder.name = `Cho_Co_Bac_Bo_${dIdx}`;
      dogHolder.userData.hasExplicitLod = true;
      dogHolder.userData.isDynamicEco = true;
      installVisibilityGatedMatrixWorld(dogHolder);
      dogHolder.position.set(ds.x, dogY, ds.z);
      dogHolder.rotation.y = ds.rotY;
      dogHolder.scale.setScalar(ds.scale || 1.0);
      root.add(dogHolder);
      attachNpcGroundContactShadow(dogHolder, 0.34, 0.56);

      if (!ds.waypoints) {
        registry.withOwner(ds.id, () => {
          registry.addCircleCollider(ds.x, ds.z, 0.28);
        });
      }

      let loopSpanMeters = 0;
      if (Array.isArray(ds.waypoints) && ds.waypoints.length >= 2) {
        for (let wi = 0; wi < ds.waypoints.length; wi++) {
          for (let wj = wi + 1; wj < ds.waypoints.length; wj++) {
            const dSpan = Math.hypot(
              ds.waypoints[wj][0] - ds.waypoints[wi][0],
              ds.waypoints[wj][1] - ds.waypoints[wi][1]
            );
            if (dSpan > loopSpanMeters) loopSpanMeters = dSpan;
          }
        }
      }

      const initWpIdx = Array.isArray(ds.waypoints) && ds.waypoints.length > 1 ? 1 : 0;
      if (Array.isArray(ds.waypoints) && ds.waypoints.length > 1) {
        const firstNext = ds.waypoints[initWpIdx];
        dogHolder.rotation.y = Math.atan2(firstNext[0] - ds.x, firstNext[1] - ds.z);
      }

      const dogRec = {
        id: ds.id,
        holder: dogHolder,
        entry: null,
        x: ds.x,
        y: dogY,
        z: ds.z,
        baseRotY: ds.rotY,
        guardBark: Boolean(ds.guardBark),
        nextBarkAt: 2.5 + dIdx * 2.2,
        nextAlarmBarkAt: 0,
        lastBrainState: 'calm',
        alarmCount: 0,
        lastAlarmAt: -999,
        waypoints: ds.waypoints || null,
        wpIdx: initWpIdx,
        wpVisitedCount: 0,
        sniffPauseTimer: 0,
        curSpeed: 0,
        speed: ds.speed || 1.35,
        loopSpanMeters,
        baseAnimScale: 0.94 + (dIdx % 3) * 0.06,
        trotAction: null,
        sniffAction: null,
        pinned: false,
        baitEatTimer: 0,
        baitTargetX: ds.x,
        baitTargetZ: ds.z,
      };
      activeVillageDogs.push(dogRec);

      const dogEntry = registry.registerEditableEntity({
        id: ds.id,
        label: ds.label,
        category: 'NhanVat',
        object3D: dogHolder,
        worldX: ds.x,
        worldY: dogY,
        worldZ: ds.z,
        rotY: ds.rotY,
        scale: ds.scale || 1.0,
        autoGround: true,
        yOffset: dogY - baseTerr,
        prefabType: 'cho-co-bac-bo',
        onTransform(ent) {
          dogRec.x = ent.x;
          dogRec.y = ent.y;
          dogRec.z = ent.z;
          dogRec.pinned =
            ent.deleted || Math.hypot(ent.x - ent.initX, ent.z - ent.initZ) > 0.35;
        },
      });

      dogRec.entry = dogEntry;

      track(
        () =>
          assetManager
            .createAnimatedClone('/models/custom/cho_co_lang_vu_dai_rigged.glb?v=6', {
              targetHeight: 0.64,
            })
            .then(({ wrapper, animations, root: skRoot }) => {
              dogHolder.add(wrapper);
              if (animations && animations.length > 0) {
                const mixer = new THREE.AnimationMixer(skRoot);
                const chosen =
                  animations.find((a) => a.name.toLowerCase().includes(ds.clip)) || animations[0];
                const act = mixer.clipAction(chosen);
                act.time = dIdx * 0.43;
                act.timeScale = dogRec.baseAnimScale;
                act.play();
                if (dogRec.waypoints) {
                  dogRec.trotAction = act;
                  const sniffClip = animations.find((a) =>
                    a.name.toLowerCase().includes('sniff_idle')
                  );
                  if (sniffClip && sniffClip !== chosen) {
                    const sniffAct = mixer.clipAction(sniffClip);
                    sniffAct.time = dIdx * 0.29;
                    sniffAct.setEffectiveWeight(0.0);
                    sniffAct.play();
                    dogRec.sniffAction = sniffAct;
                  }
                }
                registerEcoMixer(mixer, dogHolder, 40.0, 15.0);
              }
              soloEcoLodList.push({
                obj: dogHolder,
                cx: ds.x,
                cy: dogY,
                cz: ds.z,
                maxDistSq: 38 * 38,
                aerialMaxDistSq: 8100.0,
                entry: dogEntry,
                isMicroLod: false,
                isSubHorizon: true,
                horizRadius: 0.7,
              });
              return dogHolder;
            }),
        true
      );
    });
  }

  // =========================================================================
  // 12. CHI TIẾT HOÀN THIỆN HỒN QUÊ BẮC BỘ (LỐI ĐÁ MIẾU CỔ, BẾN GIẾNG, BÙ NHÌN, DÂN LÀNG)
  // =========================================================================
  // 12A. Phiến đá xanh bước dạo dẫn thẳng từ cuối đường gạch `(25.2, -50.2)` lên Miếu Thổ Thần Cổ `(24.5, -58.5)` & quanh Giếng Làng `(3.2, -9.8)`
  const steppingStonePts = [
    makeDryPlacement(25.1, -51.4, 1.15, 0.08, 0.014, 4.0),
    makeDryPlacement(24.9, -52.7, 1.12, -0.06, 0.014, 4.0),
    makeDryPlacement(24.8, -54.0, 1.15, 0.05, 0.014, 4.0),
    makeDryPlacement(24.7, -55.3, 1.12, -0.04, 0.014, 4.0),
    makeDryPlacement(1.2, -8.6, 1.1, 0.35, 0.012, 4.0),
    makeDryPlacement(-0.1, -7.8, 1.12, 0.42, 0.012, 4.0),
  ];
  trackInstanced(
    'shrine-stepping-stones',
    'Phiến Đá Bước Dạo Miếu & Giếng',
    'granite-stepping-stone-1-v1-lod0.glb',
    steppingStonePts,
    { targetHeight: 0.12 },
    { category: 'CanhQuan', yOffset: 0.012, eagerRegister: true, prefabType: 'da-buoc-chan' }
  );

  // 12B. Cụm đá rêu cổ kính quanh Miếu Thổ Thần, bờ Ao Đình, Cổng Làng, Xóm Nghèo & Lò Gạch Cũ
  const mossyRockSpots = [
    makeDryPlacement(18.2, -56.5, 1.05, 0.4, -0.04, 3.2),
    makeDryPlacement(31.2, -58.2, 1.0, 1.7, -0.04, 3.2),
    makeDryPlacement(11.6, 58.6, 0.98, 1.1, -0.04, 2.4),
    makeDryPlacement(19.8, 56.2, 1.04, 2.3, -0.04, 2.4),
    makeDryPlacement(4.8, -11.2, 0.94, 0.8, -0.04, 2.4),
    makeDryPlacement(36.8, -7.8, 1.06, 1.9, -0.04, 2.0),
    makeDryPlacement(47.2, -16.8, 1.10, 0.5, -0.04, 2.0),
    makeDryPlacement(62.4, -12.6, 1.02, 2.6, -0.04, 2.0),
    makeDryPlacement(74.2, 13.8, 1.05, 1.4, -0.04, 2.0),
    makeDryPlacement(42.5, 59.8, 1.04, 2.1, -0.04, 2.0),
    makeDryPlacement(-57.6, -12.4, 1.12, 0.7, -0.04, 2.4),
    makeDryPlacement(-42.4, 29.8, 1.02, 1.8, -0.04, 2.4),
    makeDryPlacement(-22.8, 51.8, 1.08, 2.5, -0.04, 2.4),
    makeDryPlacement(-26.8, -22.4, 0.96, 1.2, -0.04, 2.4),
  ].filter((p) => isRoadClearAt(p.x, p.z, 0.6));
  trackInstanced(
    'shrine-moss-rocks',
    'Cụm Đá Rêu Cổ Quanh Làng & Bờ Ao',
    'mossy-rocks-v1-lod0.glb',
    mossyRockSpots,
    { targetHeight: 0.68 },
    { category: 'CanhQuan', yOffset: -0.04, eagerRegister: true, prefabType: 'cum-da-reu' }
  );

  // 12C. Cọc gốc cây cổ thụ neo thuyền bên bờ bến sông (cách xa Cổng Làng & bến đá >6m)
  trackInstanced(
    'river-mooring-stumps',
    'Gốc Cây Cổ Neo Đò Bến Nước',
    'tree-stump-v1-lod0.glb',
    [
      makeBankEdgePlacement(21.2, 71.2, 0.95, 0.5, -0.03),
      makeBankEdgePlacement(-43.8, 43.5, 0.92, 1.6, -0.03),
    ],
    { targetHeight: 0.68 },
    { category: 'CanhQuan', yOffset: -0.03, eagerRegister: true, prefabType: 'goc-cay-co' }
  );

  // 12D. Bù nhìn rơm canh lúa chín cánh đồng Bắc & Đông Nam (đặt gọn trên bờ thửa khô ráo trong thung lũng)
  for (const [scId, scLabel, rawSX, rawSZ, sRot] of [
    ['eco:bu-nhin-dong-bac', 'Bù Nhìn Rơm Cánh Đồng Bắc', 58.5, -52.5, 0.45],
    ['eco:bu-nhin-dong-nam', 'Bù Nhìn Rơm Cánh Đồng Nam', 79.5, 44.5, -0.85],
  ]) {
    const { x: sx, z: sz } = ensureDryCoordinates(rawSX, rawSZ, 4.0);
    registry.withOwner(scId, () => {
      registry.addCircleCollider(sx, sz, 0.35);
    });
    track(() =>
      assetManager.createGroundedClone('scarecrow-v1-lod0.glb', { targetHeight: 1.9 }).then((sc) => {
        const sy = getTerrainElevation(sx, sz);
        sc.position.set(sx, sy, sz);
        sc.rotation.y = sRot;
        registry.registerEditableEntity({
          id: scId,
          label: scLabel,
          category: 'CanhQuan',
          object3D: sc,
          worldX: sx,
          worldY: sy,
          worldZ: sz,
          rotY: sRot,
          scale: 1.0,
          autoGround: true,
          yOffset: 0.0,
          prefabType: 'bu-nhin-rom',
        });
        return sc;
      })
    );
  }

  // 12E. Sinh hoạt dân làng khung xương 20 khớp tại Sân Đình, Bến Giếng & Sân Phơi Bắc (khoảng cách thông thoáng)
  for (const av of [
    {
      id: 'eco:dan-lang-gieng',
      label: 'Thôn Nữ Bên Giếng Làng',
      x: 1.4,
      z: -11.4,
      rotY: 1.15,
      prefab: 'phu-nu-cho-que',
      modelUrl: '/models/custom/npc_phu_nu_cho_rigged.glb?v=2',
      bodyHeight: 1.70,
      bodyScale: [0.94, 1.025, 0.94],
    },
    {
      id: 'eco:ky-muc-san-dinh',
      label: 'Cụ Đồ Dạo Sân Đình',
      x: 16.8,
      z: -3.6,
      rotY: 0.45,
      prefab: 'ky-muc-khan-xep',
      modelUrl: '/models/custom/npc_ong_tu_rigged.glb?v=2',
      bodyHeight: 1.72,
      bodyScale: [0.95, 0.98, 0.95],
    },
    {
      id: 'eco:nong-dan-san-bac',
      label: 'Nông Dân Phơi Thóc Xóm Bắc',
      x: -3.4,
      z: -43.4,
      rotY: -2.4,
      prefab: 'dan-lang-non-la',
      modelUrl: '/models/custom/npc_tuan_dinh_rigged.glb?v=2',
      bodyHeight: 1.75,
      bodyScale: [0.93, 0.99, 0.93],
    },
    {
      id: 'eco:tre-con-xom-ngheo',
      label: 'Đứa Trẻ Nghèo Đầu Ngõ Xóm Nghèo',
      x: -24.6,
      z: 22.4,
      rotY: 0.82,
      prefab: 'tre-con-nam-rigged',
      modelUrl: '/models/custom/npc_tre_con_nam_rigged.glb?v=4',
      bodyHeight: 1.28,
      bodyScale: [0.95, 0.95, 0.95],
    },
  ]) {
    spawnAmbientRiggedVillager(av);
  }

  // =========================================================================
  // 13. HÀNG RÀO DÂM BỤT, CHUỐI CẢNH SÂN GẠCH, CỎ ĐÁ KÈ AO & SỨC SỐNG CHỢ QUÊ
  //     (Đã loại bỏ hoàn toàn `village-canopy-trees` dùng kit dãy 4 cây `77.5m` gây đè nhà & đường!)
  // =========================================================================
  // 13B. Hàng rào cây xanh (dâm bụt / duối xén bụi) & khóm chuối cảnh sân gạch — né hoàn toàn mặt đường!
  const hedgerowPts = [
    // Dọc tường tiền Dinh Bá Kiến & Điếm Canh
    [-19.2, -9.8, 1.05, 0.45],
    [-17.8, -12.6, 1.0, 1.1],
    [-27.2, -24.8, 1.05, 0.8],
    [-28.8, -28.0, 1.02, 1.7],
    // Quanh Sân Đình & Giếng Làng
    [4.6, -5.8, 0.98, 0.3],
    [33.8, -6.2, 1.04, 1.5],
    [35.2, -9.4, 1.0, 2.2],
    // Ven tường vôi Khuôn Viên Nho Học (né hoàn toàn lòng đường đất & ngõ nhỏ!)
    [-4.8, 15.2, 0.96, 0.9],
    [-2.4, 26.2, 0.94, 1.8],
    [14.4, 16.4, 0.96, 0.4],
    [9.4, 27.6, 0.96, 2.5],
    [11.8, 32.8, 0.98, 1.2],
    // Cổng & vườn Cụm Đông Đình + Xóm Bắc
    [61.8, -14.2, 0.98, 0.6],
    [68.6, -16.8, 1.02, 1.9],
    [8.2, -39.2, 1.0, 0.5],
    [4.8, -46.2, 0.98, 2.1],
    // Lối vào Miếu Thổ Thần & ven Khu Dân Thường
    [21.6, -54.2, 1.0, 0.8],
    [29.8, -54.8, 1.02, 1.6],
    [35.6, 20.4, 0.96, 0.7],
    [58.8, 24.8, 1.02, 2.0],
    [61.2, 22.6, 0.98, 1.1],
  ].filter(([hx, hz]) => isRoadClearAt(hx, hz, 1.1) && isBuildingAndYardClearAt(hx, hz, 0.65));
  trackInstanced(
    'village-hedgerows',
    'Bụi Duối & Dâm Bụt Bờ Rào',
    'juniper-shrub-v1-lod0.glb',
    claimCuratedPlantPlacements(
      hedgerowPts.map(([hx, hz, sc, ry]) => makeDryPlacement(hx, hz, sc, ry, -0.03, 2.4)),
      0.82,
      0.95
    ),
    { targetHeight: 1.28, windHook },
    { category: 'CayCoi', yOffset: -0.03, eagerRegister: true, prefabType: 'bui-cay-xanh' }
  );

  const heliconiaPts = [
    [-20.6, -11.4, 1.05, 0.5],   // Bên phải Cổng Tam Quan Bá Kiến
    [-25.8, -21.8, 1.05, 2.2],   // Bên trái Cổng Tam Quan Bá Kiến
    [6.2, 1.8, 1.0, 0.9],        // Đầu Nghi Môn Sân Đình
    [26.8, 6.2, 1.02, 1.8],      // Cuối Nghi Môn Sân Đình
    [62.8, -14.8, 0.98, 0.4],    // Cổng Cụm Đông Đình
    [14.2, 18.8, 0.98, 1.5],     // Cổng Đảo Phố Chợ
  ].filter(([px, pz]) => isRoadClearAt(px, pz, 1.15) && isBuildingAndYardClearAt(px, pz, 0.65));
  trackInstanced(
    'courtyard-heliconia',
    'Khóm Chuối Cảnh Sân Gạch',
    'bird-of-paradise-plant-v1-lod0.glb',
    claimCuratedPlantPlacements(
      heliconiaPts.map(([px, pz, sc, ry]) => makeDryPlacement(px, pz, sc, ry, -0.02, 2.5)),
      0.78,
      0.95
    ),
    { targetHeight: 1.52, windHook },
    { category: 'CayCoi', yOffset: -0.02, eagerRegister: true, prefabType: 'cay-thien-dieu' }
  );

  // 13C. Kè đá & cây dọc mùng cho Ao Bắc (`pond:1`) và Ao Nam (`pond:2`) + Bãi đá cuội bờ sông
  const subPondStoneA = [];
  const subPondStoneB = [];
  const subPondTaro = [];
  for (const sp of VILLAGE_PONDS.slice(1)) {
    if (!sp || sp.cx < -500) continue;
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + 0.18;
      const sx = sp.cx + Math.cos(a) * (sp.rx * 1.02);
      const sz = sp.cz + Math.sin(a) * (sp.rz * 1.02);
      if (i % 2 === 0) subPondStoneA.push(makeBankEdgePlacement(sx, sz, 0.98, a, -0.04));
      else subPondStoneB.push(makeBankEdgePlacement(sx, sz, 0.98, a + 0.4, -0.04));
      if (i % 3 === 0) {
        const tx = sp.cx + Math.cos(a) * (sp.rx * 1.14);
        const tz = sp.cz + Math.sin(a) * (sp.rz * 1.14);
        subPondTaro.push(makeBankEdgePlacement(tx, tz, 0.92, a, -0.03));
      }
    }
  }
  trackInstanced(
    'subpond-stone-a',
    'Đá Kè Ao Phụ A',
    'granite-pond-edge-stone-3-v1-lod0.glb',
    subPondStoneA,
    { targetHeight: 0.4 },
    { category: 'CanhQuan', yOffset: -0.04, prefabType: 'da-ke-ao-a' }
  );
  trackInstanced(
    'subpond-stone-b',
    'Đá Kè Ao Phụ B',
    'granite-pond-edge-stone-4-v1-lod0.glb',
    subPondStoneB,
    { targetHeight: 0.4 },
    { category: 'CanhQuan', yOffset: -0.04, prefabType: 'da-ke-ao-b' }
  );
  trackInstanced(
    'subpond-taro',
    'Dọc Mùng Bờ Ao Phụ',
    'elephant-ear-plant-v1-lod0.glb',
    claimCuratedPlantPlacements(subPondTaro, 0.72, 0.4, true),
    { targetHeight: 1.05, windHook },
    { category: 'CayCoi', yOffset: -0.03, prefabType: ' khoai-mon-nuoc'.trim() }
  );

  // Bãi đá cuội lớn, mỏm đá lộ thiên, đá chìm & sườn đá dăm bờ sông Châu Giang (nằm gọn trong thung lũng)
  const oppStoneShoreA = ensureDryCoordinates(-8.2, 56.4, 3.2);
  const oppStoneShoreB = ensureDryCoordinates(-18.8, 50.8, 3.2);
  const oppStoneShoreC = ensureDryCoordinates(-34.6, 43.2, 3.2);
  trackInstanced(
    'river-erratic-boulders',
    'Đá Cuội Lớn Bờ Sông Châu Giang',
    'erratic-boulder-v1-lod0.glb',
    [
      makeBankEdgePlacement(oppStoneShoreA.x, oppStoneShoreA.z, 1.05, 0.5, -0.08),
      makeBankEdgePlacement(oppStoneShoreC.x, oppStoneShoreC.z, 0.92, 1.9, -0.08),
      makeDryPlacement(-69.5, -12.8, 0.88, 1.1, -0.08, 3.0),
    ],
    { targetHeight: 1.25 },
    { category: 'CanhQuan', yOffset: -0.08, eagerRegister: true, prefabType: 'da-cuoi-lon' }
  );
  trackInstanced(
    'village-buried-boulders',
    'Đá Tảng Chìm Ven Ngõ, Gốc Đa & Bờ Sông',
    'half-buried-boulder-v1-lod0.glb',
    [
      makeBankEdgePlacement(oppStoneShoreB.x, oppStoneShoreB.z, 1.08, 0.8, -0.06),
      makeDryPlacement(-56.8, -15.6, 0.95, 2.1, -0.06, 2.6),
      makeDryPlacement(-46.8, 34.2, 0.92, 0.4, -0.06, 2.6),
      makeDryPlacement(33.6, -56.4, 0.96, 1.5, -0.06, 2.8),
      makeDryPlacement(7.2, 57.8, 0.94, 1.1, -0.06, 2.4),
      makeDryPlacement(-19.4, -6.2, 0.88, 2.4, -0.06, 2.4),
      makeDryPlacement(39.4, -19.2, 0.98, 0.7, -0.06, 2.2),
      makeDryPlacement(58.4, 11.2, 0.90, 1.9, -0.06, 2.2),
      makeDryPlacement(26.8, 55.2, 0.92, 2.6, -0.06, 2.4),
      makeDryPlacement(-31.2, 14.8, 0.88, 0.5, -0.06, 2.4),
    ].filter((p) => isRoadClearAt(p.x, p.z, 0.65)),
    { targetHeight: 0.65 },
    { category: 'CanhQuan', yOffset: -0.06, eagerRegister: true, prefabType: 'da-chim-nua' }
  );
  trackInstanced(
    'river-rock-outcrops',
    'Mỏm Đá Tự Nhiên Bờ Sông',
    'rock-outcrop-v1-lod0.glb',
    [
      makeBankEdgePlacement(oppStoneShoreA.x - 3.6, oppStoneShoreA.z + 2.2, 0.95, 1.2, -0.08),
      makeBankEdgePlacement(-76.5, 14.5, 0.9, 2.4, -0.08),
      makeDryPlacement(16.4, -61.2, 0.85, 0.7, -0.06, 3.2),
    ],
    { targetHeight: 1.05 },
    { category: 'CanhQuan', yOffset: -0.08, eagerRegister: true, prefabType: 'mom-da-nho' }
  );
  trackInstanced(
    'bank-scree-slopes',
    'Triền Đá Dăm Bãi Bồi',
    'scree-slope-v1-lod0.glb',
    [
      makeBankEdgePlacement(-72.8, -3.5, 0.85, 0.6, -0.08),
      makeBankEdgePlacement(oppStoneShoreC.x + 3.8, oppStoneShoreC.z + 1.8, 0.88, 2.0, -0.08),
    ],
    { targetHeight: 0.72 },
    { category: 'CanhQuan', yOffset: -0.08, prefabType: 'trien-da-dam' }
  );
  trackInstanced(
    'bank-earth-cuttings',
    'Vách Đất Taluy Bờ Sông',
    'road-cutting-v1-lod0.glb',
    [
      makeBankEdgePlacement(-76.5, 16.5, 0.82, 1.35, -0.1),
      makeBankEdgePlacement(-72.5, -21.5, 0.82, 0.95, -0.1),
    ],
    { targetHeight: 1.45 },
    { category: 'CanhQuan', yOffset: -0.1, prefabType: 'vach-dat-taluy' }
  );

  // 13D. Gỗ lũa bãi bồi, rễ cây ngập nước & thảm rơm rạ phơi sân gạch
  trackInstanced(
    'bank-fallen-logs',
    'Thân Gỗ Đổ Bãi Bồi Lò Gạch',
    'fallen-log-v1-lod0.glb',
    [
      makeDryPlacement(-67.2, -16.8, 0.92, 0.75, -0.04, 3.0),
      makeBankEdgePlacement(-48.5, 44.5, 0.95, 2.1, -0.04),
    ],
    { targetHeight: 0.62 },
    { category: 'CanhQuan', yOffset: -0.04, prefabType: 'than-go-do' }
  );
  trackInstanced(
    'river-swamp-logs',
    'Gỗ Mục Ven Bãi Sậy',
    'rotting-swamp-log-v1-lod0.glb',
    [
      makeBankEdgePlacement(-63.5, 38.5, 0.92, 1.1, -0.05),
      makeBankEdgePlacement(4.5, -67.5, 0.9, 2.5, -0.05),
    ],
    { targetHeight: 0.58 },
    { category: 'CanhQuan', yOffset: -0.05, prefabType: 'go-muc-dam-lay' }
  );
  trackInstanced(
    'river-swamp-roots',
    'Rễ Cây Ngập Nước Bờ Sông',
    'swamp-root-tangle-v1-lod0.glb',
    [
      makeBankEdgePlacement(24.2, 74.8, 0.88, 0.4, -0.06),
      makeBankEdgePlacement(-51.5, 46.8, 0.9, 1.8, -0.06),
      makeBankEdgePlacement(-38.5, -62.5, 0.88, 2.6, -0.06),
    ],
    { targetHeight: 1.05 },
    { category: 'CayCoi', yOffset: -0.06, prefabType: 're-cay-ngap-nuoc' }
  );
  trackInstanced(
    'courtyard-straw-mats',
    'Thảm Rơm Rạ Phơi Sân Bắc & Đông Đình',
    'loose-straw-patch-v1-lod0.glb',
    [
      makeDryPlacement(-6.8, -42.2, 1.12, 0.3, 0.03, 2.5),
      makeDryPlacement(-9.2, -45.2, 1.08, 1.4, 0.03, 2.5),
      makeDryPlacement(62.4, -20.2, 1.05, 0.8, 0.04, 2.5),
      makeDryPlacement(-29.2, 31.8, 0.96, 2.1, 0.01, 2.5),
    ],
    { targetHeight: 0.14, castShadow: false },
    { category: 'CanhQuan', yOffset: 0.03, eagerRegister: true, prefabType: 'tham-rom-ra' }
  );

  // 13E. Thảm cỏ quê đa tầng, dương xỉ lưỡi nai, đám rêu cổ & bụi cỏ gai bờ đê
  const tongueFernList = [
    makeDryPlacement(-57.5, -9.8, 1.05, 0.4, -0.02, 2.6),
    makeDryPlacement(-64.8, -4.2, 1.0, 1.7, -0.02, 2.6),
    makeDryPlacement(21.2, -59.5, 1.02, 2.3, -0.02, 2.8),
    makeDryPlacement(28.2, -59.8, 0.98, 0.9, -0.02, 2.8),
    makeDryPlacement(4.8, -11.8, 0.95, 1.5, -0.02, 2.6),
    makeDryPlacement(52.5, 10.4, 1.02, 2.6, -0.02, 2.6),
    makeDryPlacement(13.2, 19.2, 0.96, 0.8, -0.02, 2.4),
    makeDryPlacement(8.8, 28.8, 0.98, 2.1, -0.02, 2.4),
    makeDryPlacement(41.6, 31.8, 0.96, 1.2, -0.02, 2.4),
    makeDryPlacement(59.4, 16.6, 0.94, 2.4, -0.02, 2.4),
    makeDryPlacement(54.2, -20.4, 0.96, 0.6, -0.02, 2.4),
    makeDryPlacement(-13.4, -38.6, 0.98, 1.9, -0.02, 2.4),
    makeDryPlacement(9.8, 59.2, 1.02, 1.4, -0.02, 2.4),
    makeDryPlacement(20.4, 54.8, 1.0, 2.7, -0.02, 2.4),
  ];
  trackInstanced(
    'wall-tongue-ferns',
    'Dương Xỉ Lưỡi Nai Chân Tường Cổ',
    'harts-tongue-fern-v1-lod0.glb',
    claimCuratedPlantPlacements(tongueFernList, 0.48, 0.35),
    { targetHeight: 0.56, castShadow: false, windHook },
    { category: 'CayCoi', yOffset: -0.02, prefabType: 'duong-xi-luoi-nai' }
  );

  const mossTuftList = [
    makeDryPlacement(-58.4, -4.2, 1.1, 0.3, -0.01, 2.6),
    makeDryPlacement(-63.8, -10.8, 1.15, 1.8, -0.01, 2.6),
    makeDryPlacement(22.8, -56.2, 1.08, 1.1, -0.01, 2.8),
    makeDryPlacement(26.8, -56.8, 1.05, 2.4, -0.01, 2.8),
    makeDryPlacement(2.2, -9.2, 1.0, 0.7, -0.01, 2.6),
    makeBankEdgePlacement(35.8, -5.2, 1.08, 1.4, -0.01),
    makeDryPlacement(12.6, 21.2, 1.05, 0.9, -0.01, 2.4),
    makeDryPlacement(40.8, 33.2, 1.06, 2.1, -0.01, 2.4),
    makeDryPlacement(59.2, 18.0, 1.04, 1.5, -0.01, 2.4),
    makeDryPlacement(55.0, -19.5, 1.06, 2.6, -0.01, 2.4),
    makeDryPlacement(-12.2, -37.8, 1.08, 0.5, -0.01, 2.4),
    makeDryPlacement(11.8, 59.4, 1.12, 1.7, -0.01, 2.4),
  ];
  trackInstanced(
    'ancient-moss-tufts',
    'Đám Rêu Xanh Chân Đá Cổ',
    'moss-tufts-v1-lod0.glb',
    claimCuratedPlantPlacements(mossTuftList, 0.35, 0.25, true),
    { targetHeight: 0.16, castShadow: false },
    { category: 'CayCoi', yOffset: -0.01, prefabType: 'dam-reu-xanh' }
  );

  const nettleList = [];
  const lushGrassExtra = [];
  const lushFlowerExtra = [];
  for (let s = 1; s <= 920; s++) {
    const rx = (((s * 49979687) >>> 0) % 21000) / 100 - 98;
    const rz = (((s * 86028121) >>> 0) % 18400) / 100 - 84;
    if (!isInsideCompactBasin(rx, rz, -2.0)) continue;
    if (!isStrictDrySpot(rx, rz, 2.2, 1.09)) continue;
    const scExtra = 0.88 + (s % 4) * 0.15;
    if (!tryClaimNaturalFoliageSpot(rx, rz, 0.44 * scExtra, 0.32)) continue;
    const item = {
      x: rx,
      y: getTerrainElevation(rx, rz) - 0.02,
      z: rz,
      scale: scExtra,
      ry: s * 2.1,
    };
    if (s % 8 === 0) nettleList.push(item);
    else if (s % 4 === 0) lushFlowerExtra.push(item);
    else lushGrassExtra.push(item);
  }
  trackInstanced(
    'field-nettle-clumps',
    'Bụi Cỏ Gai Ven Bờ Tre',
    'nettle-clump-v1-lod0.glb',
    nettleList,
    { targetHeight: 0.62, castShadow: false, windHook },
    { category: 'CayCoi', yOffset: -0.02, prefabType: 'bui-co-gai' }
  );
  trackInstanced(
    'lush-meadow-grass',
    'Thảm Cỏ Quê Ven Ngõ & Bờ Vườn',
    'meadow-grass-patch-v1-lod0.glb',
    lushGrassExtra,
    { targetHeight: 0.46, castShadow: false, windHook },
    { category: 'CayCoi', yOffset: -0.02 }
  );
  trackInstanced(
    'lush-wildflower',
    'Hoa Đồng Nội Ven Đường Làng',
    'wildflower-patch-v1-lod0.glb',
    lushFlowerExtra,
    { targetHeight: 0.42, castShadow: false, windHook },
    { category: 'CayCoi', yOffset: -0.02 }
  );

  // 13F. Bổ sung sạp hàng nông sản, xe kéo gỗ, hàng rào & luống rau Xóm Nghèo + dân phiên chợ!
  const extraMarketDisplays = [
    makeDryPlacement(38.4, 13.0, 0.94, -26.5 * DEG2RAD, 0.02, 2.8),
    makeDryPlacement(43.8, 15.2, 0.94, -26.5 * DEG2RAD, 0.02, 2.8),
  ];
  trackInstanced(
    'market-produce-extra',
    'Sạp Nông Sản Bờ Ao Chợ Quê',
    'produce-display-v2-lod0.glb',
    extraMarketDisplays,
    { targetHeight: 1.1 },
    { category: 'CanhQuan', yOffset: 0.02, eagerRegister: true, prefabType: 'sap-hang-cho' }
  );

  track(() =>
    assetManager
      .createGroundedClone('laden-wooden-handcart-v1-lod0.glb', { targetHeight: 1.08 })
      .then((cart2) => {
        // Parked neatly on the open South shoulder past the end of the market stalls (zero stall overlap!)
        const x = 38.6;
        const z = 23.4;
        const cy = getTerrainElevation(x, z) + 0.02;
        cart2.position.set(x, cy, z);
        cart2.rotation.y = -0.48;
        registry.withOwner('eco:xe-keo-cho-2', () => {
          registry.addOrientedBoxCollider(x, z, 1.85, 1.15, -0.48);
        });
        const cartEntry2 = registry.registerEditableEntity({
          id: 'eco:xe-keo-cho-2',
          label: 'Xe Kéo Gỗ Chở Thóc Cuối Chợ',
          category: 'CanhQuan',
          object3D: cart2,
          worldX: x,
          worldY: cy,
          worldZ: z,
          rotY: -0.48,
          scale: 1.0,
          autoGround: true,
          yOffset: 0.02,
          prefabType: 'xe-keo',
        });
        registry.registerDynamicProp(cartEntry2, 0.95);
        return cart2;
      })
  );

  // Luống rau nhỏ phân ranh sân vườn Xóm Nghèo (nằm trên nền đất phẳng khô ráo, không chồm ra dốc bờ sông!)
  trackInstanced(
    'xom-ngheo-veg',
    'Luống Rau Nhỏ Vườn Xóm Nghèo',
    'tilled-vegetable-bed-v1-lod0.glb',
    [
      makeDryPlacement(-25.2, 37.8, 0.88, 0.55, 0.01, 4.5),
      makeDryPlacement(-20.6, 36.4, 0.88, 0.55, 0.01, 4.5),
    ],
    { targetHeight: 0.26 },
    { category: 'CayCoi', yOffset: 0.01, eagerRegister: true, prefabType: 'luong-rau' }
  );

  // Bà hàng & khách đi chợ phiên khung xương 20 khớp trên trục Phố Chợ
  for (const mv of [
    {
      id: 'eco:ba-hang-cho-1',
      label: 'Bà Hàng Nông Sản Phố Chợ',
      x: 9.6,
      z: 2.6,
      rotY: 0.48,
      prefab: 'phu-nu-cho-que',
      modelUrl: '/models/custom/npc_phu_nu_cho_rigged.glb?v=2',
      bodyHeight: 1.65,
      bodyScale: [1.06, 0.99, 1.07],
    },
    {
      id: 'eco:ba-hang-cho-2',
      label: 'Bà Hàng Quán Nước Bờ Ao',
      x: 37.8,
      z: 14.2,
      rotY: -2.65,
      prefab: 'phu-nu-cho-que',
      modelUrl: '/models/custom/npc_phu_nu_cho_rigged.glb?v=2',
      bodyHeight: 1.68,
      bodyScale: [0.97, 1.01, 0.97],
    },
    {
      id: 'eco:khach-cho-que',
      label: 'Bà Bán Rong Gánh Hàng Chợ Phiên',
      x: 25.4,
      z: 10.6,
      rotY: 1.12,
      prefab: 'ba-ban-rong-rigged',
      modelUrl: '/models/custom/npc_ba_ban_rong_rigged.glb?v=4',
      bodyHeight: 1.70,
      bodyScale: [0.98, 0.99, 0.98],
    },
  ]) {
    spawnAmbientRiggedVillager(mv);
  }

  // =========================================================================
  // 14. BÀI TRÍ 27 TÀI NGUYÊN QUÉT 3D PBR CC0 TRÊN MẠNG (CỔ VẬT, NỘI THẤT, CHỢ, BẾN ĐÒ & CÂY CẢNH)
  // =========================================================================
  // 14A. Bộ bàn trà gỗ gụ, trường kỷ, bình phong, tủ chè, lộc bình & đỉnh đồng (Dinh Bá Kiến & Sân Đình)
  const webHeroClones = [
    { id: 'eco:web-ban-tra-bk', label: 'Bàn Trà Gỗ Gụ & Ấm Trà Sứ Sân Dinh Thự', file: 'web_ban_tra_co.glb', topFile: 'web_bo_am_tra_su.glb', topH: 0.18, topY: 0.52, h: 0.52, x: -35.6, z: -25.2, ry: 65 * DEG2RAD, yOff: 0.08, cat: 'CanhQuan', prefab: 'web-ban-tra-co', box: [0.85, 0.85] },
    { id: 'eco:web-ghe-tk-bk-1', label: 'Ghế Trường Kỷ Gỗ Lim #1 (Dinh Thự)', file: 'web_ghe_truong_ky.glb', h: 1.05, x: -34.2, z: -24.5, ry: -25 * DEG2RAD, yOff: 0.08, cat: 'CanhQuan', prefab: 'web-ghe-truong-ky', box: [0.65, 0.65] },
    { id: 'eco:web-ghe-tk-bk-2', label: 'Ghế Trường Kỷ Gỗ Lim #2 (Dinh Thự)', file: 'web_ghe_truong_ky.glb', h: 1.05, x: -37.0, z: -25.9, ry: 155 * DEG2RAD, yOff: 0.08, cat: 'CanhQuan', prefab: 'web-ghe-truong-ky', box: [0.65, 0.65] },
    { id: 'eco:web-binh-phong-bk', label: 'Bình Phong Gỗ Tứ Quý Hiên Chính Đường', file: 'web_binh_phong_go.glb', h: 1.65, x: -36.2, z: -17.4, ry: 65 * DEG2RAD, yOff: 0.08, cat: 'CanhQuan', prefab: 'web-binh-phong-go', box: [1.32, 0.4] },
    { id: 'eco:web-tu-che-bk', label: 'Tủ Chè Gỗ Gụ Hiên Chính Đường', file: 'web_tu_che_co.glb', h: 1.85, x: -37.8, z: -28.4, ry: 65 * DEG2RAD, yOff: 0.08, cat: 'CanhQuan', prefab: 'web-tu-che-co', box: [1.0, 0.55] },
    { id: 'eco:web-tu-thap-nho-hoc', label: 'Tủ Thấp Gỗ Chạm Sân Nhà Nho Học', file: 'web_tu_thap_cham_co.glb', h: 0.78, x: 2.2, z: 22.8, ry: 63.5 * DEG2RAD, yOff: 0.04, cat: 'CanhQuan', prefab: 'web-tu-thap-cham-co', box: [0.95, 0.48] },
  ];
  for (const hc of webHeroClones) {
    track(() =>
      assetManager.createGroundedClone(hc.file, { targetHeight: hc.h }).then(async (obj) => {
        if (hc.topFile) {
          const topObj = await assetManager.createGroundedClone(hc.topFile, { targetHeight: hc.topH });
          topObj.position.set(0, hc.topY, 0);
          obj.add(topObj);
        }
        const wy = getTerrainElevation(hc.x, hc.z) + hc.yOff;
        obj.position.set(hc.x, wy, hc.z);
        obj.rotation.y = hc.ry;
        if (hc.box) {
          registry.withOwner(hc.id, () => {
            registry.addOrientedBoxCollider(hc.x, hc.z, hc.box[0], hc.box[1], hc.ry);
          });
        }
        registry.registerEditableEntity({
          id: hc.id,
          label: hc.label,
          category: hc.cat,
          object3D: obj,
          worldX: hc.x,
          worldY: wy,
          worldZ: hc.z,
          rotY: hc.ry,
          scale: 1.0,
          autoGround: true,
          yOffset: hc.yOff,
          prefabType: hc.prefab,
        });
        return obj;
      })
    );
  }

  trackInstanced(
    'web-don-go',
    'Đôn Gỗ Tròn Chạm Cổ',
    'web_don_go_co.glb',
    [
      makeDryPlacement(-32.2, -21.4, 1.0, 0.4, 0.08, 2.5),
      makeDryPlacement(19.2, -9.8, 1.0, 1.2, 0.08, 2.5),
    ],
    { targetHeight: 0.52 },
    { category: 'CanhQuan', yOffset: 0.08, eagerRegister: true, prefabType: 'web-don-go-co' }
  );
  trackInstanced(
    'web-loc-binh',
    'Lộc Bình Gốm Men Rạn Cổ',
    'web_loc_binh_gom.glb',
    [
      makeDryPlacement(-40.2, -21.6, 1.15, 0.5, 0.08, 2.5),
      makeDryPlacement(-37.6, -27.4, 1.15, 0.5, 0.08, 2.5),
      makeDryPlacement(17.2, -5.8, 1.2, -0.46, 0.08, 2.5),
    ],
    { targetHeight: 0.72 },
    { category: 'CanhQuan', yOffset: 0.08, eagerRegister: true, prefabType: 'web-loc-binh-gom' }
  );
  trackInstanced(
    'web-noi-dong',
    'Nồi Đồng Cổ Gia Truyền',
    'web_noi_dong_co.glb',
    [
      makeDryPlacement(-34.8, -22.8, 1.1, 0.3, 0.08, 2.5),
      makeDryPlacement(18.4, -8.2, 1.15, 1.4, 0.08, 2.5),
    ],
    { targetHeight: 0.38 },
    { category: 'CanhQuan', yOffset: 0.08, eagerRegister: true, prefabType: 'web-noi-dong-co' }
  );

  // 14B. Đèn lồng gỗ, đèn dầu Hoa Kỳ, nậm rượu sành, ang nước, gầu giếng, chổi rễ, thang gỗ & bếp đá
  trackInstanced(
    'web-den-long',
    'Đèn Lồng Gỗ Cổ Làng Vũ Đại',
    'web_den_long_go.glb',
    [
      makeDryPlacement(-4.2, -15.2, 1.05, 0.45, 0.02, 2.5),
      makeDryPlacement(16.2, -2.2, 1.1, -0.46, 0.06, 2.5),
      makeDryPlacement(26.2, -55.8, 1.05, 0.62, 0.02, 2.8),
    ],
    { targetHeight: 0.58 },
    { category: 'CanhQuan', yOffset: 0.02, eagerRegister: true, prefabType: 'web-den-long-go' }
  );
  trackInstanced(
    'web-den-dau',
    'Đèn Dầu Hoa Kỳ Bằng Đồng',
    'web_den_dau_co.glb',
    [
      makeDryPlacement(-10.2, -10.8, 1.0, 0.2, 0.02, 2.5),
      makeDryPlacement(22.4, 1.6, 1.0, 1.1, 0.02, 2.5),
      makeDryPlacement(32.6, 9.8, 1.0, -0.5, 0.02, 2.5),
    ],
    { targetHeight: 0.48 },
    { category: 'CanhQuan', yOffset: 0.02, eagerRegister: true, prefabType: 'web-den-dau-co' }
  );
  trackInstanced(
    'web-nam-ruou',
    'Nậm Rượu Sành Làng Vũ Đại',
    'web_nam_ruou_sanh.glb',
    [
      makeDryPlacement(-25.6, 22.8, 1.15, 0.8, 0.01, 2.5),
      makeDryPlacement(-55.2, -7.6, 1.15, 1.9, 0.01, 2.5),
      makeDryPlacement(13.8, 4.4, 1.1, 0.4, 0.01, 2.5),
    ],
    { targetHeight: 0.32 },
    { category: 'CanhQuan', yOffset: 0.01, eagerRegister: true, prefabType: 'web-nam-ruou-sanh' }
  );
  trackInstanced(
    'web-ang-sanh',
    'Ang Sành Đựng Nước Sân Quê',
    'web_ang_sanh_co.glb',
    [
      makeDryPlacement(2.2, -12.8, 1.05, 0.5, 0.01, 2.8),
      makeDryPlacement(1.6, 23.4, 1.05, 1.3, 0.04, 2.5),
      makeDryPlacement(63.2, -21.2, 1.05, 2.1, 0.04, 2.5),
    ],
    { targetHeight: 0.46 },
    { category: 'CanhQuan', yOffset: 0.01, eagerRegister: true, prefabType: 'web-ang-sanh-co' }
  );
  trackInstanced(
    'web-gau-go',
    'Gầu Gỗ Múc Nước Giếng Làng',
    'web_gau_go_gieng.glb',
    [
      makeDryPlacement(4.8, -9.2, 1.0, 0.6, 0.01, 2.8),
      makeDryPlacement(12.2, -24.2, 1.0, 1.7, 0.01, 2.8),
    ],
    { targetHeight: 0.38 },
    { category: 'CanhQuan', yOffset: 0.01, eagerRegister: true, prefabType: 'web-gau-go-gieng' }
  );
  trackInstanced(
    'web-choi-san',
    'Chổi Rễ Quét Sân Làng',
    'web_choi_quet_san.glb',
    [
      makeDryPlacement(12.8, -14.2, 1.0, 0.4, 0.06, 2.5),
      makeDryPlacement(-11.6, -43.2, 1.0, 1.5, 0.04, 2.5),
      makeDryPlacement(47.2, 33.4, 1.0, 2.3, 0.02, 2.5),
    ],
    { targetHeight: 1.25 },
    { category: 'CanhQuan', yOffset: 0.02, eagerRegister: true, prefabType: 'web-choi-quet-san' }
  );
  trackInstanced(
    'web-thang-go',
    'Thang Gỗ Dựng Đống Rơm',
    'web_thang_go_tre.glb',
    [
      makeDryPlacement(-19.8, -35.8, 1.05, 0.5, 0.02, 2.5),
      makeDryPlacement(26.2, 48.4, 1.05, -0.4, 0.02, 2.5),
    ],
    { targetHeight: 1.75 },
    { category: 'CanhQuan', yOffset: 0.02, eagerRegister: true, prefabType: 'web-thang-go-tre' }
  );
  trackInstanced(
    'web-bep-da',
    'Bếp Đá Củi Tro Ngoài Trời',
    'web_bep_da_ngoai_troi.glb',
    [
      makeDryPlacement(-28.6, 21.8, 0.92, 0.7, 0.0, 2.6),
      makeDryPlacement(-52.2, -6.8, 0.92, 1.8, 0.0, 2.8),
    ],
    { targetHeight: 0.36 },
    { category: 'CanhQuan', yOffset: 0.0, eagerRegister: true, prefabType: 'web-bep-da-ngoai-troi' }
  );

  // 14C. Đạo cụ Phố Chợ & Bến Đò Sông Châu Giang (Thúng mây, ghế dài, ghế đẩu, bàn chợ, thùng gỗ, kiện hàng)
  trackInstanced(
    'web-thung-may',
    'Thúng Mây Tre Đan Chợ Quê',
    'web_thung_may_dan.glb',
    [
      makeDryPlacement(7.8, 3.0, 1.15, 0.4, 0.01, 2.5),
      makeDryPlacement(19.8, 9.0, 1.15, 1.5, 0.01, 2.5),
      makeDryPlacement(30.2, 15.2, 1.15, 2.2, 0.01, 2.5),
      makeDryPlacement(42.8, 16.6, 1.15, 0.9, 0.01, 2.5),
      makeDryPlacement(-5.2, -47.2, 1.2, 1.8, 0.04, 2.5),
    ],
    { targetHeight: 0.36 },
    { category: 'CanhQuan', yOffset: 0.01, eagerRegister: true, prefabType: 'web-thung-may-dan' }
  );
  trackInstanced(
    'web-ghe-dai-cho',
    'Ghế Gỗ Dài Quán Nước Đầu Đình',
    'web_ghe_dai_quan_nuoc.glb',
    [
      makeDryPlacement(17.4, 4.4, 0.96, -26.5 * DEG2RAD, 0.01, 2.6),
      makeDryPlacement(33.8, 12.2, 0.96, -26.5 * DEG2RAD, 0.01, 2.6),
    ],
    { targetHeight: 0.78 },
    { category: 'CanhQuan', yOffset: 0.01, eagerRegister: true, prefabType: 'web-ghe-dai-quan-nuoc' }
  );
  trackInstanced(
    'web-ghe-dau-cho',
    'Ghế Đẩu Gỗ Ngồi Quán Chợ',
    'web_ghe_dau_cho_que.glb',
    [
      makeDryPlacement(12.2, 5.2, 0.95, 0.5, 0.01, 2.5),
      makeDryPlacement(23.8, 11.4, 0.95, 1.4, 0.01, 2.5),
      makeDryPlacement(39.4, 15.8, 0.95, 2.1, 0.01, 2.5),
    ],
    { targetHeight: 0.42 },
    { category: 'CanhQuan', yOffset: 0.01, eagerRegister: true, prefabType: 'web-ghe-dau-cho-que' }
  );
  trackInstanced(
    'web-ban-quan-cho',
    'Bàn Gỗ Mộc Bày Hàng Chợ',
    'web_ban_go_quan_cho.glb',
    [
      makeDryPlacement(18.4, 5.8, 0.98, -26.5 * DEG2RAD, 0.01, 2.6),
      makeDryPlacement(44.4, 17.6, 0.98, -26.5 * DEG2RAD, 0.01, 2.6),
    ],
    { targetHeight: 0.56 },
    { category: 'CanhQuan', yOffset: 0.01, eagerRegister: true, prefabType: 'web-ban-go-quan-cho' }
  );
  trackInstanced(
    'web-thung-u-mam',
    'Thùng Gỗ Ủ Tương & Nước Mắm',
    'web_thung_go_u_mam.glb',
    [
      makeDryPlacement(27.2, 15.4, 0.92, 0.3, 0.01, 2.5),
      makeDryPlacement(13.2, 61.6, 0.95, 1.2, 0.01, 2.6),
      makeDryPlacement(-19.6, 46.6, 0.95, 2.1, 0.01, 2.6),
    ],
    { targetHeight: 0.82 },
    { category: 'CanhQuan', yOffset: 0.01, eagerRegister: true, prefabType: 'web-thung-go-u-mam' }
  );
  trackInstanced(
    'web-kien-go-ben',
    'Kiện Gỗ Chở Hàng Bến Đò',
    'web_kien_go_ben_do.glb',
    [
      makeDryPlacement(12.3, 62.2, 0.96, 0.45, 0.01, 2.6),
      makeDryPlacement(-18.6, 47.0, 0.96, -0.35, 0.01, 2.6),
    ],
    { targetHeight: 0.38 },
    { category: 'CanhQuan', yOffset: 0.01, eagerRegister: true, prefabType: 'web-kien-go-ben-do' }
  );

  // 14D. Chậu cây cảnh đất nung, môn cảnh, bụi lá dong gói bánh chưng, dương xỉ & củi khô 3D Scan
  trackInstanced(
    'web-chau-cay',
    'Chậu Cây Cảnh Đất Nung Sân Gạch',
    'web_chau_cay_san_gach.glb',
    [
      makeDryPlacement(-29.8, -16.8, 1.15, 0.4, 0.08, 2.5),
      makeDryPlacement(-33.8, -14.8, 1.15, 1.6, 0.08, 2.5),
      makeDryPlacement(15.2, -6.4, 1.2, 0.9, 0.06, 2.5),
      makeDryPlacement(25.6, -2.4, 1.2, 2.2, 0.06, 2.5),
      makeDryPlacement(64.8, -26.4, 1.15, 2.5, 0.04, 2.5),
    ],
    { targetHeight: 0.56, windHook },
    {
      category: 'CayCoi',
      yOffset: 0.06,
      eagerRegister: true,
      prefabType: 'web-chau-cay-san-gach',
      afterLoad(grp) {
        // Tone down modern shiny white ceramic planter to authentic matte aged reddish-brown terracotta clay!
        grp.traverse((node) => {
          if (node.isMesh && node.material) {
            const matsArr = Array.isArray(node.material) ? node.material : [node.material];
            matsArr.forEach((m) => {
              const name = (node.name || '') + ' ' + (m.name || '');
              if (!/leaf|plant|aloe|foliage|green/i.test(name)) {
                const c = m.color;
                if (c && c.r > 0.65 && c.g > 0.65 && c.b > 0.65) {
                  m.color.setHex(0x7c4b30);
                  m.roughness = Math.max(m.roughness ?? 0.5, 0.86);
                  m.metalness = 0.0;
                  m.needsUpdate = true;
                }
              }
            });
          }
        });
      },
    }
  );
  trackInstanced(
    'web-khom-mon',
    'Khóm Môn Cảnh Vườn Làng',
    'web_khom_mon_canh.glb',
    claimCuratedPlantPlacements(
      [
        makeDryPlacement(11.8, 30.8, 1.0, 0.6, -0.02, 2.5),
        makeDryPlacement(51.6, -16.8, 1.0, 1.8, -0.02, 2.5),
        makeDryPlacement(39.4, 49.2, 0.95, 2.4, -0.02, 2.5),
      ],
      0.72,
      0.45
    ),
    { targetHeight: 0.68, windHook },
    { category: 'CayCoi', yOffset: -0.02, eagerRegister: true, prefabType: 'web-khom-mon-canh' }
  );
  trackInstanced(
    'web-bui-la-dong',
    'Bụi Lá Dong Gói Bánh Chưng',
    'web_bui_la_dong.glb',
    claimCuratedPlantPlacements(
      [
        makeDryPlacement(-21.8, -48.6, 1.05, 0.5, -0.02, 2.6),
        makeDryPlacement(-39.6, 20.2, 1.05, 1.7, -0.02, 2.6),
        makeDryPlacement(67.2, -32.4, 1.05, 2.3, -0.02, 2.6),
        makeDryPlacement(62.8, 39.2, 1.05, 0.9, -0.02, 2.6),
      ],
      0.72,
      0.45
    ),
    { targetHeight: 0.65, windHook },
    { category: 'CayCoi', yOffset: -0.02, eagerRegister: true, prefabType: 'web-bui-la-dong' }
  );
  trackInstanced(
    'web-duong-xi-scan',
    'Khóm Dương Xỉ Tán Rộng 3D Scan',
    'web_duong_xi_co_thu.glb',
    claimCuratedPlantPlacements(
      [
        makeDryPlacement(-59.8, -12.6, 1.05, 0.4, -0.02, 2.8),
        makeDryPlacement(19.6, -58.2, 1.05, 1.6, -0.02, 3.0),
        makeDryPlacement(31.8, -54.8, 1.0, 2.5, -0.02, 3.0),
        makeBankEdgePlacement(36.2, -8.4, 1.0, 0.8, -0.02),
      ],
      0.65,
      0.4,
      true
    ),
    { targetHeight: 0.58, castShadow: false, windHook },
    { category: 'CayCoi', yOffset: -0.02, prefabType: 'web-duong-xi-co-thu' }
  );
  trackInstanced(
    'web-bui-ram-scan',
    'Bụi Cây Bờ Dậu 3D Scan',
    'web_bui_cay_bui_ram.glb',
    claimCuratedPlantPlacements(
      [
        makeDryPlacement(-47.8, 30.8, 1.15, 0.7, -0.02, 2.6),
        makeDryPlacement(-14.6, 24.8, 1.15, 1.9, -0.02, 2.6),
        makeDryPlacement(72.6, -18.2, 1.15, 2.4, -0.02, 2.6),
        makeDryPlacement(22.4, -61.8, 1.15, 1.1, -0.02, 3.0),
      ],
      0.85,
      0.55
    ),
    { targetHeight: 0.85, windHook },
    { category: 'CayCoi', yOffset: -0.02, prefabType: 'web-bui-cay-bui-ram' }
  );
  trackInstanced(
    'web-canh-cui-scan',
    'Cành Củi Khô Bãi Bồi & Xóm Nghèo',
    'web_canh_cui_kho.glb',
    [
      makeDryPlacement(-32.2, 24.6, 0.95, 0.6, -0.02, 2.6),
      makeDryPlacement(-64.2, -13.8, 1.0, 1.8, -0.02, 2.8),
      makeBankEdgePlacement(-46.4, 41.2, 0.95, 2.3, -0.02),
    ],
    { targetHeight: 0.34, castShadow: false },
    { category: 'CanhQuan', yOffset: -0.02, prefabType: 'web-canh-cui-kho' }
  );

  // 14E. Nông cụ nhà nông, rìu chẻ củi, bình tưới rau thiếc cổ, đá tảng rêu phong & gốc đa mục 3D Scan!
  trackInstanced(
    'web-binh-tuoi-vuon',
    'Bình Tưới Rau Thiếc Cổ Bên Luống Rau',
    'web_binh_tuoi_rau.glb',
    [
      makeDryPlacement(-31.8, 42.4, 1.05, 0.7, 0.01, 2.6),
      makeDryPlacement(47.8, 52.6, 1.05, 1.8, 0.01, 2.6),
      makeDryPlacement(74.8, 3.8, 1.05, -0.6, 0.01, 2.6),
    ],
    { targetHeight: 0.38 },
    { category: 'CanhQuan', yOffset: 0.01, eagerRegister: true, prefabType: 'web-binh-tuoi-rau' }
  );
  trackInstanced(
    'web-xeng-vuon',
    'Thuổng Sắt Làm Vườn Dựng Bờ Dậu',
    'web_xeng_lam_vuon.glb',
    [
      makeDryPlacement(-27.2, 40.4, 1.0, 0.3, 0.01, 2.6),
      makeDryPlacement(56.8, 44.2, 1.0, 1.5, 0.01, 2.6),
    ],
    { targetHeight: 0.96 },
    { category: 'CanhQuan', yOffset: 0.01, eagerRegister: true, prefabType: 'web-xeng-lam-vuon' }
  );
  trackInstanced(
    'web-riu-cui',
    'Rìu Chẻ Củi Sau Chái Bếp',
    'web_riu_che_cui.glb',
    [
      makeDryPlacement(-56.2, -16.8, 1.1, 0.9, 0.02, 2.6),
      makeDryPlacement(-19.2, 25.4, 1.1, 2.1, 0.02, 2.6),
      makeDryPlacement(75.8, -21.2, 1.1, 0.4, 0.02, 2.6),
    ],
    { targetHeight: 0.44 },
    { category: 'CanhQuan', yOffset: 0.02, eagerRegister: true, prefabType: 'web-riu-che-cui' }
  );
  trackInstanced(
    'web-da-tang-reu',
    'Cụm Đá Tảng Rêu Phong Quét 3D Bờ Hồ & Chân Miếu',
    'web_da_tang_reu_phong.glb',
    [
      makeBankEdgePlacement(44.2, -16.8, 1.05, 0.6, -0.05),
      makeBankEdgePlacement(54.8, -18.2, 1.0, 1.9, -0.05),
      makeDryPlacement(34.8, -58.6, 1.08, 2.4, -0.04, 3.0),
      makeDryPlacement(-47.8, 3.6, 1.12, 1.2, -0.05, 2.6),
      makeDryPlacement(13.2, 58.2, 1.04, 0.8, -0.05, 2.4),
      makeDryPlacement(37.4, -32.4, 1.08, 1.7, -0.05, 2.2),
      makeDryPlacement(74.6, 9.2, 1.06, 2.3, -0.05, 2.0),
      makeDryPlacement(49.2, 61.2, 1.05, 1.1, -0.05, 2.0),
      makeDryPlacement(-36.4, 24.8, 1.02, 2.6, -0.05, 2.4),
      makeDryPlacement(6.2, -12.6, 0.98, 0.4, -0.05, 2.4),
    ].filter((p) => isRoadClearAt(p.x, p.z, 0.6)),
    { targetHeight: 0.76 },
    { category: 'CanhQuan', yOffset: -0.05, eagerRegister: true, prefabType: 'web-da-tang-reu-phong' }
  );
  trackInstanced(
    'web-goc-da-co',
    'Gốc Cây Cổ Thụ Rêu Mục Bìa Tre',
    'web_goc_da_reu_co.glb',
    [
      makeDryPlacement(-48.6, 12.4, 1.05, 0.8, -0.03, 3.0),
      makeDryPlacement(32.4, -46.8, 1.0, 2.1, -0.03, 3.0),
      makeDryPlacement(78.6, 28.4, 1.04, 1.3, -0.03, 3.0),
    ],
    { targetHeight: 0.78 },
    { category: 'CanhQuan', yOffset: -0.03, eagerRegister: true, prefabType: 'web-goc-da-reu-co' }
  );

  // Đàn Cò Trắng Sải Cánh Thực Tế (`web_stork_egret.glb` morph-animated flying white storks/egrets!)
  const egrets = [];
  for (let e = 0; e < 10; e++) {
    const egretHolder = new THREE.Group();
    egretHolder.userData.skipGTAO = true;
    egretHolder.userData.isDynamicEco = true;
    installVisibilityGatedMatrixWorld(egretHolder);
    root.add(egretHolder);
    const baseAngle = (e / 10) * Math.PI * 2;
    egrets.push({
      mesh: egretHolder,
      center: new THREE.Vector3(-15 + (e % 4) * 28, 15.5 + (e % 2) * 3.5, -68 + (e % 3) * 26),
      radius: 26 + e * 3.5,
      speed: 0.22 + (e % 3) * 0.045,
      baseAngle,
      angle: baseAngle,
    });
  }

  function syncEgretOrbit(eg, elapsedSec, applyRotation) {
    const ang = eg.baseAngle + elapsedSec * eg.speed;
    eg.angle = ang;
    const cosA = Math.cos(ang);
    const sinA = Math.sin(ang);
    const ex = eg.center.x + cosA * eg.radius;
    const ez = eg.center.z + sinA * (eg.radius * 0.65);
    const ey = eg.center.y + Math.sin(elapsedSec * 1.6 + ang) * 0.55;
    eg.mesh.position.set(ex, ey, ez);
    if (applyRotation) {
      eg.mesh.rotation.set(0, Math.atan2(-sinA * eg.radius, cosA * eg.radius * 0.65), 0);
    }
  }
  track(
    assetManager.loadGLTF('web_stork_egret.glb').then((storkGltf) => {
      const box = new THREE.Box3().setFromObject(storkGltf.scene);
      const sz = new THREE.Vector3();
      box.getSize(sz);
      const maxDim = Math.max(sz.x, sz.y, sz.z, 0.001);
      const normScale = 1.25 / maxDim;

      egrets.forEach((eg, idx) => {
        const bird = storkGltf.scene.clone(true);
        bird.scale.setScalar(normScale);
        bird.traverse((c) => {
          if (c.isMesh) {
            c.castShadow = false;
            c.receiveShadow = false;
            c.userData.skipGTAO = true;
          }
        });
        eg.mesh.add(bird);
        if (storkGltf.animations && storkGltf.animations.length > 0) {
          const m = new THREE.AnimationMixer(bird);
          const act = m.clipAction(storkGltf.animations[0]);
          act.time = idx * 0.37;
          act.timeScale = 0.85 + (idx % 3) * 0.1;
          act.play();
          registerEcoMixer(m, eg.mesh, 72.0, 26.0);
        }
      });
    })
  );

  const { spawnEcosystemPrefab, cloneFromInstancedBundle } = createEcosystemPrefabSpawner({
    root,
    assetManager,
    registry,
    mixers,
    windHook,
    instancedBundles,
    riggedStoryNpcs,
    attachNpcGroundContactShadow,
    buildHangingBambooLantern,
  });

  // Prioritize essential actors, then proximity to the opening camera.
  streamScheduler.sortInitialQueue();

  function updateDistanceLOD(camX, camZ, camY = 1.65, camDirX = 0, camDirZ = 0, frustum = null) {
    lastCamX = camX;
    lastCamY = camY;
    lastCamZ = camZ;
    if (camY <= 500.0) {
      streamScheduler.setFocusPosition(camX, camZ);
    }
    const forceRevealAll = camY > 500.0;
    const isElevated = camY > 14.0 && !forceRevealAll;
    const useHorizon25m = !forceRevealAll && !isElevated && camY <= 9.5 && PERF_LOD_CONFIG.horizonSafe25mCull !== false;
    const hasFrustumDir = useHorizon25m && camDirX * camDirX + camDirZ * camDirZ > 0.5;

    for (let bi = 0; bi < instancedBundleEntries.length; bi++) {
      applyBundleDistanceLod(
        instancedBundleEntries[bi],
        camX,
        camZ,
        camY,
        camDirX,
        camDirZ,
        frustum,
        forceRevealAll,
        isElevated,
        useHorizon25m,
        hasFrustumDir
      );
    }

    for (let i = 0; i < soloEcoLodList.length; i++) {
      applySoloItemDistanceLod(
        soloEcoLodList[i],
        camX,
        camZ,
        camY,
        camDirX,
        camDirZ,
        frustum,
        forceRevealAll,
        isElevated,
        useHorizon25m,
        hasFrustumDir
      );
    }

    // Distance-cull flying white egrets beyond 72m in ground fog (updating orbit analytically at 10Hz even while culled)
    for (let e = 0; e < egrets.length; e++) {
      const eg = egrets[e];
      if (forceRevealAll || isElevated) {
        if (!eg.mesh.visible) {
          syncEgretOrbit(eg, latestElapsed, true);
          eg.mesh.visible = true;
        }
      } else {
        const ang = eg.baseAngle + latestElapsed * eg.speed;
        const ex = eg.center.x + Math.cos(ang) * eg.radius;
        const ez = eg.center.z + Math.sin(ang) * (eg.radius * 0.65);
        const dx = camX - ex;
        const dz = camZ - ez;
        const dSq = dx * dx + dz * dz;
        let vis = dSq <= 5184.0; // 72m^2
        if (vis && frustum && dSq > 196.0) {
          _ecoCullSphere.center.set(ex, 16.0, ez);
          _ecoCullSphere.radius = 6.0;
          if (!frustum.intersectsSphere(_ecoCullSphere)) {
            vis = false;
          }
        } else if (vis && hasFrustumDir && dSq > 400.0 && -(dx * camDirX + dz * camDirZ) < -6.0) {
          vis = false;
        }
        if (vis && !eg.mesh.visible) {
          syncEgretOrbit(eg, latestElapsed, true);
        }
        if (eg.mesh.visible !== vis) eg.mesh.visible = vis;
      }
    }

    npcSystem.updateDistanceLOD(camX, camZ, isElevated, camY, camDirX, camDirZ);
  }

  const _pigOinkPos = { x: 0, y: 0, z: 0 };
  let mobileEgretOrbitAccum = 0;

  return {
    root,
    npcSystem,
    readyPromise: Promise.allSettled(tasks),
    streamDistantVisuals,
    prefetchNearPosition: activePrefetchNearPosition,
    ensureZoneLoaded,
    getStreamStats,
    onStreamAttach,
    instancedBundles,
    ensureInstancedProxy,
    spawnEcosystemPrefab,
    cloneFromInstancedBundle,
    updateDistanceLOD,
    getDogBrainDiagnostics() {
      const cvXNow = cauVangBrainState.entry?.x ?? cauVangBrainState.baseX;
      const cvZNow = cauVangBrainState.entry?.z ?? cauVangBrainState.baseZ;
      return {
        cauVang: {
          id: 'eco:cau-vang-sting',
          x: +cvXNow.toFixed(2),
          z: +cvZNow.toFixed(2),
          state: cauVangBrainState.lastState,
          radarTriggeredCount: cauVangBrainState.radarTriggeredCount,
          yawOffsetDeg: +cauVangBrainState.currentOffsetYawDeg.toFixed(1),
        },
        villageDogs: activeVillageDogs.map((dg) => ({
          id: dg.id,
          x: +dg.x.toFixed(2),
          z: +dg.z.toFixed(2),
          guardBark: dg.guardBark,
          state: dg.lastBrainState,
          alarmCount: dg.alarmCount,
          lastAlarmAt: +dg.lastAlarmAt.toFixed(2),
          curSpeed: +(dg.curSpeed || 0).toFixed(3),
          sniffPauseTimer: +(dg.sniffPauseTimer || 0).toFixed(2),
          wpIdx: dg.wpIdx,
          wpCount: dg.waypoints ? dg.waypoints.length : 0,
          loopSpanMeters: +(dg.loopSpanMeters || 0).toFixed(2),
        })),
      };
    },
    isPointInBananaBush,
    hasNearbyDynamicCaster(px, pz, dirX = 0, dirZ = 0, radius = 8.5) {
      // Returns: 2 = actively walking/moving caster in lantern cone, 1 = stationary idle caster in cone, 0 = none
      const rSq = radius * radius;
      const hasDir = dirX * dirX + dirZ * dirZ > 0.5;
      let level = 0;
      const watchmen = npcSystem.getWatchmenAgents?.();
      if (watchmen) {
        for (let i = 0; i < watchmen.length; i++) {
          const w = watchmen[i];
          if (!w || !w.holder || !w.holder.visible) continue;
          const dx = w.holder.position.x - px;
          const dz = w.holder.position.z - pz;
          const dSq = dx * dx + dz * dz;
          if (dSq > rSq) continue;
          if (hasDir && dSq > 4.0 && dx * dirX + dz * dirZ < 0.0) continue;
          return 2;
        }
      }
      for (let i = 0; i < activeVillageDogs.length; i++) {
        const dg = activeVillageDogs[i];
        if (!dg) continue;
        const dx = dg.x - px;
        const dz = dg.z - pz;
        const dSq = dx * dx + dz * dz;
        if (dSq > rSq) continue;
        if (hasDir && dSq > 4.0 && dx * dirX + dz * dirZ < 0.0) continue;
        if ((dg.curSpeed || 0) > 0.04 || dg.baitEatTimer > 0) return 2;
        level = 1;
      }
      const npcs = npcSystem.riggedStoryNpcs;
      if (npcs) {
        for (let i = 0; i < npcs.length; i++) {
          const rn = npcs[i];
          if (!rn || !rn.holder || !rn.holder.visible) continue;
          const dx = rn.holder.position.x - px;
          const dz = rn.holder.position.z - pz;
          const dSq = dx * dx + dz * dz;
          if (dSq > rSq) continue;
          if (hasDir && dSq > 4.0 && dx * dirX + dz * dirZ < 0.0) continue;
          if ((rn.speed || 0) > 0.04 || rn.isWalking) return 2;
          level = 1;
        }
      }
      return level;
    },
    throwDogBait,
    distractNearbyDogsWithBait: throwDogBait,
    tickDogBait(dt) {
      const remaining = advanceBait(activeDogBait, activeVillageDogs, dt);
      if (!remaining && activeDogBait.active) {
        activeDogBait.active = false;
        dogBaitMesh.position.set(-61.5, -12.0, -7.3);
      }
      return remaining;
    },
    update(elapsed, dt, playerEyePos = null, brainContext = null) {
      latestElapsed = elapsed;
      const eyeX = playerEyePos ? playerEyePos.x : lastCamX;
      const eyeY = playerEyePos ? playerEyePos.y : 1.68;
      const eyeZ = playerEyePos ? playerEyePos.z : lastCamZ;

      if (!cachedSceneCamera && scene) {
        for (let i = 0; i < scene.children.length; i++) {
          if (scene.children[i].isCamera) {
            cachedSceneCamera = scene.children[i];
            break;
          }
        }
      }
      let camDirX = 0;
      let camDirZ = 0;
      if (cachedSceneCamera) {
        const ce = cachedSceneCamera.matrixWorld.elements;
        camDirX = -ce[8];
        camDirZ = -ce[10];
      }
      const hasCamDir = camDirX !== 0 || camDirZ !== 0;
      const isElevated = eyeY > 14.0;

      // Distance, visibility & frustum-throttled creature mixers (pigs, Cậu Vàng, village dogs, egrets)
      for (let mi = 0; mi < mixers.length; mi++) {
        const entry = mixers[mi];
        const isRec = Boolean(entry && entry.isEcoMixerRec);
        const mixer = isRec ? entry.mixer : entry;
        if (!mixer) continue;
        const holder = isRec ? entry.holder : mixer.getRoot?.();

        if (holder && !holder.visible) continue;

        let dSq = 0;
        if (holder && holder.position) {
          const dx = holder.position.x - eyeX;
          const dz = holder.position.z - eyeZ;
          dSq = dx * dx + dz * dz;
          let maxSq = isElevated ? 5625.0 : isRec ? entry.maxDistSq : 1764.0;
          if (touchStream && !isElevated) {
            maxSq = Math.min(maxSq, maxSq > 2500.0 ? 3136.0 : 1024.0);
          }
          if (dSq > maxSq) continue;

          if (hasCamDir && dSq > 25.0) {
            const dot = dx * camDirX + dz * camDirZ;
            if (dot < 0 && dot * dot > 0.0625 * dSq) {
              continue;
            }
          }
        }

        const midSq = isRec ? entry.midDistSq : 256.0;
        if (!isRec) {
          mixer.update(dt);
        } else if (touchStream) {
          // Mobile-only tiered creature animation cadence: <10m full rate, 10m..mid 30Hz, >mid 15Hz
          if (dSq <= 100.0) {
            entry.accumDt = 0;
            mixer.update(dt);
          } else {
            const stepInterval = dSq <= midSq ? 0.0333 : 0.0667;
            entry.accumDt += dt;
            if (entry.accumDt >= stepInterval) {
              mixer.update(entry.accumDt);
              entry.accumDt = 0;
            }
          }
        } else if (dSq <= midSq) {
          entry.accumDt = 0;
          mixer.update(dt);
        } else {
          entry.accumDt += dt;
          if (entry.accumDt >= 0.0333) {
            mixer.update(entry.accumDt);
            entry.accumDt = 0;
          }
        }
      }

      npcSystem.update(elapsed, dt, eyeX, eyeY, eyeZ, camDirX, camDirZ, brainContext);

      // Ally Cậu Vàng Brain: friendly <= ±22° turn toward Chí Phèo + Reverse Watchman Radar warning!
      if (cauVangBrainState.holder && !cauVangBrainState.entry?.deleted) {
        const cvLiveX = cauVangBrainState.entry?.x ?? cauVangBrainState.baseX;
        const cvLiveY = cauVangBrainState.entry?.y ?? cauVangBrainState.baseY;
        const cvLiveZ = cauVangBrainState.entry?.z ?? cauVangBrainState.baseZ;
        const cvHomeRot = cauVangBrainState.entry?.rotY ?? cauVangBrainState.baseRotY;
        const dCvPlayerSq =
          (eyeX - cvLiveX) * (eyeX - cvLiveX) + (eyeZ - cvLiveZ) * (eyeZ - cvLiveZ);

        let nearWm = null;
        let minWmCvSq = Infinity;
        const wmList = brainContext?.watchmenAgents;
        if (wmList && dCvPlayerSq < 15.5 * 15.5) {
          for (let wi = 0; wi < wmList.length; wi++) {
            const wm = wmList[wi];
            if (!wm || wm.isPinned?.() || !wm.holder) continue;
            const dwx = wm.holder.position.x - cvLiveX;
            const dwz = wm.holder.position.z - cvLiveZ;
            const dSqW = dwx * dwx + dwz * dwz;
            if (dSqW < minWmCvSq) {
              minWmCvSq = dSqW;
              nearWm = wm;
            }
          }
        }

        let targetOffsetYaw = 0;
        if (brainContext && nearWm && minWmCvSq < 19.5 * 19.5 && dCvPlayerSq < 15.5 * 15.5) {
          cauVangBrainState.lastState = 'ally_watchman_radar';
          const toWmYaw = Math.atan2(
            nearWm.holder.position.x - cvLiveX,
            nearWm.holder.position.z - cvLiveZ
          );
          let relW = toWmYaw - cvHomeRot;
          while (relW > Math.PI) relW -= Math.PI * 2;
          while (relW < -Math.PI) relW += Math.PI * 2;
          targetOffsetYaw = Math.max(-0.384, Math.min(0.384, relW));

          if (elapsed >= cauVangBrainState.nextRadarWarnAt) {
            cauVangBrainState.nextRadarWarnAt = elapsed + 10.0;
            cauVangBrainState.radarTriggeredCount++;
            _dogBarkPos.x = cvLiveX;
            _dogBarkPos.y = cvLiveY + 0.45;
            _dogBarkPos.z = cvLiveZ;
            cauVangBrainState.voicePos.x = cvLiveX;
            cauVangBrainState.voicePos.y = cvLiveY + 0.45;
            cauVangBrainState.voicePos.z = cvLiveZ;
            audio?.playDogBark?.(_dogBarkPos, false);
            brainContext.onWhisper?.(
              'Cậu Vàng gừ sủa báo hiệu ra đầu ngõ — Tuần đinh đang đi tuần tới gần!',
              'ally',
              'cau-vang-radar',
              9.5,
              cauVangBrainState.voicePos
            );
          }
        } else if (dCvPlayerSq < 6.5 * 6.5 && dCvPlayerSq > 0.04) {
          cauVangBrainState.lastState = 'ally_greet';
          const toChiyaw = Math.atan2(eyeX - cvLiveX, eyeZ - cvLiveZ);
          let relP = toChiyaw - cvHomeRot;
          while (relP > Math.PI) relP -= Math.PI * 2;
          while (relP < -Math.PI) relP += Math.PI * 2;
          targetOffsetYaw = Math.max(-0.384, Math.min(0.384, relP));
        } else {
          cauVangBrainState.lastState = 'ally_idle';
        }

        const desiredCvYaw = cvHomeRot + targetOffsetYaw;
        let dCvYaw = desiredCvYaw - cauVangBrainState.holder.rotation.y;
        while (dCvYaw > Math.PI) dCvYaw -= Math.PI * 2;
        while (dCvYaw < -Math.PI) dCvYaw += Math.PI * 2;
        cauVangBrainState.holder.rotation.y += dCvYaw * (1.0 - Math.exp(-5.5 * dt));
        let curOff = cauVangBrainState.holder.rotation.y - cvHomeRot;
        while (curOff > Math.PI) curOff -= Math.PI * 2;
        while (curOff < -Math.PI) curOff += Math.PI * 2;
        cauVangBrainState.currentOffsetYawDeg = curOff / DEG2RAD;
      }

      for (let di = 0; di < activeVillageDogs.length; di++) {
        const dg = activeVillageDogs[di];
        if (dg.entry?.deleted || dg.holder.userData?.editorDeleted) continue;
        const dPlayerSq = (eyeX - dg.x) * (eyeX - dg.x) + (eyeZ - dg.z) * (eyeZ - dg.z);
        if (!dg.holder.visible && dPlayerSq > 4900.0 && !(dg.baitEatTimer > 0)) continue;
        let dogDt = dt;
        if (touchStream && !dg.holder.visible && dPlayerSq > 900.0 && !(dg.baitEatTimer > 0)) {
          dg._mobileFarAccum = (dg._mobileFarAccum || 0) + dt;
          if (dg._mobileFarAccum < 0.2) continue;
          dogDt = Math.min(0.25, dg._mobileFarAccum);
          dg._mobileFarAccum = 0;
        } else if (dg._mobileFarAccum) {
          dg._mobileFarAccum = 0;
        }

        if (dg.baitEatTimer > 0) {
          dg.lastBrainState = 'eating_bait';
          const dxb = dg.baitTargetX - dg.x;
          const dzb = dg.baitTargetZ - dg.z;
          const distB = Math.hypot(dxb, dzb);
          if (distB > 0.38 && dg.waypoints && !dg.pinned) {
            const desiredYawB = Math.atan2(dxb / distB, dzb / distB);
            let dYawB = desiredYawB - dg.holder.rotation.y;
            while (dYawB > Math.PI) dYawB -= Math.PI * 2;
            while (dYawB < -Math.PI) dYawB += Math.PI * 2;
            dg.holder.rotation.y += dYawB * (1.0 - Math.exp(-7.5 * dt));
            const stepB = Math.min(distB - 0.32, (dg.speed || 1.35) * 1.25 * dt);
            const step = registry.resolveCapsuleHorizontal(
              dg.x + (dxb / distB) * stepB, dg.z + (dzb / distB) * stepB,
              dg.y, 0.7, 0.22, { ignoreOwnerId: dg.id, skipSoftActors: true }
            );
            dg.x = step.x;
            dg.z = step.z;
            const terrYB = getTerrainElevation(dg.x, dg.z);
            dg.y = registry.getSurfaceElevation(dg.x, dg.z, terrYB);
            dg.holder.position.set(dg.x, dg.y, dg.z);
            dg.curSpeed = dg.speed || 1.35;
          } else {
            dg.curSpeed = 0;
            if (distB > 0.05) {
              const faceBaitYaw = Math.atan2(dxb, dzb);
              let dYawB = faceBaitYaw - dg.holder.rotation.y;
              while (dYawB > Math.PI) dYawB -= Math.PI * 2;
              while (dYawB < -Math.PI) dYawB += Math.PI * 2;
              dg.holder.rotation.y += dYawB * (1.0 - Math.exp(-5.0 * dt));
            }
          }
          if (dg.holder.visible && dg.trotAction && dg.sniffAction) {
            const trotWB = dg.curSpeed > 0.2 ? 1.0 : 0.0;
            dg.trotAction.setEffectiveWeight(trotWB);
            dg.sniffAction.setEffectiveWeight(1.0 - trotWB);
          }
          continue;
        }

        if (dg.waypoints && !dg.pinned && dPlayerSq <= 4900.0) {
          if (dg.sniffPauseTimer > 0) {
            dg.sniffPauseTimer = Math.max(0, dg.sniffPauseTimer - dogDt);
            dg.curSpeed = Math.max(0, dg.curSpeed - 3.6 * dogDt);
          } else {
            const targetWp = dg.waypoints[dg.wpIdx];
            const dxw = targetWp[0] - dg.x;
            const dzw = targetWp[1] - dg.z;
            const distW = Math.hypot(dxw, dzw);
            if (distW < 0.36) {
              dg.wpVisitedCount = (dg.wpVisitedCount || 0) + 1;
              dg.wpIdx = (dg.wpIdx + 1) % dg.waypoints.length;
              if (dg.wpVisitedCount % 2 === 0) {
                dg.sniffPauseTimer = 1.6;
                dg.curSpeed = 0;
              }
            } else {
              const dirXw = dxw / distW;
              const dirZw = dzw / distW;
              const desiredYaw = Math.atan2(dirXw, dirZw);
              let dYaw = desiredYaw - dg.holder.rotation.y;
              while (dYaw > Math.PI) dYaw -= Math.PI * 2;
              while (dYaw < -Math.PI) dYaw += Math.PI * 2;
              dg.holder.rotation.y += dYaw * (1.0 - Math.exp(-6.2 * dogDt));

              let dYawNow = desiredYaw - dg.holder.rotation.y;
              while (dYawNow > Math.PI) dYawNow -= Math.PI * 2;
              while (dYawNow < -Math.PI) dYawNow += Math.PI * 2;
              const cosDog = Math.cos(dYawNow);
              const turnAlign = Math.pow(Math.max(0.05, cosDog), 1.6);

              const willSniffHere = ((dg.wpVisitedCount || 0) + 1) % 2 === 0;
              let arrivalScale = 1.0;
              if (willSniffHere && distW < 1.1) {
                const u = Math.max(0, Math.min(1, distW / 1.1));
                arrivalScale = 0.22 + 0.78 * (u * u * (3.0 - 2.0 * u));
              }

              const targetSpd = dg.speed * turnAlign * arrivalScale;
              const accel = targetSpd < dg.curSpeed ? 3.4 : 2.3;
              dg.curSpeed =
                dg.curSpeed < targetSpd
                  ? Math.min(targetSpd, dg.curSpeed + accel * dogDt)
                  : Math.max(targetSpd, dg.curSpeed - accel * dogDt);

              if (cosDog >= 0.1) {
                const bodyFwdX = Math.sin(dg.holder.rotation.y);
                const bodyFwdZ = Math.cos(dg.holder.rotation.y);
                const blendB = distW > 0.65 ? 0.8 : Math.max(0.2, (distW / 0.65) * 0.8);
                let stepDirX = bodyFwdX * blendB + dirXw * (1.0 - blendB);
                let stepDirZ = bodyFwdZ * blendB + dirZw * (1.0 - blendB);
                const sLen = Math.hypot(stepDirX, stepDirZ);
                if (sLen > 1e-4) {
                  stepDirX /= sLen;
                  stepDirZ /= sLen;
                }
                const step = Math.min(distW, dg.curSpeed * dogDt);
                dg.x += stepDirX * step;
                dg.z += stepDirZ * step;
                const terrY = getTerrainElevation(dg.x, dg.z);
                dg.y =
                  dg.holder.visible && dPlayerSq <= 625.0
                    ? registry.getSurfaceElevation(dg.x, dg.z, terrY)
                    : terrY;
                dg.holder.position.set(dg.x, dg.y, dg.z);
              }
            }
          }

          if (dg.holder.visible && dg.trotAction) {
            const spdRatio = dg.curSpeed / Math.max(0.4, dg.speed);
            if (dg.sniffAction) {
              const trotW = Math.max(0, Math.min(1, spdRatio * 1.45));
              dg.trotAction.setEffectiveWeight(trotW);
              dg.sniffAction.setEffectiveWeight(1.0 - trotW);
            }
            dg.trotAction.timeScale = Math.max(0.32, spdRatio * dg.baseAnimScale);
          }
        }

        if (dg.guardBark) {
          const inNhaNgangShelter =
            (eyeX - -52.4) * (eyeX - -52.4) + (eyeZ - -13.6) * (eyeZ - -13.6) <= 4.35 * 4.35 ||
            (eyeX - -61.56) * (eyeX - -61.56) + (eyeZ - -7.3) * (eyeZ - -7.3) <= 4.8 * 4.8;
          if (!inNhaNgangShelter && dPlayerSq < 9.5 * 9.5) {
            // Chó săn nhà Bá Kiến đánh hơi thấy Chí Phèo trong bán kính 7.5m kể cả khi nấp trong bụi chuối!
            // Muốn qua mặt trong bán kính < 7.5m phải ném Bả Chó [R] (cơm nguội trộn mỡ) nhử ăn im tiếng 24s!
            const lanternQuiet =
              brainContext?.lanternMode !== undefined
                ? brainContext.lanternMode <= 1
                : !brainContext?.lanternOn;
            const indoorWallBlocked =
              Boolean(registry?.isPointIndoorSheltered?.(eyeX, eyeZ)) &&
              Boolean(
                registry?.hasLineOfSight &&
                  !registry.hasLineOfSight(dg.x, dg.y + 0.48, dg.z, eyeX, eyeY, eyeZ)
              );
            const stealthBypass = Boolean(
              indoorWallBlocked ||
                (brainContext &&
                  brainContext.isCrouched &&
                  lanternQuiet &&
                  (brainContext.playerSpeed ?? 0) < 1.85 &&
                  dPlayerSq > 7.5 * 7.5)
            );
            if (stealthBypass) {
              dg.lastBrainState = 'stealth_bypassed';
            } else {
              dg.lastBrainState = 'guard_alert';
              if (!dg.waypoints && dPlayerSq > 0.04) {
                const faceYaw = Math.atan2(eyeX - dg.x, eyeZ - dg.z);
                let dYawG = faceYaw - dg.holder.rotation.y;
                while (dYawG > Math.PI) dYawG -= Math.PI * 2;
                while (dYawG < -Math.PI) dYawG += Math.PI * 2;
                dg.holder.rotation.y += dYawG * (1.0 - Math.exp(-6.5 * dt));
              }
              if (brainContext && elapsed >= dg.nextAlarmBarkAt) {
                dg.nextAlarmBarkAt = elapsed + 8.5;
                dg.nextBarkAt = Math.max(dg.nextBarkAt, elapsed + 8.5);
                dg.alarmCount++;
                dg.lastAlarmAt = elapsed;
                _dogBarkPos.x = dg.x;
                _dogBarkPos.y = dg.y + 0.45;
                _dogBarkPos.z = dg.z;
                audio?.playDogBark?.(_dogBarkPos, true);
                brainContext.onSoundAlarm?.(
                  dg.x,
                  dg.z,
                  19.5,
                  2,
                  'Chó giữ cổng Dinh Bá Kiến sủa dữ dội — Tuần đinh đang đổ tới!',
                  'danger',
                  dg.id,
                  8.5
                );
              } else if (!brainContext && elapsed >= dg.nextBarkAt) {
                dg.nextBarkAt = elapsed + 8.5 + Math.random() * 5.0;
                _dogBarkPos.x = dg.x;
                _dogBarkPos.y = dg.y + 0.45;
                _dogBarkPos.z = dg.z;
                audio?.playDogBark?.(_dogBarkPos, true);
              }
            }
          } else {
            dg.lastBrainState = 'calm';
          }
        } else {
          // 4 Roaming / Yard Village Dogs: sprinting within 6.2m startles them into a stealth-alerting bark!
          if (brainContext && brainContext.isSprinting && dPlayerSq < 6.2 * 6.2) {
            dg.lastBrainState = 'startled_sprint_bark';
            if (elapsed >= dg.nextAlarmBarkAt) {
              dg.nextAlarmBarkAt = elapsed + 9.0;
              dg.nextBarkAt = Math.max(dg.nextBarkAt, elapsed + 9.0);
              dg.alarmCount++;
              dg.lastAlarmAt = elapsed;
              _dogBarkPos.x = dg.x;
              _dogBarkPos.y = dg.y + 0.45;
              _dogBarkPos.z = dg.z;
              audio?.playDogBark?.(_dogBarkPos, true);
              brainContext.onSoundAlarm?.(
                dg.x,
                dg.z,
                13.5,
                1,
                'Tiếng bước chạy làm chó xóm sủa rộ trong đêm!',
                'fear',
                dg.id,
                9.0
              );
            }
          } else {
            dg.lastBrainState = dPlayerSq < 6.5 * 6.5 ? 'calm_near' : 'calm';
            if (dPlayerSq < 6.5 * 6.5 && elapsed >= dg.nextBarkAt) {
              dg.nextBarkAt = elapsed + 16.0 + Math.random() * 10.0;
              _dogBarkPos.x = dg.x;
              _dogBarkPos.y = dg.y + 0.45;
              _dogBarkPos.z = dg.z;
              audio?.playDogBark?.(_dogBarkPos, false);
            }
          }
        }
      }

      const pigMaxDistSq = touchStream && !isElevated ? 1024.0 : 1764.0;
      for (let pi = 0; pi < walkingPigs.length; pi++) {
        const wp = walkingPigs[pi];
        if (wp.deleted || !wp.mesh.visible) continue;
        const dxp = wp.cx - eyeX;
        const dzp = wp.cz - eyeZ;
        const distSq = dxp * dxp + dzp * dzp;
        if (distSq > pigMaxDistSq) continue; // Skip distant pig path updates
        wp.angle += dt * 0.45;
        const cosA = Math.cos(wp.angle);
        const sinA = Math.sin(wp.angle);
        const px = wp.cx + cosA * wp.r;
        const pz = wp.cz + sinA * wp.r;
        const py = getTerrainElevation(px, pz);
        wp.mesh.position.set(px, py, pz);
        wp.mesh.rotation.set(0, Math.atan2(-sinA, cosA), 0);
        if (distSq < 81.0 && elapsed >= (wp.nextOinkAt || 0)) {
          wp.nextOinkAt = elapsed + 10.0 + Math.random() * 7.5;
          _pigOinkPos.x = px;
          _pigOinkPos.y = py + 0.42;
          _pigOinkPos.z = pz;
          audio?.playPigOink?.(_pigOinkPos);
        }
      }

      if (elapsed >= (root.userData._nextBuffaloMooAt || 0)) {
        for (let bi = 0; bi < CURATED_PASTURE_BUFFALOES.length; bi++) {
          const bf = CURATED_PASTURE_BUFFALOES[bi];
          const dxb = bf.x - eyeX;
          const dzb = bf.z - eyeZ;
          if (dxb * dxb + dzb * dzb < 225.0) {
            root.userData._nextBuffaloMooAt = elapsed + 15.0 + Math.random() * 9.0;
            audio?.playBuffaloMoo?.({ x: bf.x, y: getTerrainElevation(bf.x, bf.z) + 1.15, z: bf.z });
            break;
          }
        }
      }

      let runEgretOrbits = true;
      if (touchStream && !isElevated) {
        mobileEgretOrbitAccum += dt;
        if (mobileEgretOrbitAccum >= 0.0333) {
          mobileEgretOrbitAccum = 0;
        } else {
          runEgretOrbits = false;
        }
      }
      if (runEgretOrbits) {
        for (let ei = 0; ei < egrets.length; ei++) {
          const eg = egrets[ei];
          if (!eg.mesh.visible) continue;
          syncEgretOrbit(eg, elapsed, true);
        }
      }
    },
    dispose() {
      streamScheduler.dispose();
      for (const entry of mixers) {
        const m = entry?.isEcoMixerRec ? entry.mixer : entry;
        m?.stopAllAction?.();
      }
      mixers.length = 0;
      npcSystem.dispose();
      instancedBundles.clear();
      instancedBundleEntries.length = 0;
    },
  };
}
