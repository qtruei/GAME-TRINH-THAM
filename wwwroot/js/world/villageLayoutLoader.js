import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import {
  VILLAGE_ROADS,
  VILLAGE_PONDS,
  getTerrainElevation,
  getRiverDistanceInfo,
} from '../config/villageConfig.js';

const ARCH_PREFAB_TYPES = new Set([
  'dinh-lang',
  'nha-ba-kien',
  'cong-lang',
  'mieu-gach-co',
  'lo-gach-cu',
  'lo-gach-dong-lua',
  'nha-vach-dat',
  'nha-gach-3gian',
  'nha-ngang-bep',
  'leu-cho',
  'cong-tru-gach',
  'cong-go-2-canh',
  'cong-khung-voi',
  'canh-cong-go-le',
  'diem-canh',
  'tuong-gach',
  'tuong-voi-bac-bo',
  'tuong-voi-thap',
  'rao-tre-don',
  'san-gach-do',
  'ben-da-song',
  'cau-ao-tre',
  'dong-rom',
  'do-nan',
  'den-dau-cot',
  'binh-phong-da',
  'be-nuoc-mua',
  'gian-bau-tre',
  'cay-cau-trau',
  'cay-cau-don-a',
  'cay-cau-don-b',
  'cay-cau-don-c',
  'chum-nuoc-gao-dua',
  'nia-ro-choi-rom',
  'bo-cui-bep',
  'chong-tre-hien',
  'tam-quan-ba-kien',
  'tru-bieu-nghi-mon',
  'bon-cay-da-co',
  'chieu-coi-phoi-thoc',
]);

/**
 * Applies persisted road polylines and pond coordinates BEFORE `buildTerrainAndWater` runs.
 */
export function applyRoadAndPondOverrides(savedLayout) {
  if (!savedLayout) return;
  if (savedLayout.roads && typeof savedLayout.roads === 'object') {
    for (const [roadKey, pts] of Object.entries(savedLayout.roads)) {
      if (VILLAGE_ROADS[roadKey] && Array.isArray(pts) && pts.length >= 2) {
        VILLAGE_ROADS[roadKey] = pts.map((pt) => [Number(pt[0]) || 0, Number(pt[1]) || 0]);
      }
    }
  }
  if (Array.isArray(savedLayout.ponds)) {
    savedLayout.ponds.forEach((sp, idx) => {
      if (!VILLAGE_PONDS[idx] || !sp) return;
      VILLAGE_PONDS[idx].cx = Number(sp.cx);
      VILLAGE_PONDS[idx].cz = Number(sp.cz);
      VILLAGE_PONDS[idx].rx = Math.max(1.5, Number(sp.rx) || VILLAGE_PONDS[idx].rx);
      VILLAGE_PONDS[idx].rz = Math.max(1.5, Number(sp.rz) || VILLAGE_PONDS[idx].rz);
    });
  }
}

/**
 * Deep-clones an existing 3D entity on the map during persisted layout hydration,
 * preserving solid `colliders` and walkable `floorSlabs` 1:1.
 */
