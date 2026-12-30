import { PLAYER_CONFIG } from '../config/villageConfig.js';
import {
  buildLocalWalkableSurface,
  sampleLocalWalkableSurface,
} from './hybridPhysics.js';

function distToSegmentSq(px, pz, ax, az, bx, bz) {
  const vx = bx - ax;
  const vz = bz - az;
  const wx = px - ax;
  const wz = pz - az;
  const lenSq = vx * vx + vz * vz;
  if (lenSq < 0.0001) return wx * wx + wz * wz;
  const t = Math.max(0, Math.min(1, (wx * vx + wz * vz) / lenSq));
  const cx = ax + t * vx;
  const cz = az + t * vz;
  return (px - cx) * (px - cx) + (pz - cz) * (pz - cz);
}

/**
 * Manages 2D Oriented Bounding Box (`OBB`) spatial colliders, walkable floor slabs,
 * no-spawn footprints, hinged doors, clues, witnesses, zones, AND live dynamic entity transforms
 * for Làng Vũ Đại (`Lang_Vu_Dai_Reality` skeleton + Sa Bàn 3D Editor).
 */
const GRID_MIN = -210;
const GRID_CELL = 10.0;
const GRID_COLS = 44;
const GRID_ROWS = 44;
const _EMPTY_CELL = Object.freeze([]);

// Positive outside, negative inside. Reuse the closed doorway's actual orientation.
function boxGap(b, x, z, radius) {
  const dx = x - b.cx, dz = z - b.cz;
  const u = Math.abs(dx * b._cosR - dz * b._sinR) - b.sx * .5;
  const v = Math.abs(dx * b._sinR + dz * b._cosR) - b.sz * .5;
  return (u > 0 && v > 0 ? Math.hypot(u, v) : Math.max(u, v)) - radius;
}

// Separating axes of both oriented boxes. Only the cart translates during a step.
function cartGap(a, b, x, z) {
  if (b.isCircle) return boxGap(a, b.cx + a.cx - x, b.cz + a.cz - z, b.radius);
  const dx = x - b.cx, dz = z - b.cz;
  const c = Math.abs(a._cosR * b._cosR + a._sinR * b._sinR);
  const s = Math.abs(a._sinR * b._cosR - a._cosR * b._sinR);
  return Math.max(
    Math.abs(dx * a._cosR - dz * a._sinR) - (a.sx + b.sx * c + b.sz * s) * .5,
    Math.abs(dx * a._sinR + dz * a._cosR) - (a.sz + b.sx * s + b.sz * c) * .5,
    Math.abs(dx * b._cosR - dz * b._sinR) - (b.sx + a.sx * c + a.sz * s) * .5,
    Math.abs(dx * b._sinR + dz * b._cosR) - (b.sz + a.sx * s + a.sz * c) * .5
  );
}

export class WorldRegistry {
  constructor() {
    this.colliders = [];
    this.floorSlabs = [];
    this.footprints = [];
    this.shelterFootprints = [];
    this.roadCorridors = [];
    this.doors = [];
    this._activeDoors = new Set();
    this.activeDoorsCount = 0;
    this.clues = [];
    this.npcs = [];
    this.zones = [];
    this.smokeSources = [];
    this.flickerLights = [];
    this.meshSurfaces = [];
    this.boats = [];
    this.dynamicProps = [];

    this._spatialDirty = true;
    this._roadGridDirty = true;
    this._colliderCells = new Array(GRID_COLS * GRID_ROWS);
    this._slabCells = new Array(GRID_COLS * GRID_ROWS);
    this._footprintCells = new Array(GRID_COLS * GRID_ROWS);
    this._roadCells = new Array(GRID_COLS * GRID_ROWS);

    /** @type {Map<string, { colliders: any[], slabs: any[], footprints: any[], clues: any[], npcs: any[], smokeSources: any[], meshSurfaces: any[] }>} */
    this._byOwner = new Map();
    this._resolvedHit = { x: 0, z: 0, hit: false, nx: 0, nz: 0, softBumpOwnerId: null };
    this._losStamp = 1;

    /** @type {string | null} */
    this.currentOwnerId = null;
    /** @type {Map<string, any>} */
    this.editableEntities = new Map();
  }

  _getOwnerBucket(ownerId) {
    if (!ownerId) return null;
    let bucket = this._byOwner.get(ownerId);
    if (!bucket) {
      bucket = {
        colliders: [],
        slabs: [],
        footprints: [],
        clues: [],
        npcs: [],
        smokeSources: [],
        meshSurfaces: [],
      };
      this._byOwner.set(ownerId, bucket);
    }
    return bucket;
  }

  _classifySlabSurface(ownerId, cx = 0) {
    if (!ownerId) return 'brick';
    if (ownerId === 'arch:lo-gach-dong-lua') {
      return cx < 88.0 ? 'wood' : 'brick';
    }
    if (/cau-ben-go|cau-ao|dinh-lang|chieu|chong/i.test(ownerId)) {
      return 'wood';
    }
    if (/xom-ngheo|lo-gach-cu/i.test(ownerId)) {
      return 'dirt';
    }
    return 'brick';
  }

  _computeCellBounds(minX, maxX, minZ, maxZ, pad = 0.9) {
    const c0 = Math.max(0, Math.min(GRID_COLS - 1, Math.floor((minX - pad - GRID_MIN) / GRID_CELL)));
    const c1 = Math.max(0, Math.min(GRID_COLS - 1, Math.floor((maxX + pad - GRID_MIN) / GRID_CELL)));
    const r0 = Math.max(0, Math.min(GRID_ROWS - 1, Math.floor((minZ - pad - GRID_MIN) / GRID_CELL)));
    const r1 = Math.max(0, Math.min(GRID_ROWS - 1, Math.floor((maxZ + pad - GRID_MIN) / GRID_CELL)));
    return { c0, c1, r0, r1 };
  }

  _insertIntoGridCells(cells, item, c0, c1, r0, r1) {
    item._c0 = c0;
    item._c1 = c1;
    item._r0 = r0;
    item._r1 = r1;
    for (let r = r0; r <= r1; r++) {
      const base = r * GRID_COLS;
      for (let c = c0; c <= c1; c++) {
        const idx = base + c;
        let arr = cells[idx];
        if (!arr) {
          arr = [];
          cells[idx] = arr;
        }
        arr.push(item);
      }
    }
  }

  _removeFromGridCells(cells, item) {
    if (item._c0 === undefined || item._c0 < 0) return;
    for (let r = item._r0; r <= item._r1; r++) {
      const base = r * GRID_COLS;
      for (let c = item._c0; c <= item._c1; c++) {
        const arr = cells[base + c];
        if (!arr) continue;
        const pos = arr.indexOf(item);
        if (pos !== -1) {
          const last = arr.pop();
          if (pos < arr.length) arr[pos] = last;
        }
      }
    }
    item._c0 = -1;
  }

  _updateItemInGridCells(cells, item, pad = 0.9) {
    const c0 = Math.max(0, Math.min(GRID_COLS - 1, Math.floor((item.minX - pad - GRID_MIN) / GRID_CELL)));
    const c1 = Math.max(0, Math.min(GRID_COLS - 1, Math.floor((item.maxX + pad - GRID_MIN) / GRID_CELL)));
    const r0 = Math.max(0, Math.min(GRID_ROWS - 1, Math.floor((item.minZ - pad - GRID_MIN) / GRID_CELL)));
    const r1 = Math.max(0, Math.min(GRID_ROWS - 1, Math.floor((item.maxZ + pad - GRID_MIN) / GRID_CELL)));
    if (item._c0 === c0 && item._c1 === c1 && item._r0 === r0 && item._r1 === r1) {
      return;
    }
    this._removeFromGridCells(cells, item);
    this._insertIntoGridCells(cells, item, c0, c1, r0, r1);
  }

