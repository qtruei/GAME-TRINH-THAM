import * as THREE from 'three';
import {
  PLAYER_CONFIG,
  VILLAGE_PONDS,
  WATER_LEVEL_RIVER,
  WATER_LEVEL_POND,
  getTerrainElevation,
} from '../config/villageConfig.js';

const GRAVITY = -20.5;
// Clear a single step with room to spare, without vaulting metre-high walls.
const JUMP_VELOCITY = Math.sqrt(-2 * GRAVITY * 0.70);
const MAX_STEP_HEIGHT = 0.46;
const STAND_CAPSULE_HEIGHT = 1.74;
const CROUCH_CAPSULE_HEIGHT = 1.02;
const WATER_WADE_MIN_DEPTH = 0.09;
const WATER_SWIM_DEPTH = 0.88;
const BOAT_HIBERNATE_DIST_SQ = 48.0 * 48.0;

function dampFactor(lambda, dt) {
  return 1.0 - Math.exp(-lambda * dt);
}

const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _vC = new THREE.Vector3();
const _ab = new THREE.Vector3();
const _ac = new THREE.Vector3();
const _norm = new THREE.Vector3();
const _invRoot = new THREE.Matrix4();
const _relMat = new THREE.Matrix4();

/** @type {WeakMap<THREE.Object3D, any>} */
const prototypeSurfaceCache = new WeakMap();

/**
 * Extracts upward-facing walkable triangles (`normal.y >= 0.45`) in `rootObject`'s local space
 * and indexes them into a fast 0.8m 2D spatial grid.
 * Because triangles live in local space, moving/rotating/scaling the entity in Sa Bàn 3D
 * requires ZERO BVH/grid rebuild!
 */
export function buildLocalWalkableSurface(rootObject, cacheKeyObj = null) {
  if (cacheKeyObj && prototypeSurfaceCache.has(cacheKeyObj)) {
    return prototypeSurfaceCache.get(cacheKeyObj);
  }

  rootObject.updateMatrixWorld(true);
  _invRoot.copy(rootObject.matrixWorld).invert();

  const tris = [];
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;

  rootObject.traverse((child) => {
    if (!child.isMesh || !child.visible || !child.geometry) return;
    const geo = child.geometry;
    const pos = geo.attributes.position;
    if (!pos || pos.count < 3) return;

    _relMat.multiplyMatrices(_invRoot, child.matrixWorld);
    const index = geo.index;
    const triCount = index ? Math.floor(index.count / 3) : Math.floor(pos.count / 3);

    // Skip ultra-dense foliage leaf cards (>25k tris on a single submesh) while keeping bridges, stairs, rocks, shrines
    if (triCount > 35000) return;

    for (let t = 0; t < triCount; t++) {
      const i0 = index ? index.getX(t * 3) : t * 3;
      const i1 = index ? index.getX(t * 3 + 1) : t * 3 + 1;
      const i2 = index ? index.getX(t * 3 + 2) : t * 3 + 2;

      _vA.fromBufferAttribute(pos, i0).applyMatrix4(_relMat);
      _vB.fromBufferAttribute(pos, i1).applyMatrix4(_relMat);
      _vC.fromBufferAttribute(pos, i2).applyMatrix4(_relMat);

      // Ignore high roofs/canopies (>2.85m local Y) and tiny <6cm decorative scan micro-triangles
      if (_vA.y > 2.85 && _vB.y > 2.85 && _vC.y > 2.85) continue;

      _ab.subVectors(_vB, _vA);
      _ac.subVectors(_vC, _vA);
      _norm.crossVectors(_ab, _ac);
      const area2 = _norm.length();
      if (area2 < 0.0035) continue;
      const ny = _norm.y / area2;
      if (ny < 0.48) continue;

      const tMinX = Math.min(_vA.x, _vB.x, _vC.x);
      const tMaxX = Math.max(_vA.x, _vB.x, _vC.x);
      const tMinY = Math.min(_vA.y, _vB.y, _vC.y);
      const tMaxY = Math.max(_vA.y, _vB.y, _vC.y);
      const tMinZ = Math.min(_vA.z, _vB.z, _vC.z);
      const tMaxZ = Math.max(_vA.z, _vB.z, _vC.z);

      if (tMinX < minX) minX = tMinX;
      if (tMaxX > maxX) maxX = tMaxX;
      if (tMinY < minY) minY = tMinY;
      if (tMaxY > maxY) maxY = tMaxY;
      if (tMinZ < minZ) minZ = tMinZ;
      if (tMaxZ > maxZ) maxZ = tMaxZ;

      tris.push({
        ax: _vA.x,
        ay: _vA.y,
        az: _vA.z,
        bx: _vB.x,
        by: _vB.y,
        bz: _vB.z,
        cx: _vC.x,
        cy: _vC.y,
        cz: _vC.z,
      });
    }
  });

  if (tris.length === 0) return null;

  const cellSize = 0.85;
  const cols = Math.max(1, Math.min(96, Math.ceil((maxX - minX + 0.02) / cellSize)));
  const rows = Math.max(1, Math.min(96, Math.ceil((maxZ - minZ + 0.02) / cellSize)));
  const effCellX = (maxX - minX + 0.02) / cols;
  const effCellZ = (maxZ - minZ + 0.02) / rows;
  const cells = new Array(cols * rows);

  for (let idx = 0; idx < tris.length; idx++) {
    const tr = tris[idx];
    const c0 = Math.max(0, Math.min(cols - 1, Math.floor((Math.min(tr.ax, tr.bx, tr.cx) - minX) / effCellX)));
    const c1 = Math.max(0, Math.min(cols - 1, Math.floor((Math.max(tr.ax, tr.bx, tr.cx) - minX) / effCellX)));
    const r0 = Math.max(0, Math.min(rows - 1, Math.floor((Math.min(tr.az, tr.bz, tr.cz) - minZ) / effCellZ)));
    const r1 = Math.max(0, Math.min(rows - 1, Math.floor((Math.max(tr.az, tr.bz, tr.cz) - minZ) / effCellZ)));

    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const key = r * cols + c;
        if (!cells[key]) cells[key] = [];
        cells[key].push(idx);
      }
    }
  }

  const surface = {
    tris,
    cells,
    cols,
    rows,
    minX,
    maxX,
    minY,
    maxY,
    minZ,
    maxZ,
    effCellX,
    effCellZ,
    maxHorizontalRadius: Math.max(
      Math.hypot(minX, minZ),
      Math.hypot(maxX, minZ),
      Math.hypot(minX, maxZ),
      Math.hypot(maxX, maxZ)
    ),
  };

  if (cacheKeyObj) {
    prototypeSurfaceCache.set(cacheKeyObj, surface);
  }
  return surface;
}

