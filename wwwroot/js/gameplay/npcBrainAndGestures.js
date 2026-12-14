import * as THREE from 'three';
import { getTerrainElevation } from '../config/villageConfig.js';
import { getWaterSurfaceAt } from './hybridPhysics.js';

/**
 * Real-Time 1941 Faction AI Brains, 20-Joint Biomechanical Human Gait, Turn-Before-Stride Multi-Point
 * Living Loops (`8.5m–24m`), Procedural Upper-Body Gestures & Clue-Memory Dialogue
 * ("Hướng B — Sinh tồn Khắc nghiệt / Hardcore 1941")
 *
 * CRITICAL INVARIANTS:
 * 1. Zero per-frame heap allocations (`0` GC churn, 25m skeletal evaluation gate).
 * 2. Zero quaternion accumulation across all 17 procedural joints (`GESTURE_BONE_KEYS`):
 *    - `restoreNpcGestureBaseQuats(rn)` restores pure animated `baseQuat` (+ `baseWrapperY`) BEFORE `mixer.update(dt)`.
 *    - `snapshotNpcGestureBaseQuats(rn)` captures pure animated `baseQuat` (+ `baseWrapperY`) AFTER `mixer.update(dt)`.
 *    - Every joint applies strictly via `bone.quaternion.copy(baseQuat).multiply(offsetQuat)` (`0.000°/s` drift).
 * 3. Distance-locked biomechanical gait (`stridePhase += (movedMeters / strideLen) * Math.PI`) with
 *    `Hips`-space shortest-arc `aimLegInHipsSpace`, backward-only knee flexion, ankle heel-to-toe roll,
 *    pelvic sway, double-frequency CoM dip, counter-rotating chest, and turn-aligned forward stride (`0%` foot-sliding!).
 */

export const GESTURE_BONE_KEYS = Object.freeze([
  'hips',
  'spine',
  'chest',
  'neck',
  'head',
  'upperArmL',
  'foreArmL',
  'handL',
  'upperArmR',
  'foreArmR',
  'handR',
  'thighL',
  'shinL',
  'footL',
  'thighR',
  'shinR',
  'footR',
]);

// Reusable module-level scratch math primitives (0 per-frame allocations)
const _limbAxisY = new THREE.Vector3(0, 1, 0);
const _curDir = new THREE.Vector3();
const _targetDir = new THREE.Vector3();
const _qIdentity = new THREE.Quaternion();
const _qParentInChest = new THREE.Quaternion();
const _qBoneInChest = new THREE.Quaternion();
const _qSwingChest = new THREE.Quaternion();
const _qBlendChest = new THREE.Quaternion();
const _qNewInChest = new THREE.Quaternion();
const _qNewLocal = new THREE.Quaternion();
const _qOffset = new THREE.Quaternion();
const _qUpperOutChest = new THREE.Quaternion();
const _qForeOutChest = new THREE.Quaternion();
const _qHandBaseChest = new THREE.Quaternion();
const _qHandTargetChest = new THREE.Quaternion();
const _qThighOutHips = new THREE.Quaternion();
const _qShinOutHips = new THREE.Quaternion();
const _scratchEuler = new THREE.Euler(0, 0, 0, 'YXZ');
const _scratchQuat = new THREE.Quaternion();
const _audioPos = new THREE.Vector3();
const _stepResult = { movedMeters: 0, blocked: false };

const _dialogueCycleMap = new Map();

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function smooth01(t) {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
}

function wrapAnglePi(a) {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}

function dampAngle(cur, target, rate, dt) {
  const diff = wrapAnglePi(target - cur);
  return wrapAnglePi(cur + diff * (1.0 - Math.exp(-rate * dt)));
}

/**
 * Verified 100% dry, wall-clear multi-waypoint living circuits (`8.5m–23.8m` span)
 * Each waypoint: `[x, z, dwellSec, dwellGesture]`
 */
const AUTHORED_NPC_LIVING_LOOPS = {
  // 10 Story Witnesses
  'eco:npc-ba-kien': {
    cruiseSpeed: 0.94,
    walkGesture: 'CLASP_BACK',
    waypoints: [
      [-37.6, -23.9, 2.6, 'CLASP_BACK'],
      [-32.7, -25.4, 2.2, 'CLASP_BACK'],
      [-28.4, -19.1, 3.0, 'CLASP_BACK'],
      [-34.7, -16.4, 2.2, 'CLASP_BACK'],
    ],
  },
  'eco:npc-ba-ba': {
    cruiseSpeed: 0.90,
    walkGesture: 'SILK_FAN_COY',
    waypoints: [
      [-40.6, -25.8, 2.8, 'SILK_FAN_COY'],
      [-35.2, -28.8, 3.0, 'SILK_FAN_COY'],
      [-31.2, -27.4, 2.6, 'WEARY_HEART'],
      [-34.8, -23.4, 2.4, 'SILK_FAN_COY'],
    ],
  },
  'eco:npc-thi-no': {
    cruiseSpeed: 1.04,
    walkGesture: 'NONE',
    waypoints: [
      [-36.4, 30.8, 2.4, 'NONE'],
      [-32.2, 34.4, 3.0, 'WEARY_HEART'],
      [-27.6, 28.8, 2.2, 'NONE'],
      [-30.8, 24.8, 2.5, 'NONE'],
      [-35.4, 27.4, 2.0, 'NONE'],
    ],
  },
  'eco:npc-ong-giao': {
    cruiseSpeed: 0.90,
    walkGesture: 'SCHOLAR_THINK',
    waypoints: [
      [3.85, 20.55, 2.8, 'SCHOLAR_THINK'],
      [6.8, 16.9, 2.2, 'SCHOLAR_THINK'],
      [8.7, 18.3, 2.6, 'CLASP_BACK'],
      [5.4, 24.8, 2.4, 'SCHOLAR_THINK'],
      [0.8, 25.0, 2.6, 'SCHOLAR_THINK'],
    ],
  },
  'eco:npc-ba-hang-nuoc': {
    cruiseSpeed: 0.98,
    walkGesture: 'NONE',
    waypoints: [
      [14.5, 6.5, 2.4, 'NONE'],
      [8.2, 2.2, 2.2, 'NONE'],
      [12.75, 4.5, 1.8, 'NONE'],
      [19.4, 7.8, 2.2, 'NONE'],
      [25.2, 10.7, 2.8, 'NONE'],
      [19.4, 7.8, 1.8, 'NONE'],
    ],
  },
  'eco:npc-ong-tu-dinh': {
    cruiseSpeed: 0.86,
    walkGesture: 'CLASP_BACK',
    waypoints: [
      [18.5, -1.5, 2.8, 'PRAYER_CLASP'],
      [15.6, -5.8, 2.2, 'CLASP_BACK'],
      [19.2, -13.8, 3.2, 'PRAYER_CLASP'],
      [24.6, -11.4, 2.4, 'CLASP_BACK'],
      [22.2, -4.8, 2.0, 'CLASP_BACK'],
    ],
  },
  'eco:npc-lao-hac': {
    cruiseSpeed: 0.84,
    walkGesture: 'NONE',
    waypoints: [
      [46.8, 36.4, 2.4, 'WEARY_HEART'],
      [48.5, 32.5, 3.6, 'STOOP_PET'],
      [44.0, 29.6, 2.2, 'WEARY_HEART'],
      [38.8, 34.4, 2.6, 'CLASP_BACK'],
      [43.2, 37.6, 2.2, 'WEARY_HEART'],
    ],
  },
  'eco:npc-lao-lai-do': {
    cruiseSpeed: 0.96,
    walkGesture: 'NONE',
    waypoints: [
      [13.6, 62.8, 2.8, 'CLASP_BACK'],
      [15.7, 60.2, 2.0, 'NONE'],
      [14.8, 54.4, 2.4, 'CLASP_BACK'],
      [10.8, 52.2, 2.6, 'NONE'],
      [12.8, 58.2, 2.0, 'NONE'],
    ],
  },
  'eco:npc-thang-co': {
    cruiseSpeed: 1.18,
    walkGesture: 'FOLD_ARMS_SHIVER',
    waypoints: [
      [10.6, 51.2, 2.2, 'FOLD_ARMS_SHIVER'],
      [13.4, 55.2, 2.4, 'FOLD_ARMS_SHIVER'],
      [15.2, 49.6, 2.0, 'FOLD_ARMS_SHIVER'],
      [8.4, 45.6, 2.6, 'FOLD_ARMS_SHIVER'],
      [6.8, 49.2, 2.0, 'FOLD_ARMS_SHIVER'],
    ],
  },
  'eco:npc-ong-an-xin': {
    cruiseSpeed: 0.74,
    walkGesture: 'FOLD_ARMS_SHIVER',
    waypoints: [
      [4.2, -0.6, 3.0, 'FOLD_ARMS_SHIVER'],
      [0.2, -2.1, 2.6, 'FOLD_ARMS_SHIVER'],
      [6.2, 1.2, 2.4, 'FOLD_ARMS_SHIVER'],
      [8.8, 2.4, 2.8, 'FOLD_ARMS_SHIVER'],
      [5.6, -1.4, 2.2, 'FOLD_ARMS_SHIVER'],
    ],
  },
  'eco:npc-tu-lang': {
    cruiseSpeed: 0.82,
    walkGesture: 'CLASP_BACK',
    waypoints: [
      [23.2, -56.2, 2.8, 'PRAYER_CLASP'],
      [20.4, -52.8, 2.4, 'CLASP_BACK'],
      [26.8, -51.6, 2.6, 'PRAYER_CLASP'],
      [28.6, -55.4, 2.4, 'CLASP_BACK'],
    ],
  },
  'eco:npc-lang-ky': {
    cruiseSpeed: 0.88,
    walkGesture: 'SCHOLAR_THINK',
    waypoints: [
      [16.4, 10.6, 2.8, 'SCHOLAR_THINK'],
      [12.75, 4.5, 2.4, 'CLASP_BACK'],
      [19.4, 7.8, 2.4, 'SCHOLAR_THINK'],
      [24.2, 10.4, 2.6, 'CLASP_BACK'],
    ],
  },
  'eco:npc-doi-tao': {
    cruiseSpeed: 0.96,
    walkGesture: 'CLASP_BACK',
    waypoints: [
      [-7.2, -41.5, 2.6, 'CLASP_BACK'],
      [-11.2, -44.8, 2.4, 'CLASP_BACK'],
      [-3.6, -46.2, 2.8, 'CLASP_BACK'],
      [-1.8, -40.6, 2.4, 'CLASP_BACK'],
    ],
  },

  // 7 Ambient Villagers
  'eco:ky-muc-san-dinh': {
    cruiseSpeed: 0.92,
    walkGesture: 'CLASP_BACK',
    waypoints: [
      [16.8, -3.6, 2.4, 'CLASP_BACK'],
      [15.4, 1.6, 1.6, 'CLASP_BACK'],
      [12.75, 4.5, 2.0, 'CLASP_BACK'],
      [6.24, 1.2, 1.8, 'CLASP_BACK'],
      [-0.17, -2.15, 2.8, 'CLASP_BACK'],
      [6.24, 1.2, 1.6, 'CLASP_BACK'],
      [12.75, 4.5, 1.6, 'CLASP_BACK'],
      [15.4, 1.6, 1.6, 'CLASP_BACK'],
      [20.8, -7.8, 2.6, 'CLASP_BACK'],
    ],
  },
  'eco:dan-lang-gieng': {
    cruiseSpeed: 1.06,
    walkGesture: 'NONE',
    waypoints: [
      [1.4, -11.4, 2.6, 'NONE'],
      [-3.4, -7.8, 2.0, 'NONE'],
      [-7.1, -5.93, 2.4, 'NONE'],
      [-0.17, -2.15, 2.0, 'NONE'],
      [6.24, 1.2, 2.6, 'NONE'],
      [2.8, -6.2, 2.0, 'NONE'],
    ],
  },
  'eco:nong-dan-san-bac': {
    cruiseSpeed: 1.04,
    walkGesture: 'NONE',
    waypoints: [
      [-3.4, -43.4, 2.4, 'NONE'],
      [-11.4, -45.2, 2.6, 'CLASP_BACK'],
      [-9.8, -38.6, 2.0, 'NONE'],
      [-1.2, -37.8, 2.4, 'NONE'],
      [4.6, -42.2, 2.8, 'CLASP_BACK'],
      [-0.6, -47.2, 2.0, 'NONE'],
    ],
  },
  'eco:tre-con-xom-ngheo': {
    cruiseSpeed: 1.22,
    walkGesture: 'FOLD_ARMS_SHIVER',
    waypoints: [
      [-24.6, 22.4, 2.0, 'FOLD_ARMS_SHIVER'],
      [-21.0, 18.4, 1.8, 'FOLD_ARMS_SHIVER'],
      [-15.4, 12.6, 2.4, 'FOLD_ARMS_SHIVER'],
      [-21.0, 18.4, 1.8, 'FOLD_ARMS_SHIVER'],
      [-29.6, 25.8, 2.6, 'FOLD_ARMS_SHIVER'],
    ],
  },
  'eco:ba-hang-cho-1': {
    cruiseSpeed: 0.98,
    walkGesture: 'NONE',
    waypoints: [
      [9.6, 2.6, 2.4, 'NONE'],
      [3.2, -0.5, 2.4, 'NONE'],
      [9.6, 2.6, 1.8, 'NONE'],
      [16.4, 6.2, 2.6, 'NONE'],
    ],
  },
  'eco:ba-hang-cho-2': {
    cruiseSpeed: 0.96,
    walkGesture: 'NONE',
    waypoints: [
      [37.8, 14.2, 2.6, 'NONE'],
      [33.4, 16.1, 2.2, 'NONE'],
      [40.6, 20.3, 2.0, 'NONE'],
      [47.4, 21.0, 2.6, 'NONE'],
      [41.2, 17.4, 2.0, 'NONE'],
    ],
  },
  'eco:khach-cho-que': {
    cruiseSpeed: 0.95,
    walkGesture: 'NONE',
    waypoints: [
      [25.4, 10.6, 2.4, 'NONE'],
      [19.4, 7.8, 1.8, 'NONE'],
      [13.2, 4.8, 2.6, 'NONE'],
      [19.4, 7.8, 1.8, 'NONE'],
      [32.8, 15.8, 2.6, 'NONE'],
    ],
  },
};

function computeLoopSpanMeters(waypoints) {
  if (!Array.isArray(waypoints) || waypoints.length < 2) return 0;
  let maxSpan = 0;
  for (let i = 0; i < waypoints.length; i++) {
    for (let j = i + 1; j < waypoints.length; j++) {
      const d = Math.hypot(waypoints[j][0] - waypoints[i][0], waypoints[j][1] - waypoints[i][1]);
      if (d > maxSpan) maxSpan = d;
    }
  }
  return maxSpan;
}

function buildLocalDryFallbackLoop(hx, hz, hYaw, idleGesture = 'NONE') {
  const sinY = Math.sin(hYaw);
  const cosY = Math.cos(hYaw);
  const pts = [[hx, hz, 2.4, idleGesture]];
  const candidates = [
    [hx + sinY * 3.6, hz + cosY * 3.6],
    [hx - cosY * 2.6 + sinY * 1.4, hz + sinY * 2.6 + cosY * 1.4],
    [hx - sinY * 3.6, hz - cosY * 3.6],
  ];
  for (let i = 0; i < candidates.length; i++) {
    const cx = candidates[i][0];
    const cz = candidates[i][1];
    const ty = getTerrainElevation(cx, cz);
    const wy = getWaterSurfaceAt(cx, cz, ty);
    if (wy === null || wy - ty <= 0.04) {
      pts.push([cx, cz, 2.4, idleGesture]);
    }
  }
  if (pts.length < 2) {
    pts.push([hx + 1.8, hz + 1.8, 2.4, idleGesture]);
  }
  return pts;
}

