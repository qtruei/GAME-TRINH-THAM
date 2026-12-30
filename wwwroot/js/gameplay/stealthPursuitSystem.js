import * as THREE from 'three';
import { getTerrainElevation } from '../config/villageConfig.js';
import { getWaterSurfaceAt } from './hybridPhysics.js';
import { fogUniforms } from '../world/shaders/volumetricFogShader.js';

const SHARD_COOLDOWN_DURATION = 4.5;
const SHARD_GRAVITY = -18.5;
const DOOR_BASH_DURATION = 2.8;
const CAPTURE_HOLD_REQUIRED = 0.22;
const GRACE_IMMUNITY_DURATION = 4.0;
const VIEW_CONE_COS = Math.cos((115.0 * 0.5 * Math.PI) / 180.0); // 115° total cone => 57.5° half-angle

// 4 expansive village-wide patrol circuits (68m–88m span each) on 100% dry verified VILLAGE_ROADS centerlines
const WATCHMAN_PATROL_ROUTES = [
  // Watchman #0 (~87.7m span): Cổng Làng – Bến Sông – Xóm Nghèo – Lối Mòn Lò Gạch Cũ
  [
    [-12.86, 9.78],
    [-21.0, 18.4],
    [-30.2, 26.2],
    [-21.0, 18.4],
    [-12.86, 9.78],
    [-14.81, 1.81],
    [-24.5, 4.4],
    [-35.5, 4.2],
    [-45.5, 1.2],
    [-47.5, 0.6],
    [-45.5, 1.2],
    [-35.5, 4.2],
    [-24.5, 4.4],
    [-14.81, 1.81],
    [-12.86, 9.78],
    [-9.83, 17.59],
    [-5.62, 25.19],
    [-0.83, 32.64],
    [-3.2, 42.5],
    [-0.83, 32.64],
    [4.0, 40.0],
    [8.47, 47.4],
    [12.98, 54.74],
    [15.7, 61.4],
    [12.98, 54.74],
    [8.47, 47.4],
    [4.0, 40.0],
    [-0.83, 32.64],
    [-5.62, 25.19],
    [-9.83, 17.59],
  ],
  // Watchman #1 (~76.3m span): Cổng Tam Quan Dinh Cơ Bá Kiến – Giếng Làng – Trục Bắc Đình – Miếu Thổ Thần
  [
    [-21.2, -14.8],
    [-18.0, -12.0],
    [-16.4, -5.8],
    [-13.53, -9.51],
    [-7.1, -5.93],
    [-13.53, -9.51],
    [-16.4, -5.8],
    [-14.81, 1.81],
    [-12.86, 9.78],
    [-9.83, 17.59],
    [-12.86, 9.78],
    [-14.81, 1.81],
    [-16.4, -5.8],
    [-18.0, -12.0],
    [-13.2, -16.8],
    [-8.2, -22.5],
    [-6.2, -31.8],
    [4.2, -35.8],
    [16.5, -44.2],
    [18.8, -46.2],
    [25.2, -50.2],
    [18.8, -46.2],
    [16.5, -44.2],
    [4.2, -35.8],
    [-6.2, -31.8],
    [-8.2, -22.5],
    [-13.2, -16.8],
    [-18.0, -12.0],
  ],
  // Watchman #2 (~68.7m span): Toàn Trục Phố Chợ – Nghi Môn Sân Đình – Ngõ Ông Giáo
  [
    [12.75, 4.5],
    [18.0, 1.2],
    [19.44, 7.8],
    [26.31, 11.26],
    [33.36, 16.13],
    [40.59, 20.35],
    [48.0, 21.0],
    [40.59, 20.35],
    [33.36, 16.13],
    [26.31, 11.26],
    [24.0, 10.0],
    [21.41, 14.22],
    [17.7, 20.22],
    [14.0, 26.0],
    [17.7, 20.22],
    [21.41, 14.22],
    [24.0, 10.0],
    [19.44, 7.8],
    [12.75, 4.5],
    [6.24, 1.2],
    [-0.17, -2.15],
    [-7.1, -5.93],
    [-13.53, -9.51],
    [-7.1, -5.93],
    [-0.17, -2.15],
    [6.24, 1.2],
  ],
  // Watchman #3 (~87.1m span): Vòng Đông Ao Đình – Xóm Đông Lão Hạc – Liên Thôn Nam
  [
    [40.59, 20.35],
    [48.0, 21.0],
    [55.09, 16.74],
    [63.0, 9.8],
    [70.66, -0.57],
    [73.2, -13.5],
    [70.66, -0.57],
    [63.0, 9.8],
    [55.09, 16.74],
    [48.0, 21.0],
    [43.7, 27.07],
    [37.63, 35.7],
    [32.0, 44.0],
    [27.26, 51.63],
    [22.4, 57.2],
    [27.26, 51.63],
    [32.0, 44.0],
    [37.63, 35.7],
    [43.7, 27.07],
    [48.0, 21.0],
    [40.59, 20.35],
    [33.36, 16.13],
  ],
];

function measurePatrolRouteMetrics(route) {
  let maxSpan = 0;
  let circuitLen = 0;
  if (!Array.isArray(route) || route.length < 2) {
    return { spanMeters: 0, circuitMeters: 0 };
  }
  for (let i = 0; i < route.length; i++) {
    const a = route[i];
    const b = route[(i + 1) % route.length];
    circuitLen += Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (let j = i + 1; j < route.length; j++) {
      const d = Math.hypot(route[j][0] - a[0], route[j][1] - a[1]);
      if (d > maxSpan) maxSpan = d;
    }
  }
  return { spanMeters: maxSpan, circuitMeters: circuitLen };
}

// Verified dry hiding shelters for "Lẩn trốn tỉnh lại tại chỗ nấp (Giữ manh mối)"
export const BANANA_SHELTER = Object.freeze({ label: 'Vườn Chuối Sau Lều Cũ Thị Nở', x: -34.8, z: 33.2, yaw: 0.72, pitch: -0.06, crouch: true });
const SAFE_RESPAWN_SHELTERS = [
  { label: 'Nơi Ẩn Náu Lò Gạch Cũ Ven Sông', x: -62.05, z: -7.55, yaw: 0.52, pitch: -0.04, crouch: false },
  BANANA_SHELTER,
  { label: 'Bến Đá Lớn Ven Sông Châu Giang', x: -20.8, z: 47.2, yaw: 2.35, pitch: -0.05, crouch: false },
  { label: 'Bậc Đá Sau Miếu Thổ Thần Cổ', x: 24.6, z: -51.2, yaw: 0.15, pitch: -0.05, crouch: false },
  { label: 'Chân Cầu Gỗ Lò Gạch Đồng Lúa', x: 73.2, z: -26.4, yaw: -1.52, pitch: -0.05, crouch: false },
];

const DAI_DINH_DRUM_POS = { x: 26.5, z: -18.8 };