  _ensureSpatialGrid() {
    if (!this._spatialDirty) return;
    this._spatialDirty = false;
    const total = GRID_COLS * GRID_ROWS;
    for (let i = 0; i < total; i++) {
      if (this._colliderCells[i]) this._colliderCells[i].length = 0;
      if (this._slabCells[i]) this._slabCells[i].length = 0;
      if (this._footprintCells[i]) this._footprintCells[i].length = 0;
    }
    const pad = 0.9;
    for (let i = 0; i < this.colliders.length; i++) {
      const b = this.colliders[i];
      b._cosR = Math.cos(b.rotY || 0);
      b._sinR = Math.sin(b.rotY || 0);
      const c0 = Math.max(0, Math.min(GRID_COLS - 1, Math.floor((b.minX - pad - GRID_MIN) / GRID_CELL)));
      const c1 = Math.max(0, Math.min(GRID_COLS - 1, Math.floor((b.maxX + pad - GRID_MIN) / GRID_CELL)));
      const r0 = Math.max(0, Math.min(GRID_ROWS - 1, Math.floor((b.minZ - pad - GRID_MIN) / GRID_CELL)));
      const r1 = Math.max(0, Math.min(GRID_ROWS - 1, Math.floor((b.maxZ + pad - GRID_MIN) / GRID_CELL)));
      this._insertIntoGridCells(this._colliderCells, b, c0, c1, r0, r1);
    }
    for (let i = 0; i < this.floorSlabs.length; i++) {
      const s = this.floorSlabs[i];
      s._cosR = Math.cos(s.rotY || 0);
      s._sinR = Math.sin(s.rotY || 0);
      const c0 = Math.max(0, Math.min(GRID_COLS - 1, Math.floor((s.minX - pad - GRID_MIN) / GRID_CELL)));
      const c1 = Math.max(0, Math.min(GRID_COLS - 1, Math.floor((s.maxX + pad - GRID_MIN) / GRID_CELL)));
      const r0 = Math.max(0, Math.min(GRID_ROWS - 1, Math.floor((s.minZ - pad - GRID_MIN) / GRID_CELL)));
      const r1 = Math.max(0, Math.min(GRID_ROWS - 1, Math.floor((s.maxZ + pad - GRID_MIN) / GRID_CELL)));
      this._insertIntoGridCells(this._slabCells, s, c0, c1, r0, r1);
    }
    const fpPad = 2.6;
    for (let i = 0; i < this.footprints.length; i++) {
      const f = this.footprints[i];
      f._cosR = Math.cos(f.rotY || 0);
      f._sinR = Math.sin(f.rotY || 0);
      const c0 = Math.max(0, Math.min(GRID_COLS - 1, Math.floor((f.minX - fpPad - GRID_MIN) / GRID_CELL)));
      const c1 = Math.max(0, Math.min(GRID_COLS - 1, Math.floor((f.maxX + fpPad - GRID_MIN) / GRID_CELL)));
      const r0 = Math.max(0, Math.min(GRID_ROWS - 1, Math.floor((f.minZ - fpPad - GRID_MIN) / GRID_CELL)));
      const r1 = Math.max(0, Math.min(GRID_ROWS - 1, Math.floor((f.maxZ + fpPad - GRID_MIN) / GRID_CELL)));
      this._insertIntoGridCells(this._footprintCells, f, c0, c1, r0, r1);
    }
  }

  _ensureRoadGrid() {
    if (!this._roadGridDirty) return;
    this._roadGridDirty = false;
    const total = GRID_COLS * GRID_ROWS;
    for (let i = 0; i < total; i++) {
      if (this._roadCells[i]) this._roadCells[i].length = 0;
    }
    const pad = 2.4;
    for (let rIdx = 0; rIdx < this.roadCorridors.length; rIdx++) {
      const rc = this.roadCorridors[rIdx];
      const pts = rc.points;
      if (!pts || pts.length < 2) continue;
      const surfaceType = /dirt|footpath|bendalonspur/i.test(rc.roadKey || '') ? 'dirt' : 'brick';
      const hw = rc.halfWidth || 1.8;
      for (let i = 0; i < pts.length - 1; i++) {
        const ax = pts[i][0];
        const az = pts[i][1];
        const bx = pts[i + 1][0];
        const bz = pts[i + 1][1];
        const seg = {
          ax,
          az,
          bx,
          bz,
          halfWidth: hw,
          surfaceType,
        };
        const minX = Math.min(ax, bx) - hw - pad;
        const maxX = Math.max(ax, bx) + hw + pad;
        const minZ = Math.min(az, bz) - hw - pad;
        const maxZ = Math.max(az, bz) + hw + pad;
        const c0 = Math.max(0, Math.min(GRID_COLS - 1, Math.floor((minX - GRID_MIN) / GRID_CELL)));
        const c1 = Math.max(0, Math.min(GRID_COLS - 1, Math.floor((maxX - GRID_MIN) / GRID_CELL)));
        const r0 = Math.max(0, Math.min(GRID_ROWS - 1, Math.floor((minZ - GRID_MIN) / GRID_CELL)));
        const r1 = Math.max(0, Math.min(GRID_ROWS - 1, Math.floor((maxZ - GRID_MIN) / GRID_CELL)));
        for (let r = r0; r <= r1; r++) {
          const base = r * GRID_COLS;
          for (let c = c0; c <= c1; c++) {
            const idx = base + c;
            if (!this._roadCells[idx]) this._roadCells[idx] = [seg];
            else this._roadCells[idx].push(seg);
          }
        }
      }
    }
  }

  _cellIndex(x, z) {
    const c = Math.max(0, Math.min(GRID_COLS - 1, Math.floor((x - GRID_MIN) / GRID_CELL)));
    const r = Math.max(0, Math.min(GRID_ROWS - 1, Math.floor((z - GRID_MIN) / GRID_CELL)));
    return r * GRID_COLS + c;
  }

  queryFootprintsAt(x, z) {
    this._ensureSpatialGrid();
    return this._footprintCells[this._cellIndex(x, z)] || _EMPTY_CELL;
  }

  queryRoadSegmentsAt(x, z) {
    this._ensureRoadGrid();
    return this._roadCells[this._cellIndex(x, z)] || _EMPTY_CELL;
  }

  withOwner(ownerId, fn) {
    const prev = this.currentOwnerId;
    this.currentOwnerId = ownerId;
    try {
      return fn();
    } finally {
      this.currentOwnerId = prev;
    }
  }

  registerEditableEntity({
    id,
    label,
    category = 'KienTruc',
    object3D,
    worldX = 0,
    worldY = 0,
    worldZ = 0,
    rotY = 0,
    scale = 1.0,
    autoGround = true,
    yOffset = 0.0,
    prefabType = null,
    isSpawned = false,
    onTransform = null,
  }) {
    if (!id || !object3D) return null;
    object3D.userData.editableEntityId = id;
    const entry = {
      id,
      label,
      category,
      object3D,
      initX: worldX,
      initY: worldY,
      initZ: worldZ,
      initRotY: rotY,
      initScale: scale || 1.0,
      x: worldX,
      y: worldY,
      z: worldZ,
      rotY,
      scale: scale || 1.0,
      autoGround,
      yOffset,
      prefabType,
      isSpawned,
      deleted: false,
      onTransform,
    };
    this.editableEntities.set(id, entry);
    const bucket = this._byOwner.get(id);
    if (bucket && bucket.meshSurfaces.length > 0) {
      for (let i = 0; i < bucket.meshSurfaces.length; i++) {
        this._syncMeshSurfaceBounds(bucket.meshSurfaces[i], entry);
      }
    }
    return entry;
  }

  _syncMeshSurfaceBounds(ms, entry) {
    ms.entry = entry;
    if (!entry || !ms.surface) return;
    const maxR = ms.surface.maxHorizontalRadius * (entry.scale || 1.0) + 0.16;
    ms.minX = entry.x - maxR;
    ms.maxX = entry.x + maxR;
    ms.minZ = entry.z - maxR;
    ms.maxZ = entry.z + maxR;
  }