export function classifyNpcArchetype(rn) {
  if (rn.isWatchman) return 'WATCHMAN_SCAN';
  const id = String(rn.entityId || rn.entry?.id || '');
  const prefab = String(rn.prefabType || rn.entry?.prefabType || '');

  if (id === 'eco:npc-ba-kien' || id === 'eco:npc-doi-tao' || prefab === 'ba-kien-rigged') {
    return 'HOSTILE_MASTER';
  }
  if (id === 'eco:npc-ba-ba' || prefab === 'ba-ba-rigged') {
    return 'SUSPECT_MISTRESS';
  }
  if (
    id === 'eco:npc-thi-no' ||
    id === 'eco:npc-ong-giao' ||
    id === 'eco:npc-lang-ky' ||
    id === 'eco:npc-lao-lai-do' ||
    prefab === 'thi-no-rigged' ||
    prefab === 'ong-giao-rigged'
  ) {
    return 'ALLY_SHELTER';
  }
  if (
    id === 'eco:npc-thang-co' ||
    id === 'eco:tre-con-xom-ngheo' ||
    id === 'eco:npc-ong-an-xin' ||
    prefab === 'tre-con-nam-rigged' ||
    prefab === 'ong-an-xin-rigged'
  ) {
    return 'RADAR_OUTCAST';
  }
  if (id === 'eco:npc-lao-hac' || prefab === 'lao-hac-rigged') {
    return 'GRIEVING_ELDER';
  }
  if (
    id === 'eco:npc-ong-tu-dinh' ||
    id === 'eco:npc-tu-lang' ||
    id === 'eco:ky-muc-san-dinh' ||
    prefab === 'ky-muc-khan-xep'
  ) {
    return 'TEMPLE_KEEPER';
  }
  if (prefab === 'tuan-dinh-cam-den') {
    return 'WATCHMAN_SCAN';
  }
  return 'TIMID_VILLAGER';
}

function resolveSpeakerShortName(rn) {
  const id = String(rn.entityId || rn.entry?.id || '');
  if (id === 'eco:npc-ba-kien') return 'Cụ Bá Kiến';
  if (id === 'eco:npc-ba-ba') return 'Bà Ba Bá Kiến';
  if (id === 'eco:npc-thi-no') return 'Thị Nở';
  if (id === 'eco:npc-ong-giao') return 'Ông Giáo';
  if (id === 'eco:npc-ba-hang-nuoc') return 'Bà Bán Rong';
  if (id === 'eco:npc-ong-tu-dinh') return 'Ông Từ Giữ Đình';
  if (id === 'eco:ky-muc-san-dinh') return 'Cụ Đồ Sân Đình';
  if (id === 'eco:npc-lao-hac') return 'Lão Hạc';
  if (id === 'eco:npc-lao-lai-do') return 'Lão Lái Đò';
  if (id === 'eco:npc-ong-an-xin') return 'Ông Hành Khất';
  if (id === 'eco:npc-thang-co') return 'Thằng Cò';
  if (id === 'eco:npc-tu-lang') return 'Thầy Cúng Tự Lãng';
  if (id === 'eco:npc-lang-ky') return 'Thầy Lang Ký';
  if (id === 'eco:npc-doi-tao') return 'Đội Tảo';
  if (id === 'eco:tre-con-xom-ngheo') return 'Đứa Trẻ Xóm Nghèo';
  if (id === 'eco:dan-lang-gieng') return 'Thôn Nữ Bến Giếng';
  if (id === 'eco:nong-dan-san-bac') return 'Nông Dân Xóm Bắc';
  if (id === 'eco:ba-hang-cho-1' || id === 'eco:ba-hang-cho-2') return 'Bà Hàng Phố Chợ';
  if (id === 'eco:khach-cho-que') return 'Bà Gánh Hàng Chợ';
  const rawLabel = String(rn.npcRef?.speaker || rn.entry?.label || 'Dân Làng').replace(
    /^Nhân Vật:\s*/i,
    ''
  );
  return rawLabel.split('(')[0].trim() || 'Dân Làng';
}

export function ensureNpcBrainAndGestureState(rn) {
  const wrapperChild =
    rn.holder?.userData?.rigBones
      ? rn.holder
      : rn.holder?.children?.find?.((c) => c?.userData?.rigBones) || rn.holder?.children?.[0] || null;
  const recoveredBones = wrapperChild?.userData?.rigBones || null;

  if (!rn.bones) {
    rn.bones = recoveredBones
      ? { ...recoveredBones }
      : {
          hips: null,
          spine: null,
          chest: null,
          neck: rn.neckBone || null,
          head: rn.headBone || null,
          shoulderL: null,
          upperArmL: null,
          foreArmL: null,
          handL: null,
          shoulderR: null,
          upperArmR: null,
          foreArmR: null,
          handR: rn.rightHandBone || null,
          thighL: null,
          shinL: null,
          footL: null,
          thighR: null,
          shinR: null,
          footR: null,
        };
  } else {
    if (recoveredBones) {
      for (let i = 0; i < GESTURE_BONE_KEYS.length; i++) {
        const k = GESTURE_BONE_KEYS[i];
        if (!rn.bones[k] && recoveredBones[k]) rn.bones[k] = recoveredBones[k];
      }
      if (!rn.bones.shoulderL && recoveredBones.shoulderL) {
        rn.bones.shoulderL = recoveredBones.shoulderL;
      }
      if (!rn.bones.shoulderR && recoveredBones.shoulderR) {
        rn.bones.shoulderR = recoveredBones.shoulderR;
      }
    }
    if (!rn.bones.neck && rn.neckBone) rn.bones.neck = rn.neckBone;
    if (!rn.bones.head && rn.headBone) rn.bones.head = rn.headBone;
    if (!rn.bones.handR && rn.rightHandBone) rn.bones.handR = rn.rightHandBone;
  }

  if (!rn.rigWrapper && wrapperChild && wrapperChild !== rn.holder) {
    rn.rigWrapper = wrapperChild;
  }

  if (!rn.gestureBaseQuats) {
    const qMap = {};
    for (let i = 0; i < GESTURE_BONE_KEYS.length; i++) {
      qMap[GESTURE_BONE_KEYS[i]] = new THREE.Quaternion();
    }
    rn.gestureBaseQuats = qMap;
    rn.hasGestureOffset = false;
    rn.gestureQuatsCaptured = false;
  }

  if (!rn.brain) {
    const id = String(rn.entityId || rn.entry?.id || '');
    const prefab = String(rn.prefabType || rn.entry?.prefabType || '');
    const archetype = classifyNpcArchetype(rn);
    const hx = rn.holder ? rn.holder.position.x : rn.entry?.x || 0;
    const hy = rn.holder ? rn.holder.position.y : rn.entry?.y || 0;
    const hz = rn.holder ? rn.holder.position.z : rn.entry?.z || 0;
    const hYaw = rn.holder ? rn.holder.rotation.y : rn.entry?.rotY || 0;
    const baseTerrY = getTerrainElevation(hx, hz);

    const authored = !rn.isWatchman ? AUTHORED_NPC_LIVING_LOOPS[id] || null : null;
    const defaultWalkGest =
      archetype === 'RADAR_OUTCAST'
        ? 'FOLD_ARMS_SHIVER'
        : archetype === 'TEMPLE_KEEPER' || archetype === 'HOSTILE_MASTER'
          ? 'CLASP_BACK'
          : 'NONE';
    const waypoints = rn.isWatchman
      ? []
      : authored
        ? authored.waypoints.map((w) => [w[0], w[1], w[2], w[3]])
        : buildLocalDryFallbackLoop(hx, hz, hYaw, defaultWalkGest);

    // If saved layout placed this NPC >2.2m away from authored waypoint[0], build a local dry loop at their custom spot
    let activeWaypoints = waypoints;
    if (
      !rn.isWatchman &&
      authored &&
      Math.hypot(hx - authored.waypoints[0][0], hz - authored.waypoints[0][1]) > 2.2
    ) {
      activeWaypoints = buildLocalDryFallbackLoop(hx, hz, hYaw, defaultWalkGest);
    }

    const seedHash = Math.abs(Math.round(hx * 13 + hz * 17));
    const startNextWp = activeWaypoints.length > 1 ? 1 : 0;
    // Start 2/3 of NPCs striding immediately at boot, 1/3 finishing a short natural pause
    const initDwell = seedHash % 3 === 0 ? 0.55 + (seedHash % 5) * 0.18 : 0.0;

    rn.brain = {
      id,
      archetype,
      speaker: resolveSpeakerShortName(rn),
      isMale:
        id.includes('nong-dan') ||
        id.includes('ba-kien') ||
        id.includes('ong-') ||
        id.includes('lao-') ||
        id.includes('thang-co') ||
        id.includes('ky-muc') ||
        prefab === 'dan-lang-non-la',
      hasYokePole:
        id.includes('ba-hang-nuoc') ||
        id.includes('khach-cho-que') ||
        prefab === 'ba-ban-rong-rigged',
      homeX: hx,
      homeY: hy,
      homeZ: hz,
      homeYOffset: hy - baseTerrY,
      homeYaw: hYaw,
      patrolX: hx,
      patrolZ: hz,
      lastSyncedX: hx,
      lastSyncedZ: hz,
      offsetX: 0,
      offsetZ: 0,
      state: 'CALM_IDLE',
      gestureName: 'NONE',
      blend: 0,
      targetBlend: 0,
      exposeTimer: 0,
      panicHoldTimer: 0,
      audioCooldown: 0,
      phaseSeed: (hx * 0.73 + hz * 1.19) % (Math.PI * 2),
      spinePitch: 0,
      chestYaw: 0,
      chestRoll: 0,
      headTargetYaw: 0,
      headTargetPitch: 0,
      editorMoved: false,

      // Multi-waypoint Turn-Before-Stride locomotion & 20-joint human gait state
      waypoints: activeWaypoints,
      loopSpanMeters: computeLoopSpanMeters(activeWaypoints),
      walkGesture: authored ? authored.walkGesture : defaultWalkGest,
      cruiseSpeed: authored ? authored.cruiseSpeed : 0.94,
      wpIdx: startNextWp,
      dwellTimer: initDwell,
      dwellGesture: activeWaypoints[0]?.[3] || defaultWalkGest,
      curSpeed: 0,
      actualSpeed: 0,
      smoothSpeed: 0,
      stridePhase: (seedHash % 7) * 0.85,
      gaitBlend: 0,
      stuckTimer: 0,
      baseWrapperY: 0,
      baseWrapperYCaptured: false,
      hasWrapperDip: false,
    };
  }
  return rn.brain;
}

export function restoreNpcGestureBaseQuats(rn) {
  if (!rn) return;
  if (rn.brain?.hasWrapperDip && rn.rigWrapper && rn.brain.baseWrapperYCaptured) {
    rn.rigWrapper.position.y = rn.brain.baseWrapperY;
    rn.brain.hasWrapperDip = false;
  }
  if (!rn.hasGestureOffset && !rn.hasLookOffset) return;
  const bones = rn.bones;
  const base = rn.gestureBaseQuats;
  if (bones && base) {
    for (let i = 0; i < GESTURE_BONE_KEYS.length; i++) {
      const k = GESTURE_BONE_KEYS[i];
      const b = bones[k];
      if (b && base[k]) b.quaternion.copy(base[k]);
    }
  } else {
    if (rn.neckBone && rn.baseNeckQuat) rn.neckBone.quaternion.copy(rn.baseNeckQuat);
    if (rn.headBone && rn.baseHeadQuat) rn.headBone.quaternion.copy(rn.baseHeadQuat);
  }
  rn.hasGestureOffset = false;
  rn.hasLookOffset = false;
}

export function snapshotNpcGestureBaseQuats(rn) {
  const bones = rn.bones;
  const base = rn.gestureBaseQuats;
  if (!bones || !base) return;
  if (rn.rigWrapper && rn.brain && !rn.brain.baseWrapperYCaptured) {
    rn.brain.baseWrapperY = rn.rigWrapper.position.y;
    rn.brain.baseWrapperYCaptured = true;
  }
  let anyBone = false;
  for (let i = 0; i < GESTURE_BONE_KEYS.length; i++) {
    const k = GESTURE_BONE_KEYS[i];
    const b = bones[k];
    if (b && base[k]) {
      base[k].copy(b.quaternion);
      anyBone = true;
    }
  }
  if (rn.neckBone && rn.baseNeckQuat) rn.baseNeckQuat.copy(rn.neckBone.quaternion);
  if (rn.headBone && rn.baseHeadQuat) rn.baseHeadQuat.copy(rn.headBone.quaternion);
  if (anyBone) {
    rn.gestureQuatsCaptured = true;
    rn.baseQuatsCaptured = true;
  }
}

function applyBoneEulerOffset(bone, baseQuat, pitchX, yawY, rollZ) {
  if (!bone || !baseQuat) return false;
  if (Math.abs(pitchX) < 0.0005 && Math.abs(yawY) < 0.0005 && Math.abs(rollZ) < 0.0005) {
    return false;
  }
  _scratchEuler.set(pitchX, yawY, rollZ, 'YXZ');
  _scratchQuat.setFromEuler(_scratchEuler);
  bone.quaternion.copy(baseQuat).multiply(_scratchQuat);
  return true;
}

/**
 * Aims UpperArm + ForeArm in character-local `Chest` space (+X left, -X right, +Y up, +Z forward)
 * via minimal-twist shortest-arc rotation (`setFromUnitVectors`) and applies strictly via
 * `bone.quaternion.copy(baseQuat).multiply(offsetQuat)` for 0.000° accumulation across all GLBs.
 */
function aimArmInChestSpace(
  shoulderBone,
  upperBone,
  baseUpperQuat,
  foreBone,
  baseForeQuat,
  uDx,
  uDy,
  uDz,
  fDx,
  fDy,
  fDz,
  weight
) {
  if (!shoulderBone || !upperBone || !baseUpperQuat || weight <= 0.002) return false;
  const w = clamp(weight, 0, 1);

  _qParentInChest.copy(shoulderBone.quaternion);
  _qBoneInChest.copy(_qParentInChest).multiply(baseUpperQuat);
  _curDir.copy(_limbAxisY).applyQuaternion(_qBoneInChest).normalize();
  _targetDir.set(uDx, uDy, uDz).normalize();
  _qSwingChest.setFromUnitVectors(_curDir, _targetDir);
  _qBlendChest.copy(_qIdentity).slerp(_qSwingChest, w);
  _qNewInChest.copy(_qBlendChest).multiply(_qBoneInChest);
  _qUpperOutChest.copy(_qNewInChest);

  _qNewLocal.copy(_qParentInChest).invert().multiply(_qNewInChest);
  _qOffset.copy(baseUpperQuat).invert().multiply(_qNewLocal);
  upperBone.quaternion.copy(baseUpperQuat).multiply(_qOffset);

  if (foreBone && baseForeQuat) {
    _qBoneInChest.copy(_qUpperOutChest).multiply(baseForeQuat);
    _curDir.copy(_limbAxisY).applyQuaternion(_qBoneInChest).normalize();
    _targetDir.set(fDx, fDy, fDz).normalize();
    _qSwingChest.setFromUnitVectors(_curDir, _targetDir);
    _qBlendChest.copy(_qIdentity).slerp(_qSwingChest, w);
    _qNewInChest.copy(_qBlendChest).multiply(_qBoneInChest);

    _qNewLocal.copy(_qUpperOutChest).invert().multiply(_qNewInChest);
    _qOffset.copy(baseForeQuat).invert().multiply(_qNewLocal);
    foreBone.quaternion.copy(baseForeQuat).multiply(_qOffset);
    _qForeOutChest.copy(_qNewInChest);
  } else {
    _qForeOutChest.copy(_qUpperOutChest);
  }
  return true;
}