/**
 * Samples exact walkable triangle elevation in world space for a transformed entity (`x, y, z, rotY, scale`).
 */
export function sampleLocalWalkableSurface(surface, pose, worldX, worldZ, maxAllowedY = Infinity) {
  if (!surface || pose.deleted) return -Infinity;
  const scale = pose.scale || 1.0;
  const maxR = surface.maxHorizontalRadius * scale + 0.15;
  const dx = worldX - pose.x;
  const dz = worldZ - pose.z;
  if (dx * dx + dz * dz > maxR * maxR) return -Infinity;

  const cosR = Math.cos(pose.rotY || 0);
  const sinR = Math.sin(pose.rotY || 0);
  const invS = 1.0 / Math.max(0.05, scale);
  const lx = (dx * cosR - dz * sinR) * invS;
  const lz = (dx * sinR + dz * cosR) * invS;

  if (lx < surface.minX - 0.04 || lx > surface.maxX + 0.04 || lz < surface.minZ - 0.04 || lz > surface.maxZ + 0.04) {
    return -Infinity;
  }

  const col = Math.max(0, Math.min(surface.cols - 1, Math.floor((lx - surface.minX) / surface.effCellX)));
  const row = Math.max(0, Math.min(surface.rows - 1, Math.floor((lz - surface.minZ) / surface.effCellZ)));
  const bucket = surface.cells[row * surface.cols + col];
  if (!bucket) return -Infinity;

  let bestWorldY = -Infinity;
  for (let i = 0; i < bucket.length; i++) {
    const tr = surface.tris[bucket[i]];
    // 2D XZ Barycentric test
    const v0x = tr.cx - tr.ax;
    const v0z = tr.cz - tr.az;
    const v1x = tr.bx - tr.ax;
    const v1z = tr.bz - tr.az;
    const v2x = lx - tr.ax;
    const v2z = lz - tr.az;

    const denom = v0x * v1z - v1x * v0z;
    if (Math.abs(denom) < 1e-7) continue;
    const invDenom = 1.0 / denom;
    const u = (v2x * v1z - v1x * v2z) * invDenom;
    if (u < -0.015 || u > 1.015) continue;
    const v = (v0x * v2z - v2x * v0z) * invDenom;
    if (v < -0.015 || u + v > 1.02) continue;

    const ly = tr.ay + u * (tr.cy - tr.ay) + v * (tr.by - tr.ay);
    const wy = pose.y + ly * scale;
    if (wy <= maxAllowedY && wy > bestWorldY) {
      bestWorldY = wy;
    }
  }
  return bestWorldY;
}

/**
 * Returns the water surface Y at `(x, z)` if inside one of the 4 village ponds or Sông Châu Giang channel,
 * or `null` if on dry higher ground.
 */
export function getWaterSurfaceAt(x, z, terrainY = getTerrainElevation(x, z)) {
  for (let i = 0; i < VILLAGE_PONDS.length; i++) {
    const p = VILLAGE_PONDS[i];
    if (p.cx <= -500) continue;
    // Dry ground and points outside either axis cannot be inside the pond.
    const wy = p.waterY ?? WATER_LEVEL_POND;
    if (!(terrainY < wy - 0.04)) continue;
    const nx = (x - p.cx) / p.rx;
    if (Math.abs(nx) >= 1.03) continue;
    const nz = (z - p.cz) / p.rz;
    if (Math.abs(nz) < 1.03 && Math.hypot(nx, nz) < 1.03) return wy;
  }
  if (terrainY < WATER_LEVEL_RIVER - 0.03) {
    return WATER_LEVEL_RIVER;
  }
  return null;
}

/**
 * Updates hydrodynamic buoyancy (heave, pitch, roll) & active player rowing for all Sampan Boats.
 */