export function cloneSceneEntity(
  baseId,
  { id, label = null, x = 0, y = null, z = 0, rotY = 0, scale = 1.0 },
  { registry, archSystem }
) {
  const baseEntry = registry.editableEntities.get(baseId);
  if (!baseEntry || !baseEntry.object3D) return null;

  const clonedObj = SkeletonUtils.clone(baseEntry.object3D);
  clonedObj.traverse((node) => {
    if (node !== clonedObj && node.userData && node.userData.editableEntityId) {
      delete node.userData.editableEntityId;
    }
    if (node.isMesh && node.geometry?.type === 'TorusGeometry') {
      node.visible = false;
    }
  });
  clonedObj.visible = true;

  const parentGroup = baseEntry.object3D.parent || archSystem.root;
  parentGroup.add(clonedObj);

  const baseYOffset = baseEntry.autoGround
    ? baseEntry.initY - getTerrainElevation(baseEntry.initX, baseEntry.initZ)
    : baseEntry.initY;

  const finalY = Number.isFinite(y)
    ? y
    : baseEntry.autoGround
      ? getTerrainElevation(x, z) + baseYOffset
      : baseYOffset;

  const srcColliders = registry.colliders.filter((c) => c.ownerId === baseId);
  const srcSlabs = registry.floorSlabs.filter((s) => s.ownerId === baseId);
  const srcFootprints = registry.footprints.filter((f) => f.ownerId === baseId);
  const srcMeshSurfaces = registry.meshSurfaces.filter((m) => m.ownerId === baseId);

  registry.withOwner(id, () => {
    for (const c of srcColliders) {
      registry.addBoxCollider(
        c.origCX,
        c.origCZ,
        c.origSX,
        c.origSZ,
        c.baseEnabled,
        id,
        c.origRotY || 0,
        c.origMinY ?? -999,
        c.origMaxY ?? 999,
        Boolean(c.walkableTop)
      );
    }
    for (const s of srcSlabs) {
      registry.addFloorSlab(s.origCX, s.origCZ, s.origSX, s.origSZ, s.origFloorY, id, s.origRotY || 0);
    }
    for (const f of srcFootprints) {
      registry.addFootprintBox(f.origCX, f.origCZ, f.origSX, f.origSZ, f.tag);
    }
  });
  for (const ms of srcMeshSurfaces) {
    registry.registerWalkableSurfaceRef(id, ms.surface);
  }

  const cleanBaseName = (label || baseEntry.label).replace(/\s*\((Mới|Nhân bản|Bản Sao)\)\s*$/i, '');
  const entry = registry.registerEditableEntity({
    id,
    label: label || `${cleanBaseName} (Nhân bản)`,
    category: baseEntry.category || 'KienTruc',
    object3D: clonedObj,
    worldX: baseEntry.initX,
    worldY: baseEntry.initY,
    worldZ: baseEntry.initZ,
    rotY: baseEntry.initRotY,
    scale: baseEntry.initScale || 1.0,
    autoGround: baseEntry.autoGround,
    yOffset: baseEntry.autoGround ? finalY - getTerrainElevation(x, z) : finalY,
    prefabType: `clone-entity:${baseId}`,
    isSpawned: true,
  });
  entry.cloneSourceId = baseId;

  registry.updateEntityTransform(id, x, finalY, z, rotY, scale, false);
  return entry;
}

async function instantiateSpawnSpec(sp, { registry, archSystem, ecoSystem }) {
  if (!sp || !sp.id || !sp.prefabType) return null;
  const x = Number(sp.x) || 0;
  const z = Number(sp.z) || 0;
  const y = Number.isFinite(sp.y) ? Number(sp.y) : null;
  const rotY = Number(sp.rotY) || 0;
  const scale = Number(sp.scale) || 1.0;

  let entry = null;
  if (sp.prefabType.startsWith('clone-inst:')) {
    const bundleKey = sp.prefabType.slice('clone-inst:'.length);
    entry = await ecoSystem.cloneFromInstancedBundle({
      id: sp.id,
      bundleKey,
      label: sp.label || null,
      x,
      y,
      z,
      rotY,
      scale,
    });
    return entry;
  }

  if (sp.prefabType.startsWith('clone-entity:')) {
    const baseId = sp.prefabType.slice('clone-entity:'.length);
    entry = cloneSceneEntity(
      baseId,
      { id: sp.id, label: sp.label || null, x, y, z, rotY, scale },
      { registry, archSystem }
    );
    return entry;
  }

  if (ARCH_PREFAB_TYPES.has(sp.prefabType)) {
    entry = await archSystem.spawnArchitecturePrefab({
      id: sp.id,
      prefabType: sp.prefabType,
      label: sp.label || null,
      x,
      z,
      rotY,
      scale,
    });
  } else {
    entry = await ecoSystem.spawnEcosystemPrefab({
      id: sp.id,
      prefabType: sp.prefabType,
      label: sp.label || null,
      x,
      z,
      rotY,
      scale,
    });
  }

  if (entry && Number.isFinite(y)) {
    if (entry.autoGround) {
      entry.yOffset = y - getTerrainElevation(entry.x, entry.z);
    }
    registry.updateEntityTransform(sp.id, entry.x, y, entry.z, entry.rotY, entry.scale, false);
  }
  return entry;
}

/**
 * Applies persisted village layout entities and transform/deletion overrides AFTER builders finish loading.
 */