/**
 * Aims Thigh + Shin + Foot in `Hips` space (+X left, -X right, -Y down, +Z forward) via shortest-arc
 * `setFromUnitVectors` and writes strictly via `bone.quaternion.copy(baseQuat).multiply(offsetQuat)`.
 */
function aimLegInHipsSpace(
  thighBone,
  baseThighQuat,
  shinBone,
  baseShinQuat,
  footBone,
  baseFootQuat,
  tDx,
  tDy,
  tDz,
  sDx,
  sDy,
  sDz,
  footDx,
  footDy,
  footDz,
  weight
) {
  if (!thighBone || !baseThighQuat || weight <= 0.002) return false;
  const w = clamp(weight, 0, 1);

  // 1. Thigh (direct child of Hips)
  _curDir.copy(_limbAxisY).applyQuaternion(baseThighQuat).normalize();
  _targetDir.set(tDx, tDy, tDz).normalize();
  _qSwingChest.setFromUnitVectors(_curDir, _targetDir);
  _qBlendChest.copy(_qIdentity).slerp(_qSwingChest, w);
  _qThighOutHips.copy(_qBlendChest).multiply(baseThighQuat);

  _qOffset.copy(baseThighQuat).invert().multiply(_qThighOutHips);
  thighBone.quaternion.copy(baseThighQuat).multiply(_qOffset);

  // 2. Shin (child of Thigh — backward-only human knee flexion!)
  if (shinBone && baseShinQuat) {
    _qBoneInChest.copy(_qThighOutHips).multiply(baseShinQuat);
    _curDir.copy(_limbAxisY).applyQuaternion(_qBoneInChest).normalize();
    _targetDir.set(sDx, sDy, sDz).normalize();
    _qSwingChest.setFromUnitVectors(_curDir, _targetDir);
    _qBlendChest.copy(_qIdentity).slerp(_qSwingChest, w);
    _qShinOutHips.copy(_qBlendChest).multiply(_qBoneInChest);

    _qNewLocal.copy(_qThighOutHips).invert().multiply(_qShinOutHips);
    _qOffset.copy(baseShinQuat).invert().multiply(_qNewLocal);
    shinBone.quaternion.copy(baseShinQuat).multiply(_qOffset);

    // 3. Foot (child of Shin — heel-strike dorsiflexion -> toe-off plantarflexion)
    if (footBone && baseFootQuat) {
      _qBoneInChest.copy(_qShinOutHips).multiply(baseFootQuat);
      _curDir.copy(_limbAxisY).applyQuaternion(_qBoneInChest).normalize();
      _targetDir.set(footDx, footDy, footDz).normalize();
      _qSwingChest.setFromUnitVectors(_curDir, _targetDir);
      _qBlendChest.copy(_qIdentity).slerp(_qSwingChest, w);
      _qNewInChest.copy(_qBlendChest).multiply(_qBoneInChest);

      _qNewLocal.copy(_qShinOutHips).invert().multiply(_qNewInChest);
      _qOffset.copy(baseFootQuat).invert().multiply(_qNewLocal);
      footBone.quaternion.copy(baseFootQuat).multiply(_qOffset);
    }
  }
  return true;
}

function levelHandInChestSpace(
  shoulderBone,
  baseUpperQuat,
  baseForeQuat,
  handBone,
  baseHandQuat,
  weight
) {
  if (
    !shoulderBone ||
    !baseUpperQuat ||
    !baseForeQuat ||
    !handBone ||
    !baseHandQuat ||
    weight <= 0.002
  ) {
    return false;
  }
  const w = clamp(weight, 0, 1);
  _qHandBaseChest
    .copy(shoulderBone.quaternion)
    .multiply(baseUpperQuat)
    .multiply(baseForeQuat)
    .multiply(baseHandQuat);
  _qBoneInChest.copy(_qForeOutChest).multiply(baseHandQuat);
  _qHandTargetChest.copy(_qBoneInChest).slerp(_qHandBaseChest, w);

  _qNewLocal.copy(_qForeOutChest).invert().multiply(_qHandTargetChest);
  _qOffset.copy(baseHandQuat).invert().multiply(_qNewLocal);
  handBone.quaternion.copy(baseHandQuat).multiply(_qOffset);
  return true;
}

/**
 * Resolves horizontal capsule collision, closed-door block, water-edge block, and exact 3D floor-slab /
 * porch / staircase `getSurfaceElevation` grounding (`15 Hz` vertical smoothing -> 0 floating!).
 */
function syncNpcWorldDisplacement(rn, brain, candX, candZ, newYaw, safeDt, registry) {
  _stepResult.movedMeters = 0;
  _stepResult.blocked = false;
  const holder = rn.holder;
  if (!holder) return _stepResult;

  const prevX = holder.position.x;
  const prevY = holder.position.y;
  const prevZ = holder.position.z;

  // Detect external Sa Bàn gizmo drag so we adopt the user's new anchor & rebuild a local dry loop
  if (Math.hypot(prevX - brain.lastSyncedX, prevZ - brain.lastSyncedZ) > 0.55) {
    brain.homeX = prevX;
    brain.homeZ = prevZ;
    brain.homeY = prevY;
    brain.homeYOffset = prevY - getTerrainElevation(prevX, prevZ);
    brain.homeYaw = holder.rotation.y;
    brain.patrolX = prevX;
    brain.patrolZ = prevZ;
    brain.offsetX = 0;
    brain.offsetZ = 0;
    brain.lastSyncedX = prevX;
    brain.lastSyncedZ = prevZ;
    brain.editorMoved = true;
    brain.waypoints = buildLocalDryFallbackLoop(prevX, prevZ, brain.homeYaw, brain.walkGesture);
    brain.loopSpanMeters = computeLoopSpanMeters(brain.waypoints);
    brain.wpIdx = brain.waypoints.length > 1 ? 1 : 0;
    brain.curSpeed = 0;
    return _stepResult;
  }

  let resolvedX = candX;
  let resolvedZ = candZ;
  const wantStepSq = (candX - prevX) * (candX - prevX) + (candZ - prevZ) * (candZ - prevZ);

  if (wantStepSq > 1e-7 && registry) {
    if (typeof registry.resolveCapsuleHorizontal === 'function') {
      const res = registry.resolveCapsuleHorizontal(resolvedX, resolvedZ, prevY, 1.65, 0.36, {
        skipSoftActors: true,
      });
      if (res && Number.isFinite(res.x) && Number.isFinite(res.z)) {
        resolvedX = res.x;
        resolvedZ = res.z;
      }
    }
    if (typeof registry.findBlockingClosedDoor === 'function') {
      const doorHit = registry.findBlockingClosedDoor(resolvedX, resolvedZ, 0.56);
      if (doorHit) {
        resolvedX = prevX;
        resolvedZ = prevZ;
        _stepResult.blocked = true;
      }
    }
  }

  const terrY = getTerrainElevation(resolvedX, resolvedZ);
  let targetSurfY =
    registry && typeof registry.getSurfaceElevation === 'function'
      ? registry.getSurfaceElevation(resolvedX, resolvedZ, terrY, prevY + 0.58)
      : terrY + Math.max(0, brain.homeYOffset);

  const waterY = getWaterSurfaceAt(resolvedX, resolvedZ, terrY);
  if (waterY !== null && waterY - targetSurfY > 0.05) {
    resolvedX = prevX;
    resolvedZ = prevZ;
    _stepResult.blocked = true;
    const stayTerrY = getTerrainElevation(prevX, prevZ);
    targetSurfY =
      registry && typeof registry.getSurfaceElevation === 'function'
        ? registry.getSurfaceElevation(prevX, prevZ, stayTerrY, prevY + 0.58)
        : prevY;
  }

  const movedMeters = Math.hypot(resolvedX - prevX, resolvedZ - prevZ);
  if (wantStepSq > 1e-5 && movedMeters < Math.sqrt(wantStepSq) * 0.25) {
    _stepResult.blocked = true;
  }

  const ySmooth = 1.0 - Math.exp(-15.0 * safeDt);
  const wy = prevY + (targetSurfY - prevY) * ySmooth;

  holder.position.set(resolvedX, wy, resolvedZ);
  holder.rotation.y = newYaw;
  brain.lastSyncedX = resolvedX;
  brain.lastSyncedZ = resolvedZ;
  brain.offsetX = resolvedX - brain.homeX;
  brain.offsetZ = resolvedZ - brain.homeZ;
  _stepResult.movedMeters = movedMeters;

  if (rn.entry) {
    rn.entry.x = resolvedX;
    rn.entry.y = wy;
    rn.entry.z = resolvedZ;
    rn.entry.rotY = newYaw;
  }
  if (rn.npcRef?.pos) {
    rn.npcRef.pos.set(resolvedX, wy + (rn.targetHeight || 1.7) * 0.86, resolvedZ);
  }
  if (rn.softCollider) {
    const col = rn.softCollider;
    const rad = col.radius || 0.42;
    col.cx = resolvedX;
    col.cz = resolvedZ;
    col.minX = resolvedX - rad;
    col.maxX = resolvedX + rad;
    col.minZ = resolvedZ - rad;
    col.maxZ = resolvedZ + rad;
    if (registry && !registry._spatialDirty && typeof registry._updateItemInGridCells === 'function') {
      registry._updateItemInGridCells(registry._colliderCells, col, 0.9);
    }
  }
  return _stepResult;
}

/**
 * Advances the NPC's human Turn-Before-Stride multi-waypoint loop (`pauseCourtesy = true` brakes smoothly to 0).
 * Returns `{ candX, candZ, bodyYaw, lookX, lookY, lookZ, activeGesture, isWalking }`.
 */
const _wpOut = {
  candX: 0,
  candZ: 0,
  bodyYaw: 0,
  lookX: null,
  lookY: 1.5,
  lookZ: null,
  activeGesture: 'NONE',
  isWalking: false,
};

function stepHumanWaypointRoutine(rn, brain, safeDt, pauseCourtesy, courtesyFaceYaw = null) {
  const holder = rn.holder;
  const curX = holder.position.x;
  const curY = holder.position.y;
  const curZ = holder.position.z;
  const curYaw = holder.rotation.y;

  _wpOut.candX = curX;
  _wpOut.candZ = curZ;
  _wpOut.bodyYaw = curYaw;
  _wpOut.lookX = null;
  _wpOut.lookY = curY + 1.52;
  _wpOut.lookZ = null;
  _wpOut.activeGesture = brain.dwellGesture || brain.walkGesture || 'NONE';
  _wpOut.isWalking = false;

  const wps = brain.waypoints;
  if (pauseCourtesy || !Array.isArray(wps) || wps.length < 2) {
    brain.curSpeed = Math.max(0, brain.curSpeed - 3.2 * safeDt);
    if (courtesyFaceYaw !== null) {
      _wpOut.bodyYaw = dampAngle(curYaw, courtesyFaceYaw, 4.4, safeDt);
    }
    if (brain.curSpeed > 0.02) {
      _wpOut.candX = curX + Math.sin(_wpOut.bodyYaw) * brain.curSpeed * safeDt;
      _wpOut.candZ = curZ + Math.cos(_wpOut.bodyYaw) * brain.curSpeed * safeDt;
    }
    brain.patrolX = _wpOut.candX;
    brain.patrolZ = _wpOut.candZ;
    return _wpOut;
  }

  if (brain.dwellTimer > 0) {
    brain.dwellTimer = Math.max(0, brain.dwellTimer - safeDt);
    brain.curSpeed = Math.max(0, brain.curSpeed - 3.0 * safeDt);
    const nextWp = wps[brain.wpIdx % wps.length];
    // During last 0.65s of dwell, head leads gaze toward next waypoint before feet begin striding!
    if (brain.dwellTimer < 0.65 && nextWp) {
      _wpOut.lookX = nextWp[0];
      _wpOut.lookZ = nextWp[1];
      _wpOut.bodyYaw = dampAngle(curYaw, Math.atan2(nextWp[0] - curX, nextWp[1] - curZ), 2.4, safeDt);
    } else if (brain.id === 'eco:npc-lao-hac' && brain.dwellGesture === 'STOOP_PET') {
      const yawToCv = Math.atan2(49.2 - curX, 31.8 - curZ);
      _wpOut.bodyYaw = dampAngle(curYaw, yawToCv, 3.0, safeDt);
      _wpOut.lookX = 49.2;
      _wpOut.lookY = curY + 0.52;
      _wpOut.lookZ = 31.8;
    }
    brain.patrolX = curX;
    brain.patrolZ = curZ;
    return _wpOut;
  }

  const wp = wps[brain.wpIdx % wps.length];
  const tx = wp[0];
  const tz = wp[1];
  const toDx = tx - curX;
  const toDz = tz - curZ;
  const dist = Math.hypot(toDx, toDz);

  if (dist < 0.34) {
    brain.dwellTimer = Number(wp[2]) || 2.4;
    brain.dwellGesture = wp[3] || brain.walkGesture || 'NONE';
    brain.wpIdx = (brain.wpIdx + 1) % wps.length;
    brain.stuckTimer = 0;
    brain.curSpeed = Math.max(0, brain.curSpeed * 0.35);
    _wpOut.activeGesture = brain.dwellGesture;
    brain.patrolX = curX;
    brain.patrolZ = curZ;
    return _wpOut;
  }

  const targetYaw = Math.atan2(toDx, toDz);
  // Head leads body into the turn
  _wpOut.lookX = tx;
  _wpOut.lookZ = tz;

  const newYaw = dampAngle(curYaw, targetYaw, 3.4, safeDt);
  const yawErr = Math.abs(wrapAnglePi(targetYaw - newYaw));
  // Modulate forward speed by body facing alignment -> ZERO sideways/backwards sliding during 180° turns!
  const turnAlign = Math.pow(Math.max(0, Math.cos(yawErr)), 1.8);
  const arrivalBrake = dist < 1.15 ? 0.24 + 0.76 * smooth01(dist / 1.15) : 1.0;
  const desiredSpeed = brain.cruiseSpeed * turnAlign * arrivalBrake;

  const accel = desiredSpeed > brain.curSpeed ? 2.1 : 3.1;
  if (brain.curSpeed < desiredSpeed) {
    brain.curSpeed = Math.min(desiredSpeed, brain.curSpeed + accel * safeDt);
  } else {
    brain.curSpeed = Math.max(desiredSpeed, brain.curSpeed - accel * safeDt);
  }

  const stepDist = Math.min(dist, brain.curSpeed * safeDt);
  // Step strictly along actual body-facing direction so feet always travel straight forward!
  _wpOut.candX = curX + Math.sin(newYaw) * stepDist;
  _wpOut.candZ = curZ + Math.cos(newYaw) * stepDist;
  _wpOut.bodyYaw = newYaw;
  _wpOut.activeGesture = brain.walkGesture || 'NONE';
  _wpOut.isWalking = stepDist > 0.0002;
  brain.patrolX = _wpOut.candX;
  brain.patrolZ = _wpOut.candZ;
  return _wpOut;
}

function findNearestWatchmanTo(watchmenAgents, x, z) {
  if (!Array.isArray(watchmenAgents) || watchmenAgents.length === 0) return null;
  let best = null;
  let bestSq = Infinity;
  for (let i = 0; i < watchmenAgents.length; i++) {
    const w = watchmenAgents[i];
    if (!w || !w.holder || w.state?.entry?.deleted) continue;
    const dx = w.holder.position.x - x;
    const dz = w.holder.position.z - z;
    const dSq = dx * dx + dz * dz;
    if (dSq < bestSq) {
      bestSq = dSq;
      best = w;
    }
  }
  if (!best) return null;
  return {
    agent: best,
    distSq: bestSq,
    wx: best.holder.position.x,
    wz: best.holder.position.z,
    alertMode: best.state?.alertMode || 'calm',
  };
}