export function updateBuoyantBoats(boats, playerCtrl, elapsed, dt, registry) {
  if (dt <= 0) return;
  const subSteps = Math.max(1, Math.min(8, Math.ceil(dt * 120)));
  const h = dt / subSteps;
  const tiltSmooth = dampFactor(6.5, dt);

  for (let i = 0; i < boats.length; i++) {
    const b = boats[i];
    const ent = b.entry;
    if (ent && ent.deleted) continue;

    const isActivelyRowed = Boolean(playerCtrl && playerCtrl.rowingBoat === b);
    const isPlayerOnDeck = Boolean(playerCtrl && (playerCtrl.standingBoat === b || isActivelyRowed));

    // Hibernate off-screen or distant (>48m) idle boats completely hidden behind village fog
    if (!isPlayerOnDeck) {
      if (b.mesh && !b.mesh.visible) continue;
      if (playerCtrl) {
        const dbx = (ent ? ent.x : b.x) - playerCtrl.x;
        const dbz = (ent ? ent.z : b.z) - playerCtrl.z;
        if (dbx * dbx + dbz * dbz > BOAT_HIBERNATE_DIST_SQ) continue;
      }
    }

    if (ent && !isActivelyRowed) {
      b.x = ent.x;
      b.z = ent.z;
      b.rotY = ent.rotY;
      b.scale = ent.scale || 1.0;
    }

    const baseWaterY = getWaterSurfaceAt(b.x, b.z) ?? (ent ? ent.y : WATER_LEVEL_RIVER + 0.05);
    const waveBob = Math.sin(elapsed * 1.65 + b.phase) * 0.026;
    const waveRoll = Math.sin(elapsed * 1.35 + b.phase) * 0.024;

    let targetSink = 0;
    let targetPitch = 0;
    let targetRoll = waveRoll;

    if (isPlayerOnDeck) {
      targetSink = -0.058;
      const dx = playerCtrl.x - b.x;
      const dz = playerCtrl.z - b.z;
      const cosR = Math.cos(b.rotY);
      const sinR = Math.sin(b.rotY);
      const localX = dx * cosR - dz * sinR;
      const localZ = dx * sinR + dz * cosR;
      targetPitch = Math.max(-0.09, Math.min(0.09, -localZ * 0.028));
      targetRoll += Math.max(-0.14, Math.min(0.14, -localX * 0.14));
    }

    // Sub-stepped Hooke's Law spring + water damping on vertical heave (deterministic 30Hz-180Hz)
    for (let s = 0; s < subSteps; s++) {
      const disp = b.heaveOffset - targetSink;
      const springForce = -26.0 * disp - 6.8 * b.heaveVel;
      b.heaveVel += springForce * h;
      b.heaveOffset += b.heaveVel * h;
    }

    b.pitch += (targetPitch - b.pitch) * tiltSmooth;
    b.roll += (targetRoll - b.roll) * tiltSmooth;

    const visualY = baseWaterY + 0.045 + waveBob + b.heaveOffset;
    b.deckY = visualY + 0.17 * b.scale;

    if (b.mesh) {
      b.mesh.position.set(b.x, visualY, b.z);
      b.mesh.rotation.order = 'YXZ';
      b.mesh.rotation.y = b.rotY;
      b.mesh.rotation.x = b.pitch;
      b.mesh.rotation.z = b.roll;
    }

    if (ent && isActivelyRowed) {
      ent.x = b.x;
      ent.y = baseWaterY + 0.045;
      ent.z = b.z;
      ent.rotY = b.rotY;
    }
  }

  // Update dynamic micro-impulse props (handcarts, baskets, movable stalls)
  if (registry && registry.dynamicProps.length > 0) {
    for (const prop of registry.dynamicProps) {
      const ent = prop.entry;
      if (!ent || ent.deleted) continue;
      const speedSq = prop.vx * prop.vx + prop.vz * prop.vz;
      if (speedSq < 0.0004) {
        prop.vx = 0;
        prop.vz = 0;
        continue;
      }

      const nextX = ent.x + prop.vx * dt;
      const nextZ = ent.z + prop.vz * dt;
      const nextGroundY = getTerrainElevation(nextX, nextZ);
      const hitWater = getWaterSurfaceAt(nextX, nextZ, nextGroundY) !== null;

      if (hitWater || registry.isPropBlocked?.(prop, nextX, nextZ)) {
        prop.vx *= -0.35;
        prop.vz *= -0.35;
      } else {
        const nextY = nextGroundY + (ent.yOffset || 0);
        registry.updateEntityTransform(ent.id, nextX, nextY, nextZ, ent.rotY, ent.scale, false);
        const drag = Math.exp(-(prop.drag ?? 5.8) * dt);
        prop.vx *= drag;
        prop.vz *= drag;
      }
    }
  }
}

/**
 * Hybrid 3D Capsule Character Controller ("Hybrid Bắc Bộ"):
 * - True vertical velocity (`vy`), Gravity, Coyote-Time Jump (`Space`), Landing Dip, & Ceiling Headroom Lock
 * - Walks smoothly across heightfields, OBB stairs, curved GLB bridges/rocks (`meshSurfaces`), & Sampan decks
 * - Two-tier water physics: shallow mud wading (`0.09m..0.88m`) + deep buoyant swimming (`>0.88m`)
 * - Full interactive Sampan Boat Rowing (`[E]`) along Sông Châu Giang & Village Ponds
 * - Micro-impulse pushing against dynamic village props (`Xe Kéo Gỗ`)
 */
export class PlayerCapsuleController {
  constructor(registry, audio = null) {
    this.registry = registry;
    this.audio = audio;

    this.x = 0;
    this.footY = 1.0;
    this.z = 0;
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;

    this.onGround = true;
    this.isCrouched = false;
    this.crouchToggled = false;
    this.eyeOffset = PLAYER_CONFIG.standEyeHeight;
    this.landingDip = 0;
    this.landingPeak = 0;
    this.landingTime = 0;
    this.headBobPhase = 0;
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this._swimSurfaceY = WATER_LEVEL_RIVER;

    /** @type {'dry' | 'wade' | 'swim' | 'boat'} */
    this.locomotionMode = 'dry';
    this.waterDepth = 0;
    this.standingBoat = null;
    this.rowingBoat = null;
    this.boatSpeed = 0;
    this.boatTurnVel = 0;
    this.oarStrokeTimer = 0;
    this.swimStrokeTimer = 0;

    // Survival-horror sprint stamina (drains over 6.8s sprint, exhausts <0.06 until >=0.28, regens over 4.2s)
    this.stamina = 1.0;
    this.isExhausted = false;

    // Pre-allocated zero-GC per-frame output struct
    this._moveState = {
      speed: 0,
      mode: 'dry',
      waterDepth: 0,
      standingBoat: null,
      onHardSurface: false,
      stamina: 1.0,
      isExhausted: false,
      isSprinting: false,
      enteredDeepSwim: false,
      softBumpOwnerId: null,
    };
  }