  updateEntityTransform(id, newX, newY, newZ, newRotY, newScale = 1.0, isDeleted = false) {
    const entry = this.editableEntities.get(id);
    if (!entry) return;

    entry.x = newX;
    entry.y = newY;
    entry.z = newZ;
    entry.rotY = newRotY;
    entry.scale = newScale;
    entry.deleted = Boolean(isDeleted);

    if (entry.object3D) {
      entry.object3D.position.set(newX, newY, newZ);
      entry.object3D.rotation.y = newRotY;
      entry.object3D.scale.setScalar(newScale);
      entry.object3D.visible = !isDeleted;
      if (entry.object3D.matrixAutoUpdate === false) {
        entry.object3D.updateMatrix();
      }
    }

    const owned = this._byOwner.get(id);
    if (owned) {
      const dRot = newRotY - entry.initRotY;
      const cosD = Math.cos(dRot);
      const sinD = Math.sin(dRot);
      const sRatio = newScale / (entry.initScale || 1.0);
      const gridLive = !this._spatialDirty;

      for (let i = 0; i < owned.colliders.length; i++) {
        const b = owned.colliders[i];
        b.enabled = !isDeleted && b.baseEnabled;
        const dx = (b.origCX - entry.initX) * sRatio;
        const dz = (b.origCZ - entry.initZ) * sRatio;
        b.cx = newX + dx * cosD + dz * sinD;
        b.cz = newZ - dx * sinD + dz * cosD;
        b.sx = b.origSX * sRatio;
        b.sz = b.origSZ * sRatio;
        if (b.isCircle && b.origRadius) {
          b.radius = b.origRadius * sRatio;
        }
        b.rotY = (b.origRotY || 0) + dRot;
        b._cosR = Math.cos(b.rotY);
        b._sinR = Math.sin(b.rotY);
        const cR = Math.abs(b._cosR);
        const sR = Math.abs(b._sinR);
        const aabbX = cR * b.sx + sR * b.sz;
        const aabbZ = sR * b.sx + cR * b.sz;
        b.minX = b.cx - aabbX * 0.5;
        b.maxX = b.cx + aabbX * 0.5;
        b.minZ = b.cz - aabbZ * 0.5;
        b.maxZ = b.cz + aabbZ * 0.5;
        if (b.origMinY > -900) {
          b.minY = newY + (b.origMinY - entry.initY) * sRatio;
        }
        if (b.origMaxY < 900) {
          b.maxY = newY + (b.origMaxY - entry.initY) * sRatio;
        }
        if (gridLive) {
          this._updateItemInGridCells(this._colliderCells, b, 0.9);
        }
      }

      for (let i = 0; i < owned.slabs.length; i++) {
        const s = owned.slabs[i];
        s.enabled = !isDeleted;
        const dx = (s.origCX - entry.initX) * sRatio;
        const dz = (s.origCZ - entry.initZ) * sRatio;
        s.cx = newX + dx * cosD + dz * sinD;
        s.cz = newZ - dx * sinD + dz * cosD;
        s.sx = s.origSX * sRatio;
        s.sz = s.origSZ * sRatio;
        s.rotY = (s.origRotY || 0) + dRot;
        s._cosR = Math.cos(s.rotY);
        s._sinR = Math.sin(s.rotY);
        s.floorY = newY + (s.origFloorY - entry.initY) * sRatio;
        const cR = Math.abs(s._cosR);
        const sR = Math.abs(s._sinR);
        const aabbX = cR * s.sx + sR * s.sz;
        const aabbZ = sR * s.sx + cR * s.sz;
        s.minX = s.cx - aabbX * 0.5;
        s.maxX = s.cx + aabbX * 0.5;
        s.minZ = s.cz - aabbZ * 0.5;
        s.maxZ = s.cz + aabbZ * 0.5;
        if (gridLive) {
          this._updateItemInGridCells(this._slabCells, s, 0.9);
        }
      }

      for (let i = 0; i < owned.footprints.length; i++) {
        const f = owned.footprints[i];
        f.enabled = !isDeleted;
        const dx = (f.origCX - entry.initX) * sRatio;
        const dz = (f.origCZ - entry.initZ) * sRatio;
        f.cx = newX + dx * cosD + dz * sinD;
        f.cz = newZ - dx * sinD + dz * cosD;
        f.sx = f.origSX * sRatio;
        f.sz = f.origSZ * sRatio;
        f.rotY = (f.origRotY || 0) + dRot;
        f._cosR = Math.cos(f.rotY);
        f._sinR = Math.sin(f.rotY);
        const cR = Math.abs(f._cosR);
        const sR = Math.abs(f._sinR);
        const aabbX = cR * f.sx + sR * f.sz;
        const aabbZ = sR * f.sx + cR * f.sz;
        f.minX = f.cx - aabbX * 0.5;
        f.maxX = f.cx + aabbX * 0.5;
        f.minZ = f.cz - aabbZ * 0.5;
        f.maxZ = f.cz + aabbZ * 0.5;
        if (gridLive) {
          this._updateItemInGridCells(this._footprintCells, f, 2.6);
        }
      }

      for (let i = 0; i < owned.clues.length; i++) {
        const c = owned.clues[i];
        c.disabled = isDeleted;
        const dx = (c.origPos.x - entry.initX) * sRatio;
        const dy = (c.origPos.y - entry.initY) * sRatio;
        const dz = (c.origPos.z - entry.initZ) * sRatio;
        c.pos.set(newX + dx * cosD + dz * sinD, newY + dy, newZ - dx * sinD + dz * cosD);
        if (c.visualMesh) {
          c.visualMesh.position.copy(c.pos);
          c.visualMesh.visible = !isDeleted;
          if (c.visualMesh.matrixAutoUpdate === false) {
            c.visualMesh.updateMatrix();
          }
        }
      }

      for (let i = 0; i < owned.npcs.length; i++) {
        const n = owned.npcs[i];
        n.disabled = isDeleted;
        const dx = (n.origPos.x - entry.initX) * sRatio;
        const dy = (n.origPos.y - entry.initY) * sRatio;
        const dz = (n.origPos.z - entry.initZ) * sRatio;
        n.pos.set(newX + dx * cosD + dz * sinD, newY + dy, newZ - dx * sinD + dz * cosD);
      }

      for (let i = 0; i < owned.smokeSources.length; i++) {
        const sm = owned.smokeSources[i];
        sm.disabled = isDeleted;
        const dx = (sm.origPos.x - entry.initX) * sRatio;
        const dy = (sm.origPos.y - entry.initY) * sRatio;
        const dz = (sm.origPos.z - entry.initZ) * sRatio;
        sm.pos.set(newX + dx * cosD + dz * sinD, newY + dy, newZ - dx * sinD + dz * cosD);
      }

      for (let i = 0; i < owned.meshSurfaces.length; i++) {
        this._syncMeshSurfaceBounds(owned.meshSurfaces[i], entry);
      }
    }

    if (entry.onTransform) {
      entry.onTransform(entry);
    }
  }

  addBoxCollider(
    cx,
    cz,
    sizeX,
    sizeZ,
    enabled = true,
    ownerId = this.currentOwnerId,
    rotY = 0,
    minY = -999,
    maxY = 999,
    walkableTop = false
  ) {
    const cR = Math.abs(Math.cos(rotY));
    const sR = Math.abs(Math.sin(rotY));
    const aabbX = cR * sizeX + sR * sizeZ;
    const aabbZ = sR * sizeX + cR * sizeZ;
    const box = {
      ownerId,
      origCX: cx,
      origCZ: cz,
      origSX: sizeX,
      origSZ: sizeZ,
      origRotY: rotY,
      origMinY: minY,
      origMaxY: maxY,
      cx,
      cz,
      sx: sizeX,
      sz: sizeZ,
      rotY,
      minY,
      maxY,
      walkableTop,
      baseEnabled: enabled,
      minX: cx - aabbX * 0.5,
      maxX: cx + aabbX * 0.5,
      minZ: cz - aabbZ * 0.5,
      maxZ: cz + aabbZ * 0.5,
      enabled,
      _cosR: Math.cos(rotY),
      _sinR: Math.sin(rotY),
      _c0: -1,
      _c1: -1,
      _r0: -1,
      _r1: -1,
    };
    this.colliders.push(box);
    if (ownerId) this._getOwnerBucket(ownerId).colliders.push(box);
    if (!this._spatialDirty) {
      this._updateItemInGridCells(this._colliderCells, box, 0.9);
    }
    return box;
  }

  addBoxCollider3D({
    cx,
    cz,
    minY = -999,
    maxY = 999,
    sizeX,
    sizeZ,
    rotY = 0,
    walkableTop = false,
    enabled = true,
    ownerId = this.currentOwnerId,
  }) {
    return this.addBoxCollider(cx, cz, sizeX, sizeZ, enabled, ownerId, rotY, minY, maxY, walkableTop);
  }

  addOrientedBoxCollider(cx, cz, sizeX, sizeZ, rotY = 0, enabled = true, ownerId = this.currentOwnerId) {
    return this.addBoxCollider(cx, cz, sizeX, sizeZ, enabled, ownerId, rotY);
  }

  addCircleCollider(cx, cz, radius, ownerId = this.currentOwnerId) {
    const box = this.addBoxCollider(cx, cz, radius * 2.0, radius * 2.0, true, ownerId, 0);
    box.isCircle = true;
    box.radius = radius;
    box.origRadius = radius;
    if (
      ownerId &&
      /^eco:(npc-|dan-lang-|ky-muc-|nong-dan-|tre-con-|cho-co-|cau-vang-|lon-que-)/.test(ownerId)
    ) {
      box.isSoftActor = true;
    }
    return box;
  }