function checkNpcToPlayerLoS(registry, nx, ny, nz, px, py, pz, dSq) {
  if (dSq < 3.24) return true;
  if (!registry || typeof registry.hasLineOfSight !== 'function') return true;
  return registry.hasLineOfSight(nx, ny + 1.52, nz, px, py, pz);
}

function stealthControlledOrIdle(rn) {
  return !rn.wantsMoving || Boolean(rn.pinned);
}

/**
 * Updates an NPC's Faction Brain state machine, Turn-Before-Stride multi-waypoint living loop,
 * audio/whisper/alarm hooks, and (when `applySkeletalBones` is true within 25m) 20-joint
 * non-accumulating biomechanical gait + upper-body procedural gestures.
 */
export function updateNpcBrainAndGestures(
  rn,
  idx,
  elapsed,
  dt,
  eyeX,
  eyeY,
  eyeZ,
  dSq,
  brainCtx,
  applySkeletalBones = true
) {
  const brain = ensureNpcBrainAndGestureState(rn);
  const safeDt = clamp(Number(dt) || 0.016, 0.0001, 0.1);
  if (brain.audioCooldown > 0) {
    brain.audioCooldown = Math.max(0, brain.audioCooldown - safeDt);
  }
  if (brain.panicHoldTimer > 0) {
    brain.panicHoldTimer = Math.max(0, brain.panicHoldTimer - safeDt);
  }

  const holder = rn.holder;
  const nx = holder.position.x;
  const ny = holder.position.y;
  const nz = holder.position.z;
  const dx = eyeX - nx;
  const dz = eyeZ - nz;
  const registry = brainCtx?.registry || null;
  const audio = brainCtx?.audio || null;
  const isTalking = rn.talkTimer > 0;

  const hasActiveCtx = Boolean(brainCtx);
  const playerSpeed = hasActiveCtx ? Number(brainCtx.playerSpeed) || 0 : 0;
  const isCrouched = hasActiveCtx ? Boolean(brainCtx.isCrouched) : false;
  const isSprinting = hasActiveCtx ? Boolean(brainCtx.isSprinting) : false;
  const lanternOn = hasActiveCtx ? Boolean(brainCtx.lanternOn) : false;
  const lightningVal = hasActiveCtx ? Number(brainCtx.lightningVal) || 0 : 0;
  const bumpedThisNpc =
    hasActiveCtx &&
    Boolean(
      brainCtx.softBumpOwnerId &&
        (brainCtx.softBumpOwnerId === brain.id || brainCtx.softBumpOwnerId === rn.entry?.id)
    );

  const courtesyNear =
    isTalking ||
    (hasActiveCtx &&
      dSq <= 12.96 &&
      checkNpcToPlayerLoS(registry, nx, ny, nz, eyeX, eyeY, eyeZ, dSq));

  let lookWorldTargetX = null;
  let lookWorldTargetY = eyeY;
  let lookWorldTargetZ = null;
  const maxYawCap = rn.isWatchman ? 0.52 : 0.65;
  const maxPitchCap = rn.isWatchman ? 0.22 : 0.24;
  const coneHalfRad = rn.isWatchman ? 1.65 : 1.83;

  let candWorldX = nx;
  let candWorldZ = nz;
  let desiredBodyYaw = holder.rotation.y;
  let usedWaypointStepper = false;

  let targetGesture = 'NONE';
  let targetBlend = 0.0;
  let targetSpinePitch = 0.0;
  let targetChestYaw = 0.0;
  let targetChestRoll = 0.0;

  const arch = brain.archetype;

  // ===========================================================================
  // 1. WATCHMAN_SCAN (4 Tuần Đinh — locomotion driven by stealthPursuitSystem)
  // ===========================================================================
  if (arch === 'WATCHMAN_SCAN') {
    const alert = rn.alertMode || 'calm';
    const stationary = stealthControlledOrIdle(rn);
    if (alert === 'suspicious' || (alert !== 'chase' && stationary)) {
      brain.state = alert === 'suspicious' ? 'SUSPICIOUS_SCAN' : 'STATIONARY_SCAN';
      targetGesture = 'LANTERN_SCAN';
      targetBlend = alert === 'suspicious' ? 0.92 : 0.76;
      const scanWave = Math.sin(elapsed * (alert === 'suspicious' ? 2.35 : 1.55) + idx * 1.7);
      targetSpinePitch = 0.05;
      targetChestYaw = scanWave * 0.17;
      brain.headTargetYaw = scanWave * 0.29;
      brain.headTargetPitch = -0.04;
      if (alert === 'suspicious' && dSq < 196.0 && dSq > 0.16) {
        const relToPlayer = wrapAnglePi(Math.atan2(dx, dz) - holder.rotation.y);
        if (Math.abs(relToPlayer) < 1.65) {
          lookWorldTargetX = eyeX;
          lookWorldTargetZ = eyeZ;
        }
      }
    } else if (alert === 'chase') {
      brain.state = 'CHASE_PURSUIT';
      targetGesture = 'CHASE_LEAN';
      targetBlend = 0.72;
      targetSpinePitch = 0.11;
      if (dSq < 196.0 && dSq > 0.16) {
        lookWorldTargetX = eyeX;
        lookWorldTargetZ = eyeZ;
      }
    } else {
      brain.state = 'CALM_PATROL';
      targetGesture = 'NONE';
      targetBlend = 0.0;
      brain.headTargetYaw = 0.0;
      brain.headTargetPitch = 0.0;
    }
  }

  // ===========================================================================
  // 2. HOSTILE_MASTER (Cụ Bá Kiến — 11.6m Dinh Cơ Courtyard Circuit & 44m Alarm)
  // ===========================================================================
  else if (arch === 'HOSTILE_MASTER') {
    const yawToPlayer = Math.atan2(dx, dz);
    const frontRel = Math.abs(wrapAnglePi(yawToPlayer - holder.rotation.y));
    const inCone = frontRel <= 1.135;
    const closeSpot = dSq <= 25.0 && !isCrouched;
    const lampSpot = lanternOn && dSq <= 156.25 && inCone;
    const hasLos =
      hasActiveCtx && (closeSpot || lampSpot)
        ? checkNpcToPlayerLoS(registry, nx, ny, nz, eyeX, eyeY, eyeZ, dSq)
        : false;

    if (hasActiveCtx && hasLos && (closeSpot || lampSpot)) {
      const instantSprintBreach = isSprinting && dSq < 38.44 && frontRel < 1.25;
      brain.exposeTimer = instantSprintBreach ? 2.2 : brain.exposeTimer + safeDt;
      brain.curSpeed = Math.max(0, brain.curSpeed - 3.8 * safeDt);
      candWorldX = nx;
      candWorldZ = nz;
      desiredBodyYaw = dampAngle(holder.rotation.y, yawToPlayer, 8.5, safeDt);
      lookWorldTargetX = eyeX;
      lookWorldTargetZ = eyeZ;

      if (brain.exposeTimer >= 2.1) {
        brain.state = 'COMPOUND_ALARM';
        targetGesture = 'POINT_AUTHORITY';
        targetBlend = 1.0;
        targetSpinePitch = -0.05;
        targetChestYaw = -0.12;
        if (brain.audioCooldown <= 0) {
          brain.audioCooldown = 9.2;
          _audioPos.set(nx, ny + 1.55, nz);
          audio?.playBaKienAuthorityShout?.(_audioPos);
          audio?.playWatchmanAlertMo?.(_audioPos, true);
        }
        brainCtx.onSoundAlarm?.(
          eyeX,
          eyeZ,
          44.0,
          3,
          'Cụ Bá Kiến (quát lớn): Tuần đinh đâu! Thằng Chí Phèo đột nhập dinh ông — vây bắt lấy nó!',
          'danger',
          'ba-kien-alarm',
          9.5
        );
      } else {
        brain.state = 'WARN_POINT';
        targetGesture = 'POINT_AUTHORITY';
        targetBlend = 0.94;
        targetSpinePitch = -0.06;
        targetChestYaw = -0.08;
        if (brain.audioCooldown <= 0) {
          brain.audioCooldown = 6.5;
          _audioPos.set(nx, ny + 1.55, nz);
          audio?.playBaKienAuthorityShout?.(_audioPos);
        }
        brainCtx.onWhisper?.(
          'Cụ Bá Kiến: Đứa nào to gan rọi đèn mò vào sân dinh ông đấy?! Cút ngay!',
          'danger',
          'ba-kien-warn',
          6.5
        );
      }
    } else {
      brain.exposeTimer = Math.max(0, brain.exposeTimer - safeDt * 1.85);
      brain.state = isTalking ? 'LORD_TALK' : 'PATROL_PORCH';
      const wpStep = stepHumanWaypointRoutine(
        rn,
        brain,
        safeDt,
        courtesyNear || brain.exposeTimer > 0.05,
        courtesyNear ? yawToPlayer : null
      );
      usedWaypointStepper = true;
      candWorldX = wpStep.candX;
      candWorldZ = wpStep.candZ;
      desiredBodyYaw = wpStep.bodyYaw;
      targetGesture = 'CLASP_BACK';
      targetBlend = isTalking ? 0.55 : 0.88;
      targetSpinePitch = -0.07;
      if (courtesyNear && dSq < 64.0) {
        lookWorldTargetX = eyeX;
        lookWorldTargetZ = eyeZ;
      } else if (wpStep.lookX !== null) {
        lookWorldTargetX = wpStep.lookX;
        lookWorldTargetY = wpStep.lookY;
        lookWorldTargetZ = wpStep.lookZ;
      }
    }
  }

  // ===========================================================================
  // 3. TIMID_VILLAGER (Hardcore Hướng B — Multi-Point Market/Well Loops + Recoil & Panic!)
  // ===========================================================================
  else if (arch === 'TIMID_VILLAGER') {
    const nearCheck = dSq <= 54.0 && hasActiveCtx;
    const hasLos = nearCheck
      ? checkNpcToPlayerLoS(registry, nx, ny, nz, eyeX, eyeY, eyeZ, dSq)
      : false;

    const triggerPanic =
      hasActiveCtx &&
      (bumpedThisNpc ||
        (dSq < 1.9044 && playerSpeed > 2.6) ||
        (isSprinting && lanternOn && dSq <= 33.64 && hasLos));

    if (triggerPanic) {
      brain.panicHoldTimer = 2.6;
      if (brain.audioCooldown <= 0) {
        brain.audioCooldown = 8.5;
        _audioPos.set(nx, ny + 1.5, nz);
        audio?.playVillagerPanicGasp?.(_audioPos, brain.isMale);
      }
      brainCtx.onSoundAlarm?.(
        nx,
        nz,
        17.0,
        2,
        `${brain.speaker}: Ối làng nước ơi! Thằng Chí Phèo chạy đằng này!`,
        'danger',
        `panic-${brain.id || idx}`,
        9.0
      );
    }

    const triggerRecoil =
      brain.panicHoldTimer <= 0 &&
      hasActiveCtx &&
      hasLos &&
      dSq <= 51.84 &&
      (lanternOn || playerSpeed > 1.8);

    if (brain.panicHoldTimer > 0) {
      brain.state = 'PANIC_ALARM';
      brain.curSpeed = 0;
      targetGesture = 'PANIC_HANDS_UP';
      targetBlend = 1.0;
      targetSpinePitch = 0.14;
      targetChestRoll = Math.sin(elapsed * 69.0 + idx) * 0.045;
      lookWorldTargetX = eyeX;
      lookWorldTargetZ = eyeZ;

      const invDist = 1.0 / Math.max(0.25, Math.sqrt(dSq));
      const targetRx = brain.patrolX - dx * invDist * 0.74;
      const targetRz = brain.patrolZ - dz * invDist * 0.74;
      const rRate = 1.0 - Math.exp(-6.5 * safeDt);
      candWorldX = nx + (targetRx - nx) * rRate;
      candWorldZ = nz + (targetRz - nz) * rRate;
      desiredBodyYaw = dampAngle(holder.rotation.y, Math.atan2(dx, dz), 9.0, safeDt);
    } else if (triggerRecoil) {
      brain.state = 'STARTLED_RECOIL';
      brain.curSpeed = 0;
      targetGesture = 'DEFENSIVE_WAVE';
      targetBlend = 0.92;
      targetSpinePitch = 0.17;
      targetChestRoll = Math.sin(elapsed * 68.0 + idx) * 0.032;
      lookWorldTargetX = eyeX;
      lookWorldTargetZ = eyeZ;

      const invDist = 1.0 / Math.max(0.25, Math.sqrt(dSq));
      const targetRx = brain.patrolX - dx * invDist * 0.62;
      const targetRz = brain.patrolZ - dz * invDist * 0.62;
      const rRate = 1.0 - Math.exp(-5.8 * safeDt);
      candWorldX = nx + (targetRx - nx) * rRate;
      candWorldZ = nz + (targetRz - nz) * rRate;
      desiredBodyYaw = dampAngle(holder.rotation.y, Math.atan2(dx, dz), 7.2, safeDt);

      brainCtx.onWhisper?.(
        `${brain.speaker} (run rẩy): Ối giời ơi anh Chí... xin anh hạ đèn [F] đi khẽ thôi kẻo tuần đinh nghe thấy!`,
        'fear',
        `recoil-${brain.id || idx}`,
        8.0
      );
    } else {
      const wpStep = stepHumanWaypointRoutine(
        rn,
        brain,
        safeDt,
        courtesyNear,
        courtesyNear ? Math.atan2(dx, dz) : null
      );
      usedWaypointStepper = true;
      brain.state = isTalking
        ? 'VILLAGER_TALK'
        : wpStep.isWalking
          ? 'VILLAGER_WALK'
          : 'CALM_IDLE';
      candWorldX = wpStep.candX;
      candWorldZ = wpStep.candZ;
      desiredBodyYaw = wpStep.bodyYaw;
      targetGesture = wpStep.activeGesture;
      targetBlend = targetGesture !== 'NONE' ? 0.78 : 0.0;
      if (dSq < 56.25 && dSq > 0.16) {
        lookWorldTargetX = eyeX;
        lookWorldTargetZ = eyeZ;
      } else if (wpStep.lookX !== null) {
        lookWorldTargetX = wpStep.lookX;
        lookWorldTargetY = wpStep.lookY;
        lookWorldTargetZ = wpStep.lookZ;
      }
    }
  }

  // ===========================================================================
  // 4. ALLY_SHELTER (Thị Nở, Ông Giáo, Lão Lái Đò — Living Loops + Shush Radar)
  // ===========================================================================
  else if (arch === 'ALLY_SHELTER') {
    const nearW = hasActiveCtx ? findNearestWatchmanTo(brainCtx.watchmenAgents, nx, nz) : null;
    const watchmanDanger =
      nearW &&
      (nearW.distSq <= 441.0 ||
        ((nearW.alertMode === 'suspicious' || nearW.alertMode === 'chase') &&
          nearW.distSq <= 676.0));

    if (watchmanDanger && dSq <= 144.0) {
      const wpStep = stepHumanWaypointRoutine(
        rn,
        brain,
        safeDt,
        courtesyNear,
        courtesyNear ? Math.atan2(dx, dz) : null
      );
      usedWaypointStepper = true;
      brain.state = 'SHUSH_WARN';
      candWorldX = wpStep.candX;
      candWorldZ = wpStep.candZ;
      desiredBodyYaw = wpStep.bodyYaw;
      targetGesture = 'SHUSH_LIPS';
      targetBlend = 0.96;
      targetSpinePitch = 0.16;
      const lookAtWatchman = Math.sin(elapsed * 2.4 + idx) > -0.25;
      lookWorldTargetX = lookAtWatchman ? nearW.wx : eyeX;
      lookWorldTargetY = lookAtWatchman ? ny + 1.55 : eyeY;
      lookWorldTargetZ = lookAtWatchman ? nearW.wz : eyeZ;

      if (brain.audioCooldown <= 0) {
        brain.audioCooldown = 8.5;
        _audioPos.set(nx, ny + 1.52, nz);
        audio?.playAllyShushWhisper?.(_audioPos);
      }
      const shushLine =
        brain.id === 'eco:npc-thi-no'
          ? 'Thị Nở (thì thào): Suỵt! Anh Chí tắt đèn [F] cúi thấp [C] vào bụi chuối mau — tuần đinh tới kìa!'
          : brain.id === 'eco:npc-ong-giao'
            ? 'Ông Giáo (thì thào): Suỵt... Anh Chí hạ đèn [F] nép sát hiên nhà tôi, đèn tuần đinh đang quét ngoài ngõ!'
            : 'Lão Lái Đò (thì thào): Suỵt! Hạ đèn [F] ngồi thụp xuống [C] bậc đá anh Chí, tuần đinh đang rọi bến sông!';
      brainCtx?.onWhisper?.(shushLine, 'ally', `shush-${brain.id}`, 8.5);
    } else if (
      hasActiveCtx &&
      dSq <= 100.0 &&
      checkNpcToPlayerLoS(registry, nx, ny, nz, eyeX, eyeY, eyeZ, dSq)
    ) {
      const wpStep = stepHumanWaypointRoutine(
        rn,
        brain,
        safeDt,
        courtesyNear,
        courtesyNear ? Math.atan2(dx, dz) : null
      );
      usedWaypointStepper = true;
      brain.state = 'BECKON_ALLY';
      candWorldX = wpStep.candX;
      candWorldZ = wpStep.candZ;
      desiredBodyYaw = wpStep.bodyYaw;
      targetGesture = 'BECKON_WAVE';
      targetBlend = 0.88;
      targetSpinePitch = 0.06;
      lookWorldTargetX = eyeX;
      lookWorldTargetZ = eyeZ;

      const beckonLine =
        brain.id === 'eco:npc-thi-no'
          ? 'Thị Nở (thì thào): Anh Chí! Lại đây húp miếng cháo hành dưới bóng vườn chuối cho tỉnh rượu...'
          : brain.id === 'eco:npc-ong-giao'
            ? 'Ông Giáo (khẽ gọi): Anh Chí, mau lách vào bóng hiên đèn đây tôi soi giúp mảnh giấy dấu đỏ...'
            : 'Lão Lái Đò (vẫy khẽ): Anh Chí! Lách xuống bậc đá khuất sương đây lão chỉ lối vết bùn cho...';
      brainCtx?.onWhisper?.(beckonLine, 'ally', `beckon-${brain.id}`, 11.5);
    } else {
      const wpStep = stepHumanWaypointRoutine(
        rn,
        brain,
        safeDt,
        courtesyNear,
        courtesyNear ? Math.atan2(dx, dz) : null
      );
      usedWaypointStepper = true;
      brain.state = isTalking ? 'ALLY_TALK' : wpStep.isWalking ? 'ALLY_WALK' : 'CALM_IDLE';
      candWorldX = wpStep.candX;
      candWorldZ = wpStep.candZ;
      desiredBodyYaw = wpStep.bodyYaw;
      targetGesture = wpStep.activeGesture;
      targetBlend = targetGesture !== 'NONE' ? 0.82 : 0.0;
      targetSpinePitch = targetGesture === 'SCHOLAR_THINK' ? 0.04 : 0.0;
      if (dSq < 64.0 && dSq > 0.16) {
        lookWorldTargetX = eyeX;
        lookWorldTargetZ = eyeZ;
      } else if (wpStep.lookX !== null) {
        lookWorldTargetX = wpStep.lookX;
        lookWorldTargetY = wpStep.lookY;
        lookWorldTargetZ = wpStep.lookZ;
      }
    }
  }

  // ===========================================================================
  // 5. RADAR_OUTCAST (Thằng Cò, Đứa Trẻ Xóm Nghèo, Ông Hành Khất)
  // ===========================================================================
  else if (arch === 'RADAR_OUTCAST') {
    const nearW = hasActiveCtx ? findNearestWatchmanTo(brainCtx.watchmenAgents, nx, nz) : null;
    const watchmanNear = nearW && nearW.distSq <= 400.0;
    const coldShiver =
      lightningVal > 0.35 ? 1.0 : Math.max(0, Math.sin(elapsed * 0.7 + idx) - 0.72) * 2.2;

    if (watchmanNear) {
      brain.state = 'RADAR_DUCK';
      brain.curSpeed = 0;
      targetGesture = 'FOLD_ARMS_SHIVER';
      targetBlend = 0.96;
      targetSpinePitch = 0.25;
      targetChestRoll = Math.sin(elapsed * 58.0 + idx) * 0.025;
      lookWorldTargetX = nearW.wx;
      lookWorldTargetY = ny + 1.5;
      lookWorldTargetZ = nearW.wz;

      const wDx = nearW.wx - brain.patrolX;
      const wDz = nearW.wz - brain.patrolZ;
      const wInv = 1.0 / Math.max(0.3, Math.hypot(wDx, wDz));
      const duckX = brain.patrolX - wDx * wInv * 0.55;
      const duckZ = brain.patrolZ - wDz * wInv * 0.55;
      const dRate = 1.0 - Math.exp(-4.6 * safeDt);
      candWorldX = nx + (duckX - nx) * dRate;
      candWorldZ = nz + (duckZ - nz) * dRate;
      desiredBodyYaw = dampAngle(holder.rotation.y, Math.atan2(wDx, wDz), 5.0, safeDt);

      if (dSq <= 196.0) {
        if (brain.audioCooldown <= 0) {
          brain.audioCooldown = 9.0;
          _audioPos.set(nx, ny + 1.3, nz);
          audio?.playAllyShushWhisper?.(_audioPos);
        }
        const radarMsg =
          brain.id === 'eco:npc-ong-an-xin'
            ? 'Ông Hành Khất (thì thào): Cậu Chí nép vào bóng tối mau! Đèn tuần đinh đang quét tới đầu ngã ba kìa!'
            : `${brain.speaker} (thì thào): Chú Chí cúi thấp xuống [C]! Ánh đèn tuần đinh đang rọi tới kìa!`;
        brainCtx?.onWhisper?.(radarMsg, 'ally', `outcast-radar-${brain.id || idx}`, 9.0);
      }
    } else {
      const wpStep = stepHumanWaypointRoutine(
        rn,
        brain,
        safeDt,
        courtesyNear,
        courtesyNear ? Math.atan2(dx, dz) : null
      );
      usedWaypointStepper = true;
      brain.state =
        coldShiver > 0.25
          ? 'SHIVER_MIST'
          : wpStep.isWalking
            ? 'OUTCAST_WALK'
            : 'HUDDLE_COLD';
      candWorldX = wpStep.candX;
      candWorldZ = wpStep.candZ;
      desiredBodyYaw = wpStep.bodyYaw;
      targetGesture = 'FOLD_ARMS_SHIVER';
      targetBlend = 0.88;
      targetSpinePitch = 0.11 + coldShiver * 0.05;
      targetChestRoll = coldShiver > 0.05 ? Math.sin(elapsed * 64.0 + idx) * 0.032 * coldShiver : 0;
      if (dSq < 56.25 && dSq > 0.16) {
        lookWorldTargetX = eyeX;
        lookWorldTargetZ = eyeZ;
      } else if (wpStep.lookX !== null) {
        lookWorldTargetX = wpStep.lookX;
        lookWorldTargetY = wpStep.lookY;
        lookWorldTargetZ = wpStep.lookZ;
      }
    }
  }

  // ===========================================================================
  // 6. GRIEVING_ELDER (Lão Hạc — Cậu Vàng Petting + Rice Yard Round + Watchman Warning)
  // ===========================================================================
  else if (arch === 'GRIEVING_ELDER') {
    const nearW = hasActiveCtx ? findNearestWatchmanTo(brainCtx.watchmenAgents, nx, nz) : null;
    if (nearW && nearW.distSq <= 441.0 && dSq <= 169.0) {
      const wpStep = stepHumanWaypointRoutine(
        rn,
        brain,
        safeDt,
        courtesyNear,
        courtesyNear ? Math.atan2(dx, dz) : null
      );
      usedWaypointStepper = true;
      brain.state = 'SHUSH_WARN';
      candWorldX = wpStep.candX;
      candWorldZ = wpStep.candZ;
      desiredBodyYaw = wpStep.bodyYaw;
      targetGesture = 'SHUSH_LIPS';
      targetBlend = 0.94;
      targetSpinePitch = 0.17;
      lookWorldTargetX = nearW.wx;
      lookWorldTargetY = ny + 1.55;
      lookWorldTargetZ = nearW.wz;
      if (brain.audioCooldown <= 0) {
        brain.audioCooldown = 9.0;
        _audioPos.set(nx, ny + 1.5, nz);
        audio?.playAllyShushWhisper?.(_audioPos);
      }
      brainCtx?.onWhisper?.(
        'Lão Hạc (thì thào): Suỵt... Anh Chí hạ đèn [F] nép sau đống rơm mau, tuần đinh đang tuần qua ngõ Xóm Đông!',
        'ally',
        'shush-lao-hac',
        9.0
      );
    } else {
      const distToCvSq = (nx - 49.2) * (nx - 49.2) + (nz - 31.8) * (nz - 31.8);
      const wpStep = stepHumanWaypointRoutine(
        rn,
        brain,
        safeDt,
        courtesyNear,
        courtesyNear ? Math.atan2(dx, dz) : null
      );
      usedWaypointStepper = true;
      candWorldX = wpStep.candX;
      candWorldZ = wpStep.candZ;
      desiredBodyYaw = wpStep.bodyYaw;

      if (!wpStep.isWalking && !isTalking && distToCvSq <= 9.5) {
        brain.state = 'PET_CAU_VANG';
        targetGesture = 'STOOP_PET';
        targetBlend = 0.88;
        targetSpinePitch = 0.22;
        desiredBodyYaw = dampAngle(holder.rotation.y, Math.atan2(49.2 - nx, 31.8 - nz), 3.0, safeDt);
        lookWorldTargetX = 49.2;
        lookWorldTargetY = ny + 0.52;
        lookWorldTargetZ = 31.8;
      } else if (wpStep.isWalking) {
        brain.state = 'ELDER_WALK';
        targetGesture = 'NONE';
        targetBlend = 0.0;
        targetSpinePitch = 0.07;
        if (wpStep.lookX !== null) {
          lookWorldTargetX = wpStep.lookX;
          lookWorldTargetY = wpStep.lookY;
          lookWorldTargetZ = wpStep.lookZ;
        }
      } else {
        brain.state = isTalking ? 'ELDER_TALK' : 'WEARY_SIGH';
        targetGesture = wpStep.activeGesture === 'CLASP_BACK' ? 'CLASP_BACK' : 'WEARY_HEART';
        targetBlend = 0.8;
        targetSpinePitch = 0.08 + Math.sin(elapsed * 1.4) * 0.025;
        if (dSq < 64.0 && dSq > 0.16) {
          lookWorldTargetX = eyeX;
          lookWorldTargetZ = eyeZ;
        }
      }
    }
  }

  // ===========================================================================
  // 7. TEMPLE_KEEPER (Ông Từ Giữ Đình 15.5m Incense Round & Cụ Đồ 23.6m Sân Đình–Giếng Circuit)
  // ===========================================================================
  else if (arch === 'TEMPLE_KEEPER') {
    const isStrollingScholar = brain.id === 'eco:ky-muc-san-dinh';
    if (
      !isStrollingScholar &&
      hasActiveCtx &&
      dSq <= 72.25 &&
      checkNpcToPlayerLoS(registry, nx, ny, nz, eyeX, eyeY, eyeZ, dSq)
    ) {
      const wpStep = stepHumanWaypointRoutine(
        rn,
        brain,
        safeDt,
        courtesyNear,
        courtesyNear ? Math.atan2(dx, dz) : null
      );
      usedWaypointStepper = true;
      brain.state = 'TEMPLE_BOW';
      candWorldX = wpStep.candX;
      candWorldZ = wpStep.candZ;
      desiredBodyYaw = wpStep.bodyYaw;
      targetGesture = 'PRAYER_CLASP';
      targetBlend = 0.94;
      targetSpinePitch = 0.18;
      lookWorldTargetX = eyeX;
      lookWorldTargetZ = eyeZ;
      brainCtx?.onWhisper?.(
        'Ông Từ Giữ Đình (chắp tay khẽ khàng): Mô Phật... Chốn cửa Đình sương khuya thanh tịnh, xin anh Chí bước nhẹ chân qua bóng tối...',
        'neutral',
        'temple-bow-ong-tu',
        12.0
      );
    } else {
      const wpStep = stepHumanWaypointRoutine(
        rn,
        brain,
        safeDt,
        courtesyNear,
        courtesyNear ? Math.atan2(dx, dz) : null
      );
      usedWaypointStepper = true;
      candWorldX = wpStep.candX;
      candWorldZ = wpStep.candZ;
      desiredBodyYaw = wpStep.bodyYaw;
      brain.state = isTalking
        ? 'TEMPLE_TALK'
        : wpStep.isWalking
          ? 'STROLL_COURTYARD'
          : wpStep.activeGesture === 'PRAYER_CLASP'
            ? 'ALTAR_PRAYER'
            : 'CALM_IDLE';
      targetGesture = wpStep.activeGesture || 'CLASP_BACK';
      targetBlend = targetGesture === 'PRAYER_CLASP' ? 0.92 : 0.82;
      targetSpinePitch = targetGesture === 'PRAYER_CLASP' ? 0.16 : -0.03;
      if (courtesyNear && dSq < 49.0) {
        lookWorldTargetX = eyeX;
        lookWorldTargetZ = eyeZ;
      } else if (wpStep.lookX !== null) {
        lookWorldTargetX = wpStep.lookX;
        lookWorldTargetY = wpStep.lookY;
        lookWorldTargetZ = wpStep.lookZ;
      }
    }
  }

  // ===========================================================================
  // 8. SUSPECT_MISTRESS (Bà Ba Bá Kiến — Guarded Silk-Sleeve Coyness & Courtyard Loop)
  // ===========================================================================
  else if (arch === 'SUSPECT_MISTRESS') {
    const yawToPlayer = Math.atan2(dx, dz);
    const hasLos =
      hasActiveCtx && dSq <= 81.0
        ? checkNpcToPlayerLoS(registry, nx, ny, nz, eyeX, eyeY, eyeZ, dSq)
        : false;
    const recklessApproach =
      hasActiveCtx &&
      (bumpedThisNpc || (hasLos && isSprinting && lanternOn && dSq <= 36.0));

    if (recklessApproach) {
      brain.panicHoldTimer = 2.4;
      if (brain.audioCooldown <= 0) {
        brain.audioCooldown = 8.5;
        _audioPos.set(nx, ny + 1.5, nz);
        audio?.playVillagerPanicGasp?.(_audioPos, false);
      }
      brainCtx?.onSoundAlarm?.(
        nx,
        nz,
        24.0,
        2,
        'Bà Ba Bá Kiến (giật mình kêu thất thanh): Ấy chết! Cụ lớn ơi, thằng Chí Phèo rọi đèn xông vào tận sân buồng trong đây này!',
        'danger',
        'ba-ba-alarm',
        8.5
      );
    }

    if (brain.panicHoldTimer > 0) {
      brain.state = 'COY_RECOIL_ALARM';
      brain.curSpeed = 0;
      targetGesture = 'DEFENSIVE_WAVE';
      targetBlend = 0.96;
      targetSpinePitch = 0.08;
      targetChestYaw = 0.14;
      lookWorldTargetX = eyeX;
      lookWorldTargetZ = eyeZ;

      const invDist = 1.0 / Math.max(0.3, Math.sqrt(dSq));
      const targetRx = brain.patrolX - dx * invDist * 0.56;
      const targetRz = brain.patrolZ - dz * invDist * 0.56;
      const rRate = 1.0 - Math.exp(-5.8 * safeDt);
      candWorldX = nx + (targetRx - nx) * rRate;
      candWorldZ = nz + (targetRz - nz) * rRate;
      desiredBodyYaw = dampAngle(holder.rotation.y, yawToPlayer, 7.5, safeDt);
    } else {
      const wpStep = stepHumanWaypointRoutine(
        rn,
        brain,
        safeDt,
        courtesyNear,
        courtesyNear ? yawToPlayer : null
      );
      usedWaypointStepper = true;
      candWorldX = wpStep.candX;
      candWorldZ = wpStep.candZ;
      desiredBodyYaw = wpStep.bodyYaw;
      brain.state = isTalking
        ? 'SUSPECT_INTERROGATE'
        : wpStep.isWalking
          ? 'COURTYARD_SILK_STROLL'
          : 'GUARDED_POISE';
      targetGesture = isTalking ? 'SILK_FAN_COY' : wpStep.activeGesture || 'SILK_FAN_COY';
      targetBlend = isTalking ? 0.92 : 0.78;
      targetSpinePitch = -0.02;
      targetChestYaw = isTalking ? 0.09 : 0.04;
      if (hasLos && dSq <= 64.0) {
        lookWorldTargetX = eyeX;
        lookWorldTargetZ = eyeZ;
        if (!isTalking && dSq <= 36.0) {
          brainCtx?.onWhisper?.(
            'Bà Ba Bá Kiến (khép tà áo lụa, giọng khẽ run): Ấy anh Chí... hạ đèn xuống đi khẽ chứ, Cụ lớn đang ngủ mê bên bàn đèn trong kia kìa...',
            'neutral',
            'ba-ba-whisper',
            10.5
          );
        }
      } else if (wpStep.lookX !== null) {
        lookWorldTargetX = wpStep.lookX;
        lookWorldTargetY = wpStep.lookY;
        lookWorldTargetZ = wpStep.lookZ;
      }
    }
  }

  // Execute world-space ground/wall/door/water displacement for all non-watchman NPCs
  let movedMeters = 0;
  if (!rn.isWatchman) {
    const stepRes = syncNpcWorldDisplacement(
      rn,
      brain,
      candWorldX,
      candWorldZ,
      desiredBodyYaw,
      safeDt,
      registry
    );
    movedMeters = stepRes.movedMeters;
    if (usedWaypointStepper && brain.dwellTimer <= 0 && !courtesyNear) {
      if (stepRes.blocked || (brain.curSpeed > 0.15 && movedMeters < 0.02 * safeDt)) {
        brain.stuckTimer += safeDt;
        if (brain.stuckTimer > 1.25 && brain.waypoints.length > 1) {
          brain.wpIdx = (brain.wpIdx + 1) % brain.waypoints.length;
          brain.dwellTimer = 0.8;
          brain.stuckTimer = 0;
          brain.curSpeed = 0;
        }
      } else {
        brain.stuckTimer = Math.max(0, brain.stuckTimer - safeDt * 2.0);
      }
    }
  }

  // Distance-locked biomechanical gait phase & smooth amplitude (0% foot-sliding!)
  const instSpeed = movedMeters / safeDt;
  brain.actualSpeed = instSpeed;
  brain.smoothSpeed += (instSpeed - brain.smoothSpeed) * (1.0 - Math.exp(-10.0 * safeDt));
  if (!rn.isWatchman) {
    if (movedMeters > 0.00005) {
      const strideLen = 0.58 * ((rn.targetHeight || 1.72) / 1.72);
      brain.stridePhase =
        (brain.stridePhase + (movedMeters / Math.max(0.34, strideLen)) * Math.PI) % (Math.PI * 2);
    }
    const wantGait =
      instSpeed > 0.035 ? clamp(instSpeed / Math.max(0.65, brain.cruiseSpeed), 0.18, 1.0) : 0.0;
    const gaitRate = wantGait > brain.gaitBlend ? 9.5 : 8.0;
    brain.gaitBlend += (wantGait - brain.gaitBlend) * (1.0 - Math.exp(-gaitRate * safeDt));
    if (brain.gaitBlend < 0.003 && wantGait === 0) brain.gaitBlend = 0;
  }

  // Smooth upper-body procedural channels
  const blendSmooth = 1.0 - Math.exp(-safeDt * 6.5);
  if (targetGesture !== 'NONE') {
    brain.gestureName = targetGesture;
  } else if (brain.blend < 0.015) {
    brain.gestureName = brain.gaitBlend > 0.05 ? 'HUMAN_STRIDE' : 'NONE';
  }
  brain.targetBlend = targetBlend;
  brain.blend += (targetBlend - brain.blend) * blendSmooth;
  brain.spinePitch += (targetSpinePitch - brain.spinePitch) * blendSmooth;
  brain.chestYaw += (targetChestYaw - brain.chestYaw) * blendSmooth;
  brain.chestRoll += (targetChestRoll - brain.chestRoll) * (1.0 - Math.exp(-safeDt * 14.0));

  // Resolve anatomical local head/neck target angles
  if (lookWorldTargetX !== null && lookWorldTargetZ !== null) {
    const lx = lookWorldTargetX - holder.position.x;
    const lz = lookWorldTargetZ - holder.position.z;
    const lSq = lx * lx + lz * lz;
    if (lSq > 0.09) {
      const relYaw = wrapAnglePi(Math.atan2(lx, lz) - holder.rotation.y);
      if (Math.abs(relYaw) < coneHalfRad) {
        brain.headTargetYaw = clamp(relYaw, -maxYawCap, maxYawCap);
        const horiz = Math.sqrt(lSq);
        const headWorldY =
          holder.position.y + (rn.targetHeight || 1.72) * 0.9 * (holder.scale.y || 1.0);
        brain.headTargetPitch = clamp(
          -Math.atan2(lookWorldTargetY - headWorldY, horiz),
          -maxPitchCap,
          maxPitchCap
        );
      } else {
        brain.headTargetYaw = 0.0;
        brain.headTargetPitch = 0.0;
      }
    }
  } else if (arch !== 'WATCHMAN_SCAN') {
    brain.headTargetYaw = 0.0;
    brain.headTargetPitch = 0.0;
  }

  const headSmooth = 1.0 - Math.exp(-safeDt * 5.4);
  rn.curYaw += (brain.headTargetYaw - rn.curYaw) * headSmooth;
  rn.curPitch += (brain.headTargetPitch - rn.curPitch) * headSmooth;
  if (Math.abs(rn.curYaw) < 0.0006 && Math.abs(brain.headTargetYaw) < 0.0006) rn.curYaw = 0;
  if (Math.abs(rn.curPitch) < 0.0006 && Math.abs(brain.headTargetPitch) < 0.0006) rn.curPitch = 0;

  // Strict 25m skeletal bone evaluation gate (0.00ms far quaternion overhead)
  if (!applySkeletalBones) {
    return;
  }

  // ===========================================================================
  // APPLY 20-JOINT BIOMECHANICAL GAIT + PROCEDURAL UPPER-BODY GESTURES (`0.000°` DRIFT!)
  // ===========================================================================
  const bones = rn.bones;
  const base = rn.gestureBaseQuats;
  if (!bones || !base || !rn.gestureQuatsCaptured) return;

  let modifiedAny = false;
  const gaitAmp = !rn.isWatchman ? brain.gaitBlend : 0;
  const pL = brain.stridePhase;
  const pR = pL + Math.PI;
  const sinPL = Math.sin(pL);

  // 0. Biomechanical Lower-Body Human Gait (`Hips`, `ThighL/R`, `ShinL/R`, `FootL/R` + CoM dip)
  if (gaitAmp > 0.004) {
    // Subtle pelvic yaw & lateral stance weight-transfer roll
    const pelvicYaw = sinPL * 0.05 * gaitAmp;
    const pelvicRoll = -sinPL * 0.024 * gaitAmp;
    if (applyBoneEulerOffset(bones.hips, base.hips, 0, pelvicYaw, pelvicRoll)) {
      modifiedAny = true;
    }

    // Double-frequency vertical CoM dip keeping planted foot grounded on brick/earth
    if (rn.rigWrapper && brain.baseWrapperYCaptured) {
      rn.rigWrapper.position.y = brain.baseWrapperY - Math.abs(sinPL) * 0.018 * gaitAmp;
      brain.hasWrapperDip = true;
    }

    // Left Leg (`pL`)
    const thighAngL = sinPL * 0.29 * gaitAmp;
    const kneeFlexL =
      (Math.max(0, Math.cos(pL)) * 0.48 + Math.max(0, -sinPL) * 0.09) * gaitAmp;
    const shinAngL = thighAngL - kneeFlexL;
    const toeLiftL = (sinPL * 0.15 - Math.max(0, -sinPL) * 0.14) * gaitAmp;
    if (
      aimLegInHipsSpace(
        bones.thighL,
        base.thighL,
        bones.shinL,
        base.shinL,
        bones.footL,
        base.footL,
        0.025,
        -Math.cos(thighAngL),
        Math.sin(thighAngL),
        0.02,
        -Math.cos(shinAngL),
        Math.sin(shinAngL),
        0.02,
        -0.38 + toeLiftL,
        0.93,
        gaitAmp
      )
    ) {
      modifiedAny = true;
    }

    // Right Leg (`pR`)
    const sinPR = -sinPL;
    const thighAngR = sinPR * 0.29 * gaitAmp;
    const kneeFlexR =
      (Math.max(0, Math.cos(pR)) * 0.48 + Math.max(0, -sinPR) * 0.09) * gaitAmp;
    const shinAngR = thighAngR - kneeFlexR;
    const toeLiftR = (sinPR * 0.15 - Math.max(0, -sinPR) * 0.14) * gaitAmp;
    if (
      aimLegInHipsSpace(
        bones.thighR,
        base.thighR,
        bones.shinR,
        base.shinR,
        bones.footR,
        base.footR,
        -0.025,
        -Math.cos(thighAngR),
        Math.sin(thighAngR),
        -0.02,
        -Math.cos(shinAngR),
        Math.sin(shinAngR),
        -0.02,
        -0.38 + toeLiftR,
        0.93,
        gaitAmp
      )
    ) {
      modifiedAny = true;
    }
  }

  // 1. Spine & Counter-Rotating Chest posture
  const gaitCounterYaw = -sinPL * 0.052 * gaitAmp;
  const effChestYaw = brain.chestYaw + gaitCounterYaw;
  const effSpinePitch = brain.spinePitch + gaitAmp * 0.035;
  if (
    applyBoneEulerOffset(
      bones.spine,
      base.spine,
      effSpinePitch * 0.62,
      effChestYaw * 0.35,
      brain.chestRoll * 0.4
    )
  ) {
    modifiedAny = true;
  }
  if (
    applyBoneEulerOffset(
      bones.chest,
      base.chest,
      effSpinePitch * 0.38,
      effChestYaw * 0.65,
      brain.chestRoll * 0.6
    )
  ) {
    modifiedAny = true;
  }

  // 2. Neck & Head look-at
  if (Math.abs(rn.curYaw) > 0.0008 || Math.abs(rn.curPitch) > 0.0008) {
    if (applyBoneEulerOffset(bones.neck, base.neck, rn.curPitch * 0.35, rn.curYaw * 0.35, 0)) {
      modifiedAny = true;
      rn.hasLookOffset = true;
    }
    if (applyBoneEulerOffset(bones.head, base.head, rn.curPitch * 0.65, rn.curYaw * 0.65, 0)) {
      modifiedAny = true;
      rn.hasLookOffset = true;
    }
  }

  // 3. Procedural Dual-Arm Gestures in Chest Space (+ Contralateral Arm Swing while walking!)
  const w = brain.blend;
  const gName = brain.gestureName;
  if (w > 0.004 && gName !== 'NONE' && gName !== 'HUMAN_STRIDE') {
    if (gName === 'CLASP_BACK') {
      if (
        aimArmInChestSpace(
          bones.shoulderR,
          bones.upperArmR,
          base.upperArmR,
          bones.foreArmR,
          base.foreArmR,
          -0.14,
          -0.82,
          -0.55,
          0.85,
          -0.1,
          -0.52,
          w
        )
      ) {
        modifiedAny = true;
      }
      if (
        aimArmInChestSpace(
          bones.shoulderL,
          bones.upperArmL,
          base.upperArmL,
          bones.foreArmL,
          base.foreArmL,
          0.14,
          -0.82,
          -0.55,
          -0.85,
          -0.1,
          -0.52,
          w
        )
      ) {
        modifiedAny = true;
      }
    } else if (gName === 'POINT_AUTHORITY') {
      const jab = Math.sin(elapsed * 6.5) * 0.04;
      if (
        aimArmInChestSpace(
          bones.shoulderR,
          bones.upperArmR,
          base.upperArmR,
          bones.foreArmR,
          base.foreArmR,
          -0.15,
          0.04 + jab,
          0.98,
          -0.08,
          0.08 + jab,
          0.99,
          w
        )
      ) {
        modifiedAny = true;
      }
      if (
        aimArmInChestSpace(
          bones.shoulderL,
          bones.upperArmL,
          base.upperArmL,
          bones.foreArmL,
          base.foreArmL,
          0.14,
          -0.82,
          -0.55,
          -0.85,
          -0.1,
          -0.52,
          w * 0.85
        )
      ) {
        modifiedAny = true;
      }
    } else if (gName === 'DEFENSIVE_WAVE') {
      const wave = Math.sin(elapsed * 11.5 + idx) * 0.24;
      const armWeight = brain.hasYokePole ? w * 0.12 : w;
      if (
        aimArmInChestSpace(
          bones.shoulderL,
          bones.upperArmL,
          base.upperArmL,
          bones.foreArmL,
          base.foreArmL,
          0.22,
          -0.5,
          0.83,
          -0.16 + wave,
          0.8,
          0.58,
          armWeight
        )
      ) {
        modifiedAny = true;
      }
      if (
        aimArmInChestSpace(
          bones.shoulderR,
          bones.upperArmR,
          base.upperArmR,
          bones.foreArmR,
          base.foreArmR,
          -0.22,
          -0.5,
          0.83,
          0.16 - wave,
          0.8,
          0.58,
          armWeight
        )
      ) {
        modifiedAny = true;
      }
    } else if (gName === 'PANIC_HANDS_UP') {
      const flail = Math.sin(elapsed * 16.0 + idx) * 0.18;
      const armWeight = brain.hasYokePole ? w * 0.12 : w;
      if (
        aimArmInChestSpace(
          bones.shoulderL,
          bones.upperArmL,
          base.upperArmL,
          bones.foreArmL,
          base.foreArmL,
          0.28,
          0.14,
          0.95,
          0.12 + flail,
          0.92,
          0.36,
          armWeight
        )
      ) {
        modifiedAny = true;
      }
      if (
        aimArmInChestSpace(
          bones.shoulderR,
          bones.upperArmR,
          base.upperArmR,
          bones.foreArmR,
          base.foreArmR,
          -0.28,
          0.14,
          0.95,
          -0.12 - flail,
          0.92,
          0.36,
          armWeight
        )
      ) {
        modifiedAny = true;
      }
    } else if (gName === 'SHUSH_LIPS') {
      if (
        aimArmInChestSpace(
          bones.shoulderR,
          bones.upperArmR,
          base.upperArmR,
          bones.foreArmR,
          base.foreArmR,
          -0.12,
          -0.25,
          0.96,
          0.58,
          0.78,
          -0.22,
          w
        )
      ) {
        modifiedAny = true;
      }
      if (
        aimArmInChestSpace(
          bones.shoulderL,
          bones.upperArmL,
          base.upperArmL,
          bones.foreArmL,
          base.foreArmL,
          0.22,
          -0.68,
          0.7,
          0.08,
          -0.18 + Math.sin(elapsed * 5.0) * 0.12,
          0.98,
          w * 0.72
        )
      ) {
        modifiedAny = true;
      }
    } else if (gName === 'BECKON_WAVE') {
      const beckon = Math.sin(elapsed * 6.4 + idx);
      if (
        aimArmInChestSpace(
          bones.shoulderR,
          bones.upperArmR,
          base.upperArmR,
          bones.foreArmR,
          base.foreArmR,
          -0.2,
          -0.54,
          0.82,
          0.12,
          0.48 + beckon * 0.24,
          0.84 - beckon * 0.12,
          w
        )
      ) {
        modifiedAny = true;
      }
      if (
        bones.handR &&
        base.handR &&
        applyBoneEulerOffset(bones.handR, base.handR, beckon * 0.32, 0, 0)
      ) {
        modifiedAny = true;
      }
    } else if (gName === 'SCHOLAR_THINK') {
      if (
        aimArmInChestSpace(
          bones.shoulderL,
          bones.upperArmL,
          base.upperArmL,
          bones.foreArmL,
          base.foreArmL,
          0.14,
          -0.82,
          -0.55,
          -0.85,
          -0.1,
          -0.52,
          w
        )
      ) {
        modifiedAny = true;
      }
      if (
        aimArmInChestSpace(
          bones.shoulderR,
          bones.upperArmR,
          base.upperArmR,
          bones.foreArmR,
          base.foreArmR,
          -0.16,
          -0.68,
          0.71,
          0.62,
          0.56,
          0.54,
          w * 0.85
        )
      ) {
        modifiedAny = true;
      }
    } else if (gName === 'FOLD_ARMS_SHIVER') {
      if (
        aimArmInChestSpace(
          bones.shoulderR,
          bones.upperArmR,
          base.upperArmR,
          bones.foreArmR,
          base.foreArmR,
          -0.08,
          -0.78,
          0.62,
          0.88,
          0.34,
          0.33,
          w
        )
      ) {
        modifiedAny = true;
      }
      if (
        aimArmInChestSpace(
          bones.shoulderL,
          bones.upperArmL,
          base.upperArmL,
          bones.foreArmL,
          base.foreArmL,
          0.08,
          -0.78,
          0.62,
          -0.88,
          0.28,
          0.38,
          w
        )
      ) {
        modifiedAny = true;
      }
    } else if (gName === 'STOOP_PET') {
      const petBob = Math.sin(elapsed * 3.6) * 0.14;
      if (
        aimArmInChestSpace(
          bones.shoulderR,
          bones.upperArmR,
          base.upperArmR,
          bones.foreArmR,
          base.foreArmR,
          -0.12,
          -0.56,
          0.82,
          0.04,
          -0.38 + petBob,
          0.92,
          w
        )
      ) {
        modifiedAny = true;
      }
    } else if (gName === 'WEARY_HEART') {
      if (
        aimArmInChestSpace(
          bones.shoulderR,
          bones.upperArmR,
          base.upperArmR,
          bones.foreArmR,
          base.foreArmR,
          -0.14,
          -0.72,
          0.68,
          0.68,
          0.58,
          0.45,
          w
        )
      ) {
        modifiedAny = true;
      }
    } else if (gName === 'SILK_FAN_COY') {
      const fanFlutter = Math.sin(elapsed * 3.8 + idx) * 0.08;
      if (
        aimArmInChestSpace(
          bones.shoulderR,
          bones.upperArmR,
          base.upperArmR,
          bones.foreArmR,
          base.foreArmR,
          -0.16,
          -0.64,
          0.74,
          0.54,
          0.72 + fanFlutter,
          0.42,
          w
        )
      ) {
        modifiedAny = true;
      }
      if (
        bones.handR &&
        base.handR &&
        applyBoneEulerOffset(bones.handR, base.handR, fanFlutter * 1.4, 0.16 * w, 0)
      ) {
        modifiedAny = true;
      }
      if (
        aimArmInChestSpace(
          bones.shoulderL,
          bones.upperArmL,
          base.upperArmL,
          bones.foreArmL,
          base.foreArmL,
          0.16,
          -0.84,
          0.52,
          -0.66,
          0.22,
          0.71,
          w * 0.78
        )
      ) {
        modifiedAny = true;
      }
    } else if (gName === 'PRAYER_CLASP') {
      if (
        aimArmInChestSpace(
          bones.shoulderR,
          bones.upperArmR,
          base.upperArmR,
          bones.foreArmR,
          base.foreArmR,
          -0.14,
          -0.74,
          0.66,
          0.72,
          0.56,
          0.41,
          w
        )
      ) {
        modifiedAny = true;
      }
      if (
        aimArmInChestSpace(
          bones.shoulderL,
          bones.upperArmL,
          base.upperArmL,
          bones.foreArmL,
          base.foreArmL,
          0.14,
          -0.74,
          0.66,
          -0.72,
          0.56,
          0.41,
          w
        )
      ) {
        modifiedAny = true;
      }
    } else if (gName === 'LANTERN_SCAN') {
      if (
        aimArmInChestSpace(
          bones.shoulderR,
          bones.upperArmR,
          base.upperArmR,
          bones.foreArmR,
          base.foreArmR,
          -0.18,
          0.22,
          0.96,
          -0.06,
          0.42,
          0.9,
          w
        )
      ) {
        modifiedAny = true;
        levelHandInChestSpace(
          bones.shoulderR,
          base.upperArmR,
          base.foreArmR,
          bones.handR,
          base.handR,
          w * 0.92
        );
      }
    } else if (gName === 'CHASE_LEAN') {
      if (
        aimArmInChestSpace(
          bones.shoulderR,
          bones.upperArmR,
          base.upperArmR,
          bones.foreArmR,
          base.foreArmR,
          -0.18,
          -0.16,
          0.97,
          -0.06,
          0.18,
          0.98,
          w * 0.65
        )
      ) {
        modifiedAny = true;
        levelHandInChestSpace(
          bones.shoulderR,
          base.upperArmR,
          base.foreArmR,
          bones.handR,
          base.handR,
          w * 0.6
        );
      }
    }
  } else if (gaitAmp > 0.04 && !brain.hasYokePole) {
    // Contralateral natural arm swing while walking free-handed (Right arm swings forward with Left leg)
    const swingW = gaitAmp * (1.0 - clamp(w * 4.0, 0, 1)) * 0.85;
    if (swingW > 0.02) {
      const armSwingR = sinPL * 0.25;
      const armSwingL = -armSwingR;
      if (
        aimArmInChestSpace(
          bones.shoulderR,
          bones.upperArmR,
          base.upperArmR,
          bones.foreArmR,
          base.foreArmR,
          -0.28,
          -0.94,
          armSwingR,
          -0.22,
          -0.9,
          0.18 + Math.max(0, armSwingR) * 0.55,
          swingW
        )
      ) {
        modifiedAny = true;
      }
      if (
        aimArmInChestSpace(
          bones.shoulderL,
          bones.upperArmL,
          base.upperArmL,
          bones.foreArmL,
          base.foreArmL,
          0.28,
          -0.94,
          armSwingL,
          0.22,
          -0.9,
          0.18 + Math.max(0, armSwingL) * 0.55,
          swingW
        )
      ) {
        modifiedAny = true;
      }
    }
  }

  if (modifiedAny) {
    rn.hasGestureOffset = true;
  }
}