  toggleCrouch() {
    this.crouchToggled = !this.crouchToggled;
    return this.crouchToggled;
  }

  syncFromCamera(camera) {
    this.landingPeak = this.landingDip = 0;
    this.x = camera.position.x;
    this.z = camera.position.z;
    const baseY = getTerrainElevation(this.x, this.z);
    const surfY = this.registry.getSurfaceElevation(this.x, this.z, baseY, camera.position.y);
    const waterY = getWaterSurfaceAt(this.x, this.z, baseY);
    this.waterDepth = waterY !== null ? Math.max(0, waterY - surfY) : 0;
    if (waterY !== null && surfY < waterY - WATER_SWIM_DEPTH) {
      this.footY = waterY - 1.15;
      this._swimSurfaceY = waterY;
      this.locomotionMode = 'swim';
    } else {
      this.footY = surfY;
      this.locomotionMode = this.waterDepth > WATER_WADE_MIN_DEPTH ? 'wade' : 'dry';
    }
    this.vy = 0;
    this.onGround = true;
    this.rowingBoat = null;
    this.standingBoat = null;
    const ceilY = this.registry.getCeilingElevation(
      this.x,
      this.z,
      this.footY + 0.35,
      PLAYER_CONFIG.collisionRadius
    );
    if (ceilY - this.footY < STAND_CAPSULE_HEIGHT - 0.04) {
      this.isCrouched = true;
      this.eyeOffset = PLAYER_CONFIG.crouchEyeHeight;
    }
  }

  requestJump() {
    this.jumpBufferTimer = 0.12;
  }

  findNearbyBoat(maxDist = 3.8) {
    let best = null;
    let bestD = maxDist;
    for (const b of this.registry.boats) {
      if (b.entry && b.entry.deleted) continue;
      const d = Math.hypot(this.x - b.x, this.z - b.z);
      if (d < bestD) {
        bestD = d;
        best = b;
      }
    }
    return best;
  }

  toggleRowing(camera, aimedBoat = null) {
    if (this.rowingBoat) {
      const b = this.rowingBoat;
      this.rowingBoat = null;
      this.standingBoat = b;
      this.boatSpeed = 0;
      this.boatTurnVel = 0;
      this.footY = b.deckY;
      this.vy = 0;
      this.onGround = true;
      return { rowing: false, boat: b };
    }

    const candidate = aimedBoat || this.standingBoat || this.findNearbyBoat(3.8);
    if (!candidate) return null;

    this.rowingBoat = candidate;
    this.standingBoat = candidate;
    this.locomotionMode = 'boat';
    this.x = candidate.x - Math.sin(candidate.rotY) * 1.15;
    this.z = candidate.z - Math.cos(candidate.rotY) * 1.15;
    this.footY = candidate.deckY;
    this.vy = 0;
    candidate.heaveVel -= 0.55;
    if (this.audio?.playWaterSplash) this.audio.playWaterSplash(0.65);

    if (camera) {
      const lookX = candidate.x + Math.sin(candidate.rotY) * 8.0;
      const lookZ = candidate.z + Math.cos(candidate.rotY) * 8.0;
      camera.position.set(this.x, this.footY + PLAYER_CONFIG.standEyeHeight * 0.86, this.z);
      camera.lookAt(lookX, this.footY + 1.25, lookZ);
    }
    return { rowing: true, boat: candidate };
  }

  update(dt, input, camera) {
    const out = this._moveState;
    out.enteredDeepSwim = false;
    out.softBumpOwnerId = null;
    if (dt <= 0) {
      out.speed = 0;
      out.mode = this.locomotionMode;
      out.waterDepth = this.waterDepth;
      out.standingBoat = this.standingBoat;
      out.onHardSurface = false;
      out.stamina = this.stamina;
      out.isExhausted = this.isExhausted;
      out.isSprinting = false;
      return out;
    }

    const wasInDeepSwim = this.locomotionMode === 'swim';

    if (this.jumpBufferTimer > 0) this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
    if (this.coyoteTimer > 0) this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);