  addSoftActorCollider(cx, cz, radius, ownerId = this.currentOwnerId) {
    const box = this.addCircleCollider(cx, cz, radius, ownerId);
    box.isSoftActor = true;
    return box;
  }

  /**
   * Fast zero-allocation 3D ray-vs-spatial-grid-OBB/Circle Line-of-Sight check.
   * Checks all enabled architectural walls, kilns, fences, screens, and closed hinged doors (`d.collider.enabled === true`),
   * ignoring `isSoftActor` living villagers/livestock. Returns `false` if any solid obstacle blocks the segment.
   */
  hasLineOfSight(x0, y0, z0, x1, y1, z1, targetBox = null) {
    this._ensureSpatialGrid();
    const dx = x1 - x0;
    const dy = y1 - y0;
    const dz = z1 - z0;
    const lenSq = dx * dx + dy * dy + dz * dz;
    if (lenSq < 1e-6) return true;

    const segMinX = x0 < x1 ? x0 : x1;
    const segMaxX = x0 > x1 ? x0 : x1;
    const segMinY = y0 < y1 ? y0 : y1;
    const segMaxY = y0 > y1 ? y0 : y1;
    const segMinZ = z0 < z1 ? z0 : z1;
    const segMaxZ = z0 > z1 ? z0 : z1;

    const c0 = Math.max(0, Math.min(GRID_COLS - 1, Math.floor((segMinX - GRID_MIN) / GRID_CELL)));
    const c1 = Math.max(0, Math.min(GRID_COLS - 1, Math.floor((segMaxX - GRID_MIN) / GRID_CELL)));
    const r0 = Math.max(0, Math.min(GRID_ROWS - 1, Math.floor((segMinZ - GRID_MIN) / GRID_CELL)));
    const r1 = Math.max(0, Math.min(GRID_ROWS - 1, Math.floor((segMaxZ - GRID_MIN) / GRID_CELL)));

    const stamp = ++this._losStamp;
    const rayXZSq = dx * dx + dz * dz;

    for (let r = r0; r <= r1; r++) {
      const base = r * GRID_COLS;
      for (let c = c0; c <= c1; c++) {
        const cols = this._colliderCells[base + c];
        if (!cols) continue;
        for (let i = 0; i < cols.length; i++) {
          const b = cols[i];
          if (b === targetBox || !b.enabled || b.isSoftActor || b._losStamp === stamp) continue;
          b._losStamp = stamp;

          if (
            segMaxX < b.minX ||
            segMinX > b.maxX ||
            segMaxZ < b.minZ ||
            segMinZ > b.maxZ ||
            segMaxY <= b.minY + 0.04 ||
            segMinY >= b.maxY - 0.04
          ) {
            continue;
          }

          if (b.isCircle) {
            const rad = b.radius || b.sx * 0.5;
            const fx = x0 - b.cx;
            const fz = z0 - b.cz;
            if (rayXZSq > 1e-6) {
              const tClosest = Math.max(0.02, Math.min(0.98, -(fx * dx + fz * dz) / rayXZSq));
              const px = fx + dx * tClosest;
              const pz = fz + dz * tClosest;
              if (px * px + pz * pz < rad * rad) {
                const yHit = y0 + dy * tClosest;
                if (yHit > b.minY + 0.04 && yHit < b.maxY - 0.04) {
                  return false;
                }
              }
            } else if (fx * fx + fz * fz < rad * rad) {
              return false;
            }
            continue;
          }

          // 3D Kay-Kajiya Slab Intersection in b's Local OBB Space
          const cosR = b._cosR;
          const sinR = b._sinR;
          const relX = x0 - b.cx;
          const relZ = z0 - b.cz;
          const ox = relX * cosR - relZ * sinR;
          const oz = relX * sinR + relZ * cosR;
          const vx = dx * cosR - dz * sinR;
          const vz = dx * sinR + dz * cosR;
          const hx = b.sx * 0.5;
          const hz = b.sz * 0.5;

          let tMin = 0.015;
          let tMax = 0.985;

          if (Math.abs(vx) < 1e-6) {
            if (ox < -hx || ox > hx) continue;
          } else {
            const invVX = 1.0 / vx;
            let t1 = (-hx - ox) * invVX;
            let t2 = (hx - ox) * invVX;
            if (t1 > t2) {
              const tmp = t1;
              t1 = t2;
              t2 = tmp;
            }
            if (t1 > tMin) tMin = t1;
            if (t2 < tMax) tMax = t2;
            if (tMin > tMax) continue;
          }

          if (Math.abs(vz) < 1e-6) {
            if (oz < -hz || oz > hz) continue;
          } else {
            const invVZ = 1.0 / vz;
            let t1 = (-hz - oz) * invVZ;
            let t2 = (hz - oz) * invVZ;
            if (t1 > t2) {
              const tmp = t1;
              t1 = t2;
              t2 = tmp;
            }
            if (t1 > tMin) tMin = t1;
            if (t2 < tMax) tMax = t2;
            if (tMin > tMax) continue;
          }

          if (Math.abs(dy) < 1e-6) {
            if (y0 <= b.minY + 0.04 || y0 >= b.maxY - 0.04) continue;
          } else {
            const invVY = 1.0 / dy;
            let t1 = (b.minY + 0.04 - y0) * invVY;
            let t2 = (b.maxY - 0.04 - y0) * invVY;
            if (t1 > t2) {
              const tmp = t1;
              t1 = t2;
              t2 = tmp;
            }
            if (t1 > tMin) tMin = t1;
            if (t2 < tMax) tMax = t2;
            if (tMin > tMax) continue;
          }

          return false;
        }
      }
    }
    return true;
  }

  /**
   * Finds the nearest closed hinged door (`!d.isOpen`) intersecting `(x, z, radius)`.
   */
  findBlockingClosedDoor(x, z, radius = 0.68) {
    let bestDoor = null;
    let bestDistSq = radius * radius;
    for (let i = 0; i < this.doors.length; i++) {
      const d = this.doors[i];
      if (!d || d.isOpen) continue;
      const b = d.collider;
      if (b) {
        if (!b.enabled) continue;
        if (x + radius < b.minX || x - radius > b.maxX || z + radius < b.minZ || z - radius > b.maxZ) {
          continue;
        }
        const dx = x - b.cx;
        const dz = z - b.cz;
        const lx = dx * b._cosR - dz * b._sinR;
        const lz = dx * b._sinR + dz * b._cosR;
        const clX = Math.max(-b.sx * 0.5, Math.min(b.sx * 0.5, lx));
        const clZ = Math.max(-b.sz * 0.5, Math.min(b.sz * 0.5, lz));
        const ox = lx - clX;
        const oz = lz - clZ;
        const dSq = ox * ox + oz * oz;
        if (dSq <= bestDistSq) {
          bestDistSq = dSq;
          bestDoor = d;
        }
      } else if (d.pos) {
        const dx = x - d.pos.x;
        const dz = z - d.pos.z;
        const dSq = dx * dx + dz * dz;
        if (dSq <= bestDistSq) {
          bestDistSq = dSq;
          bestDoor = d;
        }
      }
    }
    return bestDoor;
  }

  /**
   * Returns `true` if `(x, z)` is under a roofed building or inside a hollow brick kiln.
   */
  isPointIndoorSheltered(x, z) {
    const list = this.shelterFootprints;
    for (let i = 0; i < list.length; i++) {
      const fp = list[i];
      if (!fp || fp.enabled === false) continue;
      if (fp.tag === 'lo-gach') {
        const dx = x - fp.cx;
        const dz = z - fp.cz;
        if (dx * dx + dz * dz <= 4.35 * 4.35) return true;
        continue;
      }
      if (fp.tag === 'lo-gach-dong-lua') {
        const dx = x - 90.0;
        const dz = z - -31.0;
        if (dx * dx + dz * dz <= 2.45 * 2.45) return true;
        continue;
      }
      if (x < fp.minX || x > fp.maxX || z < fp.minZ || z > fp.maxZ) continue;
      const dx = x - fp.cx;
      const dz = z - fp.cz;
      const lx = dx * fp._cosR - dz * fp._sinR;
      const lz = dx * fp._sinR + dz * fp._cosR;
      if (Math.abs(lx) <= fp.sx * 0.46 && Math.abs(lz) <= fp.sz * 0.46) {
        return true;
      }
    }
    return false;
  }