/**
 * Context-Aware Clue-Memory `[E]` Dialogue Resolver across all 13 Story Witnesses + `npc-cau-vang`
 * for "Vũ Đại Kỳ Án: Đêm Canh Tư (72-Hour Survival, Way-A Nhà Ngang Murder & Lò Gạch 3D Crime Wall)".
 */
export function resolveDynamicNpcDialogue(
  npcId,
  npcEntry,
  discoveredClues,
  stealthUiState = null,
  mysteryState = null
) {
  const id = String(npcId || npcEntry?.id || '').replace(/^eco:/, '');
  const clues = discoveredClues instanceof Set ? discoveredClues : new Set(discoveredClues || []);
  const foundCount = clues.size;
  const alertLevel = stealthUiState?.alertLevel || 'calm';
  const solvedGates = new Set(mysteryState?.solvedGates || []);
  const experiments = new Set(mysteryState?.completedExperiments || []);
  const bribedNpcs = new Set(mysteryState?.bribedNpcs || []);
  const solvedCount = solvedGates.size;
  const suspicionPct = Number(mysteryState?.suspicion ?? 18);
  const hoursRem = Number(mysteryState?.hoursRemaining ?? 72);
  const sobrietyZone = mysteryState?.sobrietyZone || 'golden';

  const hasVetDao = clues.has('clue-vet-dao-nguc');
  const hasMauAo = clues.has('clue-vet-mau-ao-chi');
  const hasSacMat = clues.has('clue-sac-mat-tu-thi');
  const hasDeGiay = clues.has('clue-de-giay-kho');
  const hasVetHoen = clues.has('clue-vet-hoen-tu-thi');
  const hasCoCung = clues.has('clue-tu-the-co-cung');
  const hasDanCho = clues.has('clue-dan-cho-ba-kien');
  const hasBaLaNgon = clues.has('clue-ba-la-ngon-bep');
  const hasChiTo = clues.has('clue-chi-to-hoa-hien');
  const hasThuocPhien = clues.has('clue-khay-thuoc-phien');
  const hasGuocBaBa = clues.has('clue-guoc-moc-ba-ba');
  const hasAoLua = clues.has('clue-ao-lua-so-no-buong');
  const hasDonThuoc = clues.has('clue-don-thuoc-lang-ky');
  const hasDongBac = clues.has('clue-dong-bac-tu-lang');
  const hasDauChanDoiTao = clues.has('clue-dau-chan-doi-tao');
  const hasOriginalLedger = Boolean(mysteryState?.hasOriginalLedger || hasAoLua);
  const washedSilk = experiments.has('wash_silk_thread');

  const turn = (_dialogueCycleMap.get(id) || 0) + 1;
  _dialogueCycleMap.set(id, turn);

  if (alertLevel === 'chase') {
    if (id === 'npc-ba-kien') {
      return 'Tuần đinh đâu! Thằng Chí Phèo mò vào tận sân dinh ông đây này — đem gậy tre quật ngã, đóng gông gỗ lim giải lên quan huyện ngay!';
    }
    if (id === 'npc-ba-ba') {
      return 'Ối Cụ lớn ơi... tuần đinh đang vác gậy tre rượt theo bóng anh Chí vào tận sân trong kìa, anh không lủi ra bụi chuối là chết cả lũ bây giờ!';
    }
    if (id === 'npc-cau-vang') {
      return 'Ẳng! Gâu-gâu!! (Cậu Vàng dựng ngược tai sủa dồn ra ngõ — tuần đinh đang rượt sát nút, mau che đèn [F], cúi thấp [C] chui vào bụi chuối hoặc Lò Gạch Cũ!)';
    }
    if (
      id === 'npc-thi-no' ||
      id === 'npc-ong-giao' ||
      id === 'npc-lao-hac' ||
      id === 'npc-lao-lai-do'
    ) {
      return 'Trời đất ơi tuần đinh đang rượt sát sau lưng anh Chí kìa! Mau bấm [F] che đèn dưới vạt áo, cúi người [C] nấp vào khóm chuối rồi chạy về Lò Gạch Cũ cất tang vật lên tường gạch đi!';
    }
    return 'Ối giời ơi tiếng mõ tre tuần đinh rượt sát sau lưng anh kìa — đứng đây nữa là bị tịch thu sạch tang vật trong người bây giờ!';
  }

  if (solvedCount >= 4 && hasOriginalLedger) {
    if (id === 'npc-ba-ba') {
      return 'Anh... anh Chí... anh đã nối đủ 4 tầng dây gai trên tường Lò Gạch lại nắm cả Cuốn Sổ Nợ Gốc và chiếc áo lụa hoa hiên của tôi ư?! Tôi lạy anh... nếu tôi không hạ độc Lá Ngón đêm ấy thì tờ mờ sáng Lý Cường đã bán đứt tôi lên dinh quan Thông phán rồi!';
    }
    if (id === 'npc-ba-kien') {
      return 'Cái gì?! Mày nắm trong tay Cuốn Sổ Nợ Gốc khống chế cả làng lại thấu hết chuyện trong buồng Tả Vu nhà ông ư?! Khoan... khoan la lớn giữa sân đình đã Chí Phèo, bước qua Cổng Tam Quan vào đây cha con ông nói chuyện phải quấy với mày!';
    }
    if (id === 'npc-ong-giao') {
      return 'Bốn Cổng Suy Luận trên bức tường gạch Lò Gạch Cũ đã khép kín không một kẽ hở và anh cũng giữ chặt Cuốn Sổ Nợ Gốc rồi anh Chí ơi! Hãy bước thẳng tới Cổng Tam Quan Dinh Bá Kiến mở Phiên Đối Chất 4 Hiệp định đoạt số phận trước khi hết 72 giờ!';
    }
    if (id === 'npc-thi-no') {
      return 'Anh Chí nối đỏ rực cả bức tường gạch trong Lò Gạch rồi! Mau tới Cổng Tam Quan nhà Bá Kiến đòi lại công đạo để mình còn sống yên ổn bên nhau anh nhé!';
    }
    if (id === 'npc-cau-vang') {
      return 'Gâu! Gâu-gâu! (Cậu Vàng vẫy đuôi tít mù bên chai Sting dâu đỏ, hếch mõm về phía Cổng Tam Quan Dinh Bá Kiến giục anh Chí bước vào phiên đối chất 4 hiệp cuối cùng!)';
    }
  }

  switch (id) {
    case 'npc-lang-ky': {
      if (suspicionPct >= 60 && !bribedNpcs.has('npc-lang-ky')) {
        return `Ấy chết... tuần đinh đang lùng sục gắt gao khắp chợ (Nghi Ngờ ${Math.round(suspicionPct)}% >= 60%), tôi không dám mở miệng nói chuyện thuốc thang nhà Cụ Bá lúc này đâu! Anh Chí về Lò Gạch ngủ bớt tai tiếng hoặc dúi cho tôi đồng bạc uống trà may ra tôi mới dám liều...`;
      }
      if (!hasDonThuoc) {
        return 'Anh Chí ghé sát vào quầy thuốc đây... Xem cuốn sổ bốc thuốc trên sạp tôi đi: chiều hôm trước con sen Tả Vu buồng Bà Ba ra lấy một lạng cao thuốc phiện an thần cực mạnh, còn hỏi kỹ tôi liều lượng rễ Lá Ngón làm liệt hô hấp êm ru không đổ máu!';
      }
      return 'Chính xác đấy anh Chí! Nhựa anh túc pha sái thuốc phiện làm Cụ Bá ngủ say không biết trời trăng gì, còn nước sắc rễ Lá Ngón làm môi Lý Cường tím đen ngạt thở trước khi bị đâm dao giả — chỉ người nắm chìa khóa Tả Vu mới bốc đủ hai vị ấy!';
    }

    case 'npc-tu-lang': {
      if (!hasDongBac) {
        return 'Khà... bạn rượu tri kỷ đây rồi! Đêm qua có người đàn bà trùm khăn kín mặt thơm lừng sáp phấn khuê phòng dúi cho lão hai đồng bạc trắng mới tinh đặt trên hương án đá trong Miếu Cổ kia kìa — thuê lão nhét giấy hẹn giả lừa Lý Cường mò ra Nhà Ngang lúc Canh Ba!';
      }
      return 'Lão thề có thần linh Miếu Cổ chứng giám: bàn tay đưa hai đồng bạc trắng ấy thon nhỏ trắng ngần, cổ tay còn phất phơ tay áo lụa màu đỏ cam hoa hiên chứ đời nào phải tay đám đàn ông lực điền phe Đội Tảo!';
    }

    case 'npc-doi-tao': {
      if (hasDauChanDoiTao) {
        return 'Mày soi thấy dấu giày đinh của ông ngoài tường gạch Vườn Chuối rồi chứ gì?! Phải, ông đứng ngoài bờ tường rình thằng Lý Cường tới rách cả cỏ ướt, nhưng tường cao cổng khóa lại có bầy chó dữ bên trong — kẻ giết nó phải là người nhà mà lũ chó săn quen hơi không sủa!';
      }
      return 'Thằng Chí Phèo nghe cho rõ: Đội Tảo này ghét cay ghét đắng cha con lão Bá Kiến thật, nhưng ông làm gì cũng đường đường chính chính chứ không chơi trò bỏ độc Lá Ngón đàn bà! Mày ra mặt ngoài bức tường gạch Vườn Chuối mà xem dấu giày ông chỉ dừng ở ngoài tường thôi!';
    }

    case 'npc-ba-ba': {
      if (hasAoLua) {
        return 'Sao... sao anh cạy được rương khóa đồng và hũ gạo buồng tôi?! Chiếc áo lụa hoa hiên rách gấu với Cuốn Sổ Nợ Gốc ấy... tôi van anh đừng giao cho Cụ lớn, tờ khế gán tôi lên dinh quan Thông phán làm vợ lẽ vẫn còn kẹp nguyên trong sổ đấy!';
      }
      if (washedSilk || (hasChiTo && hasGuocBaBa)) {
        return 'Sợi tơ màu hoa hiên ở góc phản Nhà Ngang với vết bùn tàu chuối dưới guốc mộc thì chứng minh được gì chứ! Không có Chìa Khóa Đồng mở rương tư trang trong buồng Tả Vu của tôi thì giữa sân gạch Cụ lớn chẳng tin lời kẻ say như anh đâu!';
      }
      if (hasBaLaNgon) {
        return '(Bà Ba tái mặt sờ vội lên dải rút lưng áo) Chìa... Chìa Khóa Đồng chạm bướm của rương buồng tôi rơi trong đống tro bã Lá Ngón sau bếp thật ư?! Anh Chí trả lại cho tôi đi, muốn bao nhiêu bạc trắng tôi cũng đưa!';
      }
      return 'Ấy chết... anh Chí đi khẽ kẻo Cụ lớn thức giấc bên bàn đèn! Đêm qua suốt Canh Ba sang Canh Tư em chỉ ngồi tiêm thuốc phiện hầu Cụ trong gian chính, chuyện thằng Cả Cường gục ở Nhà Ngang cuối vườn chuối em nào có hay!';
    }

    case 'npc-ba-kien': {
      if (hasThuocPhien && hasGuocBaBa) {
        return 'Mày dám bảo sái thuốc phiện của ông bị pha cao an thần cho ngủ mê ư?! Láo toét! Lúc trống điểm Canh Tư ông choàng tỉnh còn thấy con Ba bước từ hiên vào đắp chăn cho ông — bàn chân nó chạm vào chân ông còn lạnh ngắt sương vườn chuối kia kìa!';
      }
      return `Hừ, ông cho mày đúng hạn 72 giờ (còn ${Math.max(1, Math.ceil(hoursRem))} giờ) trước khi lính lệ trên huyện về làng! Không lôi được kẻ sát nhân thật ra ánh sáng thì cổ mày sẽ nằm gọn trong chiếc gông gỗ lim đóng sẵn ngoài điếm canh đấy Chí Phèo ạ!`;
    }

    case 'npc-thi-no': {
      if (sobrietyZone !== 'golden') {
        return 'Nhìn tay anh Chí run rẩy váng đầu chưa kìa! Mau chui về Lò Gạch Cũ húp ngay Bát Cháo Hành nóng tôi ủ cạnh bếp than ấy — cháo hành giải rượu kéo đầu óc anh về đúng Vùng Vàng Tỉnh Táo (45%) thì mới ghim than nối dây phá án trên tường gạch được!';
      }
      if (!hasBaLaNgon) {
        return 'Đầu óc anh Chí tỉnh táo sáng suốt rồi đấy! Lúc rạng sáng đi nhặt củi sau rào tre bếp phụ Dinh Bá Kiến, tôi thấy ai đổ đống tro ướt hăng mùi rễ Lá Ngón mà đánh rơi cả chiếc Chìa Khóa Đồng chạm bướm lấp lánh dưới tro ấy!';
      }
      if (!hasAoLua) {
        return 'Có Chìa Khóa Đồng rồi thì anh Chí nhớ bốc thêm nắm cơm nguội ngoài hiên nhà tôi làm Bả Chó [G], ném cho lũ chó săn vườn chuối ăn im tiếng 24 giây rồi lẻn vào Tả Vu mở rương buồng Bà Ba nhé! Nhặt được tang vật nhớ đem về tường Lò Gạch ghim cất ngay kẻo tuần đinh bắt được là mất trắng!';
      }
      return 'Anh Chí nhớ nhé: mỗi lần ngả lưng trên ổ rơm Lò Gạch nghỉ 6 tiếng, cứ dặn tôi đi xin thêm rượu đế, gom bả chó hoặc ra chợ nghe ngóng giúp cho giảm Nghi Ngờ trong làng!';
    }

    case 'npc-ong-giao': {
      if (!hasVetHoen || !hasSacMat) {
        return 'Tôi đã bí mật giữ chân hương chức xin cho anh 72 giờ tự minh oan rồi anh Chí! Anh hãy quay lại Nhà Ngang cuối vườn chuối bật chế độ đèn sáng soi thật kỹ môi tím đen, đế giày vải khô cong và mảng hoen tử thi sau lưng Lý Cường — đó là chìa khóa lật tẩy hiện trường giả!';
      }
      if (hasChiTo && !washedSilk) {
        return 'Sợi tơ anh gỡ ở góc phản gỗ Nhà Ngang bị máu khô bọc đen mất rồi. Anh hãy mở Hồ Sơ Phá Án [Tab] chọn sợi chỉ ấy và dùng 1 Ngụm Rượu Đế bấm [Đổ rượu trắng rửa sợi chỉ máu] — sắc lụa thật sẽ tố cáo chủ nhân của nó!';
      }
      if (solvedCount < 4) {
        return `Anh Chí đã thu thập ${foundCount}/15 manh mối rồi! Hãy chui về Lò Gạch Cũ, giữ độ say ở Vùng Vàng Tỉnh Táo (26–65%, ăn Cháo Hành Thị Nở là chuẩn nhất), ghim phác họa than lên Bức Tường Gạch và nối đủ 4 Cổng Suy Luận bằng dây gai đỏ nhé!`;
      }
      return 'Khi bước vào sân gạch đối chất 4 hiệp với lão Bá Kiến, anh Chí nhớ lắng nghe thật kỹ từng lời lão hớ hênh — nhất là chi tiết "bàn chân con Ba lạnh ngắt lúc trống Canh Tư" để điểm trúng tử huyệt ngoại phạm giả!';
    }

    case 'npc-lao-hac': {
      if (!hasDanCho) {
        return 'Lạ lắm anh Chí ạ... Đàn chó săn nhà cụ Bá dữ khét tiếng cả tổng, người lạ bước cách bảy thước trong bụi chuối chúng đã đánh hơi sủa rầm trời. Thế mà đêm qua kẻ thủ ác khiêng xác Lý Cường ra Nhà Ngang chúng lại im phăng phắc — anh ra khám cái máng ăn ở chuồng chó vườn chuối xem!';
      }
      return 'Muốn lẻn qua bầy chó săn nhà cụ Bá mà không tốn máu rạch mặt ăn vạ, anh Chí cứ bốc nắm cơm nguội trộn mỡ ngoài hiên Thị Nở rồi bấm [G] ném ra trước mặt chúng — lũ chó sẽ mải ăn im tiếng suốt 24 giây đấy!';
    }

    case 'npc-ba-hang-nuoc': {
      if (!hasDonThuoc) {
        return 'Ối anh Chí che bớt đèn dầu [F] xuống! Muốn biết ai mua thuốc mê với độc dược chiều qua thì qua ngay quầy thuốc bắc của Thầy Lang Ký cạnh lều chợ tôi đây này — nhưng nhớ giữ Độ Nghi Ngờ dưới 60% kẻo ông ấy sợ tuần đinh không dám hé răng đâu!';
      }
      return 'Quanh sạp tạp hóa cuối Phố Chợ vẫn còn vò rượu đế nút lá chuối đấy anh Chí! Khi nào cơn vật rượu làm tay cầm đèn run bần bật (< 26%), anh cứ nhấp một ngụm nhỏ [R] để dập cơn run nhưng đừng uống quá đà kẻo lại say mù mắt!';
    }

    case 'npc-ong-tu-dinh': {
      if (!hasDongBac) {
        return 'Mô Phật... Tối qua lúc bãi tiệc hương ẩm Đại Đình, tôi thấy lão Thầy Cúng Tự Lãng say khướt lén dúi mảnh giấy gì vào tay Lý Cường khiến hắn tái mặt bỏ chạy thẳng về hướng vườn chuối sau dinh Bá Kiến! Anh Chí ra Miếu Thổ Thần Cổ bờ Bắc hỏi lão Tự Lãng xem!';
      }
      return 'Chuyện nghiệp chướng trong dinh hào lý đã mưng mủ từ cuốn sổ nợ máu mà ra cả... Anh Chí thu được tang vật quý như Chìa Khóa Đồng, Sợi Tơ hay Sổ Nợ Gốc thì nhớ chạy ngay về Lò Gạch Cũ ghim lên tường gạch kẻo bị tuần đinh quật ngã tịch thu mất!';
    }

    case 'npc-lao-lai-do': {
      return 'Bốn bến đò sông Châu Giang đều bị tuần đinh canh gác suốt 72 giờ tới rồi anh Chí ơi! Hễ bị chúng rượt gắt quá ở ngoài ngõ và Nghi Ngờ còn thấp (< 60%), anh cứ bấm [X] Giả Say Lè Nhè để chúng chán bỏ đi, hoặc nhảy ùm xuống sông bơi lánh nạn về bãi bồi Lò Gạch Cũ!';
    }

    case 'npc-ong-an-xin': {
      return 'Cậu Chí nhớ lời lão hành khất nằm sương này: cây đèn dầu của cậu có 3 nấc [F] đấy — bật Sáng Tỏ thì soi được vật chứng vi mô nhưng tuần đinh thấy từ xa, còn lúc lẻn qua vườn chuối nhớ bấm sang Che Vạt Áo hoặc Tắt Hẳn rồi ngồi thụp [C] trong khóm chuối là qua mắt chúng hết!';
    }

    case 'npc-thang-co': {
      if (!hasVetDao || !hasCoCung) {
        return 'Chú Chí ơi! Lúc chú nằm ngất bên vò rượu trong Nhà Ngang cuối vườn chuối, cháu nấp ngoài bờ giậu thấy bóng người mặc áo lụa sẫm kéo lê xác cậu Lý Cường đã cứng đờ từ cửa sau vào rồi mới rút dao bầu cắm xuống ngực chứ chú có đâm đâu!';
      }
      return 'Lò Gạch Cũ ngoài bãi sông giờ kín đáo ấm áp lắm chú Chí ạ — cô Thị Nở vừa bưng nồi cháo hành nóng hổi ra ủ bên bếp than đợi chú về ghim than vẽ tường phá án đấy!';
    }

    case 'npc-cau-vang': {
      return `Gâu! Sụp-sụp! (Cậu Vàng rít một hơi Sting dâu đỏ ướp sương đêm — anh Chí đã tìm thấy ${foundCount}/15 manh mối, giải ${solvedCount}/4 Cổng Suy Luận trên Tường Lò Gạch và còn ${Math.max(1, Math.ceil(hoursRem))}h sinh tồn! Hễ tuần đinh tới gần là Cậu Vàng gừ sủa báo động ngay!)`;
    }

    default:
      break;
  }

  const lines = Array.isArray(npcEntry?.lines) ? npcEntry.lines : null;
  if (lines && lines.length > 0) {
    return lines[(turn - 1) % lines.length];
  }
  return null;
}