    // =========================================================================
    // 1. ACTIVE SAMPAN BOAT ROWING PHYSICS (`locomotionMode === 'boat'`)
    // =========================================================================
    if (this.rowingBoat) {
      const b = this.rowingBoat;
      if (b.entry && b.entry.deleted) {
        this.rowingBoat = null;
      } else {
        this.locomotionMode = 'boat';
        const rawAnFwd = Number(input.analogForward) || 0;
        const rawAnRight = Number(input.analogRight) || 0;
        const useBoatAnalog = Math.hypot(rawAnRight, rawAnFwd) > 0.05;
        const throttle = useBoatAnalog
          ? Math.max(-1, Math.min(1, rawAnFwd))
          : Number(input.forward) - Number(input.backward);
        const steer = useBoatAnalog
          ? Math.max(-1, Math.min(1, -rawAnRight))
          : Number(input.left) - Number(input.right);

        if (this.jumpBufferTimer > 0) {
          this.jumpBufferTimer = 0;
          this.toggleRowing(null);
          this.vy = JUMP_VELOCITY * 0.85;
          this.onGround = false;
        } else {
          // Rhythmic oar-pull surge (frame-rate-independent exponential damping)
          const boatCanSprint = Boolean(input.sprint) && !this.isExhausted && Math.abs(throttle) > 0.15;
          if (boatCanSprint) {
            this.stamina = Math.max(0, this.stamina - dt / 6.8);
            if (this.stamina < 0.06) this.isExhausted = true;
          } else {
            this.stamina = Math.min(1.0, this.stamina + dt / 4.2);
            if (this.isExhausted && this.stamina >= 0.28) this.isExhausted = false;
          }
          const maxBoatSpeed = boatCanSprint ? 6.4 : 4.3;
          if (throttle !== 0) {
            this.oarStrokeTimer += dt;
            if (this.oarStrokeTimer >= (boatCanSprint ? 0.85 : 1.15)) {
              this.oarStrokeTimer = 0;
              b.heaveVel -= 0.22;
              if (this.audio?.playOarStroke) this.audio.playOarStroke();
            }
            const pulse = 0.82 + 0.36 * Math.sin(this.oarStrokeTimer * Math.PI * 1.6);
            this.boatSpeed += (throttle * maxBoatSpeed * pulse - this.boatSpeed) * dampFactor(3.2, dt);
          } else {
            this.boatSpeed *= Math.exp(-1.85 * dt);
            this.oarStrokeTimer = 0.9;
          }

          this.boatTurnVel += (steer * 1.25 - this.boatTurnVel) * dampFactor(4.5, dt);
          b.rotY += this.boatTurnVel * dt;

          const fwdX = Math.sin(b.rotY);
          const fwdZ = Math.cos(b.rotY);
          const nextBX = b.x + fwdX * this.boatSpeed * dt;
          const nextBZ = b.z + fwdZ * this.boatSpeed * dt;

          // Check bow & stern water clearance + peer boat / dock collision so sampans never ghost through piers or boats
          const bowGround = getTerrainElevation(nextBX + fwdX * 2.1, nextBZ + fwdZ * 2.1);
          const sternGround = getTerrainElevation(nextBX - fwdX * 2.1, nextBZ - fwdZ * 2.1);
          const centerWater = getWaterSurfaceAt(nextBX, nextBZ);
          let boatBlocked = false;
          for (let bi = 0; bi < this.registry.boats.length; bi++) {
            const ob = this.registry.boats[bi];
            if (ob === b || (ob.entry && ob.entry.deleted)) continue;
            const dbx = nextBX - ob.x;
            const dbz = nextBZ - ob.z;
            if (dbx * dbx + dbz * dbz < 2.35 * 2.35) {
              boatBlocked = true;
              break;
            }
          }
          if (!boatBlocked) {
            for (let fi = 0; fi < this.registry.footprints.length; fi++) {
              const fp = this.registry.footprints[fi];
              if (fp.enabled === false || fp.tag !== 'dock') continue;
              const dfx = nextBX - fp.cx;
              const dfz = nextBZ - fp.cz;
              const cR = Math.cos(fp.rotY || 0);
              const sR = Math.sin(fp.rotY || 0);
              const lfx = Math.abs(dfx * cR - dfz * sR);
              const lfz = Math.abs(dfx * sR + dfz * cR);
              if (lfx < fp.sx * 0.5 + 0.65 && lfz < fp.sz * 0.5 + 0.65) {
                boatBlocked = true;
                break;
              }
            }
          }

          if (!boatBlocked && centerWater !== null && bowGround < centerWater - 0.06 && sternGround < centerWater - 0.06) {
            b.x = nextBX;
            b.z = nextBZ;
          } else {
            this.boatSpeed *= -0.35;
            b.heaveVel -= 0.18;
          }

          this.x = b.x - fwdX * 1.12;
          this.z = b.z - fwdZ * 1.12;
          this.footY = b.deckY;
          const targetEye = this.footY + PLAYER_CONFIG.standEyeHeight * 0.84;
          camera.position.x = this.x;
          camera.position.z = this.z;
          camera.position.y += (targetEye - camera.position.y) * dampFactor(14.0, dt);

          out.speed = Math.abs(this.boatSpeed);
          out.mode = 'boat';
          out.waterDepth = this.waterDepth;
          out.standingBoat = b;
          out.onHardSurface = false;
          out.stamina = this.stamina;
          out.isExhausted = this.isExhausted;
          out.isSprinting = boatCanSprint;
          return out;
        }
      }
    }

    // =========================================================================
    // 2. CAMERA WISH DIRECTION & FIXED <= 1/120s SUB-STEPPED CAPSULE PHYSICS
    //    Guarantees deterministic jump arcs, smooth curved-kiln sliding & crouch feel across 60Hz–180Hz
    // =========================================================================
    if (input.crouch) {
      this.crouchToggled = false;
    }

    const anRight = Number(input.analogRight) || 0;
    const anForward = Number(input.analogForward) || 0;
    const analogMag = Math.hypot(anRight, anForward);
    const useAnalog = analogMag > 0.05;

    const moveZ = useAnalog ? anForward : Number(input.forward) - Number(input.backward);
    const moveX = useAnalog ? anRight : Number(input.right) - Number(input.left);
    const hasMoveInput = useAnalog || moveZ !== 0 || moveX !== 0;
    const analogScale = useAnalog ? Math.min(1.0, analogMag) : 1.0;