  getPlayerShelterFactor(x, z) {
    return this.isPointIndoorSheltered(x, z) ? 1.0 : 0.0;
  }

  addFloorSlab(cx, cz, sizeX, sizeZ, floorY, ownerId = this.currentOwnerId, rotY = 0) {
    const cR = Math.abs(Math.cos(rotY));
    const sR = Math.abs(Math.sin(rotY));
    const aabbX = cR * sizeX + sR * sizeZ;
    const aabbZ = sR * sizeX + cR * sizeZ;
    const slab = {
      ownerId,
      origCX: cx,
      origCZ: cz,
      origSX: sizeX,
      origSZ: sizeZ,
      origFloorY: floorY,
      origRotY: rotY,
      cx,
      cz,
      sx: sizeX,
      sz: sizeZ,
      rotY,
      minX: cx - aabbX * 0.5,
      maxX: cx + aabbX * 0.5,
      minZ: cz - aabbZ * 0.5,
      maxZ: cz + aabbZ * 0.5,
      floorY,
      enabled: true,
      _surfaceType: this._classifySlabSurface(ownerId, cx),
      _cosR: Math.cos(rotY),
      _sinR: Math.sin(rotY),
      _c0: -1,
      _c1: -1,
      _r0: -1,
      _r1: -1,
    };
    this.floorSlabs.push(slab);
    if (ownerId) this._getOwnerBucket(ownerId).slabs.push(slab);
    if (!this._spatialDirty) {
      this._updateItemInGridCells(this._slabCells, slab, 0.9);
    }
    return slab;
  }

  addOrientedFloorSlab(cx, cz, sizeX, sizeZ, floorY, rotY = 0, ownerId = this.currentOwnerId) {
    return this.addFloorSlab(cx, cz, sizeX, sizeZ, floorY, ownerId, rotY);
  }

  registerWalkableMesh(ownerId, object3D, cacheKeyObj = null) {
    if (!ownerId || !object3D) return null;
    const surface = buildLocalWalkableSurface(object3D, cacheKeyObj);
    if (!surface) return null;
    return this.registerWalkableSurfaceRef(ownerId, surface);
  }

  registerWalkableSurfaceRef(ownerId, surface) {
    if (!ownerId || !surface) return null;
    const rec = {
      ownerId,
      surface,
      entry: null,
      minX: -Infinity,
      maxX: Infinity,
      minZ: -Infinity,
      maxZ: Infinity,
    };
    const ent = this.editableEntities.get(ownerId);
    if (ent) this._syncMeshSurfaceBounds(rec, ent);
    this.meshSurfaces.push(rec);
    this._getOwnerBucket(ownerId).meshSurfaces.push(rec);
    return rec;
  }

  registerBoat({ id, mesh, entry, phase = 0 }) {
    const boat = {
      id,
      mesh,
      entry,
      x: entry ? entry.x : mesh.position.x,
      z: entry ? entry.z : mesh.position.z,
      rotY: entry ? entry.rotY : mesh.rotation.y,
      scale: entry ? entry.scale || 1.0 : 1.0,
      deckY: (entry ? entry.y : mesh.position.y) + 0.17,
      heaveOffset: 0,
      heaveVel: 0,
      pitch: 0,
      roll: 0,
      phase,
    };
    this.boats.push(boat);
    return boat;
  }

  // A swimmer below boarding height must slide along the moving hull.
  // Use deck-local coordinates so turning and scaling the boat also move its sides.
  resolveSwimmerHull(contact, footY, radius) {
    for (const b of this.boats) {
      if (b.entry?.deleted || b.deckY <= footY + 0.68) continue;
      const scale = b.scale || 1;
      const dx = contact.x - b.x, dz = contact.z - b.z;
      if (dx * dx + dz * dz > (3.2 * scale + radius) ** 2) continue;
      const c = Math.cos(b.rotY || 0), s = Math.sin(b.rotY || 0);
      const x = dx * c - dz * s, z = dx * s + dz * c;
      const px = 0.74 * scale + radius - Math.abs(x);
      const pz = 2.68 * scale + radius - Math.abs(z);
      if (px <= 0 || pz <= 0) continue;
      const nx = px < pz ? Math.sign(x) || 1 : 0;
      const nz = px < pz ? 0 : Math.sign(z) || 1;
      contact.nx = nx * c + nz * s;
      contact.nz = -nx * s + nz * c;
      contact.x += contact.nx * Math.min(px, pz);
      contact.z += contact.nz * Math.min(px, pz);
      contact.hit = true;
    }
  }

  getBoatDeckAt(x, z, maxAllowedY = Infinity) {
    let best = null;
    let bestY = -Infinity;
    for (let i = 0; i < this.boats.length; i++) {
      const b = this.boats[i];
      if (b.entry && b.entry.deleted) continue;
      if (b.deckY > maxAllowedY) continue;
      const sc = b.scale || 1.0;
      const dx = x - b.x;
      const dz = z - b.z;
      if (dx * dx + dz * dz > (3.2 * sc) * (3.2 * sc)) continue;
      const cosR = Math.cos(b.rotY || 0);
      const sinR = Math.sin(b.rotY || 0);
      const lx = dx * cosR - dz * sinR;
      const lz = dx * sinR + dz * cosR;
      if (Math.abs(lx) <= 0.74 * sc && Math.abs(lz) <= 2.68 * sc) {
        if (b.deckY > bestY) {
          bestY = b.deckY;
          best = b;
        }
      }
    }
    return best;
  }

  registerDynamicProp(entry, radius = 0.95, massKg = 90, drag = 4.6) {
    if (!entry) return null;
    const box = this._byOwner.get(entry.id)?.colliders.find(b => !b.isCircle);
    const rec = { entry, radius, box, massKg, drag, vx: 0, vz: 0 };
    this.dynamicProps.push(rec);
    return rec;
  }

  isPropBlocked(prop, nextX, nextZ) {
    const a = prop.box;
    if (!a) return false;
    this._ensureSpatialGrid();
    const x = a.cx + nextX - prop.entry.x, z = a.cz + nextZ - prop.entry.z;
    // The grid already covers the entire box plus a 90 cm margin on each side.
    for (let row = a._r0; row <= a._r1; row++) {
      for (let col = a._c0; col <= a._c1; col++) {
        const nearby = this._colliderCells[row * GRID_COLS + col] || _EMPTY_CELL;
        for (let i = 0; i < nearby.length; i++) {
          const b = nearby[i];
          if (!b.enabled || b.ownerId === prop.entry.id ||
              b.maxY <= prop.entry.y || b.minY >= prop.entry.y + 1.08 * prop.entry.scale) continue;
          // Both boxes occupy rectangular cell ranges. Test their geometry only
          // in the first shared cell, without allocating a visited set per step.
          if (row !== Math.max(a._r0, b._r0) || col !== Math.max(a._c0, b._c0)) continue;
          const gap = cartGap(a, b, x, z);
          // Permit escape from a pre-existing overlap in an edited layout.
          if (gap < 0 && gap < cartGap(a, b, a.cx, a.cz) - 1e-6) return true;
        }
      }
    }
    return false;
  }

  applyPlayerPropImpulses(px, pz, pvx, pvz, playerRadius = 0.42) {
    const pSpeed = Math.hypot(pvx, pvz);
    if (pSpeed < 0.25) return;
    for (let i = 0; i < this.dynamicProps.length; i++) {
      const dp = this.dynamicProps[i];
      const ent = dp.entry;
      if (!ent || ent.deleted) continue;
      const scale = ent.scale || 1;
      let dx = ent.x - px, dz = ent.z - pz;
      let reach = dp.radius * scale + playerRadius + .02;
      // Push along the contact normal instead of steering toward the cart's
      // centre when the player brushes the long side off-centre.
      const b = dp.box;
      if (b) {
        if (!b.enabled) continue;
        const u = (px - b.cx) * b._cosR - (pz - b.cz) * b._sinR;
        const v = (px - b.cx) * b._sinR + (pz - b.cz) * b._cosR;
        const du = Math.max(-b.sx * .5, Math.min(b.sx * .5, u)) - u;
        const dv = Math.max(-b.sz * .5, Math.min(b.sz * .5, v)) - v;
        dx = du * b._cosR + dv * b._sinR;
        dz = dv * b._cosR - du * b._sinR;
        reach = playerRadius + .02;
      }
      const dSq = dx * dx + dz * dz;
      if (dSq > 1e-4 && dSq < reach * reach) {
        const d = Math.sqrt(dSq);
        const nx = dx / d;
        const nz = dz / d;
        const normalSpeed = pvx * nx + pvz * nz;
        if (normalSpeed <= .1) continue;
        // Approximate a 70 kg player transferring momentum to the loaded cart.
        const transfer = 70 / (70 + dp.massKg * scale ** 3);
        const push = normalSpeed * transfer - (dp.vx * nx + dp.vz * nz);
        if (push > 0.01) {
          dp.vx += nx * push;
          dp.vz += nz * push;
        }
      }
    }
  }