function wrapAngleDiff(target, current) {
  let d = target - current;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/**
 * Physics-Driven 4-Watchman (`Tuần Đinh`) Stealth Pursuit, Ballistic Ceramic Shard Distraction,
 * Closed-Door Bashing, Deep-Water & Low-Arch Pursuit Boundaries, and 10/10 `Trống Cái Đại Đình` Victory Finale.
 */
export function createStealthPursuitSystem({
  scene,
  camera,
  registry,
  npcSystem,
  audio,
  atmosphere,
  getLanternOn,
  getLanternMode,
  setLanternOn: _setLanternOn,
  onStateChange,
  onCaptured,
  onVictoryReady,
  onVictoryTriggered,
} = {}) {
  const resolveNpc = () => (typeof npcSystem === 'function' ? npcSystem() : npcSystem);
  const _camForward = new THREE.Vector3();
  const _capsuleOpts = { ignoreOwnerId: null, skipSoftActors: true };

  // =========================================================================
  // 1. BALLISTIC CERAMIC POTSHERD MESH & IMPACT RING (`throwDistractionShard`)
  // =========================================================================
  const shardGroup = new THREE.Group();
  shardGroup.name = 'Stealth_Ballistic_Shard_FX';
  if (scene) scene.add(shardGroup);

  const shardMat = new THREE.MeshStandardMaterial({
    color: 0xc25432,
    emissive: 0x3b1307,
    roughness: 0.62,
    metalness: 0.05,
  });
  const shardGeo = new THREE.BoxGeometry(0.12, 0.028, 0.095);
  const shardMesh = new THREE.Mesh(shardGeo, shardMat);
  shardMesh.visible = false;
  shardGroup.add(shardMesh);

  const ringGeo = new THREE.RingGeometry(0.14, 0.24, 20);
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xf4c46b,
    transparent: true,
    opacity: 0.0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const impactRing = new THREE.Mesh(ringGeo, ringMat);
  impactRing.rotation.x = -Math.PI * 0.5;
  impactRing.visible = false;
  shardGroup.add(impactRing);

  const activeShard = {
    flying: false,
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    age: 0,
  };
  let impactRingAge = -1;
  let shardCooldownRem = 0;

  // =========================================================================
  // 2. 10/10 CLUES VICTORY COMMUNAL DRUM (`Trống Cái Đại Đình Vũ Đại`)
  // =========================================================================
  const drumBaseTerrY = getTerrainElevation(DAI_DINH_DRUM_POS.x, DAI_DINH_DRUM_POS.z);
  const drumFloorY = registry
    ? registry.getSurfaceElevation(DAI_DINH_DRUM_POS.x, DAI_DINH_DRUM_POS.z, drumBaseTerrY)
    : drumBaseTerrY + 1.54;

  const victoryDrumGroup = new THREE.Group();
  victoryDrumGroup.name = 'Trong_Cai_Dai_Dinh_Victory_Beacon';
  victoryDrumGroup.position.set(DAI_DINH_DRUM_POS.x, drumFloorY, DAI_DINH_DRUM_POS.z);
  victoryDrumGroup.visible = false;

  const drumWoodMat = new THREE.MeshStandardMaterial({
    color: 0x8f1812,
    emissive: 0x2c0704,
    roughness: 0.42,
    metalness: 0.14,
  });
  const drumSkinMat = new THREE.MeshStandardMaterial({
    color: 0xefe0be,
    emissive: 0x3b2c12,
    roughness: 0.68,
  });
  const drumGoldMat = new THREE.MeshBasicMaterial({
    color: 0xffcf68,
    transparent: true,
    opacity: 0.78,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const standLegA = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.92, 0.86), drumWoodMat);
  standLegA.position.set(-0.46, 0.46, 0);
  victoryDrumGroup.add(standLegA);
  const standLegB = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.92, 0.86), drumWoodMat);
  standLegB.position.set(0.46, 0.46, 0);
  victoryDrumGroup.add(standLegB);

  const drumBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.38, 0.78, 18), drumWoodMat);
  drumBarrel.rotation.x = Math.PI * 0.5;
  drumBarrel.position.set(0, 0.78, 0);
  victoryDrumGroup.add(drumBarrel);

  const drumHeads = new THREE.Mesh(new THREE.CylinderGeometry(0.385, 0.385, 0.80, 18), drumSkinMat);
  drumHeads.rotation.x = Math.PI * 0.5;
  drumHeads.position.set(0, 0.78, 0);
  victoryDrumGroup.add(drumHeads);

  const drumAuraRing = new THREE.Mesh(new THREE.RingGeometry(0.72, 0.94, 28), drumGoldMat);
  drumAuraRing.rotation.x = -Math.PI * 0.5;
  drumAuraRing.position.y = 0.03;
  victoryDrumGroup.add(drumAuraRing);

  const drumBeaconBeam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.52, 6.2, 16, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xffcc5c,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  drumBeaconBeam.position.y = 3.1;
  victoryDrumGroup.add(drumBeaconBeam);
  if (scene) scene.add(victoryDrumGroup);

  let drumNpcEntry = null;
  let lastVictoryDrumFireMs = -5000;

  function triggerVictoryDrum() {
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (nowMs - lastVictoryDrumFireMs < 1200) return;
    lastVictoryDrumFireMs = nowMs;
    audio?.playVictoryCommunalDrum?.({
      x: DAI_DINH_DRUM_POS.x,
      y: drumFloorY + 0.9,
      z: DAI_DINH_DRUM_POS.z,
    });
    // Calm all watchmen once the communal drum echoes across the village
    for (let i = 0; i < watchmenStates.length; i++) {
      watchmenStates[i].alert = 'calm';
      watchmenStates[i].suspicion = 0;
      watchmenStates[i].captureHold = 0;
    }
    syncUiSummary(true);
    onVictoryTriggered?.();
  }

  if (registry && typeof registry.addNpc === 'function') {
    drumNpcEntry = registry.addNpc({
      id: 'victory-drum-dai-dinh',
      localOnly: true,
      pos: new THREE.Vector3(DAI_DINH_DRUM_POS.x, drumFloorY + 0.95, DAI_DINH_DRUM_POS.z),
      radius: 3.9,
      prompt: 'Gióng ba hồi Trống Cái Đại Đình mở Phiên Tòa Đêm vạch mặt hung thủ!',
      speaker: 'Trống Cái Đại Đình Vũ Đại',
      role: 'Pháp Trường Đêm Sương — Triệu Tập Hương Chức & Vạch Trần Hung Thủ',
      lines: [
        'TÙNG! TÙNG! TÙNG! Ba hồi trống đại đình vang rền khắp Làng Vũ Đại, phơi bày bộ khế ước máu và kẻ chủ mưu cắt cổ Lý Cường!',
      ],
      onTalk: () => {
        triggerVictoryDrum();
      },
    });
    drumNpcEntry.disabled = true;
    drumNpcEntry.isVictoryDrum = true;
  }

  // =========================================================================
  // 3. 4-WATCHMAN (`TUẦN ĐINH`) PHYSICS & AI STATE MACHINES
  // =========================================================================
  const watchmenStates = [];
  let watchmenBound = false;
  let graceTimer = GRACE_IMMUNITY_DURATION;
  let thunderMaskTimer = 0;
  let chaseHeartbeatTimer = 0;
  let exhaustBreathTimer = 0;
  let isCaptured = false;
  let allCluesFound = false;
  let drumUnlockedByDeduction = false;
  let solvedDeductionGates = 0;
  let lastFoundCluesCount = 0;
  let lastTotalCluesCount = 15;
  let victoryReadyNotified = false;
  let elapsedClock = 0;
  let lastNotifiedAlert = 'calm';
  let lastNotifiedCapture = false;

  const uiState = {
    alertLevel: 'calm',
    maxSuspicion: 0,
    nearestWatchmanDist: 999,
    nearestWatchmanPos: { x: 0, y: 1.5, z: 0 },
    hasNearestWatchman: false,
    shardCooldown: 0,
    stamina: 1.0,
    isCaptured: false,
    allCluesFound: false,
    drumUnlocked: false,
    isHiddenInBanana: false,
    lanternMode: 1,
  };

  function ensureWatchmenBound() {
    if (watchmenBound) return true;
    const npc = resolveNpc();
    const agents = npc?.getWatchmenAgents?.();
    if (!Array.isArray(agents) || agents.length === 0) return false;

    watchmenStates.length = 0;
    for (let i = 0; i < agents.length; i++) {
      const ag = agents[i];
      const route = WATCHMAN_PATROL_ROUTES[i % WATCHMAN_PATROL_ROUTES.length];
      const startPt = route[0];
      const baseY = getTerrainElevation(startPt[0], startPt[1]);
      const surfY = registry
        ? registry.getSurfaceElevation(startPt[0], startPt[1], baseY)
        : baseY;
      const nextPt = route[1 % route.length];
      const initYaw = Math.atan2(nextPt[0] - startPt[0], nextPt[1] - startPt[1]);
      const metrics = measurePatrolRouteMetrics(route);

      watchmenStates.push({
        agent: ag,
        stepResult: { moved: false, arrived: false, blockedByWaterOrArch: false, bashingDoor: false },
        route,
        routeSpanMeters: metrics.spanMeters,
        routeCircuitMeters: metrics.circuitMeters,
        wpIdx: 1 % route.length,
        calmWpVisited: 0,
        junctionPauseTimer: 0,
        x: startPt[0],
        y: surfY,
        z: startPt[1],
        yaw: initYaw,
        curSpeed: 0,
        speed: 0,
        alert: 'calm', // 'calm' | 'suspicious' | 'chase'
        suspicion: 0,
        investigateX: startPt[0],
        investigateZ: startPt[1],
        investigateTimer: 0,
        investigatePriority: 0,
        lostSightTimer: 0,
        captureHold: 0,
        doorBashTarget: null,
        doorBashTimer: 0,
        doorBashNextHitAt: 0,
        moCallCooldown: 0,
        stuckTimer: 0,
      });
      ag.setWorldPose(startPt[0], surfY, startPt[1], initYaw, 0, 'calm');
    }
    watchmenBound = true;
    return true;
  }

  function syncUiSummary(forceCallback = false) {
    let highest = 'calm';
    let maxSusp = 0;
    for (let i = 0; i < watchmenStates.length; i++) {
      const w = watchmenStates[i];
      if (w.suspicion > maxSusp) maxSusp = w.suspicion;
      if (w.alert === 'chase') {
        highest = 'chase';
      } else if (w.alert === 'suspicious' && highest === 'calm') {
        highest = 'suspicious';
      }
    }
    uiState.alertLevel = highest;
    uiState.maxSuspicion = Math.max(0, Math.min(1, maxSusp));
    uiState.shardCooldown =
      shardCooldownRem > 0 ? Math.min(1, shardCooldownRem / SHARD_COOLDOWN_DURATION) : 0;
    uiState.isCaptured = isCaptured;
    uiState.allCluesFound = allCluesFound;
    uiState.drumUnlocked = Boolean(drumUnlockedByDeduction || allCluesFound);

    if (forceCallback || highest !== lastNotifiedAlert || isCaptured !== lastNotifiedCapture) {
      lastNotifiedAlert = highest;
      lastNotifiedCapture = isCaptured;
      onStateChange?.({ ...uiState });
    }
  }

  function stepWatchmanPhysics(w, targetX, targetZ, desiredSpeed, dt, shouldBrakeOnArrival = false) {
    // Consumed synchronously by update(). Reset even when this step returns early.
    const result = w.stepResult;
    result.moved = result.arrived = result.blockedByWaterOrArch = result.bashingDoor = false;
    const dx = targetX - w.x;
    const dz = targetZ - w.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.05 || desiredSpeed <= 0.01) {
      w.curSpeed = Math.max(0, (w.curSpeed || 0) - 4.2 * dt);
      w.speed = 0;
      result.arrived = dist < 0.65;
      return result;
    }

    const dirX = dx / dist;
    const dirZ = dz / dist;
    const desiredYaw = Math.atan2(dirX, dirZ);
    const turnRate = w.alert === 'chase' ? 10.0 : w.alert === 'suspicious' ? 6.2 : 4.2;
    w.yaw += wrapAngleDiff(desiredYaw, w.yaw) * (1.0 - Math.exp(-turnRate * dt));

    const yawErr = wrapAngleDiff(desiredYaw, w.yaw);
    const cosErr = Math.cos(yawErr);
    const turnAlign =
      w.alert === 'chase'
        ? Math.max(0.08, cosErr)
        : Math.pow(Math.max(0.05, cosErr), 1.5);

    let arrivalScale = 1.0;
    if (shouldBrakeOnArrival && dist < 1.25) {
      const u = Math.max(0, Math.min(1, dist / 1.25));
      arrivalScale = 0.22 + 0.78 * (u * u * (3.0 - 2.0 * u));
    }

    const targetSpeed = desiredSpeed * turnAlign * arrivalScale;
    const prevCur = w.curSpeed || 0;
    const accel = w.alert === 'chase' ? 6.4 : targetSpeed < prevCur ? 3.8 : 2.5;
    w.curSpeed =
      prevCur < targetSpeed
        ? Math.min(targetSpeed, prevCur + accel * dt)
        : Math.max(targetSpeed, prevCur - accel * dt);

    // Step along blended body-forward direction in all states (calm, suspicious, chase) so watchmen
    // curve around bends and pivot in place on 180° dodges without ever sliding backwards!
    const bodyFwdX = Math.sin(w.yaw);
    const bodyFwdZ = Math.cos(w.yaw);
    let stepDirX = dirX;
    let stepDirZ = dirZ;
    let stepLen = Math.min(dist, w.curSpeed * dt);
    const pivotMinCos = w.alert === 'chase' ? 0.08 : 0.12;
    if (cosErr < pivotMinCos) {
      stepLen = 0;
    } else {
      const maxBodyBlend = w.alert === 'chase' ? 0.78 : 0.82;
      const bodyBlend =
        dist > 0.78 ? maxBodyBlend : Math.max(0.28, (dist / 0.78) * maxBodyBlend);
      const bx = bodyFwdX * bodyBlend + dirX * (1.0 - bodyBlend);
      const bz = bodyFwdZ * bodyBlend + dirZ * (1.0 - bodyBlend);
      const bLen = Math.hypot(bx, bz);
      if (bLen > 1e-4) {
        stepDirX = bx / bLen;
        stepDirZ = bz / bLen;
      }
      if (stepDirX * bodyFwdX + stepDirZ * bodyFwdZ < 0.02) {
        stepLen = 0;
      }
    }

    const candX = w.x + stepDirX * stepLen;
    const candZ = w.z + stepDirZ * stepLen;

    // 1. Check closed hinged doors when suspicious or chasing (`2.8s` ironwood door bash!)
    if ((w.alert === 'suspicious' || w.alert === 'chase') && registry?.findBlockingClosedDoor) {
      const closedDoor = registry.findBlockingClosedDoor(candX, candZ, 0.74);
      if (closedDoor && !closedDoor.isOpen) {
        if (w.doorBashTarget !== closedDoor) {
          w.doorBashTarget = closedDoor;
          w.doorBashTimer = 0;
          w.doorBashNextHitAt = 0;
        }
        w.doorBashTimer += dt;
        w.curSpeed = 0;
        w.speed = 0;
        if (w.doorBashTimer >= w.doorBashNextHitAt) {
          w.doorBashNextHitAt = w.doorBashTimer + 0.72;
          audio?.playDoorBash?.(closedDoor.pos);
        }
        if (closedDoor.pivot) {
          const shake = Math.sin(w.doorBashTimer * 36.0) * 0.045;
          closedDoor.pivot.rotation.y = closedDoor.closedRotY + shake;
          if (closedDoor.pivot.matrixAutoUpdate === false) {
            closedDoor.pivot.updateMatrix();
          }
        }
        if (w.doorBashTimer >= DOOR_BASH_DURATION) {
          closedDoor.isOpen = true;
          audio?.playDoorBash?.(closedDoor.pos);
          audio?.playDoorCreak?.(closedDoor.pos, true);
          w.doorBashTarget = null;
          w.doorBashTimer = 0;
        }
        result.bashingDoor = true;
        return result;
      }
    }
    w.doorBashTarget = null;
    w.doorBashTimer = 0;

    // 2. Resolve horizontal capsule against walls, fences, trees & closed doors (never self-colliding!)
    _capsuleOpts.ignoreOwnerId = w.agent.id;
    const resolved = registry
      ? registry.resolveCapsuleHorizontal(candX, candZ, w.y, 1.72, 0.36, _capsuleOpts)
      : { x: candX, z: candZ, hit: false };

    const rx = resolved.x;
    const rz = resolved.z;
    const terrY = getTerrainElevation(rx, rz);
    const surfY = registry ? registry.getSurfaceElevation(rx, rz, terrY, w.y + 0.56) : terrY;

    // 3. Enforce Deep-Water (`>0.45m`) & Low Crawl-Arch (`<1.60m`, e.g. 1.38m Lò Gạch Cũ) boundaries!
    const waterY = getWaterSurfaceAt(rx, rz, terrY);
    const waterDepth = waterY !== null ? Math.max(0, waterY - surfY) : 0;
    if (waterDepth > 0.45) {
      w.curSpeed = 0;
      w.speed = 0;
      result.blockedByWaterOrArch = true;
      return result;
    }

    if (registry?.getCeilingElevation) {
      const ceilY = registry.getCeilingElevation(rx, rz, surfY + 0.35, 0.34);
      if (ceilY - surfY < 1.60) {
        w.curSpeed = 0;
        w.speed = 0;
        result.blockedByWaterOrArch = true;
        return result;
      }
    }

    let finalX = rx;
    let finalZ = rz;
    if ((finalX - w.x) * bodyFwdX + (finalZ - w.z) * bodyFwdZ < -0.0005) {
      finalX = w.x;
      finalZ = w.z;
    }
    const actualMoved = Math.hypot(finalX - w.x, finalZ - w.z);
    w.x = finalX;
    w.z = finalZ;
    w.y += (surfY - w.y) * Math.min(1.0, dt * 16.0);
    w.speed = actualMoved / Math.max(0.001, dt);

    result.moved = actualMoved > 0.0005;
    result.arrived = Math.hypot(targetX - w.x, targetZ - w.z) < 0.72;
    return result;
  }

  function notifySoundEvent(sx, sz, baseRadius = 12.0, priority = 1, applyThunderMask = false) {
    if (!ensureWatchmenBound() || isCaptured) return;
    let effRadius = baseRadius;
    if (applyThunderMask && thunderMaskTimer > 0) {
      effRadius *= 0.25;
    }
    if (effRadius < 0.8) return;

    const sy = getTerrainElevation(sx, sz) + 1.0;
    for (let i = 0; i < watchmenStates.length; i++) {
      const w = watchmenStates[i];
      if (w.agent.isPinned()) continue;
      const dx = sx - w.x;
      const dz = sz - w.z;
      const dist = Math.hypot(dx, dz);
      if (dist > effRadius * 1.15) continue;

      const hasLos = registry
        ? registry.hasLineOfSight(w.x, w.y + 1.52, w.z, sx, sy, sz)
        : true;
      const wallFactor = hasLos ? 1.0 : 0.45;
      // High-priority ceramic shard crash (priority >= 3) carries crisply over walls at 0.78x!
      const finalRadius = effRadius * (priority >= 3 ? Math.max(0.78, wallFactor) : wallFactor);
      if (dist > finalRadius) continue;

      const canOverrideChase = priority >= 3 && w.lostSightTimer > 0.45;
      if (w.alert === 'chase' && !canOverrideChase) continue;

      if (priority >= w.investigatePriority || w.investigateTimer <= 0.5) {
        w.investigateX = sx;
        w.investigateZ = sz;
        w.investigateTimer = priority >= 3 ? 6.8 : 5.2;
        w.investigatePriority = priority;
        const boost = priority >= 3 ? 0.55 : 0.34 * (1.0 - dist / Math.max(1.0, finalRadius));
        w.suspicion = Math.min(0.92, Math.max(w.suspicion + boost, 0.44));
        if (w.alert === 'calm') {
          w.alert = 'suspicious';
          if (w.moCallCooldown <= 0) {
            w.moCallCooldown = 3.2;
            audio?.playWatchmanAlertMo?.({ x: w.x, y: w.y + 1.5, z: w.z }, false);
          }
        } else if (canOverrideChase) {
          w.alert = 'suspicious';
          w.suspicion = 0.72;
        }
      }
    }
  }

  function throwDistractionShard() {
    if (!camera || isCaptured || shardCooldownRem > 0.01) return false;
    shardCooldownRem = SHARD_COOLDOWN_DURATION;

    camera.getWorldDirection(_camForward);
    if (_camForward.lengthSq() < 1e-5) _camForward.set(0, 0, -1);
    _camForward.normalize();

    activeShard.flying = true;
    activeShard.age = 0;
    activeShard.x = camera.position.x + _camForward.x * 0.48;
    activeShard.y = camera.position.y - 0.12 + _camForward.y * 0.48;
    activeShard.z = camera.position.z + _camForward.z * 0.48;
    activeShard.vx = _camForward.x * 12.8;
    activeShard.vy = _camForward.y * 11.2 + 3.6;
    activeShard.vz = _camForward.z * 12.8;

    shardMesh.position.set(activeShard.x, activeShard.y, activeShard.z);
    shardMesh.visible = true;
    syncUiSummary(true);
    return true;
  }

  function throwDogBait(baitX, baitZ, durationSec = 24.0) {
    if (isCaptured) return false;
    let bx = baitX;
    let bz = baitZ;
    if (!Number.isFinite(bx) || !Number.isFinite(bz)) {
      if (!camera) return false;
      camera.getWorldDirection(_camForward);
      if (_camForward.lengthSq() < 1e-5) _camForward.set(0, 0, -1);
      _camForward.normalize();
      bx = camera.position.x + _camForward.x * 3.6;
      bz = camera.position.z + _camForward.z * 3.6;
    }
    const res = registry?.throwDogBait?.(bx, bz, durationSec) || { ok: true, luredDogs: 0 };
    audio?.playCeramicShardThrowImpact?.({
      x: bx,
      y: camera ? camera.position.y - 0.5 : 0.4,
      z: bz,
    });
    return Boolean(res?.ok ?? true);
  }

  function isInsideBaKienCompound(px, pz) {
    if (!Number.isFinite(px) || !Number.isFinite(pz)) return false;
    const dx = px - -36.5;
    const dz = pz - -22.5;
    const c = Math.cos(-65.0 * (Math.PI / 180));
    const s = Math.sin(-65.0 * (Math.PI / 180));
    const lx = dx * c - dz * s;
    const lz = dx * s + dz * c;
    return Math.abs(lx) <= 16.2 && Math.abs(lz) <= 15.2;
  }

  function feignDrunk({ suspicionPercent = 0, px, pz } = {}) {
    const curX = Number.isFinite(px) ? px : camera ? camera.position.x : 0;
    const curZ = Number.isFinite(pz) ? pz : camera ? camera.position.z : 0;
    const insideCompound = isInsideBaKienCompound(curX, curZ);
    if (insideCompound) {
      return {
        ok: false,
        insideCompound: true,
        reason: 'Trong khuôn viên tường gạch Dinh Bá Kiến không thể giả say đánh lừa tuần đinh!',
      };
    }
    if (Number(suspicionPercent) >= 60) {
      return {
        ok: false,
        insideCompound: false,
        reason: 'Độ Nghi Ngờ đã vượt 60% — tuần đinh không còn tin trò giả say lè nhè nữa!',
      };
    }
    let calmedCount = 0;
    for (let i = 0; i < watchmenStates.length; i++) {
      const w = watchmenStates[i];
      const d = Math.hypot(w.x - curX, w.z - curZ);
      if (w.alert === 'suspicious' || (w.alert === 'chase' && d > 3.8)) {
        w.alert = 'calm';
        w.suspicion = 0;
        w.investigateTimer = 0;
        w.investigatePriority = 0;
        calmedCount++;
      }
    }
    graceTimer = Math.max(graceTimer, 4.5);
    syncUiSummary(true);
    return { ok: true, calmedCount };
  }

  function performFeignDrunk(insideCompound = false) {
    if (insideCompound) return { ok: false, insideCompound: true };
    return feignDrunk({ suspicionPercent: 0 });
  }

  function calmNearbyWatchmenByFeignDrunk(px, pz) {
    return feignDrunk({ suspicionPercent: 0, px, pz });
  }

  function respawnAtKilnSafeHouse() {
    ensureWatchmenBound();
    resetAll(false);
    const sh = SAFE_RESPAWN_SHELTERS[0];
    const baseY = getTerrainElevation(sh.x, sh.z);
    const floorY = registry ? registry.getSurfaceElevation(sh.x, sh.z, baseY) : baseY;
    const pose = {
      label: sh.label,
      x: sh.x,
      y: floorY,
      z: sh.z,
      yaw: sh.yaw,
      pitch: sh.pitch,
      crouch: false,
    };
    if (camera) {
      camera.position.set(pose.x, pose.y + 1.66, pose.z);
      camera.rotation.order = 'YXZ';
      camera.rotation.set(pose.pitch, pose.yaw, 0);
    }
    graceTimer = GRACE_IMMUNITY_DURATION;
    isCaptured = false;
    syncUiSummary(true);
    return pose;
  }

  function updateBallisticShard(dt) {
    if (shardCooldownRem > 0) {
      shardCooldownRem = Math.max(0, shardCooldownRem - dt);
    }
    if (impactRingAge >= 0) {
      impactRingAge += dt;
      if (impactRingAge >= 0.85) {
        impactRingAge = -1;
        impactRing.visible = false;
      } else {
        const u = impactRingAge / 0.85;
        const sc = 1.0 + u * 6.5;
        impactRing.scale.set(sc, sc, 1.0);
        ringMat.opacity = (1.0 - u) * 0.72;
      }
    }

    if (!activeShard.flying) return;

    activeShard.age += dt;
    const prevX = activeShard.x;
    const prevY = activeShard.y;
    const prevZ = activeShard.z;

    activeShard.vy += SHARD_GRAVITY * dt;
    const nextX = prevX + activeShard.vx * dt;
    const nextY = prevY + activeShard.vy * dt;
    const nextZ = prevZ + activeShard.vz * dt;

    let hit = false;
    let hitX = nextX;
    let hitY = nextY;
    let hitZ = nextZ;

    if (registry && !registry.hasLineOfSight(prevX, prevY, prevZ, nextX, nextY, nextZ)) {
      hit = true;
      hitX = prevX;
      hitY = prevY;
      hitZ = prevZ;
    } else {
      const terrY = getTerrainElevation(nextX, nextZ);
      const surfY = registry ? registry.getSurfaceElevation(nextX, nextZ, terrY) : terrY;
      const waterY = getWaterSurfaceAt(nextX, nextZ, terrY);
      const floorY = waterY !== null && waterY > surfY ? waterY : surfY;
      if (nextY <= floorY + 0.04 || activeShard.age > 3.5) {
        hit = true;
        hitX = nextX;
        hitY = floorY + 0.04;
        hitZ = nextZ;
      }
    }

    if (hit) {
      activeShard.flying = false;
      shardMesh.visible = false;
      impactRing.position.set(hitX, hitY + 0.02, hitZ);
      impactRing.scale.set(1, 1, 1);
      ringMat.opacity = 0.75;
      impactRing.visible = true;
      impactRingAge = 0;

      audio?.playCeramicShardThrowImpact?.({ x: hitX, y: hitY, z: hitZ });
      notifySoundEvent(hitX, hitZ, 19.5, 3, false);
    } else {
      activeShard.x = nextX;
      activeShard.y = nextY;
      activeShard.z = nextZ;
      shardMesh.position.set(nextX, nextY, nextZ);
      shardMesh.rotation.x += dt * 16.0;
      shardMesh.rotation.y += dt * 11.5;
    }
  }

  function resetAll(toKilnStart = false) {
    ensureWatchmenBound();
    isCaptured = false;
    graceTimer = GRACE_IMMUNITY_DURATION;
    shardCooldownRem = 0;
    activeShard.flying = false;
    shardMesh.visible = false;
    impactRing.visible = false;
    impactRingAge = -1;

    for (let i = 0; i < watchmenStates.length; i++) {
      const w = watchmenStates[i];
      const startPt = w.route[0];
      const baseY = getTerrainElevation(startPt[0], startPt[1]);
      const surfY = registry
        ? registry.getSurfaceElevation(startPt[0], startPt[1], baseY)
        : baseY;
      const nextPt = w.route[1 % w.route.length];
      w.wpIdx = 1 % w.route.length;
      w.calmWpVisited = 0;
      w.junctionPauseTimer = 0;
      w.x = startPt[0];
      w.y = surfY;
      w.z = startPt[1];
      w.yaw = Math.atan2(nextPt[0] - startPt[0], nextPt[1] - startPt[1]);
      w.curSpeed = 0;
      w.speed = 0;
      w.alert = 'calm';
      w.suspicion = 0;
      w.investigateTimer = 0;
      w.investigatePriority = 0;
      w.lostSightTimer = 0;
      w.captureHold = 0;
      w.doorBashTarget = null;
      w.doorBashTimer = 0;
      w.stuckTimer = 0;
      w.agent.setWorldPose(w.x, w.y, w.z, w.yaw, 0, 'calm');
    }

    let targetPose = null;
    if (toKilnStart) {
      const npc = resolveNpc();
      const wake = npc?.getPrologueSceneData?.()?.kilnWakePose;
      const ky = getTerrainElevation(-63.54, -7.32) + 0.02;
      targetPose = wake
        ? { ...wake }
        : { x: -63.54, y: ky, z: -7.32, yaw: -1.836, pitch: -0.28, crouch: true };
      if (camera) {
        camera.position.set(targetPose.x, targetPose.y + 1.02, targetPose.z);
        camera.rotation.order = 'YXZ';
        camera.rotation.set(targetPose.pitch ?? -0.28, targetPose.yaw ?? -1.836, 0);
      }
    }

    syncUiSummary(true);
    return targetPose;
  }

  function respawnAtSafeShelter() {
    ensureWatchmenBound();
    const px = camera ? camera.position.x : -63.54;
    const pz = camera ? camera.position.z : -7.32;

    // Reset all 4 watchmen to calm patrol loops first so none camp the shelter
    resetAll(false);

    // Choose the safe shelter that is clear (>= 24m) of all 4 watchmen and closest to where player was exploring
    let bestShelter = SAFE_RESPAWN_SHELTERS[0];
    let bestScore = -Infinity;
    for (let s = 0; s < SAFE_RESPAWN_SHELTERS.length; s++) {
      const sh = SAFE_RESPAWN_SHELTERS[s];
      let minWatchDist = Infinity;
      for (let i = 0; i < watchmenStates.length; i++) {
        const w = watchmenStates[i];
        const d = Math.hypot(sh.x - w.x, sh.z - w.z);
        if (d < minWatchDist) minWatchDist = d;
      }
      const distFromDeath = Math.hypot(sh.x - px, sh.z - pz);
      const safetyBonus = Math.min(42.0, minWatchDist) * 2.2;
      const score = safetyBonus - distFromDeath * 0.35;
      if (minWatchDist >= 22.0 && score > bestScore) {
        bestScore = score;
        bestShelter = sh;
      }
    }

    const baseY = getTerrainElevation(bestShelter.x, bestShelter.z);
    const floorY = registry
      ? registry.getSurfaceElevation(bestShelter.x, bestShelter.z, baseY)
      : baseY;
    const eyeH = bestShelter.crouch ? 1.02 : 1.66;
    const pose = {
      label: bestShelter.label,
      x: bestShelter.x,
      y: floorY,
      z: bestShelter.z,
      yaw: bestShelter.yaw,
      pitch: bestShelter.pitch,
      crouch: bestShelter.crouch,
    };

    if (camera) {
      camera.position.set(pose.x, pose.y + eyeH, pose.z);
      camera.rotation.order = 'YXZ';
      camera.rotation.set(pose.pitch, pose.yaw, 0);
    }

    graceTimer = GRACE_IMMUNITY_DURATION;
    isCaptured = false;
    syncUiSummary(true);
    return pose;
  }

  function syncVictoryDrumVisibility() {
    const nowUnlocked = Boolean(
      drumUnlockedByDeduction || lastFoundCluesCount >= lastTotalCluesCount
    );
    allCluesFound = nowUnlocked;
    victoryDrumGroup.visible = nowUnlocked;
    if (drumNpcEntry) {
      drumNpcEntry.disabled = !nowUnlocked;
      if (drumUnlockedByDeduction && solvedDeductionGates > 0 && solvedDeductionGates < 4) {
        drumNpcEntry.prompt = `Mở Phiên Đối Chất Sân Bá Kiến (Cảnh báo: Mới giải ${solvedDeductionGates}/4 Cổng Suy Luận — dễ sập bẫy phản cung!)`;
      } else {
        drumNpcEntry.prompt = 'Gióng ba hồi Trống Cái mở Phiên Đối Chất 4 Hiệp vạch mặt hung thủ!';
      }
    }
    if (nowUnlocked && !victoryReadyNotified) {
      victoryReadyNotified = true;
      onVictoryReady?.({
        x: DAI_DINH_DRUM_POS.x,
        y: drumFloorY,
        z: DAI_DINH_DRUM_POS.z,
      });
    } else if (!nowUnlocked) {
      victoryReadyNotified = false;
    }
    syncUiSummary(true);
  }

  function setClueProgress(foundCount = 0, totalCount = 15) {
    lastFoundCluesCount = Number(foundCount) || 0;
    lastTotalCluesCount = Math.max(1, Number(totalCount) || 15);
    syncVictoryDrumVisibility();
  }

  function setDrumUnlockedByDeduction(unlocked = false, solvedGatesCount = 0) {
    drumUnlockedByDeduction = Boolean(unlocked);
    if (Number.isFinite(Number(solvedGatesCount))) {
      solvedDeductionGates = Math.max(0, Number(solvedGatesCount) || 0);
    }
    syncVictoryDrumVisibility();
  }

  function update(dt, playerState = null) {
    const safeDt = Math.min(0.1, Math.max(0.0, Number(dt) || 0.016));
    elapsedClock += safeDt;

    // Pulse golden victory drum beacon whenever 10/10 clues are unlocked
    if (victoryDrumGroup.visible) {
      const pulse = 0.85 + Math.sin(elapsedClock * 3.4) * 0.15;
      drumAuraRing.scale.setScalar(pulse);
      drumGoldMat.opacity = 0.55 + Math.sin(elapsedClock * 3.4) * 0.25;
      drumBeaconBeam.rotation.y = elapsedClock * 0.6;
    }

    updateBallisticShard(safeDt);

    if (!playerState) return uiState;
    uiState.stamina = Number.isFinite(playerState.stamina) ? playerState.stamina : 1.0;

    if (playerState.isPaused || isCaptured) {
      syncUiSummary(false);
      return uiState;
    }

    if (!ensureWatchmenBound()) {
      return uiState;
    }

    // Consume prologue Mõ Tre murder alert -> send Watchman #0 toward outer Vườn Chuối / Lò Gạch trail so Chí Phèo slips through banana bushes!
    const npc = resolveNpc();
    if (npc?.consumeKilnAlertRequested?.() && watchmenStates[0]) {
      const w0 = watchmenStates[0];
      const ax = -38.5;
      const az = -3.8;
      const ay = registry
        ? registry.getSurfaceElevation(ax, az, getTerrainElevation(ax, az))
        : getTerrainElevation(ax, az);
      w0.x = ax;
      w0.y = ay;
      w0.z = az;
      w0.alert = 'suspicious';
      w0.junctionPauseTimer = 0;
      w0.curSpeed = 2.35;
      w0.speed = 2.35;
      w0.suspicion = 0.66;
      w0.investigateX = -48.5;
      w0.investigateZ = -9.5;
      w0.investigateTimer = 14.0;
      w0.investigatePriority = 2;
      w0.yaw = Math.atan2(-48.5 - ax, -9.5 - az);
      w0.agent.setWorldPose(w0.x, w0.y, w0.z, w0.yaw, 2.35, 'suspicious');
    }

    if (graceTimer > 0) {
      graceTimer = Math.max(0, graceTimer - safeDt);
    }

    // Track live sky lightning & 3.5s rolling-thunder acoustic masking window (`0.25x` footstep noise!)
    const lightningVal =
      atmosphere?.getLightningIntensity?.() ?? fogUniforms?.uFogLightning?.value ?? 0;
    if (lightningVal > 0.45) {
      thunderMaskTimer = 3.5;
    } else if (thunderMaskTimer > 0) {
      thunderMaskTimer = Math.max(0, thunderMaskTimer - safeDt);
    }

    const px = playerState.x;
    const py = playerState.y ?? (playerState.footY ?? 1.0) + (playerState.isCrouched ? 1.02 : 1.66);
    const pFootY = playerState.footY ?? py - (playerState.isCrouched ? 1.02 : 1.66);
    const pz = playerState.z;
    const pSpeed = playerState.speed || 0;
    const pMode = playerState.mode || 'dry';
    const isCrouched = Boolean(playerState.isCrouched);
    const isSprinting = Boolean(playerState.isSprinting);
    const isExhausted = Boolean(playerState.isExhausted);
    const surfaceType = playerState.surfaceType || 'dirt';
    const lanternOn = Boolean(getLanternOn ? getLanternOn() : true);
    let lanternMode = lanternOn ? 2 : 0;
    if (Number.isFinite(playerState.lanternMode)) {
      lanternMode = Math.max(0, Math.min(2, Math.round(playerState.lanternMode)));
    } else if (typeof getLanternMode === 'function') {
      const m = Number(getLanternMode());
      if (Number.isFinite(m)) lanternMode = Math.max(0, Math.min(2, Math.round(m)));
    }
    uiState.lanternMode = lanternMode;

    const rawInBanana =
      playerState.isHiddenInBanana !== undefined
        ? Boolean(playerState.isHiddenInBanana)
        : Boolean(registry?.isPointInBananaBush?.(px, pz));
    const concealedInBanana = Boolean(isCrouched && rawInBanana && lanternMode <= 1);
    uiState.isHiddenInBanana = concealedInBanana;

    const isSheltered =
      playerState.isIndoorSheltered !== undefined
        ? Boolean(playerState.isIndoorSheltered)
        : Boolean(registry?.isPointIndoorSheltered?.(px, pz));

    // Low-Stamina (< 20%) / Exhausted heavy wheezing SFX + 7.2m acoustic signature!
    const lowStaminaWheeze = isExhausted || uiState.stamina < 0.2;
    if (lowStaminaWheeze) {
      exhaustBreathTimer -= safeDt;
      if (exhaustBreathTimer <= 0) {
        exhaustBreathTimer = 1.05;
        audio?.playHeavyBreathing?.(isExhausted ? 0.88 : 0.68);
      }
    } else {
      exhaustBreathTimer = 0;
    }

    // Compute continuous player locomotion acoustic radius (before thunder & wall attenuation)
    let playerNoiseRadius = 0;
    if (pMode === 'swim' && pSpeed > 0.45) {
      playerNoiseRadius = 15.5;
    } else if (pMode === 'wade' && pSpeed > 0.5) {
      playerNoiseRadius = isSprinting ? 13.5 : 7.5;
    } else if (isSprinting && pSpeed > 3.2) {
      playerNoiseRadius = surfaceType === 'brick' || surfaceType === 'wood' ? 14.5 : 10.5;
    } else if (pSpeed > 1.15 && !isCrouched) {
      playerNoiseRadius = surfaceType === 'brick' || surfaceType === 'wood' ? 5.2 : 4.6;
    } else if (pSpeed > 0.35 && isCrouched) {
      playerNoiseRadius = concealedInBanana ? 0.95 : 1.6;
    }
    if (lowStaminaWheeze && playerNoiseRadius < 7.2) {
      playerNoiseRadius = 7.2;
    }
    if (thunderMaskTimer > 0) {
      playerNoiseRadius *= 0.25;
    }

    // 3-Tier Oil Lamp Sight Range + Banana-Bush Stealth (-80% watchman sight when crouched in banana bush with shrouded/off lamp!)
    let baseSightRange;
    if (lanternMode === 2) {
      baseSightRange = isCrouched ? 13.5 : 17.5;
      if (rawInBanana && isCrouched) baseSightRange *= 0.72;
    } else if (lanternMode === 1) {
      baseSightRange = isCrouched ? 5.6 : 8.8;
    } else {
      baseSightRange = isCrouched ? 3.4 : 6.5;
    }
    if (concealedInBanana) {
      baseSightRange *= 0.2; // -80% watchman sight range inside banana bushes!
    }
    if (lightningVal > 0.35 && !isSheltered && !concealedInBanana) {
      baseSightRange = Math.max(baseSightRange, 15.5);
    }

    let nearestDist = 999;
    let nearestWatchman = null;
    let nearestSuspiciousDist = 999;
    let nearestSuspiciousWatchman = null;
    let nearestChaseDist = 999;
    let nearestChaseWatchman = null;
    let anyChasing = false;

    for (let i = 0; i < watchmenStates.length; i++) {
      const w = watchmenStates[i];
      if (w.moCallCooldown > 0) w.moCallCooldown = Math.max(0, w.moCallCooldown - safeDt);
      if (w.agent.isPinned()) continue;

      const toPX = px - w.x;
      const toPZ = pz - w.z;
      const horizDist = Math.hypot(toPX, toPZ);
      if (horizDist < nearestDist) {
        nearestDist = horizDist;
        nearestWatchman = w;
      }

      // 1. Sensory Evaluation: 3D Line-of-Sight + 115° Forward Cone + Acoustic Hearing
      let seesPlayer = false;
      let hasDirectLos = false;

      if (horizDist <= Math.max(baseSightRange, playerNoiseRadius, 3.0) + 0.5) {
        hasDirectLos = registry
          ? registry.hasLineOfSight(w.x, w.y + 1.56, w.z, px, py, pz)
          : true;
      }

      if (hasDirectLos && horizDist <= baseSightRange && graceTimer <= 0) {
        const fwdX = Math.sin(w.yaw);
        const fwdZ = Math.cos(w.yaw);
        const align = horizDist > 1e-4 ? (toPX * fwdX + toPZ * fwdZ) / horizDist : 1.0;
        const closeSense = horizDist < (lanternOn ? 2.6 : 1.45) && !isCrouched;
        if (align >= VIEW_CONE_COS || closeSense || (w.alert === 'chase' && align >= -0.15)) {
          seesPlayer = true;
        }
      }

      const effHearingRange = playerNoiseRadius * (hasDirectLos ? 1.0 : 0.45);
      const hearsPlayer =
        graceTimer <= 0 && effHearingRange > 0.8 && horizDist <= effHearingRange;

      if (seesPlayer) {
        w.lostSightTimer = 0;
        w.investigateX = px;
        w.investigateZ = pz;
        w.investigateTimer = 6.5;
        w.investigatePriority = 2;

        const proxFactor = Math.max(0.28, 1.38 - horizDist / Math.max(1.0, baseSightRange));
        const lampBoost = lanternMode === 2 ? 1.42 : lanternMode === 1 ? 0.96 : 0.78;
        w.suspicion = Math.min(1.0, w.suspicion + safeDt * proxFactor * lampBoost * 1.1);

        if (w.alert === 'calm' && w.suspicion >= 0.36) {
          w.alert = 'suspicious';
          if (w.moCallCooldown <= 0) {
            w.moCallCooldown = 2.8;
            audio?.playWatchmanAlertMo?.({ x: w.x, y: w.y + 1.5, z: w.z }, false);
          }
        }
        if (w.alert !== 'chase' && w.suspicion >= 0.98) {
          w.alert = 'chase';
          w.suspicion = 1.0;
          if (w.moCallCooldown <= 0) {
            w.moCallCooldown = 2.4;
            audio?.playWatchmanAlertMo?.({ x: w.x, y: w.y + 1.5, z: w.z }, true);
          }
        }
      } else {
        w.lostSightTimer += safeDt;
        if (hearsPlayer) {
          w.investigateX = px;
          w.investigateZ = pz;
          w.investigateTimer = Math.max(w.investigateTimer, 4.8);
          w.investigatePriority = Math.max(w.investigatePriority, 1);
          w.suspicion = Math.min(0.88, w.suspicion + safeDt * 0.48);
          if (w.alert === 'calm' && w.suspicion >= 0.36) {
            w.alert = 'suspicious';
            if (w.moCallCooldown <= 0) {
              w.moCallCooldown = 3.0;
              audio?.playWatchmanAlertMo?.({ x: w.x, y: w.y + 1.5, z: w.z }, false);
            }
          }
        } else {
          // Cool down when player hides in darkness, crawls into Lò Gạch Cũ, or swims across Sông Châu Giang!
          const waterEscapeDecay = pMode === 'swim' || pMode === 'boat' ? 0.28 : 0.14;
          if (w.alert === 'chase') {
            if (w.lostSightTimer > 5.5 || ((pMode === 'swim' || pMode === 'boat') && w.lostSightTimer > 2.6)) {
              w.alert = 'suspicious';
              w.suspicion = 0.68;
              w.investigateTimer = 4.5;
            }
          } else if (w.alert === 'suspicious') {
            w.investigateTimer = Math.max(0, w.investigateTimer - safeDt);
            if (w.investigateTimer <= 0) {
              w.suspicion = Math.max(0, w.suspicion - safeDt * (0.22 + waterEscapeDecay));
              if (w.suspicion <= 0.12) {
                w.alert = 'calm';
                w.suspicion = 0;
                w.investigatePriority = 0;
              }
            }
          } else {
            w.suspicion = Math.max(0, w.suspicion - safeDt * 0.25);
          }
        }
      }

      // 2. Locomotion Target, Periodic 1.6s Junction Lantern-Scan Pause & Humanized Physics Step
      if (w.alert !== 'calm' && w.junctionPauseTimer > 0) {
        w.junctionPauseTimer = 0;
      }

      if (w.alert === 'calm' && w.junctionPauseTimer > 0) {
        w.junctionPauseTimer = Math.max(0, w.junctionPauseTimer - safeDt);
        w.curSpeed = 0;
        w.speed = 0;
        w.stuckTimer = 0;
      } else {
        let goalX;
        let goalZ;
        let moveSpeed;
        let shouldBrakeOnArrival = false;
        if (w.alert === 'chase') {
          anyChasing = true;
          goalX = seesPlayer ? px : w.investigateX;
          goalZ = seesPlayer ? pz : w.investigateZ;
          moveSpeed = 5.35;
        } else if (w.alert === 'suspicious') {
          goalX = w.investigateX;
          goalZ = w.investigateZ;
          moveSpeed = 2.85;
          shouldBrakeOnArrival = true;
        } else {
          const wp = w.route[w.wpIdx];
          goalX = wp[0];
          goalZ = wp[1];
          moveSpeed = 1.48;
          const willPauseHere = ((w.calmWpVisited || 0) + 1) % 4 === 0;
          const afterWp = w.route[(w.wpIdx + 1) % w.route.length];
          const inDx = goalX - w.x;
          const inDz = goalZ - w.z;
          const outDx = afterWp[0] - goalX;
          const outDz = afterWp[1] - goalZ;
          const inLen = Math.hypot(inDx, inDz);
          const outLen = Math.hypot(outDx, outDz);
          const cornerCos =
            inLen > 0.1 && outLen > 0.1 ? (inDx * outDx + inDz * outDz) / (inLen * outLen) : 1.0;
          shouldBrakeOnArrival = willPauseHere || cornerCos < 0.52;
        }

        const stepRes = stepWatchmanPhysics(w, goalX, goalZ, moveSpeed, safeDt, shouldBrakeOnArrival);

        if (w.alert === 'calm') {
          if (stepRes.arrived || stepRes.blockedByWaterOrArch) {
            w.calmWpVisited = (w.calmWpVisited || 0) + 1;
            w.wpIdx = (w.wpIdx + 1) % w.route.length;
            w.stuckTimer = 0;
            if (!stepRes.blockedByWaterOrArch && w.calmWpVisited % 4 === 0) {
              w.junctionPauseTimer = 1.6;
              w.curSpeed = 0;
              w.speed = 0;
            }
          } else {
            const turningInPlace =
              Math.abs(wrapAngleDiff(Math.atan2(goalX - w.x, goalZ - w.z), w.yaw)) > 1.15;
            if (!stepRes.moved && !turningInPlace) {
              w.stuckTimer += safeDt;
              if (w.stuckTimer > 1.8) {
                w.stuckTimer = 0;
                w.wpIdx = (w.wpIdx + 1) % w.route.length;
              }
            } else {
              w.stuckTimer = 0;
            }
          }
        } else if (stepRes.blockedByWaterOrArch) {
          // Watchman halts at river/pond edge or outside 1.38m Lò Gạch Cũ crawl arch, glaring into the mist!
          const faceYaw = Math.atan2(toPX, toPZ);
          w.yaw += wrapAngleDiff(faceYaw, w.yaw) * Math.min(1.0, safeDt * 7.0);
          if (!seesPlayer) {
            w.investigateTimer = Math.min(w.investigateTimer, 2.2);
          }
        } else if (w.alert === 'suspicious' && stepRes.arrived) {
          // Look around suspiciously while searching last-known spot
          w.yaw += Math.sin(elapsedClock * 2.1 + i) * safeDt * 1.35;
        }
      }

      w.agent.setWorldPose(w.x, w.y, w.z, w.yaw, w.speed, w.alert);

      if (w.alert === 'chase' && horizDist < nearestChaseDist) {
        nearestChaseDist = horizDist;
        nearestChaseWatchman = w;
      } else if (w.alert === 'suspicious' && horizDist < nearestSuspiciousDist) {
        nearestSuspiciousDist = horizDist;
        nearestSuspiciousWatchman = w;
      }

      // 3D HRTF + Wall-Occluded Watchman Footsteps (zero extra raycasts: reuses `hasDirectLos`)
      if (w.speed > 0.38 && horizDist < 28.0) {
        w.footstepAccum = (w.footstepAccum || 0) + safeDt * w.speed;
        const watchStride = w.alert === 'chase' ? 1.85 : 1.35;
        if (w.footstepAccum >= watchStride) {
          w.footstepAccum %= watchStride;
          audio?.playWatchmanFootstep?.({ x: w.x, y: w.y, z: w.z }, w.alert === 'chase', !hasDirectLos);
        }
      } else if (w.footstepAccum) {
        w.footstepAccum = 0.4;
      }

      // 3. Physical Line-of-Sight Capture Check (`<= 1.42m`, `|dy| < 1.35m`, `mode !== 'swim'`, `hasLineOfSight === true` for `0.22s`)
      const canPhysicallyCapture =
        graceTimer <= 0 &&
        w.alert === 'chase' &&
        pMode !== 'swim' &&
        pMode !== 'boat' &&
        horizDist <= 1.42 &&
        Math.abs(pFootY - w.y) < 1.35 &&
        hasDirectLos;

      if (canPhysicallyCapture) {
        w.captureHold += safeDt;
        if (w.captureHold >= CAPTURE_HOLD_REQUIRED) {
          isCaptured = true;
          w.captureHold = 0;
          audio?.playCaptureClubThud?.();
          syncUiSummary(true);
          onCaptured?.({
            watchmanId: w.agent.id,
            watchmanLabel: w.agent.label,
            watchmanIndex: w.agent.index ?? i,
            x: px,
            y: py,
            footY: pFootY,
            z: pz,
            watchmanX: w.x,
            watchmanY: w.y,
            watchmanZ: w.z,
          });
          return uiState;
        }
      } else {
        w.captureHold = Math.max(0, w.captureHold - safeDt * 2.5);
      }
    }

    if (anyChasing) {
      chaseHeartbeatTimer -= safeDt;
      if (chaseHeartbeatTimer <= 0) {
        chaseHeartbeatTimer = nearestDist < 7.0 ? 0.68 : 0.95;
        audio?.playHeartbeat?.(nearestDist < 7.0 ? 0.95 : 0.72);
      }
    } else {
      chaseHeartbeatTimer = 0;
    }

    const voiceWatchman = nearestChaseWatchman || nearestSuspiciousWatchman || nearestWatchman;
    if (nearestWatchman) {
      audio?.setWatchmanPos?.(nearestWatchman.x, nearestWatchman.y + 1.5, nearestWatchman.z);
    }
    if (voiceWatchman) {
      uiState.nearestWatchmanPos.x = voiceWatchman.x;
      uiState.nearestWatchmanPos.y = voiceWatchman.y + 1.55;
      uiState.nearestWatchmanPos.z = voiceWatchman.z;
      uiState.hasNearestWatchman = true;
    } else {
      uiState.hasNearestWatchman = false;
    }

    uiState.nearestWatchmanDist = nearestDist;
    syncUiSummary(false);
    return uiState;
  }

  function forceTriggerCaptureNearPlayer(px, footY, pz, fwdX = 0, fwdZ = -1) {
    ensureWatchmenBound();
    const baseY = Number.isFinite(footY)
      ? footY
      : registry
        ? registry.getSurfaceElevation(px, pz, getTerrainElevation(px, pz))
        : getTerrainElevation(px, pz);
    const fLen = Math.hypot(fwdX, fwdZ);
    const dirX = fLen > 1e-4 ? fwdX / fLen : 0;
    const dirZ = fLen > 1e-4 ? fwdZ / fLen : -1;

    // Pick nearest active watchman and place him 1.22m ahead of (px, pz) in chase mode
    let bestIdx = 0;
    let bestD = Infinity;
    for (let i = 0; i < watchmenStates.length; i++) {
      const w = watchmenStates[i];
      const d = Math.hypot(w.x - px, w.z - pz);
      if (d < bestD) {
        bestD = d;
        bestIdx = i;
      }
    }

    let wx = px + dirX * 1.22;
    let wz = pz + dirZ * 1.22;
    if (registry?.resolveCapsuleHorizontal) {
      _capsuleOpts.ignoreOwnerId = watchmenStates[bestIdx]?.agent?.id || null;
      const res = registry.resolveCapsuleHorizontal(wx, wz, baseY, 1.72, 0.36, _capsuleOpts);
      wx = res.x;
      wz = res.z;
    }
    const wy = registry
      ? registry.getSurfaceElevation(wx, wz, getTerrainElevation(wx, wz), baseY + 0.65)
      : getTerrainElevation(wx, wz);

    const w = watchmenStates[bestIdx];
    if (w) {
      w.x = wx;
      w.y = wy;
      w.z = wz;
      w.yaw = Math.atan2(px - wx, pz - wz);
      w.junctionPauseTimer = 0;
      w.curSpeed = 0;
      w.speed = 0;
      w.alert = 'chase';
      w.suspicion = 1.0;
      w.captureHold = 0;
      w.agent.setWorldPose(wx, wy, wz, w.yaw, 0, 'chase');
    }

    isCaptured = true;
    graceTimer = 0;
    syncUiSummary(true);
    const payload = {
      watchmanId: w?.agent?.id || 'eco:npc-truong-tuan',
      watchmanLabel: w?.agent?.label || 'Tuần Đinh Làng Vũ Đại',
      watchmanIndex: w?.agent?.index ?? bestIdx,
      x: px,
      y: baseY + 1.62,
      footY: baseY,
      z: pz,
      watchmanX: wx,
      watchmanY: wy,
      watchmanZ: wz,
    };
    onCaptured?.(payload);
    return payload;
  }

  function dispose() {
    shardGroup.removeFromParent();
    victoryDrumGroup.removeFromParent();
    shardGeo.dispose();
    shardMat.dispose();
    ringGeo.dispose();
    ringMat.dispose();
    drumWoodMat.dispose();
    drumSkinMat.dispose();
    drumGoldMat.dispose();
    if (drumNpcEntry) {
      drumNpcEntry.disabled = true;
    }
  }

  function getWatchmenPatrolDiagnostics() {
    ensureWatchmenBound();
    return watchmenStates.map((w, idx) => ({
      id: w.agent?.id || `watchman-${idx}`,
      index: idx,
      alert: w.alert,
      x: +w.x.toFixed(2),
      y: +w.y.toFixed(2),
      z: +w.z.toFixed(2),
      yaw: +w.yaw.toFixed(3),
      curSpeed: +(w.curSpeed || 0).toFixed(3),
      speed: +w.speed.toFixed(3),
      junctionPauseTimer: +(w.junctionPauseTimer || 0).toFixed(2),
      wpIdx: w.wpIdx,
      wpCount: w.route.length,
      calmWpVisited: w.calmWpVisited || 0,
      routeSpanMeters: +(w.routeSpanMeters || 0).toFixed(2),
      routeCircuitMeters: +(w.routeCircuitMeters || 0).toFixed(1),
    }));
  }

  return {
    update,
    throwDistractionShard,
    throwDogBait,
    feignDrunk,
    performFeignDrunk,
    calmNearbyWatchmenByFeignDrunk,
    isInsideBaKienCompound,
    notifySoundEvent,
    respawnAtSafeShelter,
    respawnAtKilnSafeHouse,
    resetAll,
    forceTriggerCaptureNearPlayer,
    getUiState: () => ({ ...uiState }),
    getAlertLevel: () => uiState.alertLevel,
    getWatchmenPatrolDiagnostics,
    setClueProgress,
    setDrumUnlockedByDeduction,
    triggerVictoryDrum,
    dispose,
  };
}