    let wishDirX = 0;
    let wishDirZ = 0;
    if (hasMoveInput) {
      camera.getWorldDirection(_vA);
      _vA.y = 0;
      if (_vA.lengthSq() < 1e-5) _vA.set(0, 0, -1);
      _vA.normalize();
      _vB.crossVectors(_vA, camera.up).normalize();
      const len = useAnalog ? analogMag : Math.max(1e-5, Math.hypot(moveX, moveZ));
      wishDirX = (_vA.x * moveZ + _vB.x * moveX) / len;
      wishDirZ = (_vA.z * moveZ + _vB.z * moveX) / len;
    }

    const prevFrameX = this.x;
    const prevFrameZ = this.z;
    const subSteps = Math.max(1, Math.min(8, Math.ceil(dt * 120)));
    const h = dt / subSteps;
    let latestWaterY = null;
    let frameSoftBumpId = null;
    let propContactChecked = false;

    // Auto-clear toggled crouch when holding forward sprint in clear standing headroom (e.g. right after crawling out of Lò Gạch Cũ!)
    if (
      this.crouchToggled &&
      Boolean(input.sprint) &&
      !input.crouch &&
      hasMoveInput &&
      moveZ > 0.25
    ) {
      const preCeilY = this.registry.getCeilingElevation(
        this.x,
        this.z,
        this.footY + 0.35,
        PLAYER_CONFIG.collisionRadius
      );
      if (preCeilY - this.footY >= STAND_CAPSULE_HEIGHT - 0.04) {
        this.crouchToggled = false;
        this.isCrouched = false;
      }
    }

    // Stamina drain (6.8s sprint) & exhaustion hysteresis (<0.06 exhausts until >=0.28, 4.2s recovery)
    const wantsForwardSprint =
      Boolean(input.sprint) &&
      !this.isExhausted &&
      !this.isCrouched &&
      !this.crouchToggled &&
      hasMoveInput &&
      moveZ > 0.25;
    if (wantsForwardSprint) {
      this.stamina = Math.max(0, this.stamina - dt / 6.8);
      if (this.stamina < 0.06) {
        this.isExhausted = true;
      }
    } else {
      const regenSeconds = !hasMoveInput || this.isCrouched ? 3.8 : 4.2;
      this.stamina = Math.min(1.0, this.stamina + dt / regenSeconds);
      if (this.isExhausted && this.stamina >= 0.28) {
        this.isExhausted = false;
      }
    }
    const effectiveSprint = Boolean(input.sprint) && !this.isExhausted;