  getSurfaceElevation(x, z, baseTerrainY, maxAllowedY = Infinity) {
    this._ensureSpatialGrid();
    let y = baseTerrainY;
    const cellIdx = this._cellIndex(x, z);

    // 1. Analytical OBB Floor Slabs (O(1) spatial cell lookup!)
    const slabs = this._slabCells[cellIdx];
    if (slabs) {
      for (let i = 0; i < slabs.length; i++) {
        const s = slabs[i];
        if (s.enabled === false || s.floorY > maxAllowedY || s.floorY <= y) continue;
        if (x < s.minX || x > s.maxX || z < s.minZ || z > s.maxZ) continue;
        if (Math.abs(s.rotY) > 0.0005) {
          const dx = x - s.cx;
          const dz = z - s.cz;
          const lx = dx * s._cosR - dz * s._sinR;
          const lz = dx * s._sinR + dz * s._cosR;
          if (Math.abs(lx) <= s.sx * 0.5 && Math.abs(lz) <= s.sz * 0.5) {
            y = s.floorY;
          }
        } else {
          y = s.floorY;
        }
      }
    }

    // 2. Walkable 3D Box Collider Tops (O(1) spatial cell lookup!)
    const cols = this._colliderCells[cellIdx];
    if (cols) {
      for (let i = 0; i < cols.length; i++) {
        const b = cols[i];
        if (!b.enabled || !b.walkableTop || b.maxY > maxAllowedY || b.maxY <= y) continue;
        if (x < b.minX || x > b.maxX || z < b.minZ || z > b.maxZ) continue;
        const dx = x - b.cx;
        const dz = z - b.cz;
        const lx = dx * b._cosR - dz * b._sinR;
        const lz = dx * b._sinR + dz * b._cosR;
        if (Math.abs(lx) <= b.sx * 0.5 && Math.abs(lz) <= b.sz * 0.5) {
          y = b.maxY;
        }
      }
    }

    // 3. Exact 3D Triangle Mesh Surfaces (curved bridges, brick shrines, rock outcrops, fallen logs)
    for (let i = 0; i < this.meshSurfaces.length; i++) {
      const ms = this.meshSurfaces[i];
      let ent = ms.entry;
      if (!ent) {
        ent = this.editableEntities.get(ms.ownerId);
        if (ent) this._syncMeshSurfaceBounds(ms, ent);
      }
      if (!ent || ent.deleted) continue;
      if (x < ms.minX || x > ms.maxX || z < ms.minZ || z > ms.maxZ) continue;
      const my = sampleLocalWalkableSurface(ms.surface, ent, x, z, maxAllowedY);
      if (my > y) y = my;
    }

    return y;
  }

  /**
   * O(1) spatial-grid lookup returning `'wood' | 'brick' | 'dirt'` for footstep audio & surface feedback.
   */
  getFootstepSurfaceType(x, z) {
    this._ensureSpatialGrid();
    this._ensureRoadGrid();
    const cellIdx = this._cellIndex(x, z);

    let bestSlabY = -Infinity;
    let bestSlabType = null;
    const slabs = this._slabCells[cellIdx];
    if (slabs) {
      for (let i = 0; i < slabs.length; i++) {
        const s = slabs[i];
        if (s.enabled === false || s.floorY <= bestSlabY) continue;
        if (x < s.minX || x > s.maxX || z < s.minZ || z > s.maxZ) continue;
        if (Math.abs(s.rotY) > 0.0005) {
          const dx = x - s.cx;
          const dz = z - s.cz;
          const lx = dx * s._cosR - dz * s._sinR;
          const lz = dx * s._sinR + dz * s._cosR;
          if (Math.abs(lx) <= s.sx * 0.5 && Math.abs(lz) <= s.sz * 0.5) {
            bestSlabY = s.floorY;
            bestSlabType = s._surfaceType || 'brick';
          }
        } else {
          bestSlabY = s.floorY;
          bestSlabType = s._surfaceType || 'brick';
        }
      }
    }

    for (let i = 0; i < this.meshSurfaces.length; i++) {
      const ms = this.meshSurfaces[i];
      const ent = ms.entry || this.editableEntities.get(ms.ownerId);
      if (!ent || ent.deleted) continue;
      if (x < ms.minX || x > ms.maxX || z < ms.minZ || z > ms.maxZ) continue;
      const my = sampleLocalWalkableSurface(ms.surface, ent, x, z);
      if (my > bestSlabY) {
        bestSlabY = my;
        bestSlabType =
          ms.ownerId === 'arch:lo-gach-dong-lua' && x < 88.0
            ? 'wood'
            : /than-go|goc-cay|dong-cui/i.test(ms.ownerId || '')
              ? 'wood'
              : 'brick';
      }
    }

    if (bestSlabType) return bestSlabType;

    const roadSegs = this._roadCells[cellIdx];
    if (roadSegs) {
      let hitDirtRoad = false;
      for (let i = 0; i < roadSegs.length; i++) {
        const seg = roadSegs[i];
        const lim = seg.halfWidth + 0.12;
        if (distToSegmentSq(x, z, seg.ax, seg.az, seg.bx, seg.bz) <= lim * lim) {
          if (seg.surfaceType === 'brick') return 'brick';
          hitDirtRoad = true;
        }
      }
      if (hitDirtRoad) return 'dirt';
    }

    return 'dirt';
  }

  getCeilingElevation(x, z, minAboveY, radius = PLAYER_CONFIG.collisionRadius) {
    this._ensureSpatialGrid();
    let minCeil = Infinity;
    const cols = this._colliderCells[this._cellIndex(x, z)];
    if (!cols) return minCeil;
    const effR = Math.max(0, radius);
    const effRSq = effR * effR;
    for (let i = 0; i < cols.length; i++) {
      const b = cols[i];
      if (!b.enabled || b.minY <= minAboveY || b.minY >= minCeil) continue;
      if (
        x + effR < b.minX ||
        x - effR > b.maxX ||
        z + effR < b.minZ ||
        z - effR > b.maxZ
      ) {
        continue;
      }
      const dx = x - b.cx;
      const dz = z - b.cz;
      const lx = dx * b._cosR - dz * b._sinR;
      const lz = dx * b._sinR + dz * b._cosR;
      const hx = b.sx * 0.5;
      const hz = b.sz * 0.5;
      const clX = Math.max(-hx, Math.min(hx, lx));
      const clZ = Math.max(-hz, Math.min(hz, lz));
      const ox = lx - clX;
      const oz = lz - clZ;
      if (ox * ox + oz * oz <= effRSq) {
        minCeil = b.minY;
      }
    }
    return minCeil;
  }

  addFootprintBox(cx, cz, sizeX, sizeZ, tag = 'building', ownerId = this.currentOwnerId, rotY = 0) {
    const cosR = Math.cos(rotY);
    const sinR = Math.sin(rotY);
    const cR = Math.abs(cosR);
    const sR = Math.abs(sinR);
    const aabbX = cR * sizeX + sR * sizeZ;
    const aabbZ = sR * sizeX + cR * sizeZ;
    const fp = {
      ownerId,
      origCX: cx,
      origCZ: cz,
      origSX: sizeX,
      origSZ: sizeZ,
      origRotY: rotY,
      cx,
      cz,
      sx: sizeX,
      sz: sizeZ,
      rotY,
      minX: cx - aabbX * 0.5,
      maxX: cx + aabbX * 0.5,
      minZ: cz - aabbZ * 0.5,
      maxZ: cz + aabbZ * 0.5,
      tag,
      enabled: true,
      _cosR: cosR,
      _sinR: sinR,
      _c0: -1,
      _c1: -1,
      _r0: -1,
      _r1: -1,
    };
    this.footprints.push(fp);
    if (
      tag === 'house' ||
      tag === 'building' ||
      tag === 'lo-gach' ||
      tag === 'lo-gach-dong-lua' ||
      tag === 'dinh-lang' ||
      tag === 'nha-ba-kien' ||
      tag === 'spawn-building'
    ) {
      this.shelterFootprints.push(fp);
    }
    if (ownerId) this._getOwnerBucket(ownerId).footprints.push(fp);
    if (!this._spatialDirty) {
      this._updateItemInGridCells(this._footprintCells, fp, 2.6);
    }
    return fp;
  }