export async function applySavedEntitiesAfterBuild(
  savedLayout,
  { registry, archSystem, ecoSystem }
) {
  if (!savedLayout) return;

  if (Array.isArray(savedLayout.spawned)) {
    for (const sp of savedLayout.spawned) {
      try {
        await instantiateSpawnSpec(sp, { registry, archSystem, ecoSystem });
      } catch (err) {
        console.warn('[VillageLayoutLoader] Could not restore spawned entity:', sp, err);
      }
    }
  }

  if (savedLayout.overrides && typeof savedLayout.overrides === 'object') {
    for (const [id, ov] of Object.entries(savedLayout.overrides)) {
      if (!ov) continue;
      if (id.startsWith('inst:')) {
        const parts = id.split(':');
        if (parts.length === 3) {
          ecoSystem.ensureInstancedProxy(parts[1], Number(parts[2]));
        }
      }
      const entry = registry.editableEntities.get(id);
      if (!entry) continue;
      const nx = Number.isFinite(ov.x) ? ov.x : entry.x;
      const nz = Number.isFinite(ov.z) ? ov.z : entry.z;
      const ny = Number.isFinite(ov.y) ? ov.y : entry.y;
      const nRot = Number.isFinite(ov.rotY) ? ov.rotY : entry.rotY;
      const nScale = Number.isFinite(ov.scale) && ov.scale > 0.05 ? ov.scale : entry.scale;
      if (entry.autoGround) {
        entry.yOffset = ny - getTerrainElevation(nx, nz);
      }
      registry.updateEntityTransform(id, nx, ny, nz, nRot, nScale, Boolean(ov.deleted));
    }
  }
}

/**
 * Post-Load Spatial De-Confliction Pass (Async Time-Sliced <= 3.8ms/slice + O(1) 10m Spatial Hash Grids).
 */