export function collectNpcBrainDiagnostics(riggedStoryNpcs) {
  const out = [];
  if (!Array.isArray(riggedStoryNpcs)) return out;
  for (let i = 0; i < riggedStoryNpcs.length; i++) {
    const rn = riggedStoryNpcs[i];
    if (!rn || rn.isStaticCorpse || rn.entry?.deleted) continue;
    const b = rn.brain;
    const id = String(rn.entityId || rn.entry?.id || `npc-${i}`);
    let neckYawDeg = 0;
    let headYawDeg = 0;
    let thighLPitchDeg = 0;
    let shinLPitchDeg = 0;
    if (rn.bones?.neck) {
      _scratchEuler.setFromQuaternion(rn.bones.neck.quaternion, 'YXZ');
      neckYawDeg = +((_scratchEuler.y * 180) / Math.PI).toFixed(2);
    }
    if (rn.bones?.head) {
      _scratchEuler.setFromQuaternion(rn.bones.head.quaternion, 'YXZ');
      headYawDeg = +((_scratchEuler.y * 180) / Math.PI).toFixed(2);
    }
    if (rn.bones?.thighL) {
      _scratchEuler.setFromQuaternion(rn.bones.thighL.quaternion, 'YXZ');
      thighLPitchDeg = +((_scratchEuler.x * 180) / Math.PI).toFixed(2);
    }
    if (rn.bones?.shinL) {
      _scratchEuler.setFromQuaternion(rn.bones.shinL.quaternion, 'YXZ');
      shinLPitchDeg = +((_scratchEuler.x * 180) / Math.PI).toFixed(2);
    }
    out.push({
      id,
      archetype: b ? b.archetype : classifyNpcArchetype(rn),
      state: b ? b.state : rn.isWatchman ? rn.alertMode || 'calm' : 'CALM_IDLE',
      gesture: b ? b.gestureName : 'NONE',
      blend: b ? +b.blend.toFixed(3) : 0,
      actualSpeed: b ? +b.smoothSpeed.toFixed(3) : 0,
      gaitBlend: b ? +b.gaitBlend.toFixed(3) : 0,
      stridePhase: b ? +b.stridePhase.toFixed(3) : 0,
      wpIdx: b ? b.wpIdx : 0,
      waypointCount: b ? b.waypoints.length : 0,
      loopSpanMeters: b ? +b.loopSpanMeters.toFixed(2) : 0,
      offsetDist: b ? +Math.hypot(b.offsetX, b.offsetZ).toFixed(3) : 0,
      x: +(rn.holder?.position.x || 0).toFixed(2),
      y: +(rn.holder?.position.y || 0).toFixed(2),
      z: +(rn.holder?.position.z || 0).toFixed(2),
      rotY: +(rn.holder?.rotation.y || 0).toFixed(3),
      curLookYawDeg: +(((rn.curYaw || 0) * 180) / Math.PI).toFixed(2),
      neckYawDeg,
      headYawDeg,
      thighLPitchDeg,
      shinLPitchDeg,
    });
  }
  return out;
}