    for (let step = 0; step < subSteps; step++) {
      if (this.landingPeak > 0) this.landingTime += h;
      // 2A. Radius-padded ceiling headroom check + gentle auto-duck assist into low crawl archways (Lò Gạch Cũ 1.38m)
      const ceilingY = this.registry.getCeilingElevation(
        this.x,
        this.z,
        this.footY + 0.35,
        PLAYER_CONFIG.collisionRadius
      );
      const mustStayCrouched = ceilingY - this.footY < STAND_CAPSULE_HEIGHT - 0.04;

      let autoDuck = false;
      if (hasMoveInput && !mustStayCrouched && this.onGround) {
        const aheadCeil = this.registry.getCeilingElevation(
          this.x + wishDirX * 0.34,
          this.z + wishDirZ * 0.34,
          this.footY + 0.35,
          PLAYER_CONFIG.collisionRadius
        );
        const aheadClearance = aheadCeil - this.footY;
        // Auto-duck only for minor >= 1.58m doorway trim; low 1.38m crawl arches (Lò Gạch Cũ) require explicit [C] crouch!
        if (
          aheadClearance >= 1.58 &&
          aheadClearance < STAND_CAPSULE_HEIGHT - 0.04
        ) {
          autoDuck = true;
        }
      }

      this.isCrouched = Boolean(input.crouch) || this.crouchToggled || mustStayCrouched || autoDuck;
      const capsuleHeight = this.isCrouched ? CROUCH_CAPSULE_HEIGHT : STAND_CAPSULE_HEIGHT;

      // 2B. Reuse prior step's locomotionMode & waterDepth (cuts terrain/slab/mesh/boat queries per step by 50%!)
      const inDeepSwim = this.locomotionMode === 'swim';
      let targetSpeed = PLAYER_CONFIG.walkSpeed;
      if (inDeepSwim) {
        targetSpeed = (effectiveSprint ? 5.1 : 3.45) * analogScale;
      } else if (this.waterDepth > WATER_WADE_MIN_DEPTH) {
        const wadeSlow = 1.0 - Math.min(0.42, (this.waterDepth / WATER_SWIM_DEPTH) * 0.42);
        targetSpeed =
          (effectiveSprint ? PLAYER_CONFIG.sprintSpeed * 0.82 : PLAYER_CONFIG.walkSpeed * analogScale) *
          wadeSlow;
      } else if (this.isCrouched) {
        targetSpeed = PLAYER_CONFIG.crouchSpeed * analogScale;
      } else if (input.zoom) {
        targetSpeed = PLAYER_CONFIG.zoomSpeed * analogScale;
      } else if (effectiveSprint && moveZ > 0.25) {
        targetSpeed = PLAYER_CONFIG.sprintSpeed * analogScale;
      } else {
        targetSpeed = (this.isExhausted ? PLAYER_CONFIG.walkSpeed * 0.86 : PLAYER_CONFIG.walkSpeed) * analogScale;
      }

      const oldVX = this.vx;
      const oldVZ = this.vz;
      const dryGround = this.onGround && !inDeepSwim && this.waterDepth <= WATER_WADE_MIN_DEPTH;
      if (hasMoveInput) {
        const wishVX = wishDirX * targetSpeed;
        const wishVZ = wishDirZ * targetSpeed;
        // Sprint takes longer to build up. Brake before reversing a heavy stride.
        let response = this.onGround && !inDeepSwim ? 18 : 8.5;
        if (dryGround && !this.isCrouched) {
          if (oldVX * wishVX + oldVZ * wishVZ < 0) response = 12;
          else if (targetSpeed > PLAYER_CONFIG.walkSpeed) response = 10;
        }
        const accelFactor = dampFactor(response, h);
        this.vx += (wishVX - this.vx) * accelFactor;
        this.vz += (wishVZ - this.vz) * accelFactor;
      } else {
        const damp = Math.exp(-(this.onGround && !inDeepSwim ? 16.0 : 5.5) * h);
        this.vx *= damp;
        this.vz *= damp;
      }

      // Average over the substep to keep start/stop distance stable across refresh rates.
      const candX = this.x + (dryGround ? (oldVX + this.vx) * .5 : this.vx) * h;
      const candZ = this.z + (dryGround ? (oldVZ + this.vz) * .5 : this.vz) * h;
      const resolved = this.registry.resolveCapsuleHorizontal(
        candX,
        candZ,
        this.footY,
        capsuleHeight,
        PLAYER_CONFIG.collisionRadius
      );
      if (inDeepSwim) {
        this.registry.resolveSwimmerHull(resolved, this.footY, PLAYER_CONFIG.collisionRadius);
      }
      this.x = resolved.x;
      this.z = resolved.z;
      if (resolved.softBumpOwnerId) {
        frameSoftBumpId = resolved.softBumpOwnerId;
      }

      // Project velocity onto contact wall tangent so diagonal sliding inside curved kiln rings & alleys never sticks
      if (resolved.hit) {
        // Transfer the incoming velocity before sliding removes the contact normal.
        if (this.onGround && !propContactChecked) {
          this.registry.applyPlayerPropImpulses(this.x, this.z, this.vx, this.vz, PLAYER_CONFIG.collisionRadius);
          propContactChecked = true;
        }
        const vn = this.vx * resolved.nx + this.vz * resolved.nz;
        if (vn < 0) {
          this.vx -= resolved.nx * vn;
          this.vz -= resolved.nz * vn;
        }
      }

      // 2C. Single authoritative vertical terrain, slab, mesh-surface, boat-deck & water probe
      const nextRawTerrainY = getTerrainElevation(this.x, this.z);
      const maxStepProbeY = this.footY + (this.onGround ? MAX_STEP_HEIGHT : 0.22);
      const solidFloorY = this.registry.getSurfaceElevation(
        this.x,
        this.z,
        nextRawTerrainY,
        maxStepProbeY
      );
      const boatUnder = this.registry.getBoatDeckAt(this.x, this.z, this.footY + 0.68);
      const supportY =
        boatUnder && boatUnder.deckY >= solidFloorY - 0.1 ? boatUnder.deckY : solidFloorY;
      const waterY = getWaterSurfaceAt(this.x, this.z, nextRawTerrainY);
      latestWaterY = waterY;
      const newWaterDepth = waterY !== null && !boatUnder ? Math.max(0, waterY - supportY) : 0;
      this.waterDepth = newWaterDepth;

      if (waterY !== null && !boatUnder && newWaterDepth > WATER_SWIM_DEPTH) {
        // Deep-water Archimedes buoyancy (head & shoulders smoothly above Sông Châu Giang / Ao Làng!)
        const wasDry = this.locomotionMode !== 'swim';
        this.locomotionMode = 'swim';
        this.standingBoat = null;
        this.onGround = false;

        if (wasDry) {
          this._swimSurfaceY = waterY;
          this.swimStrokeTimer = 0;
          const plungeStrength = Math.min(1, Math.max(0.52, -this.vy / 8));
          if (this.audio?.triggerWaterPlunge) this.audio.triggerWaterPlunge(plungeStrength);
          else this.audio?.playWaterSplash?.(plungeStrength);
        }

        const targetFloatFootY = waterY - 1.22;
        const submergence = targetFloatFootY - this.footY;
        this.vy += submergence * 24.0 * h;
        this.vy *= Math.exp(-5.2 * h);

        // Press Space while swimming near shore / dock / boat to surge up & clamber out!
        if (this.jumpBufferTimer > 0 && Math.abs(this.footY - targetFloatFootY) < 0.45) {
          this.vy = 5.4;
          this.jumpBufferTimer = 0;
          if (this.audio?.playWaterSplash) this.audio.playWaterSplash(0.75);
        }

        this.footY += this.vy * h;
        if (this.footY < supportY) {
          this.footY = supportY;
          if (this.vy < 0) this.vy = 0;
        }
      } else {
        // Dry ground, Stairs, Curved Bridges, Sampan Boat Deck, or Shallow Wading
        if (this.onGround) {
          this.coyoteTimer = 0.12;
        }

        // Trigger Jump (`Space`)
        if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0 && !mustStayCrouched) {
          const wadeFactor = newWaterDepth > WATER_WADE_MIN_DEPTH ? 0.86 : 1.0;
          this.vy = JUMP_VELOCITY * wadeFactor;
          this.onGround = false;
          this.coyoteTimer = 0;
          this.jumpBufferTimer = 0;
          if (this.standingBoat) {
            this.standingBoat.heaveVel -= 0.45;
          }
          if (newWaterDepth > WATER_WADE_MIN_DEPTH && this.audio?.playWaterSplash) {
            this.audio.playWaterSplash(0.55);
          } else if (this.audio?.playJumpSound) {
            this.audio.playJumpSound();
          }
        }

        if (!this.onGround) {
          this.footY += (this.vy + 0.5 * GRAVITY * h) * h;
          this.vy += GRAVITY * h;

          // Ceiling bump check (radius-padded)
          const ceilNow = this.registry.getCeilingElevation(
            this.x,
            this.z,
            this.footY + 0.35,
            PLAYER_CONFIG.collisionRadius
          );
          if (this.vy > 0 && this.footY + capsuleHeight > ceilNow) {
            this.footY = ceilNow - capsuleHeight;
            this.vy = 0;
          }

          // Landing check
          if (this.vy <= 0 && this.footY <= supportY + 0.04) {
            const impactSpeed = Math.abs(this.vy);
            this.footY = supportY;
            this.vy = 0;
            this.onGround = true;
            this.standingBoat = boatUnder || null;

            if (boatUnder && impactSpeed > 1.2) {
              boatUnder.heaveVel -= Math.min(1.35, impactSpeed * 0.16);
              if (this.audio?.playWaterSplash) this.audio.playWaterSplash(0.55);
            } else if (impactSpeed > 2.4) {
              const fallHeight = (impactSpeed * impactSpeed) / (-2 * GRAVITY);
              const impact = THREE.MathUtils.clamp((fallHeight - .15) / 2.85, 0, 1);
              this.landingPeak = .018 + .15 * impact;
              this.landingTime = 0;
              if (newWaterDepth > WATER_WADE_MIN_DEPTH && this.audio?.playWaterSplash) {
                this.audio.playWaterSplash(0.65);
              } else if (this.audio?.playLandThud) {
                this.audio.playLandThud(.18 + .82 * Math.sqrt(impact));
              }
            }
          }
        } else {
          // Grounded: step smoothly up stairs/bridges (`diff >= -0.38 && diff <= MAX_STEP_HEIGHT`),
          // or transition into freefall when stepping off a high platform (`diff < -0.38`)!
          const diff = supportY - this.footY;
          if (diff < -0.38) {
            this.onGround = false;
            this.standingBoat = null;
            this.vy = 0;
          } else {
            this.footY += diff * dampFactor(24.0, h);
            this.standingBoat = boatUnder || null;
          }
        }

        const prevWetMode = this.locomotionMode;
        this.locomotionMode = boatUnder
          ? 'dry'
          : newWaterDepth > WATER_WADE_MIN_DEPTH
            ? 'wade'
            : 'dry';
        if ((prevWetMode === 'swim' || prevWetMode === 'wade') && this.locomotionMode === 'dry') {
          this.audio?.notifyExitedWater?.();
        }
      }
    }

    const horizSpeed = Math.hypot(this.x - prevFrameX, this.z - prevFrameZ) / Math.max(dt, 0.0001);

    if (this.locomotionMode === 'swim' && horizSpeed > 0.45) {
      this.swimStrokeTimer += dt * (effectiveSprint ? 1.45 : 1.0);
      if (this.swimStrokeTimer >= 0.95) {
        this.swimStrokeTimer = 0;
        if (this.audio?.playSwimStroke) this.audio.playSwimStroke();
        else this.audio?.playWaterSplash?.(0.45);
      }
    }

    // =========================================================================
    // 3. DIRECT CAMERA EYE HEIGHT, HEAD-BOB & LANDING SPRING (ZERO DOUBLE-FILTER LAG)
    // =========================================================================
    const targetEye = this.isCrouched
      ? PLAYER_CONFIG.crouchEyeHeight
      : PLAYER_CONFIG.standEyeHeight;
    this.eyeOffset += (targetEye - this.eyeOffset) * dampFactor(12.5, dt);
    // Critically damped knee compression peaks 75 ms after contact, then settles.
    if (this.landingPeak > 0) {
      const t = this.landingTime / .075;
      this.landingDip = this.landingPeak * t * Math.exp(1 - t);
      if (t > 10) this.landingPeak = this.landingDip = 0;
    }

    const activelySprinting = Boolean(
      effectiveSprint && !this.isCrouched && hasMoveInput && moveZ > 0.25 && horizSpeed > 3.6
    );
    let bobOffset = 0;
    if (this.locomotionMode === 'swim') {
      this.headBobPhase += dt * (horizSpeed > 0.4 ? 4.2 : 1.8);
      bobOffset = Math.sin(this.headBobPhase) * 0.045;
      const targetSwimSurf = latestWaterY ?? this.footY + 1.22;
      this._swimSurfaceY += (targetSwimSurf - this._swimSurfaceY) * dampFactor(14.0, dt);
    } else if (this.onGround && horizSpeed > 0.35) {
      this.headBobPhase += dt * (activelySprinting ? 11.5 : 7.8);
      bobOffset = Math.sin(this.headBobPhase) * (activelySprinting ? 0.042 : 0.024);
    }

    camera.position.x = this.x;
    camera.position.z = this.z;
    camera.position.y =
      this.locomotionMode === 'swim'
        ? this._swimSurfaceY + 0.48 + bobOffset
        : this.footY + this.eyeOffset + bobOffset - this.landingDip;

    out.speed = horizSpeed;
    out.mode = this.locomotionMode;
    out.waterDepth = this.waterDepth;
    out.standingBoat = this.standingBoat;
    out.onHardSurface = false;
    out.stamina = this.stamina;
    out.isExhausted = this.isExhausted;
    out.isSprinting = activelySprinting;
    out.enteredDeepSwim = Boolean(this.locomotionMode === 'swim' && !wasInDeepSwim);
    out.softBumpOwnerId = frameSoftBumpId;
    return out;
  }
}