export async function deconflictWorldOverlaps({ registry, ecoSystem }) {
  if (!registry || !ecoSystem) return;

  const SLICE_BUDGET_MS = 3.8;
  let sliceStart = performance.now();
  const yieldSlice = () =>
    new Promise((resolve) => {
      if (
        typeof requestAnimationFrame === 'function' &&
        typeof document !== 'undefined' &&
        document.visibilityState === 'visible'
      ) {
        requestAnimationFrame(() => resolve());
      } else {
        setTimeout(resolve, 0);
      }
    });
  const maybeYield = async () => {
    if (performance.now() - sliceStart >= SLICE_BUDGET_MS) {
      await yieldSlice();
      sliceStart = performance.now();
    }
  };

  const CELL_SIZE = 10.0;
  const INV_CELL = 1.0 / CELL_SIZE;
  const cellKey = (cx, cz) => ((cx + 4096) << 13) ^ (cz + 4096);
  const insertBoxIntoGrid = (grid, minX, maxX, minZ, maxZ, item) => {
    const x0 = Math.floor(minX * INV_CELL);
    const x1 = Math.floor(maxX * INV_CELL);
    const z0 = Math.floor(minZ * INV_CELL);
    const z1 = Math.floor(maxZ * INV_CELL);
    for (let ix = x0; ix <= x1; ix++) {
      for (let iz = z0; iz <= z1; iz++) {
        const k = cellKey(ix, iz);
        let bucket = grid.get(k);
        if (!bucket) {
          bucket = [];
          grid.set(k, bucket);
        }
        bucket.push(item);
      }
    }
  };

  const tmpBox = new THREE.Box3();
  const tmpSize = new THREE.Vector3();
  const tmpCenter = new THREE.Vector3();

  const structGrid = new Map();
  for (const [id, ent] of registry.editableEntities.entries()) {
    if (ent.deleted || !ent.object3D) continue;
    if (ent.category === 'KienTruc' || ent.prefabType === 'san-gach-do') {
      const savedRot = ent.object3D.rotation.y;
      if (Math.abs(savedRot) > 1e-6) {
        ent.object3D.rotation.y = 0;
        ent.object3D.updateMatrix();
        ent.object3D.updateMatrixWorld(true);
        tmpBox.setFromObject(ent.object3D);
        ent.object3D.rotation.y = savedRot;
        ent.object3D.updateMatrix();
        ent.object3D.updateMatrixWorld(true);
      } else {
        ent.object3D.updateMatrix();
        ent.object3D.updateMatrixWorld(true);
        tmpBox.setFromObject(ent.object3D);
      }
      if (!tmpBox.isEmpty()) {
        tmpBox.getSize(tmpSize);
        tmpBox.getCenter(tmpCenter);
        const dxL = tmpCenter.x - ent.object3D.position.x;
        const dzL = tmpCenter.z - ent.object3D.position.z;
        const c = Math.cos(savedRot);
        const s = Math.sin(savedRot);
        const cx = ent.object3D.position.x + dxL * c + dzL * s;
        const cz = ent.object3D.position.z - dxL * s + dzL * c;

        if (ent.isSpawned) {
          registry.withOwner(id, () => {
            registry.addFootprintBox(cx, cz, tmpSize.x + 0.6, tmpSize.z + 0.6, 'spawn-building', id, savedRot);
          });
        }
        const isNonRoofStructure =
          id.includes('san-gach') ||
          id.includes('tuong') ||
          id.includes('rao') ||
          id.includes('cong') ||
          id.includes('binh-phong') ||
          id === 'arch:khuon-vien-ba-kien' ||
          id === 'arch:san-dinh-nghi-mon';
        if (!isNonRoofStructure) {
          const hx = tmpSize.x * 0.44;
          const hz = tmpSize.z * 0.44;
          const reach = Math.hypot(hx, hz) + 6.0;
          const stItem = { id, cx, cz, hx, hz, rotY: savedRot, cosR: c, sinR: s };
          insertBoxIntoGrid(structGrid, cx - reach, cx + reach, cz - reach, cz + reach, stItem);
        }
      }
      await maybeYield();
    }
  }

  function hitsAnyStructure(px, pz, radius) {
    const bucket = structGrid.get(cellKey(Math.floor(px * INV_CELL), Math.floor(pz * INV_CELL)));
    if (!bucket) return false;
    for (let i = 0; i < bucket.length; i++) {
      const st = bucket[i];
      const dx = px - st.cx;
      const dz = pz - st.cz;
      const lx = Math.abs(dx * st.cosR - dz * st.sinR);
      const lz = Math.abs(dx * st.sinR + dz * st.cosR);
      if (lx < st.hx + radius && lz < st.hz + radius) return true;
    }
    return false;
  }

  const roadSegGrid = new Map();
  for (const rc of registry.roadCorridors) {
    const baseHalfW = rc.halfWidth - 0.72;
    const maxReach = Math.max(0.95, baseHalfW + 1.1) + 0.5;
    const pts = rc.points;
    for (let i = 0; i < pts.length - 1; i++) {
      const ax = pts[i][0], az = pts[i][1];
      const bx = pts[i + 1][0], bz = pts[i + 1][1];
      const vx = bx - ax, vz = bz - az;
      const lenSq = vx * vx + vz * vz;
      const seg = {
        ax,
        az,
        vx,
        vz,
        lenSq,
        invLenSq: lenSq > 1e-4 ? 1.0 / lenSq : 0,
        baseHalfW,
      };
      insertBoxIntoGrid(
        roadSegGrid,
        Math.min(ax, bx) - maxReach,
        Math.max(ax, bx) + maxReach,
        Math.min(az, bz) - maxReach,
        Math.max(az, bz) + maxReach,
        seg
      );
    }
  }

  function isOnPavedRoadCenter(px, pz, pad = 0.0) {
    const bucket = roadSegGrid.get(cellKey(Math.floor(px * INV_CELL), Math.floor(pz * INV_CELL)));
    if (!bucket) return false;
    for (let i = 0; i < bucket.length; i++) {
      const s = bucket[i];
      const treadHalfW = Math.max(0.95, s.baseHalfW + pad);
      const limitSq = treadHalfW * treadHalfW;
      const t = s.lenSq > 1e-4 ? Math.max(0, Math.min(1, ((px - s.ax) * s.vx + (pz - s.az) * s.vz) * s.invLenSq)) : 0;
      const dx = px - (s.ax + t * s.vx);
      const dz = pz - (s.az + t * s.vz);
      if (dx * dx + dz * dz < limitSq) return true;
    }
    return false;
  }

  const yardGrid = new Map();
  for (const f of registry.footprints) {
    if (f.enabled === false) continue;
    if (f.tag !== 'courtyard' && f.tag !== 'ba-kien' && f.tag !== 'khu-trung-tam') continue;
    const cx = f.cx ?? (f.minX + f.maxX) * 0.5;
    const cz = f.cz ?? (f.minZ + f.maxZ) * 0.5;
    const rawSx = f.sx ?? (f.maxX - f.minX);
    const rawSz = f.sz ?? (f.maxZ - f.minZ);
    const rot = f.rotY || 0;
    const cosR = f._cosR !== undefined ? f._cosR : Math.cos(rot);
    const sinR = f._sinR !== undefined ? f._sinR : Math.sin(rot);
    const reach = 0.5 * Math.hypot(Math.max(1, rawSx + 1.0), Math.max(1, rawSz + 1.0)) + 0.5;
    insertBoxIntoGrid(yardGrid, cx - reach, cx + reach, cz - reach, cz + reach, {
      cx,
      cz,
      rawSx,
      rawSz,
      cosR,
      sinR,
    });
  }

  function isInsideBrickCourtyard(px, pz, margin = -0.25) {
    const bucket = yardGrid.get(cellKey(Math.floor(px * INV_CELL), Math.floor(pz * INV_CELL)));
    if (!bucket) return false;
    for (let i = 0; i < bucket.length; i++) {
      const yf = bucket[i];
      const sx = Math.max(1, yf.rawSx + margin * 2);
      const sz = Math.max(1, yf.rawSz + margin * 2);
      const dx = px - yf.cx;
      const dz = pz - yf.cz;
      const lx = Math.abs(dx * yf.cosR - dz * yf.sinR);
      const lz = Math.abs(dx * yf.sinR + dz * yf.cosR);
      if (lx < sx * 0.5 && lz < sz * 0.5) return true;
    }
    return false;
  }

  const activePonds = VILLAGE_PONDS.filter((p) => p.cx > -500);
  function isPointInPond(px, pz, threshold) {
    const threshSq = threshold * threshold;
    for (let i = 0; i < activePonds.length; i++) {
      const p = activePonds[i];
      const nx = (px - p.cx) / p.rx;
      const nz = (pz - p.cz) / p.rz;
      if (nx * nx + nz * nz < threshSq) return true;
    }
    return false;
  }

  const wallAndBankSafeKeys = new Set([
    'reeds',
    'wall-tongue-ferns',
    'ancient-moss-tufts',
    'web-duong-xi-scan',
    'web-bui-ram-scan',
    'web-canh-cui-scan',
  ]);
  const groundcoverKeys = [
    'paddy-rice',
    'meadow-grass',
    'clover',
    'fern',
    'wildflower',
    'reeds',
    'lush-meadow-grass',
    'lush-wildflower',
    'field-nettle-clumps',
    'wall-tongue-ferns',
    'ancient-moss-tufts',
    'web-duong-xi-scan',
    'web-bui-ram-scan',
    'web-canh-cui-scan',
  ];
  for (const bKey of groundcoverKeys) {
    const meta = ecoSystem.instancedBundles.get(bKey);
    if (!meta || !meta.bundle) continue;
    const isWallOrBankPlant = wallAndBankSafeKeys.has(bKey);
    const isRice = bKey === 'paddy-rice';
    const pondThreshold = bKey === 'reeds' ? 0.90 : 1.02;
    const bldgPad = isWallOrBankPlant ? 0.15 : 0.48;
    const yardMargin = isWallOrBankPlant ? -0.65 : -0.15;
    const roadPad = isRice ? 0.45 : isWallOrBankPlant ? -0.25 : 0.05;
    const transforms = meta.bundle.transforms;
    for (let idx = 0; idx < transforms.length; idx++) {
      const t = transforms[idx];
      if (!t.deleted) {
        if (
          isPointInPond(t.x, t.z, pondThreshold) ||
          hitsAnyStructure(t.x, t.z, bldgPad) ||
          isInsideBrickCourtyard(t.x, t.z, yardMargin) ||
          isOnPavedRoadCenter(t.x, t.z, roadPad)
        ) {
          meta.bundle.updateInstance(idx, t.x, t.y, t.z, t.ry, t.scale, true);
        }
      }
      if ((idx & 63) === 63) await maybeYield();
    }
    await maybeYield();
  }

  const userSpawnedTreesAndProps = [];
  for (const ent of registry.editableEntities.values()) {
    if (ent.deleted || !ent.isSpawned) continue;
    if (ent.id.includes('luong-rau') || ent.id.includes('hang-ngo') || ent.id.includes('hang-rao')) continue;
    let r = ent.category === 'CayCoi' ? 4.4 : 2.2;
    if (ent.object3D) {
      ent.object3D.updateMatrix();
      ent.object3D.updateMatrixWorld(true);
      tmpBox.setFromObject(ent.object3D);
      if (!tmpBox.isEmpty()) {
        tmpBox.getSize(tmpSize);
        r = Math.max(tmpSize.x, tmpSize.z) * 0.36;
      }
    }
    userSpawnedTreesAndProps.push({ x: ent.x, z: ent.z, r });
    await maybeYield();
  }

  const treeBundleKeys = [
    'banyan',
    'cay-mit-don',
    'cay-buoi-don',
    'cay-nhan-don',
    'cay-xoan-don',
    'cay-bang-don',
    'broadleaf',
    'cay-da-anh-don',
    'cay-san-vuon-don',
    'cypress',
    'fruit-tree',
    'banana-single',
    'bamboo-single-tall',
    'bamboo-single-slim',
    'bamboo-mature',
    'bamboo-young',
    'banana',
    'village-hedgerows',
    'courtyard-heliconia',
  ];

  const canopyGrid = new Map();
  const addAcceptedCanopy = (x, z, r) => {
    const reach = r * 0.4 + 2.5;
    insertBoxIntoGrid(canopyGrid, x - reach, x + reach, z - reach, z + reach, { x, z, r });
  };
  const hitsPeerCanopy = (x, z, minPeerTrunkDist) => {
    const bucket = canopyGrid.get(cellKey(Math.floor(x * INV_CELL), Math.floor(z * INV_CELL)));
    if (!bucket) return false;
    for (let i = 0; i < bucket.length; i++) {
      const ac = bucket[i];
      const lim = Math.max(1.5, (ac.r + minPeerTrunkDist) * 0.40);
      const dx = x - ac.x;
      const dz = z - ac.z;
      if (dx * dx + dz * dz < lim * lim) return true;
    }
    return false;
  };

  for (const key of treeBundleKeys) {
    const meta = ecoSystem.instancedBundles.get(key);
    if (!meta || !meta.bundle) continue;
    const unitX = meta.bundle.unitSize?.x || 4.8;
    const unitZ = meta.bundle.unitSize?.z || 4.8;
    const isShrub = key.includes('hedgerow') || key.includes('heliconia');
    const transforms = meta.bundle.transforms;

    for (let idx = 0; idx < transforms.length; idx++) {
      const t = transforms[idx];
      const entityId = `inst:${key}:${idx}`;
      const ent = registry.editableEntities.get(entityId);
      if (t.deleted || ent?.deleted) continue;

      const x = ent ? ent.x : t.x;
      const z = ent ? ent.z : t.z;
      const sc = ent ? ent.scale || 1.0 : t.scale || 1.0;
      const effX = unitX * (t.sx || sc);
      const effZ = unitZ * (t.sz || sc);

      const canopyClearRad = isShrub
        ? 0.55 * sc
        : Math.max(1.65, Math.min(3.35, Math.max(effX, effZ) * 0.43));
      const minPeerTrunkDist = isShrub ? 0.95 : Math.max(2.1, canopyClearRad * 0.88);

      if (entityId === 'inst:banyan:0' || entityId === 'inst:banyan:1') {
        addAcceptedCanopy(x, z, 4.5);
        continue;
      }

      const inPond = isPointInPond(x, z, 1.06);
      const rInfo = getRiverDistanceInfo(x, z);
      const inRiver = rInfo.dist < rInfo.halfWidth + 1.4;
      const onRoad = isOnPavedRoadCenter(x, z, isShrub ? 0.45 : 1.05);
      const inCourtyard = isInsideBrickCourtyard(x, z, isShrub ? -0.15 : 0.25);
      const dxGate = x - 18.2;
      const dzGate = z - 61.5;
      const blocksVillageGateSightline = dxGate * dxGate + dzGate * dzGate < 5.6 * 5.6;
      const hitsBuilding = hitsAnyStructure(x, z, isShrub ? 0.45 : canopyClearRad * 0.78);
      const hitsUserItem = userSpawnedTreesAndProps.some(
        (u) => Math.hypot(x - u.x, z - u.z) < u.r * 0.5 + canopyClearRad * 0.55
      );
      const hitsPeerTree = hitsPeerCanopy(x, z, minPeerTrunkDist);

      if (inPond || inRiver || onRoad || inCourtyard || blocksVillageGateSightline || hitsBuilding || hitsUserItem || hitsPeerTree) {
        if (ent) {
          registry.updateEntityTransform(entityId, ent.x, ent.y, ent.z, ent.rotY, ent.scale, true);
          ent.initDeleted = true;
        } else {
          meta.bundle.updateInstance(idx, t.x, t.y, t.z, t.ry, t.scale, true);
        }
      } else {
        addAcceptedCanopy(x, z, minPeerTrunkDist);
      }

      if ((idx & 31) === 31) await maybeYield();
    }
    await maybeYield();
  }
}