  addRoadCorridor(points, halfWidth, roadKey = null) {
    this.roadCorridors.push({ points, halfWidth, roadKey });
    this._roadGridDirty = true;
  }

  replaceRoadCorridor(roadKey, points, halfWidth) {
    const existing = this.roadCorridors.find((rc) => rc.roadKey === roadKey);
    if (existing) {
      existing.points = points;
      existing.halfWidth = halfWidth;
    } else {
      this.roadCorridors.push({ points, halfWidth, roadKey });
    }
    this._roadGridDirty = true;
  }

  isClearForFoliage(x, z, pad = 0.6) {
    this._ensureSpatialGrid();
    this._ensureRoadGrid();
    const cellIdx = this._cellIndex(x, z);

    const fpList = pad <= 2.6 ? this._footprintCells[cellIdx] : this.footprints;
    if (fpList) {
      for (let i = 0; i < fpList.length; i++) {
        const f = fpList[i];
        if (f.enabled === false) continue;
        if (x < f.minX - pad || x > f.maxX + pad || z < f.minZ - pad || z > f.maxZ + pad) continue;
        if (Math.abs(f.rotY) > 0.0005) {
          const dx = x - f.cx;
          const dz = z - f.cz;
          const cosR = f._cosR ?? Math.cos(f.rotY);
          const sinR = f._sinR ?? Math.sin(f.rotY);
          const lx = dx * cosR - dz * sinR;
          const lz = dx * sinR + dz * cosR;
          if (Math.abs(lx) <= f.sx * 0.5 + pad && Math.abs(lz) <= f.sz * 0.5 + pad) {
            return false;
          }
        } else {
          return false;
        }
      }
    }

    if (pad <= 2.4) {
      const roadSegs = this._roadCells[cellIdx];
      if (roadSegs) {
        for (let i = 0; i < roadSegs.length; i++) {
          const seg = roadSegs[i];
          const lim = seg.halfWidth + pad;
          if (distToSegmentSq(x, z, seg.ax, seg.az, seg.bx, seg.bz) < lim * lim) {
            return false;
          }
        }
      }
      return true;
    }

    for (const rc of this.roadCorridors) {
      const limitSq = (rc.halfWidth + pad) * (rc.halfWidth + pad);
      const pts = rc.points;
      for (let i = 0; i < pts.length - 1; i++) {
        if (distToSegmentSq(x, z, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]) < limitSq) {
          return false;
        }
      }
    }
    return true;
  }

  addDoor({
    id,
    pivot,
    pivot2 = null,
    worldPos,
    colliderBox,
    closedRotY = 0,
    openRotY = Math.PI * 0.55,
    closedRotY2 = 0,
    openRotY2 = -Math.PI * 0.55,
    initiallyOpen = false,
    passableFraction = 0.45,
    labelOpen = 'Mở cửa bức bàn',
    labelClose = 'Khép cửa bức bàn',
  }) {
    let _isOpen = Boolean(initiallyOpen);
    const activeSet = this._activeDoors;
    const self = this;
    const door = {
      id,
      pivot,
      pivot2,
      closedRotY,
      openRotY,
      closedRotY2,
      openRotY2,
      currentRotY: _isOpen ? openRotY : closedRotY,
      currentRotY2: _isOpen ? openRotY2 : closedRotY2,
      passableFraction,
      collider: colliderBox,
      pos: worldPos,
      labelOpen,
      labelClose,
      angVel: 0,
      angVel2: 0,
    };
    Object.defineProperty(door, 'isOpen', {
      enumerable: true,
      configurable: true,
      get() {
        return _isOpen;
      },
      set(val) {
        const next = Boolean(val);
        _isOpen = next;
        activeSet.add(door);
        self.activeDoorsCount = activeSet.size;
      },
    });
    pivot.rotation.y = door.currentRotY;
    if (pivot.matrixAutoUpdate === false) pivot.updateMatrix();
    if (pivot2) {
      pivot2.rotation.y = door.currentRotY2;
      if (pivot2.matrixAutoUpdate === false) pivot2.updateMatrix();
    }
    if (colliderBox) colliderBox.baseEnabled = colliderBox.enabled = !_isOpen;
    this.doors.push(door);
    return door;
  }

  addClue({
    id,
    pos,
    radius = 3.5,
    prompt,
    title,
    body,
    visualMesh = null,
    ownerId = this.currentOwnerId,
    ...extra
  }) {
    const clue = {
      ...extra,
      id,
      ownerId,
      origPos: pos.clone(),
      pos,
      radius,
      prompt,
      title,
      body,
      visualMesh,
      localOnly: Boolean(extra.localOnly),
      disabled: Boolean(extra.disabled),
    };
    this.clues.push(clue);
    if (ownerId) this._getOwnerBucket(ownerId).clues.push(clue);
    return clue;
  }

  addNpc({
    id,
    pos,
    radius = 3.6,
    prompt,
    speaker,
    role,
    lines,
    onTalk = null,
    localOnly = false,
    ownerId = this.currentOwnerId,
  }) {
    const npc = {
      id,
      ownerId,
      origPos: pos.clone(),
      pos,
      radius,
      prompt,
      speaker,
      role,
      lines,
      onTalk,
      localOnly,
      lineIdx: 0,
      disabled: false,
    };
    this.npcs.push(npc);
    if (ownerId) this._getOwnerBucket(ownerId).npcs.push(npc);
    return npc;
  }

  addZone({ id, name, desc, minX, maxX, minZ, maxZ, priority = 1 }) {
    this.zones.push({ id, name, desc, minX, maxX, minZ, maxZ, priority });
  }

  addSmokeSource(pos, intensity = 1.0, ownerId = this.currentOwnerId) {
    const sm = { ownerId, origPos: pos.clone(), pos, intensity, disabled: false };
    this.smokeSources.push(sm);
    if (ownerId) this._getOwnerBucket(ownerId).smokeSources.push(sm);
    return sm;
  }

  addFlickerLight(lightOrAnchor, baseIntensity, flameMesh = null, maxDistance = 15.0) {
    this.flickerLights.push({
      light: lightOrAnchor?.isLight ? lightOrAnchor : null,
      anchor: lightOrAnchor && !lightOrAnchor.isLight ? lightOrAnchor : null,
      baseIntensity,
      maxDistance,
      phase: Math.random() * Math.PI * 2,
      flameMesh,
    });
  }

  resolveCapsuleHorizontal(
    x,
    z,
    footY = -10,
    capsuleHeight = 30,
    radius = PLAYER_CONFIG.collisionRadius,
    opts = null
  ) {
    this._ensureSpatialGrid();
    const { minX, maxX, minZ, maxZ } = PLAYER_CONFIG.bounds;
    let rx = Math.max(minX, Math.min(maxX, x));
    let rz = Math.max(minZ, Math.min(maxZ, z));
    const stepClearanceY = footY + 0.44;
    const headTopY = footY + capsuleHeight;
    const ignoreOwnerId = opts?.ignoreOwnerId || null;
    const skipSoftActors = Boolean(opts?.skipSoftActors);

    const out = this._resolvedHit;
    out.hit = false;
    out.nx = 0;
    out.nz = 0;
    out.softBumpOwnerId = null;

    // 2 relaxation passes prevent corner snagging & multi-segment curved kiln ring oscillation
    for (let pass = 0; pass < 2; pass++) {
      const cols = this._colliderCells[this._cellIndex(rx, rz)];
      if (!cols || cols.length === 0) break;
      let movedInPass = false;

      for (let i = 0; i < cols.length; i++) {
        const b = cols[i];
        if (!b.enabled) continue;
        if (ignoreOwnerId && b.ownerId === ignoreOwnerId) continue;
        if (skipSoftActors && b.isSoftActor) continue;

        if (stepClearanceY >= b.maxY || headTopY <= b.minY + 0.02) {
          continue;
        }

        if (
          rx + radius < b.minX ||
          rx - radius > b.maxX ||
          rz + radius < b.minZ ||
          rz - radius > b.maxZ
        ) {
          continue;
        }

        if (b.isCircle) {
          const dxC = rx - b.cx;
          const dzC = rz - b.cz;
          const minSep = (b.radius || b.sx * 0.5) + radius;
          const dSq = dxC * dxC + dzC * dzC;
          if (dSq < minSep * minSep) {
            if (b.isSoftActor) {
              // Sub-stepped soft brush + tangential shoulder slip so even head-on sprints never stall in 1.8m alleys
              if (pass === 0) {
                if (dSq > 0.00001) {
                  const d = Math.sqrt(dSq);
                  const invD = 1.0 / d;
                  const nx = dxC * invD;
                  const nz = dzC * invD;
                  const push = (minSep - d) * 0.08;
                  const tang = (minSep - d) * 0.14;
                  rx += nx * push - nz * tang;
                  rz += nz * push + nx * tang;
                } else {
                  rx += 0.04;
                  rz += 0.04;
                }
                out.softBumpOwnerId = b.ownerId || 'soft-actor';
              }
              continue;
            }
            if (dSq > 0.00001) {
              const d = Math.sqrt(dSq);
              const invD = 1.0 / d;
              const push = minSep - d;
              const wnx = dxC * invD;
              const wnz = dzC * invD;
              rx += wnx * push;
              rz += wnz * push;
              out.hit = true;
              out.nx += wnx;
              out.nz += wnz;
            } else {
              rx = b.cx + minSep;
              out.hit = true;
              out.nx += 1;
            }
            movedInPass = true;
          }
          continue;
        }

        const cosR = b._cosR;
        const sinR = b._sinR;
        const relX = rx - b.cx;
        const relZ = rz - b.cz;
        let lx = relX * cosR - relZ * sinR;
        let lz = relX * sinR + relZ * cosR;

        const hx = b.sx * 0.5;
        const hz = b.sz * 0.5;
        const clX = Math.max(-hx, Math.min(hx, lx));
        const clZ = Math.max(-hz, Math.min(hz, lz));
        const dx = lx - clX;
        const dz = lz - clZ;
        const distSq = dx * dx + dz * dz;

        if (distSq < radius * radius) {
          let lnx = 0;
          let lnz = 0;
          if (distSq > 0.00001) {
            const dist = Math.sqrt(distSq);
            const invDist = 1.0 / dist;
            const push = radius - dist;
            lnx = dx * invDist;
            lnz = dz * invDist;
            lx += lnx * push;
            lz += lnz * push;
          } else {
            const leftPen = Math.abs(lx + hx);
            const rightPen = Math.abs(hx - lx);
            const topPen = Math.abs(lz + hz);
            const botPen = Math.abs(hz - lz);
            const minPen = Math.min(leftPen, rightPen, topPen, botPen);
            if (minPen === leftPen) {
              lx = -hx - radius;
              lnx = -1;
            } else if (minPen === rightPen) {
              lx = hx + radius;
              lnx = 1;
            } else if (minPen === topPen) {
              lz = -hz - radius;
              lnz = -1;
            } else {
              lz = hz + radius;
              lnz = 1;
            }
          }
          rx = b.cx + lx * cosR + lz * sinR;
          rz = b.cz - lx * sinR + lz * cosR;
          out.hit = true;
          out.nx += lnx * cosR + lnz * sinR;
          out.nz += -lnx * sinR + lnz * cosR;
          movedInPass = true;
        }
      }

      if (!movedInPass) break;
    }

    if (out.hit) {
      const nLen = Math.hypot(out.nx, out.nz);
      if (nLen > 1e-5) {
        out.nx /= nLen;
        out.nz /= nLen;
      }
    }
    out.x = Math.max(minX, Math.min(maxX, rx));
    out.z = Math.max(minZ, Math.min(maxZ, rz));
    return out;
  }

  resolvePlayerPosition(x, z, radius = PLAYER_CONFIG.collisionRadius) {
    return this.resolveCapsuleHorizontal(x, z, -10, 30, radius);
  }

  getActiveZone(x, z) {
    let best = null;
    for (const zone of this.zones) {
      if (x >= zone.minX && x <= zone.maxX && z >= zone.minZ && z <= zone.maxZ) {
        if (!best || zone.priority > best.priority) best = zone;
      }
    }
    return best;
  }

  updateDoors(dt, px = NaN, pz = NaN) {
    if (dt <= 0 || this._activeDoors.size === 0) return false;
    // Fixed sub-stepping (<= 1/120s) guarantees identical hinge speed across 30Hz / 60Hz / 144Hz / 180Hz displays
    const subSteps = Math.max(1, Math.min(8, Math.ceil(dt * 120)));
    const h = dt / subSteps;
    const hasPlayerPos = Number.isFinite(px) && Number.isFinite(pz);
    let nearbyDoorSwinging = false;

    for (const d of this._activeDoors) {
      // Reverse a closing door before re-enabling its collider on a body.
      const b = d.collider;
      if (!d.isOpen && b && !b.baseEnabled) {
        let blocked = hasPlayerPos && boxGap(b, px, pz, PLAYER_CONFIG.collisionRadius) < 0;
        for (let i = 0; !blocked && i < this.dynamicProps.length; i++) {
          const { entry, box, radius } = this.dynamicProps[i];
          if (!entry.deleted) blocked = box
            ? cartGap(box, b, box.cx, box.cz) < 0
            : boxGap(b, entry.x, entry.z, radius * (entry.scale || 1)) < 0;
        }
        if (blocked) {
          d.isOpen = true;
          d.angVel = d.angVel2 = 0;
        }
      }
      const target = d.isOpen ? d.openRotY : d.closedRotY;
      const target2 = d.pivot2 ? (d.isOpen ? d.openRotY2 : d.closedRotY2) : 0;

      // Near-critically-damped heavy ironwood spring (stiffness 40.0, damping 11.6 => zeta ~ 0.92)
      for (let s = 0; s < subSteps; s++) {
        const diff = target - d.currentRotY;
        d.angVel += (diff * 40.0 - d.angVel * 11.6) * h;
        d.currentRotY += d.angVel * h;
        if (Math.abs(diff) < 0.0018 && Math.abs(d.angVel) < 0.012) {
          d.currentRotY = target;
          d.angVel = 0;
        }
        if (d.pivot2) {
          const diff2 = target2 - d.currentRotY2;
          d.angVel2 += (diff2 * 40.0 - d.angVel2 * 11.6) * h;
          d.currentRotY2 += d.angVel2 * h;
          if (Math.abs(diff2) < 0.0018 && Math.abs(d.angVel2) < 0.012) {
            d.currentRotY2 = target2;
            d.angVel2 = 0;
          }
        }
      }
      d.pivot.rotation.y = d.currentRotY;
      if (d.pivot.matrixAutoUpdate === false) d.pivot.updateMatrix();
      if (d.pivot2) {
        d.pivot2.rotation.y = d.currentRotY2;
        if (d.pivot2.matrixAutoUpdate === false) d.pivot2.updateMatrix();
      }

      // Mid-swing (~45% open progress) collider engagement prevents frame-0 player snapping or solid-wood clipping
      if (d.collider) {
        const span = Math.abs(d.openRotY - d.closedRotY);
        const openFrac =
          span > 1e-4
            ? Math.abs(d.currentRotY - d.closedRotY) / span
            : d.isOpen
              ? 1.0
              : 0.0;
        const shouldBlock = openFrac < d.passableFraction;
        if (d.collider.baseEnabled !== shouldBlock) {
          d.collider.baseEnabled = shouldBlock;
          const ownerDeleted =
            d.collider.ownerId && this.editableEntities.get(d.collider.ownerId)?.deleted;
          d.collider.enabled = !ownerDeleted && shouldBlock;
        }
      }

      if (Math.abs(d.angVel) > 0.01) {
        if (!hasPlayerPos) {
          nearbyDoorSwinging = true;
        } else {
          const dxD = d.pos.x - px;
          const dzD = d.pos.z - pz;
          if (dxD * dxD + dzD * dzD < 256.0) {
            nearbyDoorSwinging = true;
          }
        }
      }

      const settled =
        d.currentRotY === target &&
        d.angVel === 0 &&
        (!d.pivot2 || (d.currentRotY2 === target2 && d.angVel2 === 0));
      if (settled) {
        this._activeDoors.delete(d);
      }
    }

    this.activeDoorsCount = this._activeDoors.size;
    return nearbyDoorSwinging;
  }
}
